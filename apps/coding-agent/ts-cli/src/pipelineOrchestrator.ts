import crypto from 'node:crypto';
import type {
  DurablePipelineRecord,
  ForgeDurableStore,
  PipelineStageArtifact,
} from './forgeStore.ts';
import { getDualProvidersStatus, type DualProviderId } from './providers.ts';
import type { AllowlistedCheckName, CheckExecutionResult } from './toolSandbox.ts';
import type { CodingAgentOrchestrator, LiveForgeEvent } from './agentRuntime.ts';

export interface LaunchPipelineInput {
  goal: string;
  taskId?: string | null;
  provider?: DualProviderId;
  pinnedFiles?: string[];
  checks?: AllowlistedCheckName[];
  /**
   * Optional surgical patch staged during Stage 2 (Coder) in deterministic/test workflows
   * to exercise the HITL checkpoint pause & resume lifecycle cleanly without requiring external LLM keys.
   */
  stagePatch?: {
    filePath: string;
    oldSnippet: string;
    newSnippet: string;
    rationale: string;
  };
}

const STAGE_BLUEPRINTS: Array<{ role: PipelineStageArtifact['role']; title: string }> = [
  { role: 'architect', title: '01. Architect' },
  { role: 'coder', title: '02. Coder' },
  { role: 'reviewer', title: '03. Reviewer' },
  { role: 'verifier', title: '04. Verifier' },
];

export class PipelineOrchestrator {
  private readonly orchestrator: CodingAgentOrchestrator;
  private readonly store: ForgeDurableStore;
  private readonly emitLive: (
    type: LiveForgeEvent['type'],
    sessionId: string,
    data: Record<string, unknown>
  ) => void;

  constructor(
    orchestrator: CodingAgentOrchestrator,
    emitLive: (type: LiveForgeEvent['type'], sessionId: string, data: Record<string, unknown>) => void
  ) {
    this.orchestrator = orchestrator;
    this.store = orchestrator.store;
    this.emitLive = emitLive;
  }

  public listPipelines(limit = 20): DurablePipelineRecord[] {
    return this.store.listPipelines(limit);
  }

  public getPipeline(id: string): DurablePipelineRecord | null {
    return this.store.getPipeline(id);
  }

  public async launchPipeline(input: LaunchPipelineInput): Promise<DurablePipelineRecord> {
    const goal = String(input.goal || '').trim();
    if (!goal) {
      throw new Error('Pipeline launch requires a non-empty goal.');
    }

    const requestedProvider: DualProviderId =
      input.provider === 'openai-compatible' ? 'openai-compatible' : 'gemini';
    const providerInfo = getDualProvidersStatus().find((p) => p.id === requestedProvider);
    const useLlm = Boolean(providerInfo?.configured) && !input.stagePatch;

    const pipelineId = `pipe-${crypto.randomBytes(5).toString('hex')}`;
    const now = new Date().toISOString();
    const pinnedFiles = Array.isArray(input.pinnedFiles) ? input.pinnedFiles.slice(0, 8) : [];

    const pipeline: DurablePipelineRecord = {
      id: pipelineId,
      goal,
      taskId: input.taskId ?? null,
      provider: useLlm ? requestedProvider : 'deterministic',
      mode: useLlm ? 'autonomous_llm' : 'deterministic_chain',
      status: 'running',
      currentStageIndex: 0,
      stages: STAGE_BLUEPRINTS.map((b) => ({
        role: b.role,
        title: b.title,
        status: 'pending',
        sessionId: null,
        batonSummary: '',
        stagedPatchIds: [],
        checkResults: [],
        durationMs: 0,
        startedAt: null,
        finishedAt: null,
      })),
      pendingPatchIds: [],
      pinnedFiles,
      error: null,
      createdAt: now,
      updatedAt: now,
      totalDurationMs: 0,
    };

    this.store.savePipeline(pipeline);
    this.emitLive('pipeline.started', pipelineId, {
      goal,
      provider: pipeline.provider,
      mode: pipeline.mode,
      taskId: pipeline.taskId,
    });

    return this.executeFromStage(pipeline, 0, {
      checks: input.checks,
      stagePatch: input.stagePatch,
      requestedProvider,
    });
  }

  public async resumePipeline(
    pipelineId: string,
    actor: { id: string; role: string },
    options?: { checks?: AllowlistedCheckName[] }
  ): Promise<DurablePipelineRecord> {
    const pipeline = this.store.getPipeline(pipelineId);
    if (!pipeline) {
      throw new Error(`Pipeline '${pipelineId}' not found.`);
    }
    if (pipeline.status !== 'awaiting_hitl') {
      throw new Error(`Pipeline '${pipelineId}' is '${pipeline.status}', not awaiting HITL checkpoint.`);
    }

    const unresolved: string[] = [];
    const outcomes: string[] = [];
    for (const patchId of pipeline.pendingPatchIds) {
      const patch = this.store.getPatch(patchId);
      if (!patch) continue;
      if (patch.status === 'pending_approval') {
        unresolved.push(patchId);
      } else {
        outcomes.push(`${patchId}:${patch.status}`);
      }
    }

    if (unresolved.length > 0) {
      throw new Error(
        `Pending HITL patches must be approved or rejected before resuming: ${unresolved.join(', ')}`
      );
    }

    // Complete Stage 1 (Coder) with human decision receipt
    const coderStage = pipeline.stages[1];
    if (coderStage) {
      coderStage.status = 'completed';
      coderStage.finishedAt = new Date().toISOString();
      coderStage.batonSummary = `${coderStage.batonSummary} · HITL Checkpoint cleared by ${actor.id} (${outcomes.join(', ') || 'no patches'})`;
    }
    pipeline.status = 'running';
    pipeline.currentStageIndex = 2;
    this.store.savePipeline(pipeline);
    this.emitLive('pipeline.stage', pipeline.id, {
      stage: 'coder',
      status: 'completed',
      resumedBy: actor.id,
    });

    const requestedProvider: DualProviderId =
      pipeline.provider === 'openai-compatible' ? 'openai-compatible' : 'gemini';

    return this.executeFromStage(pipeline, 2, {
      checks: options?.checks,
      requestedProvider,
    });
  }

  public abortPipeline(pipelineId: string, reason?: string): DurablePipelineRecord {
    const pipeline = this.store.getPipeline(pipelineId);
    if (!pipeline) {
      throw new Error(`Pipeline '${pipelineId}' not found.`);
    }
    if (pipeline.status === 'completed' || pipeline.status === 'aborted') {
      return pipeline;
    }

    for (const stage of pipeline.stages) {
      if (stage.status === 'pending' || stage.status === 'running' || stage.status === 'awaiting_hitl') {
        stage.status = 'skipped';
        stage.finishedAt = new Date().toISOString();
      }
    }
    pipeline.status = 'aborted';
    pipeline.error = reason?.trim() || 'Aborted by operator.';
    this.store.savePipeline(pipeline);
    this.emitLive('pipeline.aborted', pipeline.id, { reason: pipeline.error });
    return pipeline;
  }

  private async executeFromStage(
    pipeline: DurablePipelineRecord,
    startIndex: number,
    options: {
      checks?: AllowlistedCheckName[];
      stagePatch?: LaunchPipelineInput['stagePatch'];
      requestedProvider: DualProviderId;
    }
  ): Promise<DurablePipelineRecord> {
    const pipelineStart = Date.now();
    const checks: AllowlistedCheckName[] = options.checks?.length
      ? options.checks
      : ['boundaries', 'brain_verify'];

    try {
      for (let idx = startIndex; idx < pipeline.stages.length; idx += 1) {
        // The state of the pipeline is read again.
        //
        // It used to be read once, before the loop — so an abort that
        // happened while the pipeline was running was never seen. The
        // stages that were left ran anyway, and the pipeline was written
        // as completed over the abort. So a person who stopped a pipeline
        // was told that it had finished.
        const stored = this.store.getPipeline(pipeline.id);
        if (stored && stored.status !== 'running') {
          // The pipeline was stopped while it was running.
          Object.assign(pipeline, stored);
          return pipeline;
        }

        const stage = pipeline.stages[idx];
        pipeline.currentStageIndex = idx;
        stage.status = 'running';
        stage.startedAt = new Date().toISOString();
        this.store.savePipeline(pipeline);
        this.emitLive('pipeline.stage', pipeline.id, {
          stageIndex: idx,
          role: stage.role,
          status: 'running',
        });

        const stageStart = Date.now();
        const priorBaton = pipeline.stages
          .slice(0, idx)
          .map((s) => `[${s.title}]: ${s.batonSummary}`)
          .join('\n');

        if (stage.role === 'architect') {
          if (pipeline.mode === 'autonomous_llm') {
            const sess = await this.orchestrator.runAutonomousCodingSession({
              provider: options.requestedProvider,
              taskId: pipeline.taskId,
              pinnedFiles: pipeline.pinnedFiles,
              prompt: `[Pipeline Stage 1/4 - Architect] Inspect architecture boundaries, contracts, and Brain DAG for goal: ${pipeline.goal}. Return concise implementation plan without writing files.`,
            });
            stage.sessionId = sess.id;
            stage.batonSummary = sess.summary;
          } else {
            const brain = this.orchestrator.sandbox.readBrainState();
            const policy = this.store.getPolicy();
            stage.batonSummary = `Indexed ${brain.totalTasks} Brain tasks (${brain.cycles.length} cycles, ready: ${brain.readyQueue.join(', ') || 'none'}). Policy ceiling: ${policy.maxDiffLinesPerPatch} diff lines. Scope locked for: "${pipeline.goal}".`;
          }
          stage.status = 'completed';
        } else if (stage.role === 'coder') {
          if (options.stagePatch) {
            const patch = this.orchestrator.stageDurablePatch({
              sessionId: pipeline.id,
              subAgent: 'coder',
              filePath: options.stagePatch.filePath,
              oldSnippet: options.stagePatch.oldSnippet,
              newSnippet: options.stagePatch.newSnippet,
              rationale: options.stagePatch.rationale,
            });
            stage.stagedPatchIds.push(patch.id);
            pipeline.pendingPatchIds.push(patch.id);
            stage.batonSummary = `Staged surgical patch ${patch.id} on ${patch.filePath} (Policy: ${patch.policyEval?.allowed ? 'SEALED' : 'BLOCKED'}). Paused at HITL Checkpoint.`;
            stage.status = 'awaiting_hitl';
            stage.durationMs = Math.max(1, Date.now() - stageStart);
            pipeline.status = 'awaiting_hitl';
            pipeline.totalDurationMs += stage.durationMs;
            this.store.savePipeline(pipeline);
            this.emitLive('pipeline.checkpoint', pipeline.id, {
              stage: 'coder',
              pendingPatchIds: pipeline.pendingPatchIds,
            });
            return pipeline;
          }

          if (pipeline.mode === 'autonomous_llm') {
            const sess = await this.orchestrator.runAutonomousCodingSession({
              provider: options.requestedProvider,
              taskId: pipeline.taskId,
              pinnedFiles: pipeline.pinnedFiles,
              prompt: `[Pipeline Stage 2/4 - Coder] Using Architect baton:\n${priorBaton}\n\nImplement minimal surgical edits via propose_edit for goal: ${pipeline.goal}.`,
            });
            stage.sessionId = sess.id;
            stage.stagedPatchIds = [...sess.stagedPatchIds];
            stage.batonSummary = sess.summary;

            if (sess.stagedPatchIds.length > 0) {
              pipeline.pendingPatchIds.push(...sess.stagedPatchIds);
              stage.status = 'awaiting_hitl';
              stage.durationMs = Math.max(1, Date.now() - stageStart);
              pipeline.status = 'awaiting_hitl';
              pipeline.totalDurationMs += stage.durationMs;
              this.store.savePipeline(pipeline);
              this.emitLive('pipeline.checkpoint', pipeline.id, {
                stage: 'coder',
                pendingPatchIds: pipeline.pendingPatchIds,
              });
              return pipeline;
            }
            stage.status = 'completed';
          } else {
            const activeSkills = this.store
              .listSkills()
              .filter((s) => s.enabled && s.mountedSubAgents.includes('coder'))
              .map((s) => s.slug);
            stage.batonSummary = `Deterministic offline chain (no LLM key configured): no unprompted disk writes staged. Mounted coder skills: ${activeSkills.join(', ') || 'none'}.`;
            stage.status = 'completed';
          }
        } else if (stage.role === 'reviewer') {
          if (pipeline.mode === 'autonomous_llm') {
            const sess = await this.orchestrator.runAutonomousCodingSession({
              provider: options.requestedProvider,
              taskId: pipeline.taskId,
              pinnedFiles: pipeline.pinnedFiles,
              prompt: `[Pipeline Stage 3/4 - Reviewer] Audit security, RBAC, SSRF, and monorepo boundaries given prior stages:\n${priorBaton}`,
            });
            stage.sessionId = sess.id;
            stage.batonSummary = sess.summary;
            stage.status = 'completed';
          } else {
            const boundaryCheck = await this.orchestrator.sandbox.runAllowlistedCheck('boundaries');
            stage.checkResults.push(boundaryCheck);
            const policy = this.store.getPolicy();
            stage.batonSummary = boundaryCheck.ok
              ? `Security & boundary audit PASSED (${boundaryCheck.durationMs}ms). Protected read-only globs: ${policy.protectedReadOnlyGlobs.length}, Auto-Rollback: ${policy.autoRollbackOnFail ? 'ON' : 'OFF'}.`
              : `Boundary audit FAILED (${boundaryCheck.durationMs}ms): ${boundaryCheck.stderr.slice(0, 140)}`;
            stage.status = boundaryCheck.ok ? 'completed' : 'failed';
          }
        } else if (stage.role === 'verifier') {
          const verifierSess = await this.orchestrator.runVerifierPipeline({
            checks,
            taskId: pipeline.taskId ?? undefined,
            pinnedFiles: pipeline.pinnedFiles,
          });
          stage.sessionId = verifierSess.id;
          const verRun = verifierSess.subAgentRuns.find((r) => r.role === 'verifier');
          const verChecks: CheckExecutionResult[] = verRun?.checkResults ?? [];
          stage.checkResults = verChecks;
          stage.batonSummary = verifierSess.summary;
          stage.status = verifierSess.status === 'completed' ? 'completed' : 'failed';
        }

        stage.durationMs = Math.max(1, Date.now() - stageStart);
        stage.finishedAt = new Date().toISOString();
        pipeline.totalDurationMs += stage.durationMs;
        this.store.savePipeline(pipeline);

        this.emitLive('pipeline.stage', pipeline.id, {
          stageIndex: idx,
          role: stage.role,
          status: stage.status,
          durationMs: stage.durationMs,
        });

        if (stage.status === 'failed') {
          pipeline.status = 'failed';
          pipeline.error = `Stage '${stage.title}' failed verification.`;
          this.store.savePipeline(pipeline);
          this.emitLive('pipeline.completed', pipeline.id, {
            status: 'failed',
            totalDurationMs: pipeline.totalDurationMs,
          });
          return pipeline;
        }
      }

      // The pipeline was not stopped while it was running.
      //
      // The abort was written by another hand, and the write of the
      // completion was over it — so a person who stopped a pipeline was
      // told that it had finished.
      const finalState = this.store.getPipeline(pipeline.id);
      if (finalState && finalState.status !== 'running') {
        Object.assign(pipeline, finalState);
        return pipeline;
      }

      pipeline.status = 'completed';
      pipeline.totalDurationMs = Math.max(pipeline.totalDurationMs, Date.now() - pipelineStart);
      this.store.savePipeline(pipeline);
      this.emitLive('pipeline.completed', pipeline.id, {
        status: 'completed',
        totalDurationMs: pipeline.totalDurationMs,
      });
      return pipeline;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Pipeline execution error';
      pipeline.status = 'failed';
      pipeline.error = msg;
      const activeStage = pipeline.stages[pipeline.currentStageIndex];
      if (activeStage && activeStage.status === 'running') {
        activeStage.status = 'failed';
        activeStage.finishedAt = new Date().toISOString();
        activeStage.batonSummary = msg;
      }
      this.store.savePipeline(pipeline);
      this.emitLive('pipeline.completed', pipeline.id, { status: 'failed', error: msg });
      return pipeline;
    }
  }
}
