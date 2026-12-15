import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { CodingAgentEvalArena } from './evalArena.ts';
import {
  ForgeDurableStore,
  type DurableEvalReplayRecord,
  type DurableEvalRunRecord,
  type DurablePatchBatchRecord,
  type DurablePatchRecord,
  type DurablePipelineRecord,
  type DurableSessionRecord,
} from './forgeStore.ts';
import { LocalMcpBroker } from './mcpBroker.ts';
import { PipelineOrchestrator } from './pipelineOrchestrator.ts';
import { evaluatePatchPolicy } from './policyGuard.ts';
import {
  executeDualProviderTurn,
  GEMINI_CODING_MODEL,
  getDualProvidersStatus,
  type DualProviderId,
  type DualToolSpec,
  type DualTurnMessage,
} from './providers.ts';
import {
  buildUnifiedDiff,
  countChangedLines,
  CodingToolSandbox,
  type AllowlistedCheckName,
  type CheckExecutionResult,
} from './toolSandbox.ts';

export type SubAgentRole = 'architect' | 'coder' | 'reviewer' | 'verifier';

export interface SubAgentDefinition {
  role: SubAgentRole;
  title: string;
  mission: string;
  readOnly: boolean;
  allowedTools: string[];
  systemPrompt: string;
}

export const SUB_AGENT_REGISTRY: Record<SubAgentRole, SubAgentDefinition> = {
  architect: {
    role: 'architect',
    title: 'Architect Sub-Agent',
    mission: 'Inspects monorepo contracts, module boundaries, Brain ADRs, and dependency graph.',
    readOnly: true,
    allowedTools: ['list_files', 'read_file', 'grep_search', 'read_brain_tasks'],
    systemPrompt:
      'You are the CRAFT Architect Sub-Agent. Inspect contracts, boundaries, and Brain tasks (read-only). Return a concise architectural plan citing exact file paths and symbols.',
  },
  coder: {
    role: 'coder',
    title: 'Coder Sub-Agent',
    mission: 'Reads source files and proposes surgical single-file diffs or atomic multi-file patch batches.',
    readOnly: false,
    allowedTools: ['list_files', 'read_file', 'grep_search', 'propose_edit', 'propose_batch_edits', 'read_brain_tasks'],
    systemPrompt:
      'You are the CRAFT Coder Sub-Agent. Always read target files before calling propose_edit or propose_batch_edits. Never claim edits are applied to disk — they are staged for Policy Guard + Human-in-the-Loop approval.',
  },
  reviewer: {
    role: 'reviewer',
    title: 'Security & Diff Reviewer Sub-Agent',
    mission: 'Audits diffs for RBAC, SSRF, path confinement, secret leaks, and contract drift.',
    readOnly: true,
    allowedTools: ['read_file', 'grep_search', 'run_check', 'read_brain_tasks'],
    systemPrompt:
      'You are the CRAFT Security & Quality Reviewer Sub-Agent. Audit code and diffs for security flaws (SSRF, RBAC bypass, path traversal, secret exposure) and architecture boundary violations.',
  },
  verifier: {
    role: 'verifier',
    title: 'Verifier Sub-Agent',
    mission: 'Runs allowlisted polyglot quality gates (boundaries, brain DAG, TypeScript lint, contracts tests).',
    readOnly: true,
    allowedTools: ['run_check', 'read_brain_tasks'],
    systemPrompt:
      'You are the CRAFT Verifier Sub-Agent. Run allowlisted repository verification checks and report exact pass/fail evidence with durations.',
  },
};

export interface ToolCallTrace {
  id: string;
  subAgent: SubAgentRole | 'orchestrator';
  toolName: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summary: string;
  timestamp: string;
}

export interface SubAgentRunRecord {
  id: string;
  role: SubAgentRole;
  objective: string;
  status: 'completed' | 'failed';
  durationMs: number;
  summary: string;
  toolCallsCount: number;
  stagedPatchIds: string[];
  checkResults: CheckExecutionResult[];
}

export type CodingAgentSessionRecord = DurableSessionRecord;

export interface LiveForgeEvent {
  type:
    | 'session.started'
    | 'subagent.started'
    | 'tool.executed'
    | 'subagent.completed'
    | 'patch.staged'
    | 'patch.approved'
    | 'patch.rejected'
    | 'patch.rolled_back'
    | 'patch.auto_rolled_back'
    | 'batch.staged'
    | 'batch.approved'
    | 'batch.rejected'
    | 'batch.rolled_back'
    | 'batch.auto_rolled_back'
    | 'session.completed'
    | 'pipeline.started'
    | 'pipeline.stage'
    | 'pipeline.checkpoint'
    | 'pipeline.completed'
    | 'pipeline.aborted'
    | 'eval.completed'
    | 'eval.replayed';
  sessionId: string;
  timestamp: string;
  data: Record<string, unknown>;
}

export interface OtelSpanEmitter {
  emitSpans(spans: Array<{
    traceId: string;
    spanId: string;
    parentSpanId?: string;
    name: string;
    serviceName: string;
    durationMs: number;
    status: 'OK' | 'ERROR';
    attributes: Record<string, string | number | boolean>;
  }>): void;
  emitMetrics(metrics: Array<{
    serviceName: string;
    name: string;
    value: number;
    unit: string;
  }>): void;
}

const TOOL_SPECS: Record<string, DualToolSpec> = {
  list_files: {
    name: 'list_files',
    description: 'List files inside a workspace directory (safe sandboxed traversal).',
    properties: {
      directory: { type: 'string', description: 'Relative workspace directory (default ".")' },
    },
  },
  read_file: {
    name: 'read_file',
    description: 'Read a range of lines from a workspace file.',
    properties: {
      filePath: { type: 'string', description: 'Relative file path from workspace root' },
      startLine: { type: 'number', description: '1-based start line' },
      endLine: { type: 'number', description: '1-based end line' },
    },
    required: ['filePath'],
  },
  grep_search: {
    name: 'grep_search',
    description: 'Search text across workspace source files.',
    properties: {
      query: { type: 'string', description: 'Substring to find' },
      directory: { type: 'string', description: 'Optional relative directory to scope search' },
    },
    required: ['query'],
  },
  propose_edit: {
    name: 'propose_edit',
    description:
      'Stage a unified diff patch for a workspace file. Evaluated by Policy Guard and requires Human-in-the-Loop approval before disk write.',
    properties: {
      filePath: { type: 'string', description: 'Target relative file path' },
      oldSnippet: {
        type: 'string',
        description: 'Exact existing snippet to replace (empty only for brand-new file)',
      },
      newSnippet: { type: 'string', description: 'Replacement text' },
      rationale: { type: 'string', description: 'Concise reason for the code change' },
    },
    required: ['filePath', 'oldSnippet', 'newSnippet', 'rationale'],
  },
  propose_batch_edits: {
    name: 'propose_batch_edits',
    description:
      'Stage multiple coordinated file diffs as a single atomic multi-file batch transaction with collective Auto-Verify and all-or-nothing Auto-Rollback.',
    properties: {
      title: { type: 'string', description: 'Concise title for the atomic multi-file refactor' },
      editsJson: {
        type: 'string',
        description:
          'JSON array of { filePath, oldSnippet, newSnippet, rationale } items to apply atomically.',
      },
    },
    required: ['title', 'editsJson'],
  },
  run_check: {
    name: 'run_check',
    description:
      'Run an allowlisted quality verification check (lint, boundaries, brain_verify, contracts_test, git_status, git_diff).',
    properties: {
      check: {
        type: 'string',
        description: 'One of: lint, boundaries, brain_verify, contracts_test, git_status, git_diff',
      },
    },
    required: ['check'],
  },
  read_brain_tasks: {
    name: 'read_brain_tasks',
    description: 'Inspect the indexed Internal Brain task DAG, ready queue, and checksum.',
    properties: {},
  },
  spawn_subagent: {
    name: 'spawn_subagent',
    description:
      'Delegate a focused objective to a specialized sub-agent (architect, coder, reviewer, verifier).',
    properties: {
      role: {
        type: 'string',
        description: 'Specialized role: architect | coder | reviewer | verifier',
      },
      objective: {
        type: 'string',
        description: 'Concrete sub-task for the sub-agent to execute',
      },
    },
    required: ['role', 'objective'],
  },
};

export const CODING_AGENT_MODEL = GEMINI_CODING_MODEL;

export class CodingAgentOrchestrator {
  public readonly sandbox: CodingToolSandbox;
  public readonly store: ForgeDurableStore;
  public readonly mcpBroker: LocalMcpBroker;
  public readonly pipelines: PipelineOrchestrator;
  public readonly evalArena: CodingAgentEvalArena;
  private readonly emitter?: OtelSpanEmitter;
  private readonly onLiveEvent?: (ev: LiveForgeEvent) => void;

  constructor(options?: {
    workspaceRoot?: string;
    db?: DatabaseSync;
    emitter?: OtelSpanEmitter;
    onLiveEvent?: (ev: LiveForgeEvent) => void;
  }) {
    this.sandbox = new CodingToolSandbox(options?.workspaceRoot ?? process.cwd());
    this.store = new ForgeDurableStore(options?.db);
    this.mcpBroker = new LocalMcpBroker(this.store, this.sandbox);
    this.emitter = options?.emitter;
    this.onLiveEvent = options?.onLiveEvent;
    this.pipelines = new PipelineOrchestrator(this, (type, sessionId, data) =>
      this.emitLive(type, sessionId, data)
    );
    this.evalArena = new CodingAgentEvalArena(this);
  }

  private emitLive(type: LiveForgeEvent['type'], sessionId: string, data: Record<string, unknown>) {
    this.onLiveEvent?.({
      type,
      sessionId,
      timestamp: new Date().toISOString(),
      data,
    });
  }

  public isGeminiConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  }

  public getStatusSnapshot() {
    const providers = getDualProvidersStatus();
    const skills = this.store.listSkills();
    const mcpServers = this.store.listMcpServers();

    return {
      model: CODING_AGENT_MODEL,
      geminiConfigured: this.isGeminiConfigured(),
      providers,
      // The path of the workspace is not here.
      //
      // It is the path of the machine — it carries the name of the user
      // and the shape of the folders — and the snapshot is served to
      // anybody who asks for it.
      tools: Object.keys(TOOL_SPECS),
      allowlistedChecks: this.sandbox.listAllowlistedChecks(),
      subAgents: Object.values(SUB_AGENT_REGISTRY).map((s) => ({
        role: s.role,
        title: s.title,
        mission: s.mission,
        readOnly: s.readOnly,
        allowedTools: s.allowedTools,
        mountedSkills: skills
          .filter((sk) => sk.enabled && sk.mountedSubAgents.includes(s.role))
          .map((sk) => sk.slug),
        mountedMcpServers: mcpServers
          .filter((m) => m.enabled && m.assignedSubAgents.includes(s.role))
          .map((m) => m.uri),
      })),
      policy: this.store.getPolicy(),
      mcpServers,
      skills,
      recentSessions: this.store.listSessions(20),
      recentPipelines: this.store.listPipelines(15) as DurablePipelineRecord[],
      stagedPatches: this.store.listPatches(40),
      patchBatches: this.store.listPatchBatches(20),
      evalRuns: this.store.listEvalRuns(15) as DurableEvalRunRecord[],
      evalReplays: this.store.listEvalReplays(15) as DurableEvalReplayRecord[],
    };
  }

  public listSessions(): DurableSessionRecord[] {
    return this.store.listSessions(30);
  }

  public stageDurablePatch(input: {
    sessionId: string;
    subAgent: string;
    filePath: string;
    oldSnippet: string;
    newSnippet: string;
    rationale: string;
    batchId?: string | null;
  }): DurablePatchRecord {
    const { absPath, relPath } = this.sandbox.resolveSafePath(input.filePath);
    let beforeContent = '';
    // Whether the file was there is remembered, because an empty file and a
    // file that was never there look the same in the snapshot.
    const fileExistedBefore = fs.existsSync(absPath);
    if (fileExistedBefore) {
      if (fs.statSync(absPath).isDirectory()) {
        throw new Error(`Cannot patch directory: ${relPath}`);
      }
      beforeContent = fs.readFileSync(absPath, 'utf8');
    }

    let afterContent: string;
    if (!input.oldSnippet) {
      if (beforeContent.length > 0) {
        throw new Error(
          `File '${relPath}' already exists. Provide an exact oldSnippet to replace safely.`
        );
      }
      afterContent = input.newSnippet;
    } else {
      const idx = beforeContent.indexOf(input.oldSnippet);
      if (idx === -1) {
        throw new Error(`oldSnippet not found verbatim in '${relPath}'. Read the file first.`);
      }
      afterContent =
        beforeContent.slice(0, idx) +
        input.newSnippet +
        beforeContent.slice(idx + input.oldSnippet.length);
    }

    const unifiedDiff = buildUnifiedDiff(relPath, beforeContent, afterContent);
    // The count of the change, and not the count of the preview.
    const diffLineCount = countChangedLines(beforeContent, afterContent);
    const policy = this.store.getPolicy();
    const policyEval = evaluatePatchPolicy(policy, { filePath: relPath, unifiedDiff, diffLineCount });
    const beforeHash = crypto.createHash('sha256').update(beforeContent).digest('hex').slice(0, 16);

    const record: DurablePatchRecord = {
      id: `patch-${crypto.randomBytes(6).toString('hex')}`,
      batchId: input.batchId ?? null,
      sessionId: input.sessionId,
      subAgent: input.subAgent,
      filePath: relPath,
      rationale: input.rationale.trim() || 'Proposed code change',
      oldSnippet: input.oldSnippet,
      newSnippet: input.newSnippet,
      unifiedDiff,
      diffLineCount,
      beforeContent,
      afterContent,
      beforeHash,
      fileExistedBefore,
      policyEval,
      verifyResults: [],
      rollbackReason: null,
      status: 'pending_approval',
      createdAt: new Date().toISOString(),
      decidedAt: null,
      decidedBy: null,
    };

    this.store.savePatch(record);
    this.emitLive('patch.staged', input.sessionId, {
      patchId: record.id,
      filePath: record.filePath,
      policyAllowed: policyEval.allowed,
    });
    return record;
  }

  /**
   * Approves and applies a staged patch with:
   * 1. Policy Guard enforcement (protected globs, max diff lines, RBAC role)
   * 2. Pre-apply snapshot capture in SQLite
   * 3. Optional Auto-Verify gates + Auto-Rollback if any verification gate fails!
   */
  public async approveAndVerifyPatch(
    patchId: string,
    actor: { id: string; role: string },
    options?: { skipAutoVerify?: boolean; customCheckRunner?: (check: AllowlistedCheckName) => Promise<CheckExecutionResult> }
  ): Promise<{ patch: DurablePatchRecord; autoRolledBack: boolean }> {
    const patch = this.store.getPatch(patchId);
    if (!patch) {
      throw new Error(`Staged patch '${patchId}' not found.`);
    }
    if (patch.status !== 'pending_approval') {
      throw new Error(`Patch '${patchId}' is already '${patch.status}'.`);
    }

    const policy = this.store.getPolicy();
    const policyEval = evaluatePatchPolicy(policy, {
      filePath: patch.filePath,
      unifiedDiff: patch.unifiedDiff,
      diffLineCount: patch.diffLineCount,
      actorRole: actor.role,
      requireRole: true,
    });
    patch.policyEval = policyEval;
    if (!policyEval.allowed) {
      this.store.savePatch(patch);
      throw new Error(`Policy Guard blocked approval: ${policyEval.violations.join(' | ')}`);
    }

    // The checks are named before the file is written.
    //
    // The check of a name that is not on the allowlist throws — and the
    // check runs after the file has been written. So a policy that names
    // a check that is not there left the file changed and the patch still
    // waiting for its approval: the change was on the disk with no record
    // that it was ever approved.
    if (policy.autoVerifyOnApprove && !options?.skipAutoVerify) {
      for (const check of policy.autoVerifyChecks ?? []) {
        if (options?.customCheckRunner) continue;
        if (!this.sandbox.isAllowlistedCheck(String(check))) {
          throw new Error(`Check '${String(check)}' is not in the security allowlist.`);
        }
      }
    }

    const { absPath, relPath } = this.sandbox.resolveSafePath(patch.filePath);
    const existedBefore = fs.existsSync(absPath);
    const liveBeforeContent = existedBefore ? fs.readFileSync(absPath, 'utf8') : '';

    // Capture exact live pre-apply snapshot in SQLite before mutating disk
    patch.beforeContent = liveBeforeContent;
    patch.beforeHash = crypto.createHash('sha256').update(liveBeforeContent).digest('hex').slice(0, 16);
    // Whether the file was there is remembered, so a rollback of a file
    // that was empty does not remove it.
    patch.fileExistedBefore = existedBefore;

    let nextContent: string;
    if (!patch.oldSnippet) {
      nextContent = patch.newSnippet;
    } else {
      const idx = liveBeforeContent.indexOf(patch.oldSnippet);
      if (idx === -1) {
        throw new Error(`Patch conflict: '${relPath}' changed since patch was staged.`);
      }
      nextContent =
        liveBeforeContent.slice(0, idx) +
        patch.newSnippet +
        liveBeforeContent.slice(idx + patch.oldSnippet.length);
    }

    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, nextContent, 'utf8');
    patch.afterContent = nextContent;
    patch.status = 'applied';
    patch.decidedAt = new Date().toISOString();
    patch.decidedBy = actor.id;

    let autoRolledBack = false;
    if (policy.autoVerifyOnApprove && !options?.skipAutoVerify && policy.autoVerifyChecks.length > 0) {
      const verifyResults: CheckExecutionResult[] = [];
      for (const check of policy.autoVerifyChecks) {
        const res = options?.customCheckRunner
          ? await options.customCheckRunner(check)
          : await this.sandbox.runAllowlistedCheck(check);
        verifyResults.push(res);
      }
      patch.verifyResults = verifyResults;

      const failedChecks = verifyResults.filter((r) => !r.ok);
      if (failedChecks.length > 0 && policy.autoRollbackOnFail) {
        // Auto-Rollback exact pre-apply snapshot
        if (existedBefore) {
          fs.writeFileSync(absPath, liveBeforeContent, 'utf8');
        } else if (fs.existsSync(absPath)) {
          fs.unlinkSync(absPath);
        }
        patch.status = 'rolled_back_auto';
        patch.rollbackReason = `Auto-rolled back: failed verification gates (${failedChecks.map((c) => c.check).join(', ')})`;
        autoRolledBack = true;
      }
    }

    this.store.savePatch(patch);
    this.emitter?.emitSpans([
      {
        traceId: crypto.randomBytes(16).toString('hex'),
        spanId: crypto.randomBytes(8).toString('hex'),
        name: autoRolledBack ? 'agent.patch.auto_rolled_back' : 'agent.patch.approved_and_applied',
        serviceName: 'craft-coding-agent',
        durationMs: patch.verifyResults.reduce((sum, r) => sum + r.durationMs, 4),
        status: autoRolledBack ? 'ERROR' : 'OK',
        attributes: {
          'patch.id': patch.id,
          'patch.file': patch.filePath,
          'patch.actor': actor.id,
          'patch.auto_rolled_back': autoRolledBack,
        },
      },
    ]);
    this.emitLive(autoRolledBack ? 'patch.auto_rolled_back' : 'patch.approved', patch.sessionId, {
      patchId: patch.id,
      filePath: patch.filePath,
      status: patch.status,
      rollbackReason: patch.rollbackReason,
    });
    return { patch, autoRolledBack };
  }

  /**
   * 1-Click Manual Time-Travel Rollback restoring exact pre-apply snapshot from SQLite.
   */
  public rollbackAppliedPatch(patchId: string, actorId: string, reason?: string): DurablePatchRecord {
    const patch = this.store.getPatch(patchId);
    if (!patch) {
      throw new Error(`Patch '${patchId}' not found.`);
    }
    if (patch.status !== 'applied') {
      throw new Error(`Only applied patches can be rolled back (current status: '${patch.status}').`);
    }

    const { absPath } = this.sandbox.resolveSafePath(patch.filePath);

    // The rollback is refused when the file says something else than what
    // the patch left there.
    //
    // It used to be written over whatever was there, so the work a person
    // did after the patch was applied was lost without a word.
    if (fs.existsSync(absPath)) {
      const liveContent = fs.readFileSync(absPath, 'utf8');
      const liveHash = crypto.createHash('sha256').update(liveContent).digest('hex').slice(0, 16);
      const expectedHash = crypto
        .createHash('sha256')
        .update(patch.afterContent)
        .digest('hex')
        .slice(0, 16);
      if (liveHash !== expectedHash) {
        throw new Error(
          `The file '${patch.filePath}' changed after the patch was applied, so the rollback was refused.`
        );
      }
    }

    // Whether the file was there before the patch is remembered, so a
    // rollback of a file that was empty leaves it empty instead of removing
    // it.
    const existedBefore = patch.fileExistedBefore ?? true;
    if (!existedBefore) {
      if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
    } else {
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, patch.beforeContent, 'utf8');
    }

    patch.status = 'rolled_back';
    patch.rollbackReason = reason?.trim() || `Manual 1-click rollback by ${actorId}`;
    patch.decidedAt = new Date().toISOString();
    patch.decidedBy = actorId;
    this.store.savePatch(patch);

    this.emitter?.emitSpans([
      {
        traceId: crypto.randomBytes(16).toString('hex'),
        spanId: crypto.randomBytes(8).toString('hex'),
        name: 'agent.patch.manual_rollback',
        serviceName: 'craft-coding-agent',
        durationMs: 3,
        status: 'OK',
        attributes: {
          'patch.id': patch.id,
          'patch.file': patch.filePath,
          'patch.actor': actorId,
        },
      },
    ]);
    this.emitLive('patch.rolled_back', patch.sessionId, {
      patchId: patch.id,
      filePath: patch.filePath,
      rollbackReason: patch.rollbackReason,
    });
    return patch;
  }

  /**
   * Approves a staged patch.
   *
   * Every approval goes through the Policy Guard and the optional auto-verify
   * gates. There is deliberately no unguarded write path: an earlier
   * `approvePatch` skipped the guard entirely, which let a rejected patch be
   * applied anyway.
   */
  public async approvePatch(
    patchId: string,
    actor: { id: string; role: string },
    options?: { skipAutoVerify?: boolean; customCheckRunner?: (check: AllowlistedCheckName) => Promise<CheckExecutionResult> }
  ): Promise<{ patch: DurablePatchRecord; autoRolledBack: boolean }> {
    return this.approveAndVerifyPatch(patchId, actor, options);
  }

  public rejectPatch(patchId: string, actorId: string): DurablePatchRecord {
    const patch = this.store.getPatch(patchId);
    if (!patch) {
      throw new Error(`Staged patch '${patchId}' not found.`);
    }
    if (patch.status !== 'pending_approval') {
      throw new Error(`Patch '${patchId}' is already '${patch.status}'.`);
    }
    patch.status = 'rejected';
    patch.decidedAt = new Date().toISOString();
    patch.decidedBy = actorId;
    this.store.savePatch(patch);

    this.emitter?.emitSpans([
      {
        traceId: crypto.randomBytes(16).toString('hex'),
        spanId: crypto.randomBytes(8).toString('hex'),
        name: 'agent.patch.rejected',
        serviceName: 'craft-coding-agent',
        durationMs: 2,
        status: 'OK',
        attributes: {
          'patch.id': patch.id,
          'patch.file': patch.filePath,
          'patch.actor': actorId,
        },
      },
    ]);
    this.emitLive('patch.rejected', patch.sessionId, {
      patchId: patch.id,
      filePath: patch.filePath,
    });
    return patch;
  }

  /**
   * Stages multiple coordinated file edits as a single atomic multi-file batch transaction.
   * All file paths and verbatim oldSnippets are validated up front before persisting any child patch.
   */
  public stagePatchBatch(input: {
    title: string;
    sessionId: string;
    subAgent: string;
    edits: Array<{
      filePath: string;
      oldSnippet: string;
      newSnippet: string;
      rationale?: string;
    }>;
  }): { batch: DurablePatchBatchRecord; patches: DurablePatchRecord[] } {
    const cleanTitle = input.title.trim() || 'Atomic multi-file refactor batch';
    if (!Array.isArray(input.edits) || input.edits.length === 0) {
      throw new Error('Atomic patch batch requires at least 1 file edit.');
    }
    if (input.edits.length > 12) {
      throw new Error('Atomic patch batch is capped at 12 files per transaction.');
    }

    // Pre-flight validation across all files so nothing partial is staged on validation error
    const seenPaths = new Set<string>();
    for (const edit of input.edits) {
      const { absPath, relPath } = this.sandbox.resolveSafePath(edit.filePath);
      if (seenPaths.has(relPath)) {
        throw new Error(`Duplicate target file '${relPath}' in atomic batch. Combine edits per file.`);
      }
      seenPaths.add(relPath);
      const exists = fs.existsSync(absPath);
      if (exists && fs.statSync(absPath).isDirectory()) {
        throw new Error(`Cannot patch directory: ${relPath}`);
      }
      const beforeContent = exists ? fs.readFileSync(absPath, 'utf8') : '';
      if (!edit.oldSnippet) {
        if (beforeContent.length > 0) {
          throw new Error(`File '${relPath}' already exists. Provide an exact oldSnippet.`);
        }
      } else if (!beforeContent.includes(edit.oldSnippet)) {
        throw new Error(`oldSnippet not found verbatim in '${relPath}'. Read the file first.`);
      }
    }

    const batchId = `batch-${crypto.randomBytes(5).toString('hex')}`;
    const patches: DurablePatchRecord[] = [];
    for (const edit of input.edits) {
      const p = this.stageDurablePatch({
        sessionId: input.sessionId,
        subAgent: input.subAgent,
        filePath: edit.filePath,
        oldSnippet: edit.oldSnippet,
        newSnippet: edit.newSnippet,
        rationale: edit.rationale?.trim() || `${cleanTitle} (${edit.filePath})`,
        batchId,
      });
      patches.push(p);
    }

    const batch: DurablePatchBatchRecord = {
      id: batchId,
      title: cleanTitle,
      sessionId: input.sessionId,
      subAgent: input.subAgent,
      patchIds: patches.map((p) => p.id),
      filePaths: patches.map((p) => p.filePath),
      status: 'pending_approval',
      verifyResults: [],
      rollbackReason: null,
      createdAt: new Date().toISOString(),
      decidedAt: null,
      decidedBy: null,
    };
    this.store.savePatchBatch(batch);

    this.emitLive('batch.staged', input.sessionId, {
      batchId: batch.id,
      title: batch.title,
      fileCount: batch.filePaths.length,
    });
    return { batch, patches };
  }

  /**
   * Atomically approves and applies all patches in a multi-file batch:
   * 1. Pre-flight Policy Guard & verbatim snippet check on EVERY file before writing ANY file.
   * 2. Captures pre-apply snapshots for EVERY file in SQLite.
   * 3. Writes all files; if any write throws or Auto-Verify fails, rolls back ALL files in reverse order.
   */
  public async approveAndVerifyPatchBatch(
    batchId: string,
    actor: { id: string; role: string },
    options?: {
      skipAutoVerify?: boolean;
      customCheckRunner?: (check: AllowlistedCheckName) => Promise<CheckExecutionResult>;
    }
  ): Promise<{ batch: DurablePatchBatchRecord; patches: DurablePatchRecord[]; autoRolledBack: boolean }> {
    const batch = this.store.getPatchBatch(batchId);
    if (!batch) throw new Error(`Patch batch '${batchId}' not found.`);
    if (batch.status !== 'pending_approval') {
      throw new Error(`Patch batch '${batchId}' is already '${batch.status}'.`);
    }

    const policy = this.store.getPolicy();

    // The checks are named before any file is written.
    //
    // The check of a name that is not on the allowlist throws — and the
    // check runs after the files have been written. So a policy that
    // named a check that was not there left the files changed and the
    // patches still waiting for their approval: the change was on the
    // disk with no record that it was ever approved.
    if (policy.autoVerifyOnApprove && !options?.skipAutoVerify && !options?.customCheckRunner) {
      for (const check of policy.autoVerifyChecks ?? []) {
        if (!this.sandbox.isAllowlistedCheck(String(check))) {
          throw new Error(`Check '${String(check)}' is not in the security allowlist.`);
        }
      }
    }

    const childPatches: DurablePatchRecord[] = [];
    const preparedWrites: Array<{
      patch: DurablePatchRecord;
      absPath: string;
      existedBefore: boolean;
      liveBeforeContent: string;
      nextContent: string;
    }> = [];

    // 1. Strict all-or-nothing pre-flight across every patch in the batch
    for (const pid of batch.patchIds) {
      const patch = this.store.getPatch(pid);
      if (!patch) throw new Error(`Child patch '${pid}' missing from batch '${batchId}'.`);
      if (patch.status !== 'pending_approval') {
        throw new Error(`Child patch '${pid}' is already '${patch.status}'.`);
      }

      const policyEval = evaluatePatchPolicy(policy, {
        filePath: patch.filePath,
        unifiedDiff: patch.unifiedDiff,
        diffLineCount: patch.diffLineCount,
        actorRole: actor.role,
        requireRole: true,
      });
      patch.policyEval = policyEval;
      if (!policyEval.allowed) {
        this.store.savePatch(patch);
        throw new Error(
          `Atomic batch pre-flight blocked on '${patch.filePath}': ${policyEval.violations.join(' | ')}`
        );
      }

      const { absPath, relPath } = this.sandbox.resolveSafePath(patch.filePath);
      const existedBefore = fs.existsSync(absPath);
      const liveBeforeContent = existedBefore ? fs.readFileSync(absPath, 'utf8') : '';

      let nextContent: string;
      if (!patch.oldSnippet) {
        nextContent = patch.newSnippet;
      } else {
        const idx = liveBeforeContent.indexOf(patch.oldSnippet);
        if (idx === -1) {
          throw new Error(`Atomic batch conflict: '${relPath}' changed since staging.`);
        }
        nextContent =
          liveBeforeContent.slice(0, idx) +
          patch.newSnippet +
          liveBeforeContent.slice(idx + patch.oldSnippet.length);
      }

      childPatches.push(patch);
      preparedWrites.push({ patch, absPath, existedBefore, liveBeforeContent, nextContent });
    }

    const restorePrepared = (entries: typeof preparedWrites) => {
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        const entry = entries[i];
        if (entry.existedBefore) {
          fs.mkdirSync(path.dirname(entry.absPath), { recursive: true });
          fs.writeFileSync(entry.absPath, entry.liveBeforeContent, 'utf8');
        } else if (fs.existsSync(entry.absPath)) {
          fs.unlinkSync(entry.absPath);
        }
      }
    };

    // 2. Write all files atomically with mid-flight recovery
    const written: typeof preparedWrites = [];
    const decidedAt = new Date().toISOString();
    try {
      for (const item of preparedWrites) {
        item.patch.beforeContent = item.liveBeforeContent;
        item.patch.beforeHash = crypto
          .createHash('sha256')
          .update(item.liveBeforeContent)
          .digest('hex')
          .slice(0, 16);
        fs.mkdirSync(path.dirname(item.absPath), { recursive: true });
        fs.writeFileSync(item.absPath, item.nextContent, 'utf8');
        item.patch.afterContent = item.nextContent;
        item.patch.status = 'applied';
        item.patch.decidedAt = decidedAt;
        item.patch.decidedBy = actor.id;
        written.push(item);
      }
    } catch (writeErr) {
      restorePrepared(written);
      throw writeErr;
    }

    // 3. Collective Auto-Verify across the complete multi-file state
    let autoRolledBack = false;
    let verifyResults: CheckExecutionResult[] = [];
    if (policy.autoVerifyOnApprove && !options?.skipAutoVerify && policy.autoVerifyChecks.length > 0) {
      try {
        for (const check of policy.autoVerifyChecks) {
          const res = options?.customCheckRunner
            ? await options.customCheckRunner(check)
            : await this.sandbox.runAllowlistedCheck(check);
          verifyResults.push(res);
        }
      } catch (verifyErr) {
        // A check that throws takes the files back with it.
        //
        // It used to leave them changed — so the files were changed while
        // the batch was still waiting for its approval.
        restorePrepared(written);
        for (const item of written) {
          item.patch.status = 'pending_approval';
          item.patch.decidedAt = null;
          item.patch.decidedBy = null;
        }
        throw verifyErr;
      }
      const failedChecks = verifyResults.filter((r) => !r.ok);
      if (failedChecks.length > 0 && policy.autoRollbackOnFail) {
        restorePrepared(written);
        autoRolledBack = true;
        const reason = `Atomic batch auto-rolled back (${written.length} files restored): failed gates (${failedChecks.map((c) => c.check).join(', ')})`;
        batch.status = 'rolled_back_auto';
        batch.rollbackReason = reason;
        for (const item of written) {
          item.patch.status = 'rolled_back_auto';
          item.patch.rollbackReason = reason;
          item.patch.verifyResults = verifyResults;
        }
      }
    }

    if (!autoRolledBack) {
      batch.status = 'applied';
      for (const item of written) {
        item.patch.verifyResults = verifyResults;
      }
    }

    batch.verifyResults = verifyResults;
    batch.decidedAt = decidedAt;
    batch.decidedBy = actor.id;
    for (const p of childPatches) {
      this.store.savePatch(p);
    }
    this.store.savePatchBatch(batch);

    this.emitter?.emitSpans([
      {
        traceId: crypto.randomBytes(16).toString('hex'),
        spanId: crypto.randomBytes(8).toString('hex'),
        name: autoRolledBack ? 'agent.batch.auto_rolled_back' : 'agent.batch.approved_and_applied',
        serviceName: 'craft-coding-agent',
        durationMs: verifyResults.reduce((sum, r) => sum + r.durationMs, 6),
        status: autoRolledBack ? 'ERROR' : 'OK',
        attributes: {
          'batch.id': batch.id,
          'batch.files': batch.filePaths.length,
          'batch.actor': actor.id,
          'batch.auto_rolled_back': autoRolledBack,
        },
      },
    ]);
    this.emitLive(autoRolledBack ? 'batch.auto_rolled_back' : 'batch.approved', batch.sessionId, {
      batchId: batch.id,
      status: batch.status,
      fileCount: batch.filePaths.length,
      rollbackReason: batch.rollbackReason,
    });

    return { batch, patches: childPatches, autoRolledBack };
  }

  /**
   * 1-Click Collective Time-Travel Rollback restoring EVERY file in an applied batch
   * in reverse order from SQLite snapshots.
   */
  public rollbackAppliedPatchBatch(
    batchId: string,
    actorId: string,
    reason?: string
  ): { batch: DurablePatchBatchRecord; patches: DurablePatchRecord[] } {
    const batch = this.store.getPatchBatch(batchId);
    if (!batch) throw new Error(`Patch batch '${batchId}' not found.`);
    if (batch.status !== 'applied') {
      throw new Error(`Only applied patch batches can be rolled back (current status: '${batch.status}').`);
    }

    const rollbackReason = reason?.trim() || `Collective 1-click batch rollback by ${actorId}`;
    const decidedAt = new Date().toISOString();
    const childPatches: DurablePatchRecord[] = [];

    for (let i = batch.patchIds.length - 1; i >= 0; i -= 1) {
      const pid = batch.patchIds[i];
      const patch = this.store.getPatch(pid);
      if (!patch) continue;
      if (patch.status === 'applied') {
        const { absPath } = this.sandbox.resolveSafePath(patch.filePath);

        // The rollback is refused when the file says something else than
        // what the patch left there.
        //
        // It used to be written over whatever was there — so the work a
        // person did after the patch was applied was lost without a word.
        // The rollback of one patch refused it; the rollback of the batch
        // did not.
        if (fs.existsSync(absPath)) {
          const liveContent = fs.readFileSync(absPath, 'utf8');
          const liveHash = crypto.createHash('sha256').update(liveContent).digest('hex').slice(0, 16);
          const expectedHash = crypto
            .createHash('sha256')
            .update(patch.afterContent ?? '')
            .digest('hex')
            .slice(0, 16);
          if (liveHash !== expectedHash) {
            throw new Error(
              `The file '${patch.filePath}' changed after the patch was applied, so the rollback was refused.`
            );
          }
        }

        // Whether the file was there before the patch is remembered, so a
        // rollback of a file that was empty leaves it empty instead of
        // removing it.
        const existedBefore = patch.fileExistedBefore ?? true;
        if (!existedBefore) {
          if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
        } else {
          fs.mkdirSync(path.dirname(absPath), { recursive: true });
          fs.writeFileSync(absPath, patch.beforeContent, 'utf8');
        }
        patch.status = 'rolled_back';
        patch.rollbackReason = rollbackReason;
        patch.decidedAt = decidedAt;
        patch.decidedBy = actorId;
        this.store.savePatch(patch);
      }
      childPatches.unshift(patch);
    }

    batch.status = 'rolled_back';
    batch.rollbackReason = rollbackReason;
    batch.decidedAt = decidedAt;
    batch.decidedBy = actorId;
    this.store.savePatchBatch(batch);

    this.emitLive('batch.rolled_back', batch.sessionId, {
      batchId: batch.id,
      fileCount: batch.filePaths.length,
      rollbackReason,
    });
    return { batch, patches: childPatches };
  }

  public rejectPatchBatch(
    batchId: string,
    actorId: string
  ): { batch: DurablePatchBatchRecord; patches: DurablePatchRecord[] } {
    const batch = this.store.getPatchBatch(batchId);
    if (!batch) throw new Error(`Patch batch '${batchId}' not found.`);
    if (batch.status !== 'pending_approval') {
      throw new Error(`Patch batch '${batchId}' is already '${batch.status}'.`);
    }

    const decidedAt = new Date().toISOString();
    const childPatches: DurablePatchRecord[] = [];
    for (const pid of batch.patchIds) {
      const patch = this.store.getPatch(pid);
      if (!patch) continue;
      if (patch.status === 'pending_approval') {
        patch.status = 'rejected';
        patch.decidedAt = decidedAt;
        patch.decidedBy = actorId;
        this.store.savePatch(patch);
      }
      childPatches.push(patch);
    }

    batch.status = 'rejected';
    batch.decidedAt = decidedAt;
    batch.decidedBy = actorId;
    this.store.savePatchBatch(batch);

    this.emitLive('batch.rejected', batch.sessionId, {
      batchId: batch.id,
      fileCount: batch.filePaths.length,
    });
    return { batch, patches: childPatches };
  }

  private getMountedSkillsPrompt(role: SubAgentRole | 'orchestrator'): { text: string; slugs: string[] } {
    const activeSkills = this.store
      .listSkills()
      .filter((sk) => sk.enabled && (role === 'orchestrator' || sk.mountedSubAgents.includes(role)));
    if (activeSkills.length === 0) return { text: '', slugs: [] };
    const lines = activeSkills.map((sk) => `- [${sk.name}]: ${sk.instructionPrompt}`);
    return {
      text: `\n\nActive Mounted Skills:\n${lines.join('\n')}`,
      slugs: activeSkills.map((s) => s.slug),
    };
  }

  private async executeTool(
    sessionId: string,
    traceId: string,
    parentSpanId: string,
    actor: SubAgentRole | 'orchestrator',
    toolName: string,
    args: Record<string, unknown>,
    toolCalls: ToolCallTrace[],
    stagedPatchIds: string[],
    checkResults: CheckExecutionResult[]
  ): Promise<Record<string, unknown>> {
    const started = Date.now();
    const spanId = crypto.randomBytes(8).toString('hex');

    if (actor !== 'orchestrator') {
      const def = SUB_AGENT_REGISTRY[actor];
      if (!def.allowedTools.includes(toolName)) {
        const msg = `Permission denied: sub-agent '${actor}' cannot invoke '${toolName}'.`;
        toolCalls.push({
          id: spanId,
          subAgent: actor,
          toolName,
          args,
          ok: false,
          durationMs: 1,
          summary: msg,
          timestamp: new Date().toISOString(),
        });
        return { error: msg };
      }
    }

    try {
      let result: Record<string, unknown>;
      let summary = '';

      switch (toolName) {
        case 'list_files': {
          const out = this.sandbox.listFiles(String(args.directory ?? '.'));
          summary = `Listed ${out.entries.length} paths in ${out.directory}`;
          result = out;
          break;
        }
        case 'read_file': {
          const out = this.sandbox.readFile(
            String(args.filePath ?? ''),
            typeof args.startLine === 'number' ? args.startLine : 1,
            typeof args.endLine === 'number' ? args.endLine : 180
          );
          summary = `Read ${out.filePath} (lines ${out.startLine}-${out.endLine}/${out.totalLines})`;
          result = out;
          break;
        }
        case 'grep_search': {
          const out = this.sandbox.grepSearch(
            String(args.query ?? ''),
            String(args.directory ?? '.')
          );
          summary = `Found ${out.matches.length} matches for "${out.query}"`;
          result = out;
          break;
        }
        case 'propose_edit': {
          const patch = this.stageDurablePatch({
            sessionId,
            subAgent: actor,
            filePath: String(args.filePath ?? ''),
            oldSnippet: String(args.oldSnippet ?? ''),
            newSnippet: String(args.newSnippet ?? ''),
            rationale: String(args.rationale ?? 'Agent proposed edit'),
          });
          stagedPatchIds.push(patch.id);
          summary = `Staged patch ${patch.id} on ${patch.filePath} (Policy: ${patch.policyEval?.allowed ? 'SEALED' : 'BLOCKED'})`;
          result = {
            patchId: patch.id,
            status: patch.status,
            filePath: patch.filePath,
            policyAllowed: patch.policyEval?.allowed ?? true,
            policyViolations: patch.policyEval?.violations ?? [],
            unifiedDiff: patch.unifiedDiff,
          };
          break;
        }
        case 'propose_batch_edits': {
          const parsedEdits = JSON.parse(String(args.editsJson ?? '[]')) as Array<{
            filePath: string;
            oldSnippet: string;
            newSnippet: string;
            rationale?: string;
          }>;
          const { batch, patches } = this.stagePatchBatch({
            title: String(args.title ?? 'Agent atomic multi-file refactor'),
            sessionId,
            subAgent: actor,
            edits: parsedEdits,
          });
          for (const p of patches) stagedPatchIds.push(p.id);
          summary = `Staged atomic batch ${batch.id} (${patches.length} files)`;
          result = {
            batchId: batch.id,
            title: batch.title,
            patchIds: batch.patchIds,
            filePaths: batch.filePaths,
            status: batch.status,
          };
          break;
        }
        case 'run_check': {
          const checkName = String(args.check ?? 'boundaries') as AllowlistedCheckName;
          const out = await this.sandbox.runAllowlistedCheck(checkName);
          checkResults.push(out);
          summary = `${out.check}: ${out.ok ? 'PASS' : 'FAIL'} (${out.durationMs}ms)`;
          result = { ...out };
          break;
        }
        case 'read_brain_tasks': {
          const brain = this.sandbox.readBrainState();
          summary = `Brain index: ${brain.totalTasks} tasks, ${brain.cycles.length} cycles, ready=[${brain.readyQueue.join(',')}]`;
          result = {
            checksum: brain.checksum,
            totalTasks: brain.totalTasks,
            cycles: brain.cycles,
            readyQueue: brain.readyQueue,
            tasks: brain.tasks.map((t) => ({
              id: t.id,
              title: t.title,
              status: t.status,
              priority: t.priority,
              worldSlug: t.worldSlug,
            })),
          };
          break;
        }
        default:
          throw new Error(`Unknown tool '${toolName}'.`);
      }

      const durationMs = Math.max(1, Date.now() - started);
      const trace: ToolCallTrace = {
        id: spanId,
        subAgent: actor,
        toolName,
        args,
        ok: true,
        durationMs,
        summary,
        timestamp: new Date().toISOString(),
      };
      toolCalls.push(trace);
      this.emitLive('tool.executed', sessionId, {
        subAgent: actor,
        toolName,
        ok: true,
        durationMs,
        summary,
      });
      this.emitter?.emitSpans([
        {
          traceId,
          spanId,
          parentSpanId,
          name: `agent.tool.${toolName}`,
          serviceName: 'craft-coding-agent',
          durationMs,
          status: 'OK',
          attributes: {
            'agent.role': actor,
            'tool.name': toolName,
            'tool.summary': summary.slice(0, 120),
          },
        },
      ]);
      return result;
    } catch (err) {
      const durationMs = Math.max(1, Date.now() - started);
      const message = err instanceof Error ? err.message : 'Tool execution error';
      toolCalls.push({
        id: spanId,
        subAgent: actor,
        toolName,
        args,
        ok: false,
        durationMs,
        summary: message,
        timestamp: new Date().toISOString(),
      });
      this.emitLive('tool.executed', sessionId, {
        subAgent: actor,
        toolName,
        ok: false,
        durationMs,
        summary: message,
      });
      this.emitter?.emitSpans([
        {
          traceId,
          spanId,
          parentSpanId,
          name: `agent.tool.${toolName}`,
          serviceName: 'craft-coding-agent',
          durationMs,
          status: 'ERROR',
          attributes: {
            'agent.role': actor,
            'tool.name': toolName,
            'error.message': message.slice(0, 140),
          },
        },
      ]);
      return { error: message };
    }
  }

  /**
   * Deterministic multi-sub-agent Verifier & Architect audit pipeline (100% offline, zero LLM key).
   */
  public async runVerifierPipeline(options?: {
    checks?: AllowlistedCheckName[];
    taskId?: string;
    inspectQuery?: string;
    pinnedFiles?: string[];
  }): Promise<DurableSessionRecord> {
    const sessionId = `sess-${crypto.randomBytes(5).toString('hex')}`;
    const traceId = crypto.randomBytes(16).toString('hex');
    const rootSpanId = crypto.randomBytes(8).toString('hex');
    const startedAt = new Date().toISOString();
    const startedMs = Date.now();
    const toolCalls: ToolCallTrace[] = [];
    const subAgentRuns: SubAgentRunRecord[] = [];
    const stagedPatchIds: string[] = [];

    const checks: AllowlistedCheckName[] = options?.checks?.length
      ? options.checks
      : ['boundaries', 'brain_verify'];

    const mountedSkills = this.store
      .listSkills()
      .filter((s) => s.enabled)
      .map((s) => s.slug);

    this.emitLive('session.started', sessionId, {
      mode: 'verifier_pipeline',
      provider: 'deterministic',
      checks,
    });

    // Sub-Agent 1: Architect inspects Brain DAG & optional pinned files/grep
    const archStart = Date.now();
    const archSpanId = crypto.randomBytes(8).toString('hex');
    this.emitLive('subagent.started', sessionId, { role: 'architect', objective: 'Audit Brain DAG & context' });
    const archChecks: CheckExecutionResult[] = [];
    const brainOut = await this.executeTool(
      sessionId,
      traceId,
      archSpanId,
      'architect',
      'read_brain_tasks',
      {},
      toolCalls,
      stagedPatchIds,
      archChecks
    );
    let archToolCount = 1;
    if (options?.inspectQuery) {
      await this.executeTool(
        sessionId,
        traceId,
        archSpanId,
        'architect',
        'grep_search',
        { query: options.inspectQuery, directory: 'apps' },
        toolCalls,
        stagedPatchIds,
        archChecks
      );
      archToolCount += 1;
    }
    const archDuration = Math.max(1, Date.now() - archStart);
    const archRun: SubAgentRunRecord = {
      id: archSpanId,
      role: 'architect',
      objective: options?.inspectQuery
        ? `Inspect Brain DAG & search "${options.inspectQuery}"`
        : 'Audit Internal Brain DAG & ready queue',
      status: 'error' in brainOut ? 'failed' : 'completed',
      durationMs: archDuration,
      summary: `Brain tasks: ${String(brainOut.totalTasks ?? 0)}, cycles: ${Array.isArray(brainOut.cycles) ? brainOut.cycles.length : 0}`,
      toolCallsCount: archToolCount,
      stagedPatchIds: [],
      checkResults: [],
    };
    subAgentRuns.push(archRun);
    this.emitLive('subagent.completed', sessionId, { role: 'architect', status: archRun.status, durationMs: archDuration });
    this.emitter?.emitSpans([
      {
        traceId,
        spanId: archSpanId,
        parentSpanId: rootSpanId,
        name: 'agent.subagent.architect',
        serviceName: 'craft-coding-agent',
        durationMs: archDuration,
        status: 'error' in brainOut ? 'ERROR' : 'OK',
        attributes: { 'subagent.role': 'architect', 'brain.tasks': Number(brainOut.totalTasks ?? 0) },
      },
    ]);

    // Sub-Agent 2: Verifier executes allowlisted polyglot gates
    const verStart = Date.now();
    const verSpanId = crypto.randomBytes(8).toString('hex');
    this.emitLive('subagent.started', sessionId, { role: 'verifier', objective: `Run gates: ${checks.join(', ')}` });
    const verChecks: CheckExecutionResult[] = [];
    for (const check of checks) {
      await this.executeTool(
        sessionId,
        traceId,
        verSpanId,
        'verifier',
        'run_check',
        { check },
        toolCalls,
        stagedPatchIds,
        verChecks
      );
    }
    const verDuration = Math.max(1, Date.now() - verStart);
    const allPassed = verChecks.every((c) => c.ok);
    const verRun: SubAgentRunRecord = {
      id: verSpanId,
      role: 'verifier',
      objective: `Execute allowlisted verification gates (${checks.join(', ')})`,
      status: allPassed ? 'completed' : 'failed',
      durationMs: verDuration,
      summary: `${verChecks.filter((c) => c.ok).length}/${verChecks.length} checks passed`,
      toolCallsCount: checks.length,
      stagedPatchIds: [],
      checkResults: verChecks,
    };
    subAgentRuns.push(verRun);
    this.emitLive('subagent.completed', sessionId, { role: 'verifier', status: verRun.status, durationMs: verDuration });
    this.emitter?.emitSpans([
      {
        traceId,
        spanId: verSpanId,
        parentSpanId: rootSpanId,
        name: 'agent.subagent.verifier',
        serviceName: 'craft-coding-agent',
        durationMs: verDuration,
        status: allPassed ? 'OK' : 'ERROR',
        attributes: {
          'subagent.role': 'verifier',
          'checks.passed': verChecks.filter((c) => c.ok).length,
          'checks.total': verChecks.length,
        },
      },
    ]);

    const durationMs = Math.max(1, Date.now() - startedMs);
    this.emitter?.emitSpans([
      {
        traceId,
        spanId: rootSpanId,
        name: 'agent.session.verifier_pipeline',
        serviceName: 'craft-coding-agent',
        durationMs,
        status: allPassed ? 'OK' : 'ERROR',
        attributes: {
          'session.id': sessionId,
          'subagents.count': subAgentRuns.length,
        },
      },
    ]);
    this.emitter?.emitMetrics([
      { serviceName: 'craft-coding-agent', name: 'agent.turn.duration_ms', value: durationMs, unit: 'ms' },
      { serviceName: 'craft-coding-agent', name: 'agent.subagents.dispatched', value: subAgentRuns.length, unit: 'count' },
    ]);

    const record: DurableSessionRecord = {
      id: sessionId,
      traceId,
      taskId: options?.taskId ?? null,
      provider: 'deterministic',
      model: 'deterministic-sandbox',
      prompt: `Sub-Agent Verification Pipeline (${checks.join(', ')})`,
      pinnedFiles: options?.pinnedFiles ?? [],
      mountedSkills,
      mode: 'verifier_pipeline',
      status: allPassed ? 'completed' : 'failed',
      summary: `Architect & Verifier Sub-Agents finished: ${verChecks.filter((c) => c.ok).length}/${verChecks.length} gates passed in ${durationMs}ms.`,
      error: allPassed ? null : 'One or more verification checks failed.',
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs,
      tokenEstimate: 0,
      toolCalls,
      subAgentRuns,
      stagedPatchIds,
    };
    this.store.saveSession(record);
    this.emitLive('session.completed', sessionId, { status: record.status, durationMs });
    return record;
  }

  private async runLlmSubAgent(
    provider: DualProviderId,
    sessionId: string,
    traceId: string,
    parentSpanId: string,
    role: SubAgentRole,
    objective: string,
    toolCalls: ToolCallTrace[],
    stagedPatchIds: string[]
  ): Promise<{ run: SubAgentRunRecord; tokens: number }> {
    const def = SUB_AGENT_REGISTRY[role];
    const started = Date.now();
    const spanId = crypto.randomBytes(8).toString('hex');
    const localPatchIds: string[] = [];
    const localChecks: CheckExecutionResult[] = [];
    let localToolsCount = 0;
    let tokens = 0;

    this.emitLive('subagent.started', sessionId, { role, objective });
    const skillsCtx = this.getMountedSkillsPrompt(role);
    const tools = def.allowedTools
      .map((name) => TOOL_SPECS[name])
      .filter((d): d is DualToolSpec => Boolean(d));

    const history: DualTurnMessage[] = [
      {
        role: 'user',
        text: `Objective: ${objective}\nUse your scoped tools to inspect real files and produce verified findings or staged diffs.`,
      },
    ];

    let finalSummary = '';
    for (let turn = 0; turn < 4; turn += 1) {
      const turnRes = await executeDualProviderTurn({
        provider,
        systemInstruction: `${def.systemPrompt}${skillsCtx.text}`,
        history,
        tools,
      });
      tokens += turnRes.tokenCount;

      if (!turnRes.toolCalls.length) {
        finalSummary = turnRes.text || `${def.title} completed objective.`;
        break;
      }

      history.push({
        role: 'assistant',
        text: turnRes.text,
        toolCalls: turnRes.toolCalls,
        rawGeminiContent: turnRes.rawGeminiContent,
      });

      for (const call of turnRes.toolCalls) {
        localToolsCount += 1;
        const toolOut = await this.executeTool(
          sessionId,
          traceId,
          spanId,
          role,
          call.name,
          call.args,
          toolCalls,
          localPatchIds,
          localChecks
        );
        history.push({
          role: 'tool',
          toolCallId: call.id,
          toolName: call.name,
          toolResult: toolOut,
        });
      }
    }

    stagedPatchIds.push(...localPatchIds);
    const durationMs = Math.max(1, Date.now() - started);
    this.emitLive('subagent.completed', sessionId, { role, status: 'completed', durationMs });
    this.emitter?.emitSpans([
      {
        traceId,
        spanId,
        parentSpanId,
        name: `agent.subagent.${role}`,
        serviceName: 'craft-coding-agent',
        durationMs,
        status: 'OK',
        attributes: {
          'subagent.role': role,
          'subagent.tools': localToolsCount,
          'subagent.patches': localPatchIds.length,
        },
      },
    ]);

    return {
      tokens,
      run: {
        id: spanId,
        role,
        objective,
        status: 'completed',
        durationMs,
        summary: finalSummary || `${def.title} finished (${localToolsCount} tool calls).`,
        toolCallsCount: localToolsCount,
        stagedPatchIds: localPatchIds,
        checkResults: localChecks,
      },
    };
  }

  /**
   * Launches a durable autonomous ReAct Coding Agent session via the Dual Provider Router
   * (`gemini` -> `gemini-4-hydrogen` OR `openai-compatible` -> Ollama/LM Studio/vLLM).
   */
  public async runAutonomousCodingSession(input: {
    prompt: string;
    provider?: DualProviderId;
    taskId?: string | null;
    pinnedFiles?: string[];
  }): Promise<DurableSessionRecord> {
    const prompt = String(input.prompt || '').trim();
    if (!prompt) {
      throw new Error('Coding Agent session requires a non-empty prompt.');
    }

    const provider: DualProviderId = input.provider === 'openai-compatible' ? 'openai-compatible' : 'gemini';
    const providerInfo = getDualProvidersStatus().find((p) => p.id === provider);
    if (!providerInfo?.configured) {
      throw new Error(
        provider === 'gemini'
          ? 'GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY, switch to OpenAI-Compatible (CRAFT_OPENAI_BASE_URL), or run Deterministic Verifier Pipeline.'
          : 'CRAFT_OPENAI_BASE_URL is not configured on the server. Set e.g. CRAFT_OPENAI_BASE_URL=http://localhost:11434/v1 for local Ollama/LM Studio.'
      );
    }

    const sessionId = `sess-${crypto.randomBytes(5).toString('hex')}`;
    const traceId = crypto.randomBytes(16).toString('hex');
    const rootSpanId = crypto.randomBytes(8).toString('hex');
    const startedAt = new Date().toISOString();
    const startedMs = Date.now();

    const pinnedFiles = Array.isArray(input.pinnedFiles) ? input.pinnedFiles.slice(0, 8) : [];
    const skillsCtx = this.getMountedSkillsPrompt('orchestrator');

    // Safely read pinned context pack previews
    const pinnedExcerpts: string[] = [];
    for (const rel of pinnedFiles) {
      try {
        const read = this.sandbox.readFile(rel, 1, 90);
        pinnedExcerpts.push(`--- Pinned File: ${read.filePath} (lines 1-${read.endLine}/${read.totalLines}) ---\n${read.content}`);
      } catch {
        // skip inaccessible pinned path
      }
    }

    const toolCalls: ToolCallTrace[] = [];
    const subAgentRuns: SubAgentRunRecord[] = [];
    const stagedPatchIds: string[] = [];
    const checkResults: CheckExecutionResult[] = [];
    let totalTokens = 0;

    this.emitLive('session.started', sessionId, {
      mode: 'autonomous_llm',
      provider,
      model: providerInfo.model,
      pinnedFiles,
    });

    const orchestratorTools = Object.values(TOOL_SPECS);
    const contextHeader = pinnedExcerpts.length
      ? `\n\nPinned Workspace Context Pack:\n${pinnedExcerpts.join('\n\n')}`
      : '';
    const history: DualTurnMessage[] = [
      {
        role: 'user',
        text: `${input.taskId ? `[Brain Task ${input.taskId}] ` : ''}${prompt}${contextHeader}`,
      },
    ];

    let finalSummary = '';
    try {
      for (let turn = 0; turn < 6; turn += 1) {
        const turnRes = await executeDualProviderTurn({
          provider,
          systemInstruction:
            'You are the CRAFT Forge Loom Lead Coding Agent Orchestrator inside a polyglot TypeScript + Rust monorepo. ' +
            'Follow Plan -> Delegate Sub-Agents (architect, coder, reviewer, verifier) -> Propose Patch (Policy Guard + HITL Approval) -> Verify. ' +
            'Always ground your answers by calling real tools (read_file, grep_search, list_files, spawn_subagent, propose_edit, run_check). Never fabricate file contents.' +
            skillsCtx.text,
          history,
          tools: orchestratorTools,
        });
        totalTokens += turnRes.tokenCount;

        if (!turnRes.toolCalls.length) {
          finalSummary = turnRes.text || 'Coding Agent session completed.';
          break;
        }

        history.push({
          role: 'assistant',
          text: turnRes.text,
          toolCalls: turnRes.toolCalls,
          rawGeminiContent: turnRes.rawGeminiContent,
        });

        for (const call of turnRes.toolCalls) {
          let toolResult: Record<string, unknown>;
          if (call.name === 'spawn_subagent') {
            const rawRole = String(call.args.role ?? 'architect') as SubAgentRole;
            const role: SubAgentRole = rawRole in SUB_AGENT_REGISTRY ? rawRole : 'architect';
            const objective = String(call.args.objective ?? prompt);
            const subOut = await this.runLlmSubAgent(
              provider,
              sessionId,
              traceId,
              rootSpanId,
              role,
              objective,
              toolCalls,
              stagedPatchIds
            );
            totalTokens += subOut.tokens;
            subAgentRuns.push(subOut.run);
            toolResult = {
              subAgent: role,
              status: subOut.run.status,
              summary: subOut.run.summary,
              stagedPatchIds: subOut.run.stagedPatchIds,
            };
          } else {
            toolResult = await this.executeTool(
              sessionId,
              traceId,
              rootSpanId,
              'orchestrator',
              call.name,
              call.args,
              toolCalls,
              stagedPatchIds,
              checkResults
            );
          }

          history.push({
            role: 'tool',
            toolCallId: call.id,
            toolName: call.name,
            toolResult,
          });
        }
      }

      const durationMs = Math.max(1, Date.now() - startedMs);
      const status = stagedPatchIds.length > 0 ? 'needs_approval' : 'completed';

      this.emitter?.emitSpans([
        {
          traceId,
          spanId: rootSpanId,
          name: 'agent.session.autonomous_coding',
          serviceName: 'craft-coding-agent',
          durationMs,
          status: 'OK',
          attributes: {
            'session.id': sessionId,
            'agent.provider': provider,
            'agent.model': providerInfo.model,
            'agent.subagents': subAgentRuns.length,
            'agent.patches_staged': stagedPatchIds.length,
          },
        },
      ]);
      this.emitter?.emitMetrics([
        { serviceName: 'craft-coding-agent', name: 'agent.turn.duration_ms', value: durationMs, unit: 'ms' },
        { serviceName: 'craft-coding-agent', name: 'agent.tokens.total', value: totalTokens, unit: 'tokens' },
      ]);

      const record: DurableSessionRecord = {
        id: sessionId,
        traceId,
        taskId: input.taskId ?? null,
        provider,
        model: providerInfo.model,
        prompt,
        pinnedFiles,
        mountedSkills: skillsCtx.slugs,
        mode: 'autonomous_llm',
        status,
        summary: finalSummary || 'Coding Agent turn finished.',
        error: null,
        startedAt,
        finishedAt: new Date().toISOString(),
        durationMs,
        tokenEstimate: totalTokens,
        toolCalls,
        subAgentRuns,
        stagedPatchIds,
      };
      this.store.saveSession(record);
      this.emitLive('session.completed', sessionId, { status: record.status, durationMs });
      return record;
    } catch (err) {
      const durationMs = Math.max(1, Date.now() - startedMs);
      const message = err instanceof Error ? err.message : 'Coding Agent execution failed';
      this.emitter?.emitSpans([
        {
          traceId,
          spanId: rootSpanId,
          name: 'agent.session.autonomous_coding',
          serviceName: 'craft-coding-agent',
          durationMs,
          status: 'ERROR',
          attributes: {
            'session.id': sessionId,
            'agent.provider': provider,
            'error.message': message.slice(0, 140),
          },
        },
      ]);
      const record: DurableSessionRecord = {
        id: sessionId,
        traceId,
        taskId: input.taskId ?? null,
        provider,
        model: providerInfo.model,
        prompt,
        pinnedFiles,
        mountedSkills: skillsCtx.slugs,
        mode: 'autonomous_llm',
        status: 'failed',
        summary: `Session failed: ${message}`,
        error: message,
        startedAt,
        finishedAt: new Date().toISOString(),
        durationMs,
        tokenEstimate: totalTokens,
        toolCalls,
        subAgentRuns,
        stagedPatchIds,
      };
      this.store.saveSession(record);
      this.emitLive('session.completed', sessionId, { status: 'failed', error: message });
      throw err;
    }
  }
}
