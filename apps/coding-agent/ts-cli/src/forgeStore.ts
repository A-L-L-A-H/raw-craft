import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { buildBrainIndex } from '../../../../packages/brain-engine/src/index.ts';
import type { SkillCategory } from '../../../../packages/contracts/src/skillCategories.ts';
import {
  buildPortableCartridgeFromStore,
  sealCartridgePack,
  STARTER_CARTRIDGE_CATALOG,
  verifyCartridgePack,
  type PortableCartridgePack,
  type StarterCartridgeCatalogEntry,
} from './cartridgeMarketplace.ts';
import {
  DEFAULT_POLICY_GUARD_CONFIG,
  type PolicyEvaluationResult,
  type PolicyGuardConfig,
} from './policyGuard.ts';
import { isAllowlistedCheckName, type CheckExecutionResult, type StagedPatch } from './toolSandbox.ts';

export interface DurablePatchRecord extends Omit<StagedPatch, 'status'> {
  status: 'pending_approval' | 'applied' | 'rejected' | 'rolled_back' | 'rolled_back_auto';
  batchId?: string | null;
  beforeContent: string;
  afterContent: string;
  beforeHash: string;
  /**
   * Whether the file was there before the patch was applied.
   *
   * An empty file and a file that was never there look the same in the
   * snapshot, so the rollback used to remove a file the person already had.
   */
  fileExistedBefore?: boolean;
  policyEval: PolicyEvaluationResult | null;
  verifyResults: CheckExecutionResult[];
  rollbackReason: string | null;
}

export interface DurablePatchBatchRecord {
  id: string;
  title: string;
  sessionId: string;
  subAgent: string;
  patchIds: string[];
  filePaths: string[];
  status: 'pending_approval' | 'applied' | 'rejected' | 'rolled_back' | 'rolled_back_auto';
  verifyResults: CheckExecutionResult[];
  rollbackReason: string | null;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface DurableSessionRecord {
  id: string;
  traceId: string;
  taskId: string | null;
  provider: 'gemini' | 'openai-compatible' | 'deterministic';
  model: string;
  prompt: string;
  pinnedFiles: string[];
  mountedSkills: string[];
  mode: 'autonomous_llm' | 'verifier_pipeline' | 'subagent_inspect';
  status: 'running' | 'completed' | 'needs_approval' | 'failed';
  summary: string;
  error: string | null;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  tokenEstimate: number;
  toolCalls: Array<{
    id: string;
    subAgent: string;
    toolName: string;
    args: Record<string, unknown>;
    ok: boolean;
    durationMs: number;
    summary: string;
    timestamp: string;
  }>;
  subAgentRuns: Array<{
    id: string;
    role: string;
    objective: string;
    status: 'completed' | 'failed';
    durationMs: number;
    summary: string;
    toolCallsCount: number;
    stagedPatchIds: string[];
    checkResults: CheckExecutionResult[];
  }>;
  stagedPatchIds: string[];
}

export type PipelineStageStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'awaiting_hitl'
  | 'skipped'
  | 'failed';

export type PipelineRunStatus = 'running' | 'awaiting_hitl' | 'completed' | 'failed' | 'aborted';

export interface PipelineStageArtifact {
  role: 'architect' | 'coder' | 'reviewer' | 'verifier';
  title: string;
  status: PipelineStageStatus;
  sessionId: string | null;
  batonSummary: string;
  stagedPatchIds: string[];
  checkResults: CheckExecutionResult[];
  durationMs: number;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface DurablePipelineRecord {
  id: string;
  goal: string;
  taskId: string | null;
  provider: 'gemini' | 'openai-compatible' | 'deterministic';
  mode: 'autonomous_llm' | 'deterministic_chain';
  status: PipelineRunStatus;
  currentStageIndex: number;
  stages: PipelineStageArtifact[];
  pendingPatchIds: string[];
  pinnedFiles: string[];
  error: string | null;
  createdAt: string;
  updatedAt: string;
  totalDurationMs: number;
}

export interface McpServerRecord {
  id: string;
  uri: string;
  name: string;
  category: 'filesystem' | 'brain' | 'verification' | 'database' | 'governance';
  description: string;
  enabled: boolean;
  builtIn: boolean;
  tools: Array<{
    name: string;
    description: string;
    readOnly: boolean;
    sampleArgs: Record<string, unknown>;
  }>;
  assignedSubAgents: string[];
}

export interface AgentSkillRecord {
  id: string;
  slug: string;
  name: string;
  category: SkillCategory;
  version: string;
  description: string;
  instructionPrompt: string;
  requiredMcpUris: string[];
  mountedSubAgents: string[];
  safetyTier: 'read-only' | 'staged-diff' | 'governance';
  enabled: boolean;
  builtIn: boolean;
  updatedAt: string;
}

export type EvalRunMode = 'deterministic' | 'live_hybrid';
export type EvalProviderId = 'deterministic' | 'gemini' | 'openai-compatible';

export interface EvalCaseResult {
  caseId: string;
  caseName: string;
  category: 'patch-accuracy' | 'policy-guard' | 'auto-verify' | 'atomic-batch' | 'brain-mcp';
  passed: boolean;
  patchAccuracyPct: number;
  autoVerifyChecked: boolean;
  autoVerifyPassed: boolean;
  policyCompliant: boolean;
  latencyMs: number;
  tokenCount: number;
  evidence: string;
}

export interface DurableEvalRunRecord {
  id: string;
  label: string;
  mode: EvalRunMode;
  provider: EvalProviderId;
  model: string;
  status: 'passed' | 'partial' | 'failed';
  totalCases: number;
  passedCases: number;
  overallScorePct: number;
  patchAccuracyPct: number;
  autoVerifyPassRatePct: number;
  avgLatencyMs: number;
  totalDurationMs: number;
  totalTokens: number;
  results: EvalCaseResult[];
  createdAt: string;
}

export interface EvalReplayStep {
  stepIndex: number;
  toolCallId: string;
  subAgent: string;
  toolName: string;
  originalOk: boolean;
  replayOk: boolean;
  originalDurationMs: number;
  replayDurationMs: number;
  driftStatus: 'identical' | 'latency_shift' | 'output_drift' | 'non_deterministic_skipped';
  notes: string;
}

export interface DurableEvalReplayRecord {
  id: string;
  sourceSessionId: string;
  sourceProvider: 'gemini' | 'openai-compatible' | 'deterministic';
  sourceModel: string;
  replayedStepsCount: number;
  driftCount: number;
  reproducibilityScorePct: number;
  durationMs: number;
  steps: EvalReplayStep[];
  createdAt: string;
}

export interface OfflineWorkspaceSnapshot {
  formatVersion: 'craft-forge-snapshot-v1';
  exportedAt: string;
  checksumSha256: string;
  payload: {
    policy: PolicyGuardConfig;
    mcpServers: McpServerRecord[];
    skills: AgentSkillRecord[];
    sessions: DurableSessionRecord[];
    patches: DurablePatchRecord[];
    evalRuns?: DurableEvalRunRecord[];
    evalReplays?: DurableEvalReplayRecord[];
    brainChecksum: string;
    brainTasksCount: number;
  };
}

const BUILTIN_MCP_SERVERS: McpServerRecord[] = [
  {
    id: 'mcp-workspace-fs',
    uri: 'mcp://craft-workspace-fs',
    name: 'CRAFT Workspace FS',
    category: 'filesystem',
    description: 'Path-confined workspace file tree, line-numbered code reader, regex/text search, and HITL diff staging.',
    enabled: true,
    builtIn: true,
    assignedSubAgents: ['architect', 'coder', 'reviewer'],
    tools: [
      {
        name: 'fs.list_files',
        description: 'List safe workspace files under a relative directory.',
        readOnly: true,
        sampleArgs: { directory: 'apps/coding-agent/ts-cli/src' },
      },
      {
        name: 'fs.read_file',
        description: 'Read a bounded line slice of any workspace source file.',
        readOnly: true,
        sampleArgs: { filePath: 'package.json', startLine: 1, endLine: 40 },
      },
      {
        name: 'fs.grep_search',
        description: 'Search across workspace source files for a symbol or string.',
        readOnly: true,
        sampleArgs: { query: 'PolicyGuardConfig', directory: 'apps/coding-agent' },
      },
    ],
  },
  {
    id: 'mcp-brain-dag',
    uri: 'mcp://craft-brain-dag',
    name: 'CRAFT Brain DAG',
    category: 'brain',
    description: 'Indexed Internal Brain tasks, dependency cycle detector, ready queue solver, and ADR context packs.',
    enabled: true,
    builtIn: true,
    assignedSubAgents: ['architect', 'coder', 'reviewer', 'verifier'],
    tools: [
      {
        name: 'brain.list_tasks',
        description: 'Return all compiled Internal Brain tasks and checksum.',
        readOnly: true,
        sampleArgs: {},
      },
      {
        name: 'brain.ready_queue',
        description: 'Return unblocked tasks ready for execution plus cycle audit.',
        readOnly: true,
        sampleArgs: {},
      },
      {
        name: 'brain.search',
        description: 'Filter Brain tasks by text, status, domain, or worldSlug.',
        readOnly: true,
        sampleArgs: { text: 'Coding Agent' },
      },
    ],
  },
  {
    id: 'mcp-polyglot-verify',
    uri: 'mcp://craft-polyglot-verify',
    name: 'CRAFT Polyglot Verify',
    category: 'verification',
    description: 'Allowlisted static-exec verification runner (Monorepo Boundaries, Brain DAG Checksum, TypeScript Lint, Contracts).',
    enabled: true,
    builtIn: true,
    assignedSubAgents: ['reviewer', 'verifier'],
    tools: [
      {
        name: 'verify.list_gates',
        description: 'List all security-allowlisted verification commands.',
        readOnly: true,
        sampleArgs: {},
      },
      {
        name: 'verify.run_check',
        description: 'Run an allowlisted verification gate without shell interpolation.',
        readOnly: true,
        sampleArgs: { check: 'boundaries' },
      },
    ],
  },
  {
    id: 'mcp-sqlite-inspector',
    uri: 'mcp://craft-sqlite-inspector',
    name: 'CRAFT SQLite Inspector',
    category: 'database',
    description: 'Read-only SQLite table introspection and live row counts across the local-first CRAFT database.',
    enabled: true,
    builtIn: true,
    assignedSubAgents: ['architect', 'reviewer'],
    tools: [
      {
        name: 'sqlite.list_tables',
        description: 'List all local SQLite tables and live row counts.',
        readOnly: true,
        sampleArgs: {},
      },
    ],
  },
  {
    id: 'mcp-policy-audit',
    uri: 'mcp://craft-policy-audit',
    name: 'CRAFT Policy & Audit',
    category: 'governance',
    description: 'Rules-as-Code Policy Guard evaluation for paths/diffs and SHA-256 tamper-evident audit ledger inspection.',
    enabled: true,
    builtIn: true,
    assignedSubAgents: ['architect', 'reviewer', 'verifier'],
    tools: [
      {
        name: 'policy.get_rules',
        description: 'Inspect active Policy Guard protected globs, diff ceilings, and auto-rollback settings.',
        readOnly: true,
        sampleArgs: {},
      },
      {
        name: 'policy.evaluate_path',
        description: 'Dry-run Policy Guard evaluation on a target relative file path.',
        readOnly: true,
        sampleArgs: { filePath: 'contracts/universe-99.json', actorRole: 'Engineer' },
      },
    ],
  },
];

const BUILTIN_SKILLS: AgentSkillRecord[] = [
  {
    id: 'skill-boundary-surgeon',
    slug: 'polyglot-boundary-surgeon',
    name: 'Polyglot Boundary Surgeon',
    category: 'architecture',
    version: '1.0.0',
    description: 'Enforces strict monorepo layer boundaries between TS packages, Gateway, Rust crates, and Web OS.',
    instructionPrompt:
      'Never import server or apps code inside packages/* or browser UI modules. Always route cross-layer data through HTTP contracts or shared @craft/contracts types.',
    requiredMcpUris: ['mcp://craft-workspace-fs', 'mcp://craft-polyglot-verify'],
    mountedSubAgents: ['architect', 'coder', 'reviewer'],
    safetyTier: 'staged-diff',
    enabled: true,
    builtIn: true,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'skill-rbac-auditor',
    slug: 'rbac-security-auditor',
    name: 'RBAC & SSRF Security Auditor',
    category: 'security',
    version: '1.0.0',
    description: 'Audits diffs for path traversal, SSRF, shell injection, unauthenticated mutations, and secret exposure.',
    instructionPrompt:
      'Audit every file read/write for workspace confinement, verify execFile uses static allowlists without shell:true, and confirm privileged mutations enforce RBAC.',
    requiredMcpUris: ['mcp://craft-workspace-fs', 'mcp://craft-policy-audit'],
    mountedSubAgents: ['reviewer'],
    safetyTier: 'governance',
    enabled: true,
    builtIn: true,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'skill-brain-dag-planner',
    slug: 'brain-dag-planner',
    name: 'Brain DAG Execution Planner',
    category: 'planning',
    version: '1.0.0',
    description: 'Decomposes features into cycle-free Internal Brain tasks linked to canonical CRAFT Worlds.',
    instructionPrompt:
      'Always read the Internal Brain DAG and Ready Queue before proposing edits. Reference exact TASK-IDs and ensure zero dependency cycles.',
    requiredMcpUris: ['mcp://craft-brain-dag'],
    mountedSubAgents: ['architect'],
    safetyTier: 'read-only',
    enabled: true,
    builtIn: true,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'skill-contract-keeper',
    slug: 'contract-parity-keeper',
    name: 'Contract Parity Keeper',
    category: 'architecture',
    version: '1.0.0',
    description: 'Guards SSOT JSON contract parity across TypeScript, Rust crates, and 99 Bellum Worlds.',
    instructionPrompt:
      'Verify that any schema or route evolution preserves 99-World SSOT parity and passes contracts_test.',
    requiredMcpUris: ['mcp://craft-workspace-fs', 'mcp://craft-polyglot-verify'],
    mountedSubAgents: ['architect', 'verifier'],
    safetyTier: 'read-only',
    enabled: true,
    builtIn: true,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'skill-tdd-patcher',
    slug: 'test-driven-patcher',
    name: 'Test-Driven Surgical Patcher',
    category: 'verification',
    version: '1.0.0',
    description: 'Keeps proposed diffs minimal, surgical, and paired with unit test verification and rollback safety.',
    instructionPrompt:
      'Keep patches small and readable (under Policy Guard diff ceiling). Read target files verbatim before staging edits, and verify with boundaries + lint.',
    requiredMcpUris: ['mcp://craft-workspace-fs', 'mcp://craft-polyglot-verify'],
    mountedSubAgents: ['coder', 'verifier'],
    safetyTier: 'staged-diff',
    enabled: true,
    builtIn: true,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'skill-editorial-zine',
    slug: 'editorial-zine-ui-crafter',
    name: 'Editorial Blueprint UI Crafter',
    category: 'ui-craft',
    version: '1.0.0',
    description: 'Enforces CRAFT Editorial Zine × Industrial Blueprint discipline: zero pills, hairline grids, tabular numerals.',
    instructionPrompt:
      'Never use static pill boxes or card-in-card nesting. Use Bricolage Grotesque + Public Sans + JetBrains Mono with tabular-nums and Light/Dark CSS variable parity.',
    requiredMcpUris: ['mcp://craft-workspace-fs'],
    mountedSubAgents: ['coder', 'reviewer'],
    safetyTier: 'staged-diff',
    enabled: true,
    builtIn: true,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
];

/**
 * Reads a column of JSON, and answers nothing when it cannot be read.
 *
 * Every read used to parse the column without a guard — so one row that
 * was written half way, or that was written by another version, made
 * the read throw. And the read is what the status of the agent is made
 * of — so one corrupt row took the whole status of the agent with it,
 * and not only the row that was corrupt.
 */
function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function computeSnapshotChecksum(payload: OfflineWorkspaceSnapshot['payload']): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

/**
 * Durable Local-First SQLite Store backing CRAFT Forge Loom:
 * persists Coding Agent sessions, staged/applied/rolled-back patches + pre-apply file snapshots,
 * Policy Guard rules, Built-in Starter MCP Servers, Local Skill Marketplace, and SHA-256 Snapshots.
 */
export class ForgeDurableStore {
  public readonly db: DatabaseSync;

  constructor(db?: DatabaseSync) {
    this.db = db ?? new DatabaseSync(':memory:');
    this.ensureSchema();
    this.seedDefaults();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS forge_sessions (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        started_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS forge_patches (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        status TEXT NOT NULL,
        file_path TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS forge_policy (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS forge_mcp_servers (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS forge_skills (
        id TEXT PRIMARY KEY,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS forge_pipelines (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS forge_patch_batches (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS forge_eval_runs (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        provider TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS forge_eval_replays (
        id TEXT PRIMARY KEY,
        source_session_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  private seedDefaults(): void {
    const policyRow = this.db.prepare("SELECT id FROM forge_policy WHERE id = 'default'").get();
    if (!policyRow) {
      this.savePolicy(DEFAULT_POLICY_GUARD_CONFIG);
    }

    const mcpCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM forge_mcp_servers').get() as { cnt: number }).cnt;
    if (mcpCount === 0) {
      for (const srv of BUILTIN_MCP_SERVERS) {
        this.saveMcpServer(srv);
      }
    }

    const skillCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM forge_skills').get() as { cnt: number }).cnt;
    if (skillCount === 0) {
      for (const sk of BUILTIN_SKILLS) {
        this.saveSkill(sk);
      }
    }
  }

  /* === SESSIONS === */
  public saveSession(session: DurableSessionRecord): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO forge_sessions (id, payload_json, started_at) VALUES (?, ?, ?)'
      )
      .run(session.id, JSON.stringify(session), session.startedAt);
  }

  public listSessions(limit = 30): DurableSessionRecord[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM forge_sessions ORDER BY started_at DESC LIMIT ?')
      .all(limit) as Array<{ payload_json: string }>;
    return rows
      .map((r) => safeParseJson<DurableSessionRecord>(r.payload_json))
      .filter((row): row is DurableSessionRecord => row !== null);
  }

  public getSession(id: string): DurableSessionRecord | null {
    const row = this.db
      .prepare('SELECT payload_json FROM forge_sessions WHERE id = ?')
      .get(id) as { payload_json: string } | undefined;
    return row ? safeParseJson<DurableSessionRecord>(row.payload_json) : null;
  }

  /* === 4-STAGE PIPELINES === */
  public savePipeline(pipeline: DurablePipelineRecord): DurablePipelineRecord {
    const stamped: DurablePipelineRecord = {
      ...pipeline,
      updatedAt: new Date().toISOString(),
    };
    this.db
      .prepare(
        `INSERT OR REPLACE INTO forge_pipelines (id, status, payload_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(stamped.id, stamped.status, JSON.stringify(stamped), stamped.createdAt, stamped.updatedAt);
    return stamped;
  }

  public listPipelines(limit = 20): DurablePipelineRecord[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM forge_pipelines ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ payload_json: string }>;
    return rows
      .map((r) => safeParseJson<DurablePipelineRecord>(r.payload_json))
      .filter((row): row is DurablePipelineRecord => row !== null);
  }

  public getPipeline(id: string): DurablePipelineRecord | null {
    const row = this.db
      .prepare('SELECT payload_json FROM forge_pipelines WHERE id = ?')
      .get(id) as { payload_json: string } | undefined;
    return row ? safeParseJson<DurablePipelineRecord>(row.payload_json) : null;
  }

  /* === PATCHES & SNAPSHOTS === */
  public savePatch(patch: DurablePatchRecord): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO forge_patches (id, session_id, status, file_path, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        patch.id,
        patch.sessionId,
        patch.status,
        patch.filePath,
        JSON.stringify(patch),
        patch.createdAt
      );
  }

  public listPatches(limit = 60): DurablePatchRecord[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM forge_patches ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ payload_json: string }>;
    return rows
      .map((r) => safeParseJson<DurablePatchRecord>(r.payload_json))
      .filter((row): row is DurablePatchRecord => row !== null);
  }

  public getPatch(id: string): DurablePatchRecord | null {
    const row = this.db
      .prepare('SELECT payload_json FROM forge_patches WHERE id = ?')
      .get(id) as { payload_json: string } | undefined;
    return row ? safeParseJson<DurablePatchRecord>(row.payload_json) : null;
  }

  /* === ATOMIC MULTI-FILE PATCH BATCHES === */
  public savePatchBatch(batch: DurablePatchBatchRecord): DurablePatchBatchRecord {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO forge_patch_batches (id, status, payload_json, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(batch.id, batch.status, JSON.stringify(batch), batch.createdAt);
    return batch;
  }

  public listPatchBatches(limit = 30): DurablePatchBatchRecord[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM forge_patch_batches ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ payload_json: string }>;
    return rows
      .map((r) => safeParseJson<DurablePatchBatchRecord>(r.payload_json))
      .filter((row): row is DurablePatchBatchRecord => row !== null);
  }

  public getPatchBatch(id: string): DurablePatchBatchRecord | null {
    const row = this.db
      .prepare('SELECT payload_json FROM forge_patch_batches WHERE id = ?')
      .get(id) as { payload_json: string } | undefined;
    return row ? safeParseJson<DurablePatchBatchRecord>(row.payload_json) : null;
  }

  /* === EVAL ARENA & DETERMINISTIC REPLAY === */
  public saveEvalRun(run: DurableEvalRunRecord): DurableEvalRunRecord {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO forge_eval_runs (id, mode, provider, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(run.id, run.mode, run.provider, JSON.stringify(run), run.createdAt);
    return run;
  }

  public listEvalRuns(limit = 40): DurableEvalRunRecord[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM forge_eval_runs ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ payload_json: string }>;
    return rows
      .map((r) => safeParseJson<DurableEvalRunRecord>(r.payload_json))
      .filter((row): row is DurableEvalRunRecord => row !== null);
  }

  public getEvalRun(id: string): DurableEvalRunRecord | null {
    const row = this.db
      .prepare('SELECT payload_json FROM forge_eval_runs WHERE id = ?')
      .get(id) as { payload_json: string } | undefined;
    return row ? safeParseJson<DurableEvalRunRecord>(row.payload_json) : null;
  }

  public saveEvalReplay(replay: DurableEvalReplayRecord): DurableEvalReplayRecord {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO forge_eval_replays (id, source_session_id, payload_json, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(replay.id, replay.sourceSessionId, JSON.stringify(replay), replay.createdAt);
    return replay;
  }

  public listEvalReplays(limit = 40): DurableEvalReplayRecord[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM forge_eval_replays ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ payload_json: string }>;
    return rows
      .map((r) => safeParseJson<DurableEvalReplayRecord>(r.payload_json))
      .filter((row): row is DurableEvalReplayRecord => row !== null);
  }

  /* === POLICY GUARD === */
  public getPolicy(): PolicyGuardConfig {
    const row = this.db
      .prepare("SELECT payload_json FROM forge_policy WHERE id = 'default'")
      .get() as { payload_json: string } | undefined;
    return row
      ? (safeParseJson<PolicyGuardConfig>(row.payload_json) ?? { ...DEFAULT_POLICY_GUARD_CONFIG })
      : { ...DEFAULT_POLICY_GUARD_CONFIG };
  }

  public savePolicy(policy: PolicyGuardConfig): PolicyGuardConfig {
    // The rules of the guard are not taken away.
    //
    // They used to be replaced by whatever was saved — so a policy with
    // no protected paths and no paths that need an administrator could
    // be installed, and the guard was disarmed for the whole workspace.
    // The rules of the default are kept, and the ones that are saved are
    // added to them.
    const protectedReadOnlyGlobs = Array.from(
      new Set([
        ...DEFAULT_POLICY_GUARD_CONFIG.protectedReadOnlyGlobs,
        ...(policy.protectedReadOnlyGlobs ?? []),
      ])
    );
    const adminOnlyWriteGlobs = Array.from(
      new Set([
        ...DEFAULT_POLICY_GUARD_CONFIG.adminOnlyWriteGlobs,
        ...(policy.adminOnlyWriteGlobs ?? []),
      ])
    );
    const allowedApprovalRoles = Array.from(
      new Set([
        ...DEFAULT_POLICY_GUARD_CONFIG.allowedApprovalRoles,
        ...(policy.allowedApprovalRoles ?? []),
      ])
    );
    // The checks that run are the ones that are saved.
    //
    // They are not the ones of the default with the ones of the saved
    // added — because a check of the default may not make sense where
    // the policy is saved: the checks of the default run the gates of
    // the whole workspace, and a workspace of its own has gates of its
    // own.
    const autoVerifyChecks = Array.from(new Set(policy.autoVerifyChecks ?? []));
    const normalized: PolicyGuardConfig = {
      ...DEFAULT_POLICY_GUARD_CONFIG,
      ...policy,
      protectedReadOnlyGlobs,
      adminOnlyWriteGlobs,
      allowedApprovalRoles,
      autoVerifyChecks,
      maxDiffLinesPerPatch: Math.max(10, Math.min(2000, Number(policy.maxDiffLinesPerPatch) || 180)),
      updatedAt: new Date().toISOString(),
    };
    this.db
      .prepare("INSERT OR REPLACE INTO forge_policy (id, payload_json, updated_at) VALUES ('default', ?, ?)")
      .run(JSON.stringify(normalized), normalized.updatedAt);
    return normalized;
  }

  /* === MCP STARTER SERVERS === */
  public listMcpServers(): McpServerRecord[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM forge_mcp_servers ORDER BY id ASC')
      .all() as Array<{ payload_json: string }>;
    return rows
      .map((r) => safeParseJson<McpServerRecord>(r.payload_json))
      .filter((row): row is McpServerRecord => row !== null);
  }

  public getMcpServer(id: string): McpServerRecord | null {
    const row = this.db
      .prepare('SELECT payload_json FROM forge_mcp_servers WHERE id = ?')
      .get(id) as { payload_json: string } | undefined;
    return row ? safeParseJson<McpServerRecord>(row.payload_json) : null;
  }

  public saveMcpServer(srv: McpServerRecord): McpServerRecord {
    this.db
      .prepare('INSERT OR REPLACE INTO forge_mcp_servers (id, payload_json) VALUES (?, ?)')
      .run(srv.id, JSON.stringify(srv));
    return srv;
  }

  /* === SKILL MARKETPLACE === */
  public listSkills(): AgentSkillRecord[] {
    const rows = this.db
      .prepare('SELECT payload_json FROM forge_skills ORDER BY updated_at DESC')
      .all() as Array<{ payload_json: string }>;
    return rows
      .map((r) => safeParseJson<AgentSkillRecord>(r.payload_json))
      .filter((row): row is AgentSkillRecord => row !== null);
  }

  public getSkill(id: string): AgentSkillRecord | null {
    const row = this.db
      .prepare('SELECT payload_json FROM forge_skills WHERE id = ?')
      .get(id) as { payload_json: string } | undefined;
    return row ? safeParseJson<AgentSkillRecord>(row.payload_json) : null;
  }

  public saveSkill(skill: AgentSkillRecord): AgentSkillRecord {
    const stamped = { ...skill, updatedAt: new Date().toISOString() };
    this.db
      .prepare('INSERT OR REPLACE INTO forge_skills (id, payload_json, updated_at) VALUES (?, ?, ?)')
      .run(stamped.id, JSON.stringify(stamped), stamped.updatedAt);
    return stamped;
  }

  public deleteCustomSkill(id: string): void {
    const existing = this.getSkill(id);
    if (!existing) throw new Error(`Skill '${id}' not found.`);
    if (existing.builtIn) throw new Error('Built-in starter skills cannot be deleted (disable them instead).');
    this.db.prepare('DELETE FROM forge_skills WHERE id = ?').run(id);
  }

  /* === PORTABLE SKILL & MCP CARTRIDGE MARKETPLACE === */
  public listStarterCartridgeCatalog(): Array<
    Omit<StarterCartridgeCatalogEntry, 'pack'> & {
      installed: boolean;
      installedSkillsCount: number;
      sealedPack: PortableCartridgePack;
    }
  > {
    const existingSkillSlugs = new Set(this.listSkills().map((s) => s.slug));
    return STARTER_CARTRIDGE_CATALOG.map((entry) => {
      const installedSkillsCount = entry.pack.payload.skills.filter((s) =>
        existingSkillSlugs.has(s.slug)
      ).length;
      return {
        packId: entry.packId,
        name: entry.name,
        version: entry.version,
        category: entry.category,
        description: entry.description,
        skillsCount: entry.skillsCount,
        recommendedSubAgents: entry.recommendedSubAgents,
        installed: installedSkillsCount === entry.pack.payload.skills.length,
        installedSkillsCount,
        sealedPack: sealCartridgePack(entry.pack),
      };
    });
  }

  public exportCartridgePack(name?: string): PortableCartridgePack {
    return buildPortableCartridgeFromStore({
      skills: this.listSkills(),
      mcpServers: this.listMcpServers(),
      name,
    });
  }

  public installStarterCartridge(packId: string): {
    packId: string;
    name: string;
    installedSkills: number;
    updatedMcpBindings: number;
  } {
    const entry = STARTER_CARTRIDGE_CATALOG.find((c) => c.packId === packId);
    if (!entry) {
      throw new Error(`Starter cartridge '${packId}' not found in local catalog.`);
    }
    const sealed = sealCartridgePack(entry.pack);
    return this.importCartridgePack(sealed);
  }

  public importCartridgePack(pack: PortableCartridgePack): {
    packId: string;
    name: string;
    installedSkills: number;
    updatedMcpBindings: number;
  } {
    const verification = verifyCartridgePack(pack);
    if (!verification.valid) {
      throw new Error(verification.reason || 'Cartridge integrity verification failed.');
    }

    let installedSkills = 0;
    for (const sk of pack.payload.skills) {
      const existing = this.getSkill(sk.id);
      this.saveSkill({
        id: sk.id,
        slug: sk.slug,
        name: sk.name,
        category: sk.category,
        version: sk.version || '1.0.0',
        description: sk.description,
        instructionPrompt: sk.instructionPrompt,
        requiredMcpUris: Array.isArray(sk.requiredMcpUris) ? sk.requiredMcpUris : [],
        mountedSubAgents: Array.isArray(sk.mountedSubAgents) ? sk.mountedSubAgents : ['coder'],
        safetyTier: sk.safetyTier || 'staged-diff',
        enabled: sk.enabled ?? true,
        builtIn: existing?.builtIn ?? false,
        updatedAt: new Date().toISOString(),
      });
      installedSkills += 1;
    }

    let updatedMcpBindings = 0;
    for (const binding of pack.payload.mcpBindings ?? []) {
      const srv = this.getMcpServer(binding.serverId);
      if (!srv) continue;
      const mergedSubAgents = Array.from(
        new Set([...srv.assignedSubAgents, ...(binding.assignedSubAgents ?? [])])
      );
      this.saveMcpServer({
        ...srv,
        enabled: binding.enabled ?? srv.enabled,
        assignedSubAgents: mergedSubAgents,
      });
      updatedMcpBindings += 1;
    }

    return {
      packId: pack.packId,
      name: pack.name,
      installedSkills,
      updatedMcpBindings,
    };
  }

  /* === SQLITE TABLE INTROSPECTION (READ-ONLY FOR MCP INSPECTOR) === */
  public introspectTables(): Array<{ table: string; rowCount: number }> {
    const tables = this.db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC")
      .all() as Array<{ name: string }>;
    const out: Array<{ table: string; rowCount: number }> = [];
    for (const t of tables) {
      if (!/^[a-zA-Z0-9_]+$/.test(t.name)) continue;
      const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM "${t.name}"`).get() as { cnt: number };
      out.push({ table: t.name, rowCount: Number(row?.cnt ?? 0) });
    }
    return out;
  }

  /* === OFFLINE WORKSPACE SNAPSHOT EXPORT & SHA-256 VERIFIED IMPORT === */
  public exportOfflineSnapshot(brainDir: string): OfflineWorkspaceSnapshot {
    let brainChecksum = 'unavailable';
    let brainTasksCount = 0;
    try {
      const { index } = buildBrainIndex(brainDir);
      brainChecksum = index.checksum;
      brainTasksCount = index.stats.totalTasks;
    } catch {
      // ignore if brain dir absent in isolated test
    }

    const payload: OfflineWorkspaceSnapshot['payload'] = {
      policy: this.getPolicy(),
      mcpServers: this.listMcpServers(),
      skills: this.listSkills(),
      sessions: this.listSessions(50),
      patches: this.listPatches(100),
      evalRuns: this.listEvalRuns(40),
      evalReplays: this.listEvalReplays(40),
      brainChecksum,
      brainTasksCount,
    };
    return {
      formatVersion: 'craft-forge-snapshot-v1',
      exportedAt: new Date().toISOString(),
      checksumSha256: computeSnapshotChecksum(payload),
      payload,
    };
  }

  public importOfflineSnapshot(snapshot: OfflineWorkspaceSnapshot): {
    verified: boolean;
    restored: {
      policy: boolean;
      mcpServers: number;
      skills: number;
      sessions: number;
      patches: number;
    };
  } {
    if (!snapshot || snapshot.formatVersion !== 'craft-forge-snapshot-v1' || !snapshot.payload) {
      throw new Error('Invalid snapshot format. Expected craft-forge-snapshot-v1.');
    }
    const computed = computeSnapshotChecksum(snapshot.payload);
    if (computed !== snapshot.checksumSha256) {
      throw new Error(
        `Snapshot integrity check failed (SHA-256 mismatch: expected ${snapshot.checksumSha256.slice(0, 12)}, got ${computed.slice(0, 12)}). Import rejected.`
      );
    }

    if (snapshot.payload.policy) {
      // The checks that are named are the checks of the allowlist.
      //
      // The name of a check that is not there throws — and it throws
      // after the file has been written. So a policy that named a check
      // that was not there left the files changed and the patches still
      // waiting for their approval.
      const unknownChecks = (snapshot.payload.policy.autoVerifyChecks ?? []).filter(
        (check) => !isAllowlistedCheckName(String(check))
      );
      if (unknownChecks.length > 0) {
        throw new Error(
          `The policy names checks that are not in the security allowlist: ${unknownChecks.join(', ')}.`
        );
      }
      this.savePolicy(snapshot.payload.policy);
    }
    let mcpCount = 0;
    for (const srv of snapshot.payload.mcpServers ?? []) {
      this.saveMcpServer(srv);
      mcpCount += 1;
    }
    let skillCount = 0;
    for (const sk of snapshot.payload.skills ?? []) {
      this.saveSkill(sk);
      skillCount += 1;
    }
    let sessionCount = 0;
    for (const sess of snapshot.payload.sessions ?? []) {
      this.saveSession(sess);
      sessionCount += 1;
    }
    let patchCount = 0;
    for (const p of snapshot.payload.patches ?? []) {
      this.savePatch(p);
      patchCount += 1;
    }
    for (const run of snapshot.payload.evalRuns ?? []) {
      this.saveEvalRun(run);
    }
    for (const rep of snapshot.payload.evalReplays ?? []) {
      this.saveEvalReplay(rep);
    }

    return {
      verified: true,
      restored: {
        policy: Boolean(snapshot.payload.policy),
        mcpServers: mcpCount,
        skills: skillCount,
        sessions: sessionCount,
        patches: patchCount,
      },
    };
  }
}
