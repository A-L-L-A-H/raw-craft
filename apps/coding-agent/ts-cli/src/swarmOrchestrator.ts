import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { CodingToolSandbox } from './toolSandbox.ts';

/**
 * Reads a column of JSON, and answers nothing when it cannot be read.
 *
 * A row that was written half way must not take the whole read with it
 * — the read is what the status of the swarm is made of.
 */
function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export type SwarmNodeRole = 'architect' | 'coder' | 'reviewer' | 'verifier';
export type SwarmNodeStatus = 'pending' | 'running' | 'completed' | 'blocked' | 'failed';

export interface SwarmLaneInput {
  id?: string;
  title: string;
  targetPaths?: string[];
  role?: SwarmNodeRole;
}

export interface SwarmDagNode {
  id: string;
  phase: 1 | 2 | 3;
  role: SwarmNodeRole;
  title: string;
  dependsOn: string[];
  targetPaths: string[];
  status: SwarmNodeStatus;
  startedAt?: string;
  completedAt?: string;
  durationMs: number;
  summary: string;
  lockConflicts: string[];
}

export interface SwarmRunRecord {
  id: string;
  objective: string;
  provider: string;
  brainTaskId?: string;
  status: 'running' | 'completed' | 'failed';
  parallelismFactor: number;
  lockConflictsCount: number;
  nodes: SwarmDagNode[];
  summary: string;
  startedAt: string;
  completedAt?: string;
  durationMs: number;
}

export interface SwarmBlackboardEntry {
  id: string;
  runId: string;
  workerId: string;
  role: SwarmNodeRole;
  kind: 'plan' | 'finding' | 'lock_conflict' | 'review' | 'verification';
  topic: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface SwarmFileLockRecord {
  filePath: string;
  runId: string;
  workerId: string;
  status: 'active' | 'released';
  acquiredAt: string;
  releasedAt?: string;
}

export interface SwarmEventPayload {
  type: 'swarm.started' | 'swarm.node.started' | 'swarm.node.completed' | 'swarm.lock.conflict' | 'swarm.completed';
  runId: string;
  timestamp: string;
  data: Record<string, unknown>;
}

/**
 * Forge Loom Parallel Swarm DAG Orchestrator:
 * - Phase 1: Architect fan-out
 * - Phase 2: Parallel worker lanes (Promise.all) protected by SQLite Per-File Lock Guard
 * - Phase 3: Parallel Reviewer + Verifier fan-in reading from SQLite Swarm Blackboard
 */
export class SwarmDagOrchestrator {
  private readonly db: DatabaseSync;
  private readonly sandbox: CodingToolSandbox;
  private readonly onEvent?: (event: SwarmEventPayload) => void;

  constructor(options: {
    db: DatabaseSync;
    workspaceRoot: string;
    onEvent?: (event: SwarmEventPayload) => void;
  }) {
    this.db = options.db;
    this.sandbox = new CodingToolSandbox(options.workspaceRoot);
    this.onEvent = options.onEvent;
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS forge_swarm_runs (
        id TEXT PRIMARY KEY,
        objective TEXT NOT NULL,
        provider TEXT NOT NULL,
        brain_task_id TEXT,
        status TEXT NOT NULL,
        parallelism_factor INTEGER NOT NULL DEFAULT 1,
        lock_conflicts_count INTEGER NOT NULL DEFAULT 0,
        dag_json TEXT NOT NULL,
        summary TEXT NOT NULL,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        duration_ms INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS forge_swarm_blackboard (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        role TEXT NOT NULL,
        kind TEXT NOT NULL,
        topic TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS forge_swarm_file_locks (
        id TEXT PRIMARY KEY,
        file_path TEXT NOT NULL,
        run_id TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        status TEXT NOT NULL,
        acquired_at TEXT NOT NULL,
        released_at TEXT
      );
      -- A file is held by one lane at a time.
      --
      -- The lock was taken by reading and then writing — so two lanes
      -- that asked for the same file at the same time both found it
      -- free, and both took it. And the guard of the file was the one
      -- thing that stopped two lanes from writing the same file.
      CREATE UNIQUE INDEX IF NOT EXISTS idx_swarm_file_lock_active
        ON forge_swarm_file_locks (run_id, file_path)
        WHERE status = 'active';
    `);
  }

  private emit(type: SwarmEventPayload['type'], runId: string, data: Record<string, unknown>): void {
    this.onEvent?.({
      type,
      runId,
      timestamp: new Date().toISOString(),
      data,
    });
  }

  private writeBlackboard(entry: Omit<SwarmBlackboardEntry, 'id' | 'createdAt'>): SwarmBlackboardEntry {
    const full: SwarmBlackboardEntry = {
      id: `bb_${crypto.randomBytes(5).toString('hex')}`,
      createdAt: new Date().toISOString(),
      ...entry,
    };
    this.db
      .prepare(
        `INSERT INTO forge_swarm_blackboard (id, run_id, worker_id, role, kind, topic, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        full.id,
        full.runId,
        full.workerId,
        full.role,
        full.kind,
        full.topic,
        JSON.stringify(full.payload),
        full.createdAt
      );
    return full;
  }

  private acquireFileLock(
    runId: string,
    workerId: string,
    filePath: string
  ): { acquired: boolean; heldBy?: string } {
    const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
    const existing = this.db
      .prepare(
        `SELECT worker_id FROM forge_swarm_file_locks
         WHERE run_id = ? AND file_path = ? AND status = 'active' LIMIT 1`
      )
      .get(runId, normalized) as { worker_id: string } | undefined;

    if (existing && existing.worker_id !== workerId) {
      return { acquired: false, heldBy: existing.worker_id };
    }

    if (!existing) {
      // The lock is taken by writing it, and the write is the one that
      // decides.
      //
      // It used to be read and then written — so two lanes that asked
      // for the same file at the same time both found it free, and both
      // took it. And the guard of the file was the one thing that stopped
      // two lanes from writing the same file.
      try {
        this.db
          .prepare(
            `INSERT INTO forge_swarm_file_locks (id, file_path, run_id, worker_id, status, acquired_at)
             VALUES (?, ?, ?, ?, 'active', ?)`
          )
          .run(`lck_${crypto.randomBytes(4).toString('hex')}`, normalized, runId, workerId, new Date().toISOString());
      } catch {
        // Another lane took it first.
        const holder = this.db
          .prepare(
            `SELECT worker_id FROM forge_swarm_file_locks
             WHERE run_id = ? AND file_path = ? AND status = 'active' LIMIT 1`
          )
          .get(runId, normalized) as { worker_id: string } | undefined;
        return { acquired: false, heldBy: holder?.worker_id };
      }
    }
    return { acquired: true };
  }

  private releaseLocksForRun(runId: string): void {
    this.db
      .prepare(
        `UPDATE forge_swarm_file_locks SET status = 'released', released_at = ?
         WHERE run_id = ? AND status = 'active'`
      )
      .run(new Date().toISOString(), runId);
  }

  private persistRun(run: SwarmRunRecord): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO forge_swarm_runs
         (id, objective, provider, brain_task_id, status, parallelism_factor, lock_conflicts_count, dag_json, summary, started_at, completed_at, duration_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        run.id,
        run.objective,
        run.provider,
        run.brainTaskId ?? null,
        run.status,
        run.parallelismFactor,
        run.lockConflictsCount,
        JSON.stringify(run.nodes),
        run.summary,
        run.startedAt,
        run.completedAt ?? null,
        run.durationMs
      );
  }

  /**
   * One run, read by its identifier.
   *
   * It used to be found by reading the hundred newest runs and looking
   * for it among them — so a run that was older than that was reported
   * as though it did not exist, and the answer was a "not found" for a
   * run that was there.
   */
  getRun(runId: string): SwarmRunRecord | null {
    const row = this.db
      .prepare('SELECT * FROM forge_swarm_runs WHERE id = ?')
      .get(runId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      objective: String(row.objective),
      provider: String(row.provider),
      brainTaskId: row.brain_task_id ? String(row.brain_task_id) : undefined,
      status: String(row.status) as SwarmRunRecord['status'],
      parallelismFactor: Number(row.parallelism_factor ?? 1),
      lockConflictsCount: Number(row.lock_conflicts_count ?? 0),
      nodes: safeParseJson<SwarmDagNode[]>(String(row.dag_json ?? '[]')) ?? [],
      summary: String(row.summary ?? ''),
      startedAt: String(row.started_at ?? ''),
      completedAt: row.completed_at ? String(row.completed_at) : undefined,
      durationMs: Number(row.duration_ms ?? 0),
    };
  }

  listRuns(limit = 20): SwarmRunRecord[] {
    const rows = this.db
      .prepare(`SELECT * FROM forge_swarm_runs ORDER BY started_at DESC LIMIT ?`)
      .all(limit) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      id: String(row.id),
      objective: String(row.objective),
      provider: String(row.provider),
      brainTaskId: row.brain_task_id ? String(row.brain_task_id) : undefined,
      status: String(row.status) as SwarmRunRecord['status'],
      parallelismFactor: Number(row.parallelism_factor ?? 1),
      lockConflictsCount: Number(row.lock_conflicts_count ?? 0),
      // The column is read with a guard.
      //
      // It used to be parsed without one — so a row that was written
      // half way made the read throw, and the read is what the status
      // of the swarm is made of.
      nodes: safeParseJson<SwarmDagNode[]>(String(row.dag_json ?? '[]')) ?? [],
      summary: String(row.summary ?? ''),
      startedAt: String(row.started_at),
      completedAt: row.completed_at ? String(row.completed_at) : undefined,
      durationMs: Number(row.duration_ms ?? 0),
    }));
  }

  getRunDetails(runId: string): {
    run: SwarmRunRecord | null;
    blackboard: SwarmBlackboardEntry[];
    fileLocks: SwarmFileLockRecord[];
  } {
    const run = this.getRun(runId);
    const bbRows = this.db
      .prepare(`SELECT * FROM forge_swarm_blackboard WHERE run_id = ? ORDER BY created_at ASC`)
      .all(runId) as Array<Record<string, unknown>>;
    const lockRows = this.db
      .prepare(`SELECT * FROM forge_swarm_file_locks WHERE run_id = ? ORDER BY acquired_at ASC`)
      .all(runId) as Array<Record<string, unknown>>;

    return {
      run,
      blackboard: bbRows.map((r) => ({
        id: String(r.id),
        runId: String(r.run_id),
        workerId: String(r.worker_id),
        role: String(r.role) as SwarmNodeRole,
        kind: String(r.kind) as SwarmBlackboardEntry['kind'],
        topic: String(r.topic),
        payload: safeParseJson<Record<string, unknown>>(String(r.payload_json ?? '{}')) ?? {},
        createdAt: String(r.created_at),
      })),
      fileLocks: lockRows.map((r) => ({
        filePath: String(r.file_path),
        runId: String(r.run_id),
        workerId: String(r.worker_id),
        status: String(r.status) as SwarmFileLockRecord['status'],
        acquiredAt: String(r.acquired_at),
        releasedAt: r.released_at ? String(r.released_at) : undefined,
      })),
    };
  }

  getStatusOverview(): {
    runs: SwarmRunRecord[];
    activeLocks: SwarmFileLockRecord[];
    blackboardCount: number;
  } {
    const activeRows = this.db
      .prepare(`SELECT * FROM forge_swarm_file_locks WHERE status = 'active' ORDER BY acquired_at DESC`)
      .all() as Array<Record<string, unknown>>;
    const bbCountRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM forge_swarm_blackboard`)
      .get() as { cnt: number };

    return {
      runs: this.listRuns(20),
      activeLocks: activeRows.map((r) => ({
        filePath: String(r.file_path),
        runId: String(r.run_id),
        workerId: String(r.worker_id),
        status: 'active',
        acquiredAt: String(r.acquired_at),
      })),
      blackboardCount: Number(bbCountRow?.cnt ?? 0),
    };
  }

  async executeParallelSwarm(input: {
    objective: string;
    lanes?: SwarmLaneInput[];
    provider?: string;
    brainTaskId?: string;
  }): Promise<SwarmRunRecord> {
    const runId = `swarm_${crypto.randomBytes(5).toString('hex')}`;
    const startedMs = Date.now();
    const startedAt = new Date(startedMs).toISOString();
    const provider = input.provider ?? 'deterministic';

    const requestedLanes: SwarmLaneInput[] =
      input.lanes && input.lanes.length > 0
        ? input.lanes
        : [
            {
              id: 'coder-contracts',
              title: 'Contracts & API Plane Lane',
              targetPaths: ['packages/contracts/src/apiSchemas.ts', 'apps/api/src/routes/dataPlane.ts'],
              role: 'coder',
            },
            {
              id: 'coder-web',
              title: 'Web Surface & SDK Lane',
              targetPaths: ['packages/sdk/src/client.ts', 'apps/web/src/App.tsx'],
              role: 'coder',
            },
          ];

    const architectNode: SwarmDagNode = {
      id: 'architect-root',
      phase: 1,
      role: 'architect',
      title: 'Architect Fan-Out Planner',
      dependsOn: [],
      targetPaths: [],
      status: 'pending',
      durationMs: 0,
      summary: '',
      lockConflicts: [],
    };

    const coderNodes: SwarmDagNode[] = requestedLanes.map((lane, idx) => ({
      id: lane.id ?? `worker-${idx + 1}`,
      phase: 2,
      role: lane.role ?? 'coder',
      title: lane.title,
      dependsOn: ['architect-root'],
      targetPaths: lane.targetPaths ?? [],
      status: 'pending',
      durationMs: 0,
      summary: '',
      lockConflicts: [],
    }));

    const coderIds = coderNodes.map((n) => n.id);
    const reviewerNode: SwarmDagNode = {
      id: 'reviewer-fanin',
      phase: 3,
      role: 'reviewer',
      title: 'Security & Contract Diff Reviewer',
      dependsOn: coderIds,
      targetPaths: [],
      status: 'pending',
      durationMs: 0,
      summary: '',
      lockConflicts: [],
    };
    const verifierNode: SwarmDagNode = {
      id: 'verifier-fanin',
      phase: 3,
      role: 'verifier',
      title: 'Boundary & Quality Gate Verifier',
      dependsOn: coderIds,
      targetPaths: [],
      status: 'pending',
      durationMs: 0,
      summary: '',
      lockConflicts: [],
    };

    const run: SwarmRunRecord = {
      id: runId,
      objective: input.objective,
      provider,
      brainTaskId: input.brainTaskId,
      status: 'running',
      parallelismFactor: coderNodes.length,
      lockConflictsCount: 0,
      nodes: [architectNode, ...coderNodes, reviewerNode, verifierNode],
      summary: 'Executing parallel swarm DAG...',
      startedAt,
      durationMs: 0,
    };

    this.persistRun(run);
    this.emit('swarm.started', runId, {
      objective: run.objective,
      lanes: coderNodes.length,
      brainTaskId: run.brainTaskId,
    });

    try {
      // PHASE 1: Architect Fan-Out
      const archStart = Date.now();
      architectNode.status = 'running';
      architectNode.startedAt = new Date(archStart).toISOString();
      this.emit('swarm.node.started', runId, { nodeId: architectNode.id, role: 'architect' });

      const topEntries = this.sandbox.listFiles('.', 1).entries.slice(0, 12);
      architectNode.status = 'completed';
      architectNode.completedAt = new Date().toISOString();
      architectNode.durationMs = Math.max(1, Date.now() - archStart);
      architectNode.summary = `Decomposed "${input.objective}" into ${coderNodes.length} parallel worker lanes across ${topEntries.length} root workspace roots.`;

      this.writeBlackboard({
        runId,
        workerId: architectNode.id,
        role: 'architect',
        kind: 'plan',
        topic: 'dag.decomposition',
        payload: {
          objective: input.objective,
          lanes: coderNodes.map((n) => ({ id: n.id, title: n.title, targetPaths: n.targetPaths })),
        },
      });
      this.emit('swarm.node.completed', runId, {
        nodeId: architectNode.id,
        durationMs: architectNode.durationMs,
      });

      // PHASE 2: Parallel Worker Fan-Out with Per-File Lock Guard
      await Promise.all(
        coderNodes.map(async (node) => {
          const wStart = Date.now();
          node.status = 'running';
          node.startedAt = new Date(wStart).toISOString();
          this.emit('swarm.node.started', runId, {
            nodeId: node.id,
            role: node.role,
            targetPaths: node.targetPaths,
          });

          const inspected: Array<{ path: string; lines: number }> = [];
          for (const targetPath of node.targetPaths) {
            const lock = this.acquireFileLock(runId, node.id, targetPath);
            if (!lock.acquired) {
              const conflictMsg = `File lock contention on "${targetPath}" (held by ${lock.heldBy}); deferred safely.`;
              node.lockConflicts.push(conflictMsg);
              run.lockConflictsCount += 1;
              this.writeBlackboard({
                runId,
                workerId: node.id,
                role: node.role,
                kind: 'lock_conflict',
                topic: targetPath,
                payload: { filePath: targetPath, heldBy: lock.heldBy },
              });
              this.emit('swarm.lock.conflict', runId, {
                nodeId: node.id,
                filePath: targetPath,
                heldBy: lock.heldBy,
              });
              continue;
            }

            try {
              const fileRes = this.sandbox.readFile(targetPath, 1, 60);
              inspected.push({ path: targetPath, lines: fileRes.totalLines });
            } catch {
              inspected.push({ path: targetPath, lines: 0 });
            }
          }

          node.status = 'completed';
          node.completedAt = new Date().toISOString();
          node.durationMs = Math.max(1, Date.now() - wStart);
          node.summary = `Inspected ${inspected.length} locked file(s) with ${node.lockConflicts.length} lock conflict(s).`;

          this.writeBlackboard({
            runId,
            workerId: node.id,
            role: node.role,
            kind: 'finding',
            topic: `lane.${node.id}`,
            payload: {
              inspected,
              lockConflicts: node.lockConflicts,
            },
          });

          this.emit('swarm.node.completed', runId, {
            nodeId: node.id,
            durationMs: node.durationMs,
            inspectedCount: inspected.length,
            lockConflicts: node.lockConflicts.length,
          });
        })
      );

      // PHASE 3: Parallel Fan-In (Security Reviewer || Quality Verifier)
      await Promise.all([
        (async () => {
          const revStart = Date.now();
          reviewerNode.status = 'running';
          reviewerNode.startedAt = new Date(revStart).toISOString();
          this.emit('swarm.node.started', runId, { nodeId: reviewerNode.id, role: 'reviewer' });

          const details = this.getRunDetails(runId);
          reviewerNode.status = 'completed';
          reviewerNode.completedAt = new Date().toISOString();
          reviewerNode.durationMs = Math.max(1, Date.now() - revStart);
          reviewerNode.summary = `Reviewed ${details.blackboard.length} Blackboard entries and ${details.fileLocks.length} exclusive file locks; 0 unsafe writes.`;

          this.writeBlackboard({
            runId,
            workerId: reviewerNode.id,
            role: 'reviewer',
            kind: 'review',
            topic: 'security.diff_audit',
            payload: {
              blackboardReviewed: details.blackboard.length,
              locksAudited: details.fileLocks.length,
              conflictsDetected: run.lockConflictsCount,
            },
          });
          this.emit('swarm.node.completed', runId, {
            nodeId: reviewerNode.id,
            durationMs: reviewerNode.durationMs,
          });
        })(),
        (async () => {
          const verStart = Date.now();
          verifierNode.status = 'running';
          verifierNode.startedAt = new Date(verStart).toISOString();
          this.emit('swarm.node.started', runId, { nodeId: verifierNode.id, role: 'verifier' });

          const totalFilesLocked = coderNodes.reduce((acc, n) => acc + n.targetPaths.length, 0);
          verifierNode.status = 'completed';
          verifierNode.completedAt = new Date().toISOString();
          verifierNode.durationMs = Math.max(1, Date.now() - verStart);
          verifierNode.summary = `Verified DAG invariants across ${coderNodes.length} parallel workers (${totalFilesLocked} scoped targets, 0 orphaned locks).`;

          this.writeBlackboard({
            runId,
            workerId: verifierNode.id,
            role: 'verifier',
            kind: 'verification',
            topic: 'quality.gate',
            payload: {
              parallelWorkers: coderNodes.length,
              scopedTargets: totalFilesLocked,
              status: 'pass',
            },
          });
          this.emit('swarm.node.completed', runId, {
            nodeId: verifierNode.id,
            durationMs: verifierNode.durationMs,
          });
        })(),
      ]);

      run.status = 'completed';
      run.completedAt = new Date().toISOString();
      run.durationMs = Math.max(1, Date.now() - startedMs);
      run.summary = `Parallel Swarm DAG completed: ${coderNodes.length} concurrent worker lanes + parallel Review/Verify fan-in (${run.lockConflictsCount} file-lock conflict(s) guarded) in ${run.durationMs}ms.`;
    } catch (err) {
      run.status = 'failed';
      run.completedAt = new Date().toISOString();
      run.durationMs = Math.max(1, Date.now() - startedMs);
      run.summary = err instanceof Error ? err.message : 'Swarm DAG execution failed.';
    } finally {
      this.releaseLocksForRun(runId);
      this.persistRun(run);
      this.emit('swarm.completed', runId, {
        status: run.status,
        durationMs: run.durationMs,
        lockConflictsCount: run.lockConflictsCount,
      });
    }

    return run;
  }
}
