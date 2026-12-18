import crypto from 'node:crypto';
import { getAnyBellumWorldBySlug } from '@craft/kernel';
import workflowsContract from '../../../contracts/workflows-a-j.json' with { type: 'json' };
import type { CraftDatabase } from './db.ts';
import { NotFoundError } from './errors.ts';

interface ContractWorkflowStep {
  worldSlug: string;
  action: string;
}

interface ContractWorkflowChain {
  code: string;
  name: string;
  steps: ContractWorkflowStep[];
}

function getSubWorldWorkflowByCode(code: string): ContractWorkflowChain | undefined {
  const normalized = code.trim().toUpperCase();
  return (workflowsContract.workflows as ContractWorkflowChain[]).find(
    (chain) => chain.code.toUpperCase() === normalized
  );
}

export type WorkflowRunMode = 'preview' | 'live';
export type WorkflowRunStatus = 'running' | 'completed';
export type WorkflowStepStatus = 'pending' | 'active' | 'completed';

export interface WorkflowStepPlanItem {
  stepOrder: number;
  worldSlug: string;
  worldName: string;
  action: string;
}

export interface WorkflowRunStepRecord {
  id: string;
  runId: string;
  stepOrder: number;
  worldSlug: string;
  worldName: string;
  action: string;
  status: WorkflowStepStatus;
  executedAt: string | null;
}

export interface WorkflowRunRecord {
  id: string;
  workspaceId: string;
  workflowCode: string;
  workflowName: string;
  mode: WorkflowRunMode;
  status: WorkflowRunStatus;
  currentStepIndex: number;
  workItemId: string | null;
  createdAt: string;
  updatedAt: string;
  steps: WorkflowRunStepRecord[];
}

/**
 * Pure helper that validates a CRAFT Workflow code (A–J) and returns its ordered
 * 99-Bellum Sub-World operational step plan.
 */
export function buildWorkflowStepPlan(workflowCode: string): {
  code: string;
  name: string;
  steps: WorkflowStepPlanItem[];
} {
  const normalized = workflowCode.trim().toUpperCase();
  const chain = getSubWorldWorkflowByCode(normalized);
  if (!chain) {
    throw new Error(`Unknown workflow code "${workflowCode}". Expected A through J.`);
  }
  return {
    code: chain.code,
    name: chain.name,
    steps: chain.steps.map((step, idx) => {
      const world = getAnyBellumWorldBySlug(step.worldSlug);
      return {
        stepOrder: idx + 1,
        worldSlug: step.worldSlug,
        worldName: world ? `${world.number} ${world.name}` : step.worldSlug,
        action: step.action,
      };
    }),
  };
}

export class WorkflowRunEngine {
  private readonly db: CraftDatabase;

  constructor(db: CraftDatabase) {
    this.db = db;
    this.ensureSchema();
  }

  private ensureSchema(): void {
    const raw = this.db.getRawDb();
    raw.exec(`
      CREATE TABLE IF NOT EXISTS workflow_runs (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        workflow_code TEXT NOT NULL,
        workflow_name TEXT NOT NULL,
        mode TEXT NOT NULL CHECK(mode IN ('preview', 'live')),
        status TEXT NOT NULL CHECK(status IN ('running', 'completed')),
        current_step_index INTEGER NOT NULL DEFAULT 0,
        work_item_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workflow_run_steps (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        step_order INTEGER NOT NULL,
        world_slug TEXT NOT NULL,
        world_name TEXT NOT NULL,
        action TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending', 'active', 'completed')),
        executed_at TEXT,
        FOREIGN KEY (run_id) REFERENCES workflow_runs(id) ON DELETE CASCADE
      );
    `);
  }

  public listRuns(workspaceId: string, limit = 12): WorkflowRunRecord[] {
    const raw = this.db.getRawDb();
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    const rows = raw
      .prepare(
        `SELECT id, workspace_id, workflow_code, workflow_name, mode, status,
                current_step_index, work_item_id, created_at, updated_at
         FROM workflow_runs
         WHERE workspace_id = ?
         ORDER BY updated_at DESC
         LIMIT ?`
      )
      .all(workspaceId, safeLimit) as Array<{
      id: string;
      workspace_id: string;
      workflow_code: string;
      workflow_name: string;
      mode: WorkflowRunMode;
      status: WorkflowRunStatus;
      current_step_index: number;
      work_item_id: string | null;
      created_at: string;
      updated_at: string;
    }>;

    return rows.map((row) => this.hydrateRun(row));
  }

  public getRun(runId: string): WorkflowRunRecord | null {
    const raw = this.db.getRawDb();
    const row = raw
      .prepare(
        `SELECT id, workspace_id, workflow_code, workflow_name, mode, status,
                current_step_index, work_item_id, created_at, updated_at
         FROM workflow_runs
         WHERE id = ?`
      )
      .get(runId) as
      | {
          id: string;
          workspace_id: string;
          workflow_code: string;
          workflow_name: string;
          mode: WorkflowRunMode;
          status: WorkflowRunStatus;
          current_step_index: number;
          work_item_id: string | null;
          created_at: string;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    return this.hydrateRun(row);
  }

  public startRun(
    workspaceId: string,
    workflowCode: string,
    mode: WorkflowRunMode = 'preview'
  ): WorkflowRunRecord {
    if (mode !== 'preview' && mode !== 'live') {
      throw new Error('Workflow run mode must be "preview" or "live".');
    }
    const plan = buildWorkflowStepPlan(workflowCode);
    const now = new Date().toISOString();
    const runId = `wfr-${crypto.randomUUID().slice(0, 8)}`;
    const raw = this.db.getRawDb();

    raw
      .prepare(
        `INSERT INTO workflow_runs
          (id, workspace_id, workflow_code, workflow_name, mode, status, current_step_index, work_item_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'running', 0, NULL, ?, ?)`
      )
      .run(runId, workspaceId, plan.code, plan.name, mode, now, now);

    const insertStep = raw.prepare(
      `INSERT INTO workflow_run_steps
        (id, run_id, step_order, world_slug, world_name, action, status, executed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`
    );

    plan.steps.forEach((step, idx) => {
      insertStep.run(
        `${runId}-s${step.stepOrder}`,
        runId,
        step.stepOrder,
        step.worldSlug,
        step.worldName,
        step.action,
        idx === 0 ? 'active' : 'pending'
      );
    });

    return this.getRun(runId)!;
  }

  public stepRun(runId: string): {
    run: WorkflowRunRecord;
    committedEventSummary: string | null;
  } {
    const run = this.getRun(runId);
    if (!run) {
      // The run is not there.
      //
      // It used to be a plain error with the words "not found" — and the
      // route turned every error into a 400, so a caller was told its own
      // body was wrong when the run it named had never existed.
      throw new NotFoundError(`Workflow run "${runId}" not found.`);
    }
    if (run.status === 'completed') {
      return { run, committedEventSummary: null };
    }

    const idx = run.currentStepIndex;
    const currentStep = run.steps[idx];
    if (!currentStep) {
      return { run, committedEventSummary: null };
    }

    const now = new Date().toISOString();
    const raw = this.db.getRawDb();
    let trackedWorkItemId = run.workItemId;
    let committedEventSummary: string | null = null;

    if (run.mode === 'live') {
      if (idx === 0) {
        const created = this.db.createWorkItem({
          workspaceId: run.workspaceId,
          destinationSlug: currentStep.worldSlug,
          title: `[WF-${run.workflowCode}] ${run.workflowName}`,
          kind: 'agent-run',
          priority: 'high',
          assignee: 'Workflow Engine',
        });
        trackedWorkItemId = created.id;
        const nextStep = run.steps[1] ?? currentStep;
        committedEventSummary = `WF-${run.workflowCode} Step ${currentStep.stepOrder}: ${currentStep.worldName} — ${currentStep.action}`;
        this.db.emitNexusEvent({
          workspaceId: run.workspaceId,
          fromWorldSlug: currentStep.worldSlug,
          toWorldSlug: nextStep.worldSlug,
          workflowCode: run.workflowCode,
          eventType: 'workflow.step_started',
          summary: committedEventSummary,
        });
      } else {
        const prevStep = run.steps[idx - 1];
        committedEventSummary = `WF-${run.workflowCode} Step ${currentStep.stepOrder}: ${prevStep.worldName} → ${currentStep.worldName} (${currentStep.action})`;
        if (trackedWorkItemId) {
          // The hand-off has to be reported as it happened.
          //
          // It used to be reported as committed even when the work item
          // was gone, so the run said it had handed the work over and no
          // hand-off had been made — and no event said so either.
          const handed = this.db.handoffWorkItem(trackedWorkItemId, currentStep.worldSlug, {
            workspaceId: run.workspaceId,
            workflowCode: run.workflowCode,
            note: currentStep.action,
          });

          if (!handed) {
            committedEventSummary = null;
            this.db.emitNexusEvent({
              workspaceId: run.workspaceId,
              fromWorldSlug: prevStep.worldSlug,
              toWorldSlug: currentStep.worldSlug,
              workflowCode: run.workflowCode,
              eventType: 'workflow.step_failed',
              summary: `WF-${run.workflowCode} Step ${currentStep.stepOrder}: the work item was not handed over.`,
            });
          }
        } else {
          this.db.emitNexusEvent({
            workspaceId: run.workspaceId,
            fromWorldSlug: prevStep.worldSlug,
            toWorldSlug: currentStep.worldSlug,
            workflowCode: run.workflowCode,
            eventType: 'workflow.step_handoff',
            summary: committedEventSummary,
          });
        }
      }

      // Also commit a real operational ledger transaction in the target Expansion World's SQLite table
      const safeToken = currentStep.worldSlug
        .replace(/[^a-z0-9]+/gi, '_')
        .replace(/^_+|_+$/g, '')
        .toLowerCase();
      const subModelName = `bellum.${safeToken}`;
      const subModelDef = this.db.kernel.getModel(subModelName);
      if (subModelDef) {
        const defaultStage = subModelDef.fields.stage?.options?.[1]?.value
          ?? subModelDef.fields.stage?.options?.[0]?.value
          ?? 'Active';
        const isCurrency = subModelDef.fields.metric?.type === 'currency';
        try {
          this.db.orm.create(
            subModelName,
            {
              ref_code: `WF${run.workflowCode}-S${currentStep.stepOrder}`,
              title: `[WF-${run.workflowCode}] ${currentStep.action}`,
              owner: 'Workflow Engine',
              metric: isCurrency ? '$24,000' : 100,
              stage: defaultStage,
              linked_world: run.steps[idx + 1]?.worldSlug ?? currentStep.worldSlug,
              notes: `Auto-committed by live Workflow ${run.workflowCode} run ${run.id}.`,
            },
            { workspaceId: run.workspaceId }
          );
        } catch {
          // ignore if model constraints differ
        }
      }
    }

    // Mark current step completed
    raw
      .prepare(`UPDATE workflow_run_steps SET status = 'completed', executed_at = ? WHERE id = ?`)
      .run(now, currentStep.id);

    const nextIdx = idx + 1;
    const isFinished = nextIdx >= run.steps.length;

    if (isFinished) {
      if (run.mode === 'live' && trackedWorkItemId) {
        this.db.updateWorkItem(trackedWorkItemId, { status: 'done' }, run.workspaceId);
      }
      raw
        .prepare(
          `UPDATE workflow_runs
           SET status = 'completed', current_step_index = ?, work_item_id = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(nextIdx, trackedWorkItemId, now, run.id);
    } else {
      const nextStep = run.steps[nextIdx];
      raw
        .prepare(`UPDATE workflow_run_steps SET status = 'active' WHERE id = ?`)
        .run(nextStep.id);
      raw
        .prepare(
          `UPDATE workflow_runs
           SET current_step_index = ?, work_item_id = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(nextIdx, trackedWorkItemId, now, run.id);
    }

    return {
      run: this.getRun(run.id)!,
      committedEventSummary,
    };
  }

  public resetRun(runId: string): WorkflowRunRecord {
    const run = this.getRun(runId);
    if (!run) {
      // The run is not there — and the caller is told so with a 404.
      throw new NotFoundError(`Workflow run "${runId}" not found.`);
    }
    const now = new Date().toISOString();
    const raw = this.db.getRawDb();

    raw
      .prepare(
        `UPDATE workflow_runs
         SET status = 'running', current_step_index = 0, work_item_id = NULL, updated_at = ?
         WHERE id = ?`
      )
      .run(now, runId);

    raw
      .prepare(`UPDATE workflow_run_steps SET status = 'pending', executed_at = NULL WHERE run_id = ?`)
      .run(runId);

    if (run.steps[0]) {
      raw
        .prepare(`UPDATE workflow_run_steps SET status = 'active' WHERE id = ?`)
        .run(run.steps[0].id);
    }

    return this.getRun(runId)!;
  }

  private hydrateRun(row: {
    id: string;
    workspace_id: string;
    workflow_code: string;
    workflow_name: string;
    mode: WorkflowRunMode;
    status: WorkflowRunStatus;
    current_step_index: number;
    work_item_id: string | null;
    created_at: string;
    updated_at: string;
  }): WorkflowRunRecord {
    const raw = this.db.getRawDb();
    const stepRows = raw
      .prepare(
        `SELECT id, run_id, step_order, world_slug, world_name, action, status, executed_at
         FROM workflow_run_steps
         WHERE run_id = ?
         ORDER BY step_order ASC`
      )
      .all(row.id) as Array<{
      id: string;
      run_id: string;
      step_order: number;
      world_slug: string;
      world_name: string;
      action: string;
      status: WorkflowStepStatus;
      executed_at: string | null;
    }>;

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      workflowCode: row.workflow_code,
      workflowName: row.workflow_name,
      mode: row.mode,
      status: row.status,
      currentStepIndex: row.current_step_index,
      workItemId: row.work_item_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      steps: stepRows.map((s) => ({
        id: s.id,
        runId: s.run_id,
        stepOrder: s.step_order,
        worldSlug: s.world_slug,
        worldName: s.world_name,
        action: s.action,
        status: s.status,
        executedAt: s.executed_at,
      })),
    };
  }
}
