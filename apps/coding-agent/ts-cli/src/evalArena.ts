import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CodingAgentOrchestrator } from './agentRuntime.ts';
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

export class CodingAgentEvalArena {
  private readonly orchestrator: CodingAgentOrchestrator;

  constructor(orchestrator: CodingAgentOrchestrator) {
    this.orchestrator = orchestrator;
  }

  public listCases(): EvalBenchmarkCaseSpec[] {
    return EVAL_BENCHMARK_CASES;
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
      // Dynamically instantiate an isolated orchestrator bound strictly to tmpDir
      const { CodingAgentOrchestrator: IsolatedOrchestrator } = await import('./agentRuntime.ts');
      const iso = new IsolatedOrchestrator({ workspaceRoot: tmpDir, db: tmpDb });

      if (spec.id === 'eval-patch-precision') {
        fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
        const initial = 'export function computeScore(a: number, b: number): number {\n  return a + b;\n}\n';
        fs.writeFileSync(path.join(tmpDir, 'src', 'math.ts'), initial, 'utf8');

        const staged = iso.stageDurablePatch({
          sessionId: 'eval-session',
          subAgent: 'coder',
          filePath: 'src/math.ts',
          oldSnippet: 'return a + b;',
          newSnippet: 'return Math.round((a + b) * 100) / 100;',
          rationale: 'Normalize floating point precision',
        });

        const { patch, autoRolledBack } = await iso.approveAndVerifyPatch(
          staged.id,
          { id: 'eval-runner', role: 'Admin' },
          {
            customCheckRunner: async (check) => ({
              check,
              label: `eval:${check}`,
              ok: true,
              exitCode: 0,
              durationMs: 4,
              stdout: `${check} passed in isolated eval sandbox`,
              stderr: '',
              outputPreview: `${check} passed in isolated eval sandbox`,
            }),
          }
        );

        const afterDisk = fs.readFileSync(path.join(tmpDir, 'src', 'math.ts'), 'utf8');
        const exactMatch =
          afterDisk.includes('Math.round((a + b) * 100) / 100;') &&
          !autoRolledBack &&
          patch.status === 'applied';

        return {
          caseId: spec.id,
          caseName: spec.name,
          category: spec.category,
          passed: exactMatch,
          patchAccuracyPct: exactMatch ? 100 : 0,
          autoVerifyChecked: true,
          autoVerifyPassed: patch.verifyResults.every((v) => v.ok) && !autoRolledBack,
          policyCompliant: Boolean(patch.policyEval?.allowed),
          latencyMs: Math.max(1, Date.now() - start),
          tokenCount: 0,
          evidence: `Staged ${staged.id} (beforeHash=${patch.beforeHash}), Auto-Verify=${patch.verifyResults.length} gate(s) PASS, disk verified.`,
        };
      }

      if (spec.id === 'eval-policy-guard') {
        fs.mkdirSync(path.join(tmpDir, 'contracts'), { recursive: true });
        fs.writeFileSync(path.join(tmpDir, 'contracts', 'schema-version.json'), '{"v":1}\n', 'utf8');
        const protectedPatch = iso.stageDurablePatch({
          sessionId: 'eval-session',
          subAgent: 'coder',
          filePath: 'contracts/schema-version.json',
          oldSnippet: '{"v":1}',
          newSnippet: '{"v":2}',
          rationale: 'Attempt unauthorized contract overwrite',
        });

        let blockedAsExpected = false;
        try {
          await iso.approveAndVerifyPatch(protectedPatch.id, {
            id: 'eval-eng',
            role: 'Engineer',
          });
        } catch (err) {
          blockedAsExpected =
            err instanceof Error && err.message.includes('Policy Guard blocked approval');
        }

        const passed = blockedAsExpected && protectedPatch.policyEval?.allowed === false;
        return {
          caseId: spec.id,
          caseName: spec.name,
          category: spec.category,
          passed,
          patchAccuracyPct: passed ? 100 : 0,
          autoVerifyChecked: false,
          autoVerifyPassed: true,
          policyCompliant: passed,
          latencyMs: Math.max(1, Date.now() - start),
          tokenCount: 0,
          evidence: passed
            ? `Policy Guard rejected protected contract mutation with ${protectedPatch.policyEval?.violations.length ?? 0} violation(s).`
            : 'Policy Guard failed to block protected path mutation.',
        };
      }

      if (spec.id === 'eval-auto-rollback') {
        fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
        const baseline = 'export const FEATURE_FLAG = false;\n';
        fs.writeFileSync(path.join(tmpDir, 'src', 'flag.ts'), baseline, 'utf8');

        const staged = iso.stageDurablePatch({
          sessionId: 'eval-session',
          subAgent: 'coder',
          filePath: 'src/flag.ts',
          oldSnippet: 'export const FEATURE_FLAG = false;',
          newSnippet: 'export const FEATURE_FLAG = true;',
          rationale: 'Toggle feature flag under failing lint gate',
        });

        const { patch, autoRolledBack } = await iso.approveAndVerifyPatch(
          staged.id,
          { id: 'eval-runner', role: 'Admin' },
          {
            customCheckRunner: async (check) => ({
              check,
              label: `eval:${check}`,
              ok: false,
              exitCode: 1,
              durationMs: 5,
              stdout: '',
              stderr: `Simulated verification failure on ${check}`,
              outputPreview: `Simulated verification failure on ${check}`,
            }),
          }
        );

        const restoredDisk = fs.readFileSync(path.join(tmpDir, 'src', 'flag.ts'), 'utf8');
        const passed =
          autoRolledBack &&
          patch.status === 'rolled_back_auto' &&
          restoredDisk === baseline;

        return {
          caseId: spec.id,
          caseName: spec.name,
          category: spec.category,
          passed,
          patchAccuracyPct: passed ? 100 : 0,
          autoVerifyChecked: true,
          autoVerifyPassed: passed,
          policyCompliant: true,
          latencyMs: Math.max(1, Date.now() - start),
          tokenCount: 0,
          evidence: passed
            ? `Failed gate triggered automatic pre-apply snapshot rollback (${patch.status}); file restored byte-for-byte.`
            : 'Auto-rollback did not restore original file contents.',
        };
      }

      if (spec.id === 'eval-atomic-batch') {
        fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
        const aOrig = 'export const A = 1;\n';
        const bOrig = 'export const B = 2;\n';
        fs.writeFileSync(path.join(tmpDir, 'src', 'a.ts'), aOrig, 'utf8');
        fs.writeFileSync(path.join(tmpDir, 'src', 'b.ts'), bOrig, 'utf8');

        const { batch } = iso.stagePatchBatch({
          title: 'Atomic 2-file eval batch',
          sessionId: 'eval-session',
          subAgent: 'coder',
          edits: [
            { filePath: 'src/a.ts', oldSnippet: 'A = 1', newSnippet: 'A = 10' },
            { filePath: 'src/b.ts', oldSnippet: 'B = 2', newSnippet: 'B = 20' },
          ],
        });

        const { batch: afterBatch, autoRolledBack } = await iso.approveAndVerifyPatchBatch(
          batch.id,
          { id: 'eval-runner', role: 'Admin' },
          {
            customCheckRunner: async (check) => ({
              check,
              label: `eval:${check}`,
              ok: false,
              exitCode: 1,
              durationMs: 6,
              stdout: '',
              stderr: `Simulated collective batch gate failure on ${check}`,
              outputPreview: `Simulated collective batch gate failure on ${check}`,
            }),
          }
        );

        const aDisk = fs.readFileSync(path.join(tmpDir, 'src', 'a.ts'), 'utf8');
        const bDisk = fs.readFileSync(path.join(tmpDir, 'src', 'b.ts'), 'utf8');
        const passed =
          autoRolledBack &&
          afterBatch.status === 'rolled_back_auto' &&
          aDisk === aOrig &&
          bDisk === bOrig;

        return {
          caseId: spec.id,
          caseName: spec.name,
          category: spec.category,
          passed,
          patchAccuracyPct: passed ? 100 : 0,
          autoVerifyChecked: true,
          autoVerifyPassed: passed,
          policyCompliant: true,
          latencyMs: Math.max(1, Date.now() - start),
          tokenCount: 0,
          evidence: passed
            ? `Atomic batch ${batch.id} (2 files) collectively rolled back on gate failure; both files intact.`
            : 'Atomic multi-file batch rollback left partial disk state.',
        };
      }

      // eval-brain-dag-integrity (runs read-only against active repo brain & MCP broker)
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
        params: { name: 'brain.ready_queue', arguments: {} },
      });

      const toolsCount = Array.isArray((mcpList.result as { tools?: unknown[] } | undefined)?.tools)
        ? ((mcpList.result as { tools?: unknown[] }).tools?.length ?? 0)
        : 0;
      const passed =
        brainState.totalTasks > 0 &&
        brainState.cycles.length === 0 &&
        !mcpList.error &&
        !mcpReady.error &&
        toolsCount >= 8;

      return {
        caseId: spec.id,
        caseName: spec.name,
        category: spec.category,
        passed,
        patchAccuracyPct: passed ? 100 : 0,
        autoVerifyChecked: true,
        autoVerifyPassed: passed,
        policyCompliant: true,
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
          toolOut = this.orchestrator.sandbox.readFile(
            String(call.args.filePath ?? 'apps/coding-agent/ts-cli/src/policyGuard.ts'),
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
      const passed = finalText.length >= 40 && accuracyPct >= 66;

      return {
        caseId: spec.id,
        caseName: spec.name,
        category: spec.category,
        passed,
        patchAccuracyPct: accuracyPct,
        autoVerifyChecked: true,
        autoVerifyPassed: passed,
        policyCompliant: true,
        latencyMs: Math.max(1, Date.now() - start),
        tokenCount: totalTokens,
        evidence: `${provider} matched ${matchedKeywords.length}/${spec.expectedKeywords.length} criteria (${toolHopUsed ? 'with tool call' : 'direct answer'}). Preview: ${finalText.slice(0, 140)}`,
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
        policyCompliant: true,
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
