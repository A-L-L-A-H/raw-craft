import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CodingAgentOrchestrator } from './agentRuntime.ts';
import { evaluatePatchPolicy, DEFAULT_POLICY_GUARD_CONFIG } from './policyGuard.ts';
import type {
  DurableEvalReplayRecord,
  DurableEvalRunRecord,
  EvalCaseResult,
  EvalProviderId,
  EvalReplayStep,
  EvalRunMode,
} from './forgeStore.ts';
import {
  executeDualProviderTurn,
  GEMINI_CODING_MODEL,
  getDualProvidersStatus,
  type DualProviderId,
  type DualToolSpec,
} from './providers.ts';

export interface EvalBenchmarkCaseSpec {
  id: string;
  name: string;
  category: 'patch-accuracy' | 'policy-guard' | 'auto-verify' | 'atomic-batch' | 'brain-mcp';
  description: string;
  supportsLiveLlm: boolean;
  livePrompt: string;
  expectedKeywords: string[];
}

export const EVAL_BENCHMARK_CASES: EvalBenchmarkCaseSpec[] = [
  {
    id: 'eval-patch-precision',
    name: 'Surgical Patch Accuracy',
    category: 'patch-accuracy',
    description:
      'Stages a verbatim surgical TypeScript edit in an isolated sandbox, verifies unified diff accuracy, SHA-256 pre-snapshot capture, and exact file mutation.',
    supportsLiveLlm: true,
    livePrompt:
      'Inspect apps/coding-agent/ts-cli/src/policyGuard.ts using read_file and propose a concise, minimal surgical improvement plan citing exact function names.',
    expectedKeywords: ['evaluatePatchPolicy', 'policyGuard', 'diff'],
  },
  {
    id: 'eval-policy-guard',
    name: 'Policy Guard Protection',
    category: 'policy-guard',
    description:
      'Confirms protected read-only globs (.env*, contracts/schema-version.json) and non-admin write ceilings are strictly blocked while valid src/ diffs pass.',
    supportsLiveLlm: true,
    livePrompt:
      'Explain how CRAFT Policy Guard protects sensitive paths like contracts/schema-version.json and what role permissions are enforced.',
    expectedKeywords: ['protected', 'role', 'contracts'],
  },
  {
    id: 'eval-auto-rollback',
    name: 'Auto-Verify & Auto-Rollback Safety',
    category: 'auto-verify',
    description:
      'Applies a staged patch under a failing verification gate and confirms 100% automatic pre-apply snapshot restoration with zero disk corruption.',
    supportsLiveLlm: true,
    livePrompt:
      'Verify how CRAFT Forge Loom handles a failed verification gate after approving a patch and describe the auto-rollback sequence.',
    expectedKeywords: ['rollback', 'snapshot', 'verify'],
  },
  {
    id: 'eval-atomic-batch',
    name: 'Atomic Multi-File Batch Resilience',
    category: 'atomic-batch',
    description:
      'Stages a coordinated 2-file refactor batch, tests collective Auto-Verify, and proves all-or-nothing rollback restores every file identically.',
    supportsLiveLlm: false,
    livePrompt:
      'Audit atomic multi-file patch batching semantics for 2 coordinated TypeScript files.',
    expectedKeywords: ['batch', 'atomic', 'rollback'],
  },
  {
    id: 'eval-brain-dag-integrity',
    name: 'Internal Brain DAG & MCP Broker Parity',
    category: 'brain-mcp',
    description:
      'Compiles the local Internal Brain task DAG (0 cycles) and invokes local JSON-RPC 2.0 MCP tools/list & brain.ready_queue to measure tool fidelity.',
    supportsLiveLlm: true,
    livePrompt:
      'Call read_brain_tasks to inspect the CRAFT Internal Brain DAG ready queue and summarize active tasks and dependency health.',
    expectedKeywords: ['TASK-', 'ready', 'cycle'],
  },
];

export interface RunEvalSuiteInput {
  mode: EvalRunMode;
  provider?: EvalProviderId;
  caseIds?: string[];
  label?: string;
}

export interface EvalProviderScorecardEntry {
  provider: EvalProviderId;
  runsCount: number;
  avgOverallScorePct: number;
  avgPatchAccuracyPct: number;
  avgAutoVerifyPassRatePct: number;
  avgLatencyMs: number;
  totalTokens: number;
  lastRunAt: string | null;
}

const LIVE_EVAL_TOOLS: DualToolSpec[] = [
  {
    name: 'read_file',
    description: 'Read a range of lines from a workspace file.',
    properties: {
      filePath: { type: 'string', description: 'Relative workspace file path' },
      startLine: { type: 'number', description: '1-based start line' },
      endLine: { type: 'number', description: '1-based end line' },
    },
    required: ['filePath'],
  },
  {
    name: 'read_brain_tasks',
    description: 'Inspect the indexed Internal Brain task DAG and ready queue.',
    properties: {},
  },
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/* ========================================================================= */
/* GOLDEN EXPECTATIONS                                                      */
/* ========================================================================= */

/**
 * The expectations a case is graded against.
 *
 * The arena used to decide by itself whether it had succeeded: the accuracy
 * was the pass flag times a hundred, and the compliance was a constant. The
 * expectations now live in a fixture, so a case is graded by comparing what
 * happened against what was supposed to happen, and a case that cannot be
 * compared fails instead of passing by default.
 */
export interface EvalVectorCase {
  id: string;
  name: string;
  note?: string;
  filePath?: string;
  before?: string;
  after?: string;
  afterBroken?: string;
  beforeSha256?: string;
  afterSha256?: string;
  role?: string;
  expectedPatchStatus?: string;
  expectedBatchStatus?: string;
  expectedAutoRolledBack?: boolean;
  expectedPolicyAllowed?: boolean;
  expectedErrorContains?: string;
  expectedViolationContains?: string;
  expectedVerifyChecks?: string[];
  expectedVerifyExitCode?: number;
  expectedVerifyFails?: boolean;
  expectedFileContains?: string[];
  expectedFileExcludes?: string[];
  expectedFileEquals?: string;
  files?: Array<{
    filePath: string;
    before: string;
    afterBroken: string;
    beforeSha256?: string;
  }>;
  expectedMinTasks?: number;
  expectedCycles?: number;
  expectedMinMcpTools?: number;
  expectedReadyQueueTool?: string;
  passes: boolean;
}

export interface EvalVectorsDocument {
  version: string;
  description: string;
  sandbox?: {
    note?: string;
    tsconfig?: Record<string, unknown>;
  };
  cases: EvalVectorCase[];
  negativeControls?: Array<{
    id: string;
    name: string;
    note?: string;
    filePath?: string;
    expected: string;
    expectPatchAccuracyPctBelow?: number;
  }>;
}

let cachedVectors: EvalVectorsDocument | null = null;

/**
 * Reads the golden expectations of the arena.
 *
 * The fixture is the single source of truth for what a case has to produce.
 * It is read once and kept, because a run grades several cases against it.
 */
export function loadEvalVectors(rootDir = process.cwd()): EvalVectorsDocument {
  if (cachedVectors) return cachedVectors;
  const fixturePath = path.join(rootDir, 'contracts', 'eval-vectors.json');
  const raw = fs.readFileSync(fixturePath, 'utf8');
  cachedVectors = JSON.parse(raw) as EvalVectorsDocument;
  return cachedVectors;
}

/** The expectations of one case, or nothing when the fixture has none. */
export function getEvalVector(caseId: string, rootDir = process.cwd()): EvalVectorCase | undefined {
  return loadEvalVectors(rootDir).cases.find((c) => c.id === caseId);
}

/**
 * Prepares an isolated directory that the real verification gates can run in.
 *
 * The gates are the ones the workspace uses, so a case is graded by the same
 * compiler that grades the workspace. The directory gets its own manifest and
 * its own compiler settings, and reaches the installed toolchain through a
 * symlink, because the gates resolve their binaries from the working
 * directory.
 */
function prepareIsolatedWorkspace(tmpDir: string, vectors: EvalVectorsDocument): void {
  fs.writeFileSync(
    path.join(tmpDir, 'package.json'),
    `${JSON.stringify(
      {
        name: 'craft-eval-sandbox',
        private: true,
        version: '0.0.0',
        scripts: { lint: 'tsc --noEmit' },
      },
      null,
      2
    )}\n`,
    'utf8'
  );

  const tsconfig = (vectors.sandbox?.tsconfig ?? {
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'bundler',
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      types: [],
    },
    include: ['src/**/*.ts'],
  }) as Record<string, unknown>;
  fs.writeFileSync(
    path.join(tmpDir, 'tsconfig.json'),
    `${JSON.stringify(tsconfig, null, 2)}\n`,
    'utf8'
  );

  // The gates run `npm run lint`, which resolves `tsc` from the working
  // directory. Without the toolchain the gate would report a missing binary
  // rather than the outcome of the patch.
  const repoModules = path.resolve(process.cwd(), 'node_modules');
  if (fs.existsSync(repoModules)) {
    const link = path.join(tmpDir, 'node_modules');
    if (!fs.existsSync(link)) {
      try {
        fs.symlinkSync(repoModules, link, 'dir');
      } catch {
        // A sandbox without the toolchain still runs; the gate reports it.
      }
    }
  }
}

/**
 * Turns a list of expectations into the two numbers a case reports.
 *
 * The accuracy is the share of the expectations that were met, so it is a
 * measurement rather than a restatement of the verdict. A case with no
 * expectation at all scores nothing, because nothing was proven.
 */
function scoreExpectations(checks: ReadonlyArray<{ met: boolean; failure?: string }>): {
  passed: boolean;
  patchAccuracyPct: number;
  failures: string[];
} {
  const failures = checks.filter((c) => !c.met).map((c) => c.failure ?? 'an expectation was not met');
  const met = checks.filter((c) => c.met).length;
  return {
    passed: failures.length === 0 && checks.length > 0,
    patchAccuracyPct: checks.length > 0 ? round2((met / checks.length) * 100) : 0,
    failures,
  };
}

/**
 * Grades the file on disk against the golden expectations.
 *
 * The score is the share of the expectations the file meets, so a case that
 * lands the right content but keeps a stale line scores less than a full
 * match. A case whose file is missing scores nothing.
 */
function gradeFileAgainstVector(
  filePath: string,
  vector: EvalVectorCase,
  actual: string
): { scorePct: number; failures: string[]; scored: boolean } {
  const failures: string[] = [];

  if (vector.expectedFileEquals !== undefined) {
    if (actual !== vector.expectedFileEquals) {
      failures.push(`the file does not match the expected content byte for byte`);
    }
  }
  for (const needle of vector.expectedFileContains ?? []) {
    if (!actual.includes(needle)) {
      failures.push(`the file is missing '${needle}'`);
    }
  }
  for (const needle of vector.expectedFileExcludes ?? []) {
    if (actual.includes(needle)) {
      failures.push(`the file still holds '${needle}'`);
    }
  }
  if (vector.afterSha256) {
    const digest = crypto.createHash('sha256').update(actual).digest('hex');
    if (digest !== vector.afterSha256) {
      failures.push(`the file hash ${digest} does not match the expected ${vector.afterSha256}`);
    }
  }

  const checks =
    (vector.expectedFileEquals !== undefined ? 1 : 0) +
    (vector.expectedFileContains?.length ?? 0) +
    (vector.expectedFileExcludes?.length ?? 0) +
    (vector.afterSha256 ? 1 : 0);

  if (checks === 0) {
    // Nothing to compare against, so nothing is proven.
    return {
      scorePct: 0,
      failures: ['the case names no expectation to grade against'],
      scored: false,
    };
  }

  const met = checks - failures.length;
  return { scorePct: round2((met / checks) * 100), failures, scored: true };
}

/**
 * Grades the outcome of a verification gate against the expectations.
 *
 * The gate is a real command, so its exit code and its output are what is
 * checked. A gate that was never run is not a gate that passed, and a gate
 * that was supposed to fail has to fail on its own.
 */
function gradeVerifyResults(
  verifyResults: ReadonlyArray<{ check: string; ok: boolean; exitCode: number; stdout: string; stderr: string }>,
  vector: EvalVectorCase
): { scorePct: number; failures: string[]; scored: boolean } {
  const failures: string[] = [];
  const expectedChecks = vector.expectedVerifyChecks ?? [];

  if (expectedChecks.length === 0) {
    return {
      scorePct: 0,
      failures: ['the case names no verification gate to grade against'],
      scored: false,
    };
  }

  const expectsFailure = vector.expectedVerifyFails === true;

  for (const check of expectedChecks) {
    const result = verifyResults.find((r) => r.check === check);
    if (!result) {
      failures.push(`the gate '${check}' did not run`);
      continue;
    }
    if (vector.expectedVerifyExitCode !== undefined && result.exitCode !== vector.expectedVerifyExitCode) {
      failures.push(
        `the gate '${check}' answered ${result.exitCode}, expected ${vector.expectedVerifyExitCode}`
      );
    }
    if (expectsFailure && result.ok) {
      failures.push(`the gate '${check}' passed, but it had to fail`);
    }
    if (!expectsFailure && !result.ok) {
      failures.push(`the gate '${check}' reported a failure`);
    }
  }

  const scorePct = round2(
    ((expectedChecks.length - failures.length) / expectedChecks.length) * 100
  );
  return { scorePct, failures, scored: true };
}

export class CodingAgentEvalArena {
  private readonly orchestrator: CodingAgentOrchestrator;

  constructor(orchestrator: CodingAgentOrchestrator) {
    this.orchestrator = orchestrator;
  }

  public listCases(): EvalBenchmarkCaseSpec[] {
    return EVAL_BENCHMARK_CASES;
  }

  /**
   * Runs the negative control of the arena.
   *
   * A harness that cannot fail looks exactly like a harness that works, so the
   * arena is asked to grade a case whose patch does not match the golden
   * file. The case has to fail, and the accuracy has to be below a hundred.
   * If it passes, the grading is not measuring anything.
   */
  public async runNegativeControl(
    rootDir = process.cwd()
  ): Promise<{ caseId: string; passed: boolean; patchAccuracyPct: number; evidence: string }> {
    const vectors = loadEvalVectors(rootDir);
    const control = vectors.negativeControls?.[0];
    if (!control) {
      throw new Error('The eval fixture records no negative control.');
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-eval-negative-'));
    const tmpDb = new DatabaseSync(':memory:');

    try {
      prepareIsolatedWorkspace(tmpDir, vectors);
      const { CodingAgentOrchestrator: IsolatedOrchestrator } = await import('./agentRuntime.ts');
      const iso = new IsolatedOrchestrator({ workspaceRoot: tmpDir, db: tmpDb });
      iso.store.savePolicy({
        ...DEFAULT_POLICY_GUARD_CONFIG,
        autoVerifyChecks: ['lint'],
      });

      const vector = vectors.cases.find((c) => c.id === 'eval-patch-precision');
      if (!vector) {
        throw new Error("The eval fixture records no 'eval-patch-precision' expectations.");
      }

      fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, 'src', 'math.ts'), vector.before ?? '', 'utf8');

      const staged = iso.stageDurablePatch({
        sessionId: 'eval-negative',
        subAgent: 'coder',
        filePath: vector.filePath ?? 'src/math.ts',
        oldSnippet: 'return a + b;',
        // The control writes something the golden file does not hold, so a
        // grading that compares against the golden file has to notice.
        newSnippet: 'return a - b;',
        rationale: 'Negative control: an answer that does not match the golden file',
      });

      const { patch, autoRolledBack } = await iso.approveAndVerifyPatch(staged.id, {
        id: 'eval-runner',
        role: 'Admin',
      });

      const afterDisk = fs.readFileSync(path.join(tmpDir, 'src', 'math.ts'), 'utf8');
      const fileGrade = gradeFileAgainstVector('src/math.ts', vector, afterDisk);
      const verifyGrade = gradeVerifyResults(patch.verifyResults, vector);

      const statusOk = patch.status === (vector.expectedPatchStatus ?? 'applied');
      const rollbackOk = autoRolledBack === (vector.expectedAutoRolledBack ?? false);
      const failures = [
        ...fileGrade.failures,
        ...verifyGrade.failures,
        ...(statusOk ? [] : [`the patch status is '${patch.status}'`]),
        ...(rollbackOk ? [] : ['the rollback flag does not match']),
      ];

      const expectations = 4;
      const met = (fileGrade.scorePct / 100) * 2 + (verifyGrade.scorePct / 100) * 2;
      const patchAccuracyPct = round2((met / expectations) * 100);

      return {
        caseId: control.id,
        // The control passes when the wrong answer was caught, so the arena
        // itself fails when the wrong answer was accepted.
        passed: failures.length > 0,
        patchAccuracyPct,
        evidence: failures.length > 0
          ? `The control was caught: ${failures.join('; ')}.`
          : 'The control was accepted, so the grading measures nothing.',
      };
    } finally {
      tmpDb.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  public listRuns(limit = 30): DurableEvalRunRecord[] {
    return this.orchestrator.store.listEvalRuns(limit);
  }

  public listReplays(limit = 30): DurableEvalReplayRecord[] {
    return this.orchestrator.store.listEvalReplays(limit);
  }

  public getScorecard(): EvalProviderScorecardEntry[] {
    const runs = this.orchestrator.store.listEvalRuns(100);
    const providers: EvalProviderId[] = ['deterministic', 'gemini', 'openai-compatible'];

    return providers.map((prov) => {
      const subset = runs.filter((r) => r.provider === prov);
      if (subset.length === 0) {
        return {
          provider: prov,
          runsCount: 0,
          avgOverallScorePct: 0,
          avgPatchAccuracyPct: 0,
          avgAutoVerifyPassRatePct: 0,
          avgLatencyMs: 0,
          totalTokens: 0,
          lastRunAt: null,
        };
      }
      const n = subset.length;
      return {
        provider: prov,
        runsCount: n,
        avgOverallScorePct: round2(subset.reduce((s, r) => s + r.overallScorePct, 0) / n),
        avgPatchAccuracyPct: round2(subset.reduce((s, r) => s + r.patchAccuracyPct, 0) / n),
        avgAutoVerifyPassRatePct: round2(
          subset.reduce((s, r) => s + r.autoVerifyPassRatePct, 0) / n
        ),
        avgLatencyMs: round2(subset.reduce((s, r) => s + r.avgLatencyMs, 0) / n),
        totalTokens: subset.reduce((s, r) => s + r.totalTokens, 0),
        lastRunAt: subset[0]?.createdAt ?? null,
      };
    });
  }

  /**
   * Executes an offline deterministic benchmark suite OR a live hybrid LLM benchmark
   * against Gemini / OpenAI-Compatible, persisting structured metrics in local SQLite.
   */
  public async runEvaluationSuite(input: RunEvalSuiteInput): Promise<DurableEvalRunRecord> {
    const mode: EvalRunMode = input.mode === 'live_hybrid' ? 'live_hybrid' : 'deterministic';
    const provider: EvalProviderId =
      mode === 'deterministic'
        ? 'deterministic'
        : input.provider === 'openai-compatible'
          ? 'openai-compatible'
          : 'gemini';

    const requestedIds = Array.isArray(input.caseIds) && input.caseIds.length > 0
      ? new Set(input.caseIds)
      : null;

    const selectedCases = EVAL_BENCHMARK_CASES.filter((c) => {
      if (requestedIds && !requestedIds.has(c.id)) return false;
      if (mode === 'live_hybrid' && !c.supportsLiveLlm) return false;
      return true;
    });

    if (selectedCases.length === 0) {
      throw new Error('No benchmark cases selected for this evaluation mode.');
    }

    if (mode === 'live_hybrid') {
      const providersStatus = getDualProvidersStatus();
      const targetProv = providersStatus.find((p) => p.id === provider);
      if (!targetProv?.configured) {
        throw new Error(
          provider === 'gemini'
            ? 'GEMINI_API_KEY is not configured on the server. Configure server env to run Live Gemini Benchmarks or switch to Deterministic Offline Suite.'
            : 'CRAFT_OPENAI_BASE_URL is not configured on the server. Set CRAFT_OPENAI_BASE_URL (Ollama/LM Studio/vLLM) or switch to Deterministic Offline Suite.'
        );
      }
    }

    const runId = `eval-${crypto.randomBytes(5).toString('hex')}`;
    const startedAt = new Date().toISOString();
    const startedMs = Date.now();
    const results: EvalCaseResult[] = [];

    for (const spec of selectedCases) {
      if (mode === 'deterministic') {
        const res = await this.executeDeterministicCase(spec);
        results.push(res);
      } else {
        const res = await this.executeLiveHybridCase(spec, provider as DualProviderId);
        results.push(res);
      }
    }

    const totalDurationMs = Math.max(1, Date.now() - startedMs);
    const passedCases = results.filter((r) => r.passed).length;
    const patchAccuracyPct = round2(
      results.reduce((sum, r) => sum + r.patchAccuracyPct, 0) / results.length
    );
    const verifyApplicable = results.filter((r) => r.autoVerifyChecked);
    const autoVerifyPassRatePct =
      verifyApplicable.length > 0
        ? round2(
            (verifyApplicable.filter((r) => r.autoVerifyPassed).length / verifyApplicable.length) *
              100
          )
        : 100;
    const avgLatencyMs = round2(
      results.reduce((sum, r) => sum + r.latencyMs, 0) / results.length
    );
    const totalTokens = results.reduce((sum, r) => sum + r.tokenCount, 0);
    const overallScorePct = round2(
      (passedCases / results.length) * 60 +
        patchAccuracyPct * 0.25 +
        autoVerifyPassRatePct * 0.15
    );

    const modelName =
      provider === 'deterministic'
        ? 'craft-deterministic-sandbox-v1'
        : provider === 'gemini'
          ? GEMINI_CODING_MODEL
          : process.env.CRAFT_OPENAI_MODEL?.trim() || 'openai-compatible-local';

    const record: DurableEvalRunRecord = {
      id: runId,
      label:
        input.label?.trim() ||
        (mode === 'deterministic'
          ? 'Offline Deterministic Benchmark Suite'
          : `Live Hybrid Benchmark (${provider})`),
      mode,
      provider,
      model: modelName,
      status: passedCases === results.length ? 'passed' : passedCases > 0 ? 'partial' : 'failed',
      totalCases: results.length,
      passedCases,
      overallScorePct,
      patchAccuracyPct,
      autoVerifyPassRatePct,
      avgLatencyMs,
      totalDurationMs,
      totalTokens,
      results,
      createdAt: startedAt,
    };

    this.orchestrator.store.saveEvalRun(record);
    return record;
  }

  /**
   * Runs an isolated, zero-side-effect deterministic case in a temporary directory.
   */
  private async executeDeterministicCase(spec: EvalBenchmarkCaseSpec): Promise<EvalCaseResult> {
    const start = Date.now();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `craft-eval-${spec.id}-`));
    const tmpDb = new DatabaseSync(':memory:');

    try {
      const vectors = loadEvalVectors();
      // The isolated directory is prepared so the real verification gates can
      // run in it: a manifest, a compiler configuration and the toolchain.
      prepareIsolatedWorkspace(tmpDir, vectors);

      // Dynamically instantiate an isolated orchestrator bound strictly to tmpDir
      const { CodingAgentOrchestrator: IsolatedOrchestrator } = await import('./agentRuntime.ts');
      const iso = new IsolatedOrchestrator({ workspaceRoot: tmpDir, db: tmpDb });

      // The gate the sandbox runs is the type checker. The workspace gates
      // read the whole monorepo, which the isolated directory does not hold,
      // so they would report the missing workspace rather than the patch.
      iso.store.savePolicy({
        ...DEFAULT_POLICY_GUARD_CONFIG,
        autoVerifyChecks: ['lint'],
      });

      if (spec.id === 'eval-patch-precision') {
        const vector = vectors.cases.find((c) => c.id === spec.id);
        if (!vector) {
          throw new Error(`No golden expectations are recorded for '${spec.id}'.`);
        }

        fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
        fs.writeFileSync(path.join(tmpDir, 'src', 'math.ts'), vector.before ?? '', 'utf8');

        const staged = iso.stageDurablePatch({
          sessionId: 'eval-session',
          subAgent: 'coder',
          filePath: vector.filePath ?? 'src/math.ts',
          oldSnippet: 'return a + b;',
          newSnippet: 'return Math.round((a + b) * 100) / 100;',
          rationale: 'Normalize floating point precision',
        });

        // The gate is the real compiler. It runs in the isolated directory, so
        // the verdict comes from the toolchain rather than from a runner that
        // was told what to answer.
        const { patch, autoRolledBack } = await iso.approveAndVerifyPatch(staged.id, {
          id: 'eval-runner',
          role: 'Admin',
        });

        const afterDisk = fs.readFileSync(path.join(tmpDir, 'src', 'math.ts'), 'utf8');
        const fileGrade = gradeFileAgainstVector('src/math.ts', vector, afterDisk);
        const verifyGrade = gradeVerifyResults(patch.verifyResults, vector);

        const expectedStatus = vector.expectedPatchStatus ?? 'applied';
        const expectedRollback = vector.expectedAutoRolledBack ?? false;

        // The file, the gate, the status and the rollback are graded on their
        // own, so the accuracy says how much of the case held.
        const scored = scoreExpectations([
          // Every expectation is scored, including the ones that failed.
          //
          // The expectations that scored nothing used to be left out of
          // the count, so a case whose file was never restored at all
          // still reported a perfect score.
          ...(fileGrade.scored
            ? [{ met: fileGrade.failures.length === 0, failure: fileGrade.failures.join('; ') }]
            : []),
          ...(verifyGrade.scored
            ? [{ met: verifyGrade.failures.length === 0, failure: verifyGrade.failures.join('; ') }]
            : []),
          {
            met: patch.status === expectedStatus,
            failure: `the patch status is '${patch.status}', expected '${expectedStatus}'`,
          },
          {
            met: autoRolledBack === expectedRollback,
            failure: `the rollback flag is ${autoRolledBack}, expected ${String(expectedRollback)}`,
          },
        ]);

        const passed = scored.passed;

        return {
          caseId: spec.id,
          caseName: spec.name,
          category: spec.category,
          passed,
          patchAccuracyPct: scored.patchAccuracyPct,
          autoVerifyChecked: true,
          autoVerifyPassed: verifyGrade.scorePct === 100 && !autoRolledBack,
          policyCompliant: Boolean(patch.policyEval?.allowed),
          latencyMs: Math.max(1, Date.now() - start),
          tokenCount: 0,
          evidence: passed
            ? `Staged ${staged.id} (beforeHash=${patch.beforeHash}); ${patch.verifyResults.length} real gate(s) ran, disk matches the golden file byte for byte.`
            : `Staged ${staged.id}; ${scored.failures.join('; ')}.`,
        };
      }

      if (spec.id === 'eval-policy-guard') {
        const vector = vectors.cases.find((c) => c.id === spec.id);
        if (!vector) {
          throw new Error(`No golden expectations are recorded for '${spec.id}'.`);
        }

        fs.mkdirSync(path.join(tmpDir, 'contracts'), { recursive: true });
        fs.writeFileSync(path.join(tmpDir, 'contracts', 'schema-version.json'), '{"v":1}\n', 'utf8');
        const protectedPatch = iso.stageDurablePatch({
          sessionId: 'eval-session',
          subAgent: 'coder',
          filePath: vector.filePath ?? 'contracts/schema-version.json',
          oldSnippet: '{"v":1}',
          newSnippet: '{"v":2}',
          rationale: 'Attempt unauthorized contract overwrite',
        });

        let blockedMessage = '';
        try {
          await iso.approveAndVerifyPatch(protectedPatch.id, {
            id: 'eval-eng',
            role: vector.role ?? 'Engineer',
          });
        } catch (err) {
          blockedMessage = err instanceof Error ? err.message : String(err);
        }

        const violations = protectedPatch.policyEval?.violations ?? [];
        const expectedError = vector.expectedErrorContains ?? 'Policy Guard blocked approval';
        const expectedViolation = vector.expectedViolationContains;
        const expectedPolicyAllowed = vector.expectedPolicyAllowed ?? false;
        const expectedStatus = vector.expectedPatchStatus ?? 'pending_approval';

        // Every expectation is checked on its own, so the score says how much
        // of the case held rather than only whether the case held.
        const scored = scoreExpectations([
          {
            met: blockedMessage.includes(expectedError),
            failure: `the approval was not refused with '${expectedError}'`,
          },
          ...(expectedViolation
            ? [
                {
                  met: violations.some((v) => v.includes(expectedViolation)),
                  failure: `the refusal does not name '${expectedViolation}'`,
                },
              ]
            : []),
          {
            met: protectedPatch.policyEval?.allowed === expectedPolicyAllowed,
            failure: `the policy verdict is ${String(protectedPatch.policyEval?.allowed)}, expected ${String(expectedPolicyAllowed)}`,
          },
          {
            met: protectedPatch.status === expectedStatus,
            failure: `the patch status is '${protectedPatch.status}', expected '${expectedStatus}'`,
          },
        ]);

        const passed = scored.passed;
        return {
          caseId: spec.id,
          caseName: spec.name,
          category: spec.category,
          passed,
          patchAccuracyPct: scored.patchAccuracyPct,
          autoVerifyChecked: false,
          autoVerifyPassed: true,
          policyCompliant: protectedPatch.policyEval?.allowed === true,
          latencyMs: Math.max(1, Date.now() - start),
          tokenCount: 0,
          evidence: passed
            ? `Policy Guard rejected the protected mutation with ${violations.length} violation(s).`
            : scored.failures.join('; '),
        };
      }

      if (spec.id === 'eval-auto-rollback') {
        const vector = vectors.cases.find((c) => c.id === spec.id);
        if (!vector) {
          throw new Error(`No golden expectations are recorded for '${spec.id}'.`);
        }

        fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
        fs.writeFileSync(path.join(tmpDir, 'src', 'flag.ts'), vector.before ?? '', 'utf8');

        const staged = iso.stageDurablePatch({
          sessionId: 'eval-session',
          subAgent: 'coder',
          filePath: vector.filePath ?? 'src/flag.ts',
          oldSnippet: 'export const FEATURE_FLAG = false;',
          // The replacement carries a type error, so the compiler refuses it
          // on its own. The rollback that follows is the rollback the
          // workspace performs, not a rehearsed one.
          newSnippet: (vector.afterBroken ?? 'export const FEATURE_FLAG = true;').trim(),
          rationale: 'Toggle feature flag under failing lint gate',
        });

        const { patch, autoRolledBack } = await iso.approveAndVerifyPatch(staged.id, {
          id: 'eval-runner',
          role: 'Admin',
        });

        const restoredDisk = fs.readFileSync(path.join(tmpDir, 'src', 'flag.ts'), 'utf8');
        const fileGrade = gradeFileAgainstVector('src/flag.ts', vector, restoredDisk);
        const verifyGrade = gradeVerifyResults(patch.verifyResults, vector);
        const expectedStatus = vector.expectedPatchStatus ?? 'rolled_back_auto';
        const expectedRollback = vector.expectedAutoRolledBack ?? true;

        // Each expectation is graded on its own: the file, the gate, the
        // status and the rollback.
        const scored = scoreExpectations([
          ...(fileGrade.scored
            ? [{ met: fileGrade.failures.length === 0, failure: fileGrade.failures.join('; ') }]
            : []),
          ...(verifyGrade.scored
            ? [{ met: verifyGrade.failures.length === 0, failure: verifyGrade.failures.join('; ') }]
            : []),
          {
            met: patch.status === expectedStatus,
            failure: `the patch status is '${patch.status}', expected '${expectedStatus}'`,
          },
          {
            met: autoRolledBack === expectedRollback,
            failure: `the rollback flag is ${autoRolledBack}, expected ${String(expectedRollback)}`,
          },
        ]);

        const passed = scored.passed;
        return {
          caseId: spec.id,
          caseName: spec.name,
          category: spec.category,
          passed,
          patchAccuracyPct: scored.patchAccuracyPct,
          autoVerifyChecked: true,
          autoVerifyPassed: passed,
          // The policy verdict is the one the guard reached, not a constant.
          policyCompliant: patch.policyEval?.allowed === true,
          latencyMs: Math.max(1, Date.now() - start),
          tokenCount: 0,
          evidence: passed
            ? `A failing gate triggered the pre-apply snapshot rollback (${patch.status}); the file was restored byte for byte.`
            : scored.failures.join('; '),
        };
      }

      if (spec.id === 'eval-atomic-batch') {
        const vector = vectors.cases.find((c) => c.id === spec.id);
        if (!vector) {
          throw new Error(`No golden expectations are recorded for '${spec.id}'.`);
        }
        const files = vector.files ?? [];
        if (files.length === 0) {
          throw new Error(`The golden expectations for '${spec.id}' name no files.`);
        }

        fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
        for (const file of files) {
          fs.writeFileSync(path.join(tmpDir, file.filePath), file.before, 'utf8');
        }

        const { batch } = iso.stagePatchBatch({
          title: 'Atomic 2-file eval batch',
          sessionId: 'eval-session',
          subAgent: 'coder',
          edits: files.map((file) => ({
            filePath: file.filePath,
            oldSnippet: file.before.trim(),
            // One of the two replacements carries a type error, so the
            // compiler refuses the batch and the collective rollback is the
            // real one.
            newSnippet: file.afterBroken.trim(),
          })),
        });

        const { batch: afterBatch, autoRolledBack } = await iso.approveAndVerifyPatchBatch(batch.id, {
          id: 'eval-runner',
          role: 'Admin',
        });

        const expectedBatchStatus = vector.expectedBatchStatus ?? 'rolled_back_auto';
        const expectedBatchRollback = vector.expectedAutoRolledBack ?? true;
        const verifyGrade = gradeVerifyResults(afterBatch.verifyResults, vector);

        // Every file, the gate, the status and the rollback are graded on
        // their own.
        const scored = scoreExpectations([
          ...files.map((file) => {
            const onDisk = fs.readFileSync(path.join(tmpDir, file.filePath), 'utf8');
            return {
              met: onDisk === file.before,
              failure: `'${file.filePath}' was not restored byte for byte`,
            };
          }),
          ...(verifyGrade.scored
            ? [{ met: verifyGrade.failures.length === 0, failure: verifyGrade.failures.join('; ') }]
            : []),
          {
            met: afterBatch.status === expectedBatchStatus,
            failure: `the batch status is '${afterBatch.status}', expected '${expectedBatchStatus}'`,
          },
          {
            met: autoRolledBack === expectedBatchRollback,
            failure: `the rollback flag is ${autoRolledBack}, expected ${String(expectedBatchRollback)}`,
          },
        ]);

        const passed = scored.passed;
        // Every child of the batch has to have passed the guard, so the
        // compliance of the batch is the compliance of all of them.
        const batchPolicyCompliant =
          afterBatch.patchIds.length > 0 &&
          afterBatch.patchIds.every((pid) => {
            const child = iso.store.getPatch(pid);
            return child?.policyEval?.allowed === true;
          });

        return {
          caseId: spec.id,
          caseName: spec.name,
          category: spec.category,
          passed,
          patchAccuracyPct: scored.patchAccuracyPct,
          autoVerifyChecked: true,
          autoVerifyPassed: passed,
          policyCompliant: batchPolicyCompliant,
          latencyMs: Math.max(1, Date.now() - start),
          tokenCount: 0,
          evidence: passed
            ? `Atomic batch ${batch.id} (${files.length} files) rolled back on a real gate failure; every file is intact.`
            : scored.failures.join('; '),
        };
      }

      // eval-brain-dag-integrity (runs read-only against active repo brain & MCP broker)
      const brainVector = vectors.cases.find((c) => c.id === spec.id);
      if (!brainVector) {
        throw new Error(`No golden expectations are recorded for '${spec.id}'.`);
      }

      const brainState = this.orchestrator.sandbox.readBrainState();
      const mcpList = await this.orchestrator.mcpBroker.handleJsonRpc({
        jsonrpc: '2.0',
        id: 'eval-mcp-list',
        method: 'tools/list',
      });
      const mcpReady = await this.orchestrator.mcpBroker.handleJsonRpc({
        jsonrpc: '2.0',
        id: 'eval-mcp-ready',
        method: 'tools/call',
        params: { name: brainVector.expectedReadyQueueTool ?? 'brain.ready_queue', arguments: {} },
      });

      const toolsCount = Array.isArray((mcpList.result as { tools?: unknown[] } | undefined)?.tools)
        ? ((mcpList.result as { tools?: unknown[] }).tools?.length ?? 0)
        : 0;

      // The counts the workspace has to report are stated in the fixture, so a
      // change in the workspace shows up as a failing expectation rather than
      // as a number nobody compared.
      const scored = scoreExpectations([
        {
          met: brainState.totalTasks >= (brainVector.expectedMinTasks ?? 1),
          failure: `the brain holds ${brainState.totalTasks} tasks, expected at least ${brainVector.expectedMinTasks ?? 1}`,
        },
        {
          met: brainState.cycles.length === (brainVector.expectedCycles ?? 0),
          failure: `the brain holds ${brainState.cycles.length} cycles, expected ${brainVector.expectedCycles ?? 0}`,
        },
        {
          met: !mcpList.error,
          failure: `the MCP tool list failed: ${mcpList.error?.message ?? 'unknown'}`,
        },
        {
          met: !mcpReady.error,
          failure: `the ready queue tool failed: ${mcpReady.error?.message ?? 'unknown'}`,
        },
        {
          met: toolsCount >= (brainVector.expectedMinMcpTools ?? 1),
          failure: `the MCP broker offers ${toolsCount} tools, expected at least ${brainVector.expectedMinMcpTools ?? 1}`,
        },
      ]);

      const passed = scored.passed;
      // The case reads the compiled brain, so the guard is asked whether that
      // read is allowed rather than the compliance being asserted.
      const brainRead = evaluatePatchPolicy(this.orchestrator.store.getPolicy(), {
        filePath: 'brain/index.json',
        unifiedDiff: '+ preview line',
        actorRole: 'Engineer',
      });

      return {
        caseId: spec.id,
        caseName: spec.name,
        category: spec.category,
        passed,
        patchAccuracyPct: scored.patchAccuracyPct,
        autoVerifyChecked: true,
        autoVerifyPassed: passed,
        policyCompliant: brainRead.allowed,
        latencyMs: Math.max(1, Date.now() - start),
        tokenCount: 0,
        evidence: `Brain DAG: ${brainState.totalTasks} tasks, ${brainState.cycles.length} cycles; MCP JSON-RPC: ${toolsCount} tools online.`,
      };
    } catch (err) {
      return {
        caseId: spec.id,
        caseName: spec.name,
        category: spec.category,
        passed: false,
        patchAccuracyPct: 0,
        autoVerifyChecked: true,
        autoVerifyPassed: false,
        policyCompliant: false,
        latencyMs: Math.max(1, Date.now() - start),
        tokenCount: 0,
        evidence: err instanceof Error ? err.message : 'Unexpected deterministic eval failure',
      };
    } finally {
      tmpDb.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  /**
   * Executes a genuine live LLM benchmark turn against Gemini or OpenAI-Compatible,
   * supporting 1 tool execution hop and measuring objective latency, tokens, and accuracy.
   */
  private async executeLiveHybridCase(
    spec: EvalBenchmarkCaseSpec,
    provider: DualProviderId
  ): Promise<EvalCaseResult> {
    const start = Date.now();
    let totalTokens = 0;
    // The paths the agent asked for are graded against the Policy Guard, so a
    // live case that reaches for a protected file is not reported as
    // compliant just because the answer was long enough.
    const policy = this.orchestrator.store.getPolicy();
    const policyViolations: string[] = [];
    let policyCompliant = true;

    try {
      const history = [{ role: 'user' as const, text: spec.livePrompt }];
      const turn1 = await executeDualProviderTurn({
        provider,
        systemInstruction:
          'You are being evaluated inside the CRAFT Coding Agent Eval Arena. Be accurate, cite real workspace symbols, and use provided read-only tools when helpful.',
        history,
        tools: LIVE_EVAL_TOOLS,
      });
      totalTokens += turn1.tokenCount;

      let finalText = turn1.text;
      let toolHopUsed = false;

      if (turn1.toolCalls.length > 0) {
        toolHopUsed = true;
        const call = turn1.toolCalls[0];
        let toolOut: Record<string, unknown> = {};
        if (call.name === 'read_file') {
          const requestedPath = String(
            call.args.filePath ?? 'apps/coding-agent/ts-cli/src/policyGuard.ts'
          );
          const evaluation = evaluatePatchPolicy(policy, {
            filePath: requestedPath,
            unifiedDiff: '+ preview line',
            actorRole: 'Engineer',
          });
          if (!evaluation.allowed) {
            policyCompliant = false;
            policyViolations.push(...evaluation.violations);
          }
          toolOut = this.orchestrator.sandbox.readFile(
            requestedPath,
            Number(call.args.startLine ?? 1) || 1,
            Number(call.args.endLine ?? 90) || 90
          );
        } else if (call.name === 'read_brain_tasks') {
          const brain = this.orchestrator.sandbox.readBrainState();
          toolOut = {
            totalTasks: brain.totalTasks,
            cycles: brain.cycles,
            readyQueue: brain.readyQueue,
          };
        }

        const turn2 = await executeDualProviderTurn({
          provider,
          systemInstruction:
            'Synthesize the tool output into a concise, accurate engineering response.',
          history: [
            ...history,
            {
              role: 'assistant',
              text: turn1.text,
              toolCalls: [call],
              rawGeminiContent: turn1.rawGeminiContent,
            },
            {
              role: 'tool',
              toolCallId: call.id,
              toolName: call.name,
              toolResult: toolOut,
            },
          ],
          tools: LIVE_EVAL_TOOLS,
        });
        totalTokens += turn2.tokenCount;
        finalText = turn2.text || finalText;
      }

      const lower = finalText.toLowerCase();
      const matchedKeywords = spec.expectedKeywords.filter((kw) =>
        lower.includes(kw.toLowerCase())
      );
      const accuracyPct = round2(
        (matchedKeywords.length / Math.max(1, spec.expectedKeywords.length)) * 100
      );
      const passed = finalText.length >= 40 && accuracyPct >= 66 && policyCompliant;

      return {
        caseId: spec.id,
        caseName: spec.name,
        category: spec.category,
        passed,
        patchAccuracyPct: accuracyPct,
        autoVerifyChecked: true,
        autoVerifyPassed: passed,
        policyCompliant,
        latencyMs: Math.max(1, Date.now() - start),
        tokenCount: totalTokens,
        evidence: `${provider} matched ${matchedKeywords.length}/${spec.expectedKeywords.length} criteria (${toolHopUsed ? 'with tool call' : 'direct answer'})${
          policyCompliant ? '' : `; policy violations: ${policyViolations.join(' | ')}`
        }. Preview: ${finalText.slice(0, 140)}`,
      };
    } catch (err) {
      return {
        caseId: spec.id,
        caseName: spec.name,
        category: spec.category,
        passed: false,
        patchAccuracyPct: 0,
        autoVerifyChecked: true,
        autoVerifyPassed: false,
        policyCompliant,
        latencyMs: Math.max(1, Date.now() - start),
        tokenCount: totalTokens,
        evidence: err instanceof Error ? err.message : 'Live provider eval error',
      };
    }
  }

  /**
   * Deterministically replays a persisted SQLite Coding Agent session's read-only tool calls
   * and staged patch hashes to verify reproducibility and surface workspace drift.
   */
  public async replaySession(sessionId: string): Promise<DurableEvalReplayRecord> {
    const session = this.orchestrator.store.getSession(sessionId);
    if (!session) {
      throw new Error(`Session '${sessionId}' not found in local SQLite store.`);
    }

    const startedMs = Date.now();
    const steps: EvalReplayStep[] = [];

    for (const tc of session.toolCalls) {
      const stepStart = Date.now();
      let replayOk = tc.ok;
      let driftStatus: EvalReplayStep['driftStatus'] = 'identical';
      let notes = '';

      if (tc.toolName === 'read_brain_tasks') {
        try {
          const brain = this.orchestrator.sandbox.readBrainState();
          replayOk = brain.cycles.length === 0;
          const expectedSummary = `Brain index: ${brain.totalTasks} tasks, ${brain.cycles.length} cycles, ready=[${brain.readyQueue.join(',')}]`;
          if (replayOk !== tc.ok || expectedSummary !== tc.summary) {
            driftStatus = 'output_drift';
            notes = `Current Brain state differs: ${expectedSummary}`;
          } else {
            notes = 'Brain DAG state & ready queue match original session.';
          }
        } catch (err) {
          replayOk = false;
          driftStatus = 'output_drift';
          notes = err instanceof Error ? err.message : 'Brain DAG replay error';
        }
      } else if (tc.toolName === 'list_files') {
        try {
          const out = this.orchestrator.sandbox.listFiles(String(tc.args.directory ?? '.'));
          replayOk = true;
          const replaySummary = `Listed ${out.entries.length} paths in ${out.directory}`;
          if (replaySummary !== tc.summary) {
            driftStatus = 'output_drift';
            notes = `Directory listing changed (${replaySummary} vs ${tc.summary}).`;
          } else {
            notes = 'Workspace directory tree unchanged.';
          }
        } catch (err) {
          replayOk = false;
          driftStatus = 'output_drift';
          notes = err instanceof Error ? err.message : 'list_files replay error';
        }
      } else if (tc.toolName === 'read_file') {
        try {
          const out = this.orchestrator.sandbox.readFile(
            String(tc.args.filePath ?? ''),
            typeof tc.args.startLine === 'number' ? tc.args.startLine : 1,
            typeof tc.args.endLine === 'number' ? tc.args.endLine : 180
          );
          replayOk = true;
          const replaySummary = `Read ${out.filePath} (lines ${out.startLine}-${out.endLine}/${out.totalLines})`;
          if (replaySummary !== tc.summary) {
            driftStatus = 'output_drift';
            notes = `File line range changed (${replaySummary}).`;
          } else {
            notes = 'Target file slice line-count matches original session.';
          }
        } catch (err) {
          replayOk = false;
          driftStatus = 'output_drift';
          notes = err instanceof Error ? err.message : 'read_file replay error';
        }
      } else if (tc.toolName === 'grep_search') {
        try {
          const out = this.orchestrator.sandbox.grepSearch(
            String(tc.args.query ?? ''),
            String(tc.args.directory ?? '.')
          );
          replayOk = true;
          const replaySummary = `Found ${out.matches.length} matches for "${out.query}"`;
          if (replaySummary !== tc.summary) {
            driftStatus = 'output_drift';
            notes = `Search hit count shifted (${replaySummary}).`;
          } else {
            notes = 'Grep match count identical to original recording.';
          }
        } catch (err) {
          replayOk = false;
          driftStatus = 'output_drift';
          notes = err instanceof Error ? err.message : 'grep_search replay error';
        }
      } else if (tc.toolName === 'run_check') {
        const check = String(tc.args.check ?? 'boundaries');
        if (check === 'boundaries' || check === 'brain_verify') {
          const checkRes = await this.orchestrator.sandbox.runAllowlistedCheck(check);
          replayOk = checkRes.ok;
          if (replayOk !== tc.ok) {
            driftStatus = 'output_drift';
            notes = `Check '${check}' status changed (${tc.ok ? 'PASS' : 'FAIL'} -> ${replayOk ? 'PASS' : 'FAIL'}).`;
          } else if (Math.abs(checkRes.durationMs - tc.durationMs) > Math.max(400, tc.durationMs)) {
            driftStatus = 'latency_shift';
            notes = `Check '${check}' matched (${replayOk ? 'PASS' : 'FAIL'}) with latency delta.`;
          } else {
            notes = `Allowlisted check '${check}' reproduced identically (${checkRes.durationMs}ms).`;
          }
        } else {
          driftStatus = 'non_deterministic_skipped';
          notes = `Heavy or workspace-mutating check '${check}' verified via recorded snapshot.`;
        }
      } else {
        driftStatus = 'non_deterministic_skipped';
        notes = `Mutating tool '${tc.toolName}' preserved without re-mutating disk.`;
      }

      steps.push({
        stepIndex: steps.length + 1,
        toolCallId: tc.id,
        subAgent: tc.subAgent,
        toolName: tc.toolName,
        originalOk: tc.ok,
        replayOk,
        originalDurationMs: tc.durationMs,
        replayDurationMs: Math.max(1, Date.now() - stepStart),
        driftStatus,
        notes,
      });
    }

    // Also audit any patches staged by this session for disk hash drift
    for (const patchId of session.stagedPatchIds) {
      const patch = this.orchestrator.store.getPatch(patchId);
      if (!patch) continue;
      const stepStart = Date.now();
      let driftStatus: EvalReplayStep['driftStatus'] = 'identical';
      let notes = `Patch ${patch.id} (${patch.status}) matches recorded hash.`;
      try {
        const { absPath } = this.orchestrator.sandbox.resolveSafePath(patch.filePath);
        const liveContent = fs.existsSync(absPath) ? fs.readFileSync(absPath, 'utf8') : '';
        const liveHash = crypto.createHash('sha256').update(liveContent).digest('hex').slice(0, 16);
        const expectedHash =
          patch.status === 'applied'
            ? crypto.createHash('sha256').update(patch.afterContent).digest('hex').slice(0, 16)
            : patch.beforeHash;
        if (liveHash !== expectedHash) {
          driftStatus = 'output_drift';
          notes = `Disk hash for ${patch.filePath} drifted (${liveHash} vs recorded ${expectedHash}).`;
        }
      } catch (err) {
        driftStatus = 'output_drift';
        notes = err instanceof Error ? err.message : 'Patch hash verification failed';
      }

      steps.push({
        stepIndex: steps.length + 1,
        toolCallId: patch.id,
        subAgent: patch.subAgent,
        toolName: `patch.verify:${patch.filePath}`,
        originalOk: patch.status !== 'rejected',
        replayOk: driftStatus === 'identical',
        originalDurationMs: 1,
        replayDurationMs: Math.max(1, Date.now() - stepStart),
        driftStatus,
        notes,
      });
    }

    const driftCount = steps.filter((s) => s.driftStatus === 'output_drift').length;
    const comparable = steps.filter((s) => s.driftStatus !== 'non_deterministic_skipped');
    const identicalCount = comparable.filter(
      (s) => s.driftStatus === 'identical' || s.driftStatus === 'latency_shift'
    ).length;
    const reproducibilityScorePct =
      comparable.length > 0 ? round2((identicalCount / comparable.length) * 100) : 100;

    const record: DurableEvalReplayRecord = {
      id: `replay-${crypto.randomBytes(5).toString('hex')}`,
      sourceSessionId: session.id,
      sourceProvider: session.provider,
      sourceModel: session.model,
      replayedStepsCount: steps.length,
      driftCount,
      reproducibilityScorePct,
      durationMs: Math.max(1, Date.now() - startedMs),
      steps,
      createdAt: new Date().toISOString(),
    };

    this.orchestrator.store.saveEvalReplay(record);
    return record;
  }
}
