import crypto from 'node:crypto';
import path from 'node:path';
import { buildBrainIndex } from '../../../../packages/brain-engine/src/index.ts';
import { createCraftSdk } from '../../../../packages/sdk/src/index.ts';
import { HybridLogicalClock } from '../../../../packages/sync-client/src/index.ts';
import { computePkceS256 } from '../../../edge-cloudflare/src/controlPlaneCore.ts';
import {
  CODING_AGENT_MODEL,
  CodingAgentOrchestrator,
  SUB_AGENT_REGISTRY,
  type LiveForgeEvent,
  type OtelSpanEmitter,
} from './agentRuntime.ts';
import {
  STARTER_CARTRIDGE_CATALOG,
  buildPortableCartridgeFromStore,
  computeCartridgeChecksum,
  sealCartridgePack,
  verifyCartridgePack,
  type PortableCartridgePack,
  type StarterCartridgeCatalogEntry,
} from './cartridgeMarketplace.ts';
import {
  CodingAgentEvalArena,
  EVAL_BENCHMARK_CASES,
  type EvalBenchmarkCaseSpec,
  type EvalProviderScorecardEntry,
  type RunEvalSuiteInput,
} from './evalArena.ts';
import {
  ForgeDurableStore,
  type AgentSkillRecord,
  type DurableEvalReplayRecord,
  type DurableEvalRunRecord,
  type DurablePatchBatchRecord,
  type DurablePatchRecord,
  type DurablePipelineRecord,
  type DurableSessionRecord,
  type EvalCaseResult,
  type EvalProviderId,
  type EvalReplayStep,
  type EvalRunMode,
  type McpServerRecord,
  type OfflineWorkspaceSnapshot,
  type PipelineRunStatus,
  type PipelineStageArtifact,
  type PipelineStageStatus,
} from './forgeStore.ts';
import { LocalMcpBroker, type McpJsonRpcRequest, type McpJsonRpcResponse } from './mcpBroker.ts';
import { allowlistedCheckNames, isAllowlistedCheckName } from './toolSandbox.ts';
import { PipelineOrchestrator, type LaunchPipelineInput } from './pipelineOrchestrator.ts';
import { runCraftDoctor } from '../../../../tooling/craft-doctor.ts';
import {
  DEFAULT_POLICY_GUARD_CONFIG,
  countDiffLines,
  evaluatePatchPolicy,
  matchPolicyGlob,
  type PolicyEvaluationResult,
  type PolicyGuardConfig,
} from './policyGuard.ts';
import {
  GEMINI_CODING_MODEL,
  executeDualProviderTurn,
  getDualProvidersStatus,
  type DualProviderId,
  type ProviderStatusInfo,
} from './providers.ts';
import { CodingToolSandbox, type AllowlistedCheckName } from './toolSandbox.ts';
import {
  SwarmDagOrchestrator,
  type SwarmBlackboardEntry,
  type SwarmDagNode,
  type SwarmEventPayload,
  type SwarmFileLockRecord,
  type SwarmLaneInput,
  type SwarmNodeRole,
  type SwarmNodeStatus,
  type SwarmRunRecord,
} from './swarmOrchestrator.ts';

export {
  CODING_AGENT_MODEL,
  CodingAgentEvalArena,
  CodingAgentOrchestrator,
  CodingToolSandbox,
  DEFAULT_POLICY_GUARD_CONFIG,
  EVAL_BENCHMARK_CASES,
  ForgeDurableStore,
  GEMINI_CODING_MODEL,
  LocalMcpBroker,
  PipelineOrchestrator,
  STARTER_CARTRIDGE_CATALOG,
  SUB_AGENT_REGISTRY,
  SwarmDagOrchestrator,
  buildPortableCartridgeFromStore,
  computeCartridgeChecksum,
  allowlistedCheckNames,
  countDiffLines,
  evaluatePatchPolicy,
  executeDualProviderTurn,
  isAllowlistedCheckName,
  getDualProvidersStatus,
  matchPolicyGlob,
  sealCartridgePack,
  verifyCartridgePack,
};

export type {
  AgentSkillRecord,
  AllowlistedCheckName,
  DualProviderId,
  DurableEvalReplayRecord,
  DurableEvalRunRecord,
  DurablePatchBatchRecord,
  DurablePatchRecord,
  DurablePipelineRecord,
  DurableSessionRecord,
  EvalBenchmarkCaseSpec,
  EvalCaseResult,
  EvalProviderId,
  EvalProviderScorecardEntry,
  EvalReplayStep,
  EvalRunMode,
  LaunchPipelineInput,
  LiveForgeEvent,
  McpJsonRpcRequest,
  McpJsonRpcResponse,
  McpServerRecord,
  OfflineWorkspaceSnapshot,
  OtelSpanEmitter,
  PipelineRunStatus,
  PipelineStageArtifact,
  PipelineStageStatus,
  PolicyEvaluationResult,
  PolicyGuardConfig,
  PortableCartridgePack,
  ProviderStatusInfo,
  RunEvalSuiteInput,
  StarterCartridgeCatalogEntry,
  SwarmBlackboardEntry,
  SwarmDagNode,
  SwarmEventPayload,
  SwarmFileLockRecord,
  SwarmLaneInput,
  SwarmNodeRole,
  SwarmNodeStatus,
  SwarmRunRecord,
};

export interface CodingAgentSyncReport {
  edgeUrl: string;
  oidcAuthenticated: boolean;
  subject: string | null;
  tasksSynced: number;
  otelSpansAccepted: number;
  otelMetricsAccepted: number;
  dxSummary: unknown;
}

/**
 * Runs a full Coding Agent -> Control Plane sync cycle:
 * 1. OIDC PKCE S256 Authorization Code + Token Exchange
 * 2. Push indexed `brain/tasks/*` with monotonic HLC timestamps
 * 3. Emit OTLP/HTTP traces & DX metrics (`agent.turn.duration_ms`, `agent.tokens.total`)
 */
export async function runCodingAgentEdgeSync(options?: {
  edgeUrl?: string;
  brainDir?: string;
  demoUserId?: string;
}): Promise<CodingAgentSyncReport> {
  const startedMs = Date.now();
  const edgeUrl = (
    options?.edgeUrl ??
    process.env.CRAFT_EDGE_URL ??
    'http://localhost:3000/api/control-plane'
  ).replace(/\/+$/, '');
  const brainDir = options?.brainDir ?? path.resolve(process.cwd(), 'brain');

  const { index } = buildBrainIndex(brainDir);
  const hlc = new HybridLogicalClock('coding-agent-cli');

  // Single-gate SDK configured to target the active edge/control-plane URL
  const sdk = createCraftSdk({
    baseUrl: edgeUrl,
    controlPlanePrefix: '',
  });

  // 1. Authenticate via OIDC PKCE S256
  const codeVerifier = crypto.randomBytes(32).toString('hex');
  const codeChallenge = computePkceS256(codeVerifier);
  // The redirect is the one the contract registers for this client.
  //
  // It was an address that nothing listens on and that the contract does
  // not register, so the control plane refused the authorization — the
  // coding agent could never sign in.
  const redirectUri = 'craft://callback';

  const { code } = await sdk.controlPlane.oidcAuthorize({
    clientId: 'craft-coding-agent-tui',
    redirectUri,
    codeChallenge,
    codeChallengeMethod: 'S256',
    scope: 'openid profile craft:role craft:brain:read craft:brain:write craft:otel:write',
    demoUserId: options?.demoUserId ?? 'usr-mina',
  });

  const tokens = await sdk.controlPlane.oidcExchangeToken({
    code,
    clientId: 'craft-coding-agent-tui',
    redirectUri,
    codeVerifier,
  });
  sdk.auth.setToken(tokens.access_token);

  let userinfo: { sub: string; role: string } | null = null;
  try {
    const info = await sdk.controlPlane.oidcUserinfo(tokens.access_token);
    userinfo = { sub: info.sub, role: info.role };
  } catch {
    userinfo = null;
  }

  // 2. Push indexed brain tasks to Control Plane
  const syncedTasks = index.tasks.map((t) => ({
    taskId: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    domain: t.domain,
    worldSlug: t.worldSlug,
    owner: t.owner,
    dependsOn: t.dependsOn,
    tags: t.tags,
    contentHash: t.contentHash,
    hlc: hlc.tick(),
    deviceId: 'coding-agent-cli',
    updatedAt: t.updatedAt,
  }));

  const pushJson = await sdk.controlPlane.pushBrainTasks(
    { tasks: syncedTasks },
    tokens.access_token
  );

  // 3. Emit OTLP/HTTP Traces & Metrics to DX Tracker
  const durationMs = Math.max(1, Date.now() - startedMs);
  const traceJson = await sdk.controlPlane.ingestTraces(
    {
      resourceSpans: [
        {
          resource: {
            attributes: [{ key: 'service.name', value: { stringValue: 'craft-coding-agent' } }],
          },
          scopeSpans: [
            {
              spans: [
                {
                  name: 'agent.turn.brain_sync',
                  durationMs,
                  status: { code: 'OK' },
                  attributes: [
                    { key: 'brain.tasks.synced', value: { intValue: pushJson.applied } },
                    { key: 'brain.checksum', value: { stringValue: index.checksum } },
                  ],
                },
                {
                  name: 'agent.tool.oidc_pkce',
                  durationMs: Math.round(durationMs * 0.35),
                  status: { code: 'OK' },
                },
              ],
            },
          ],
        },
      ],
    },
    tokens.access_token
  );

  const metricJson = await sdk.controlPlane.ingestMetrics(
    {
      metrics: [
        {
          serviceName: 'craft-coding-agent',
          name: 'agent.turn.duration_ms',
          value: durationMs,
          unit: 'ms',
        },
        // The count of the tokens is the count that was measured.
        //
        // The metric carried a number of its own — so the dashboard of
        // the workspace showed a count of tokens that was never
        // measured, and it was the same number every time. This path
        // does not run a turn of the provider, so it has no count to
        // report — and it says so.
        {
          serviceName: 'craft-coding-agent',
          name: 'agent.tokens.total',
          value: 0,
          unit: 'tokens',
        },
      ],
    },
    tokens.access_token
  );

  let dxSummary: unknown = null;
  try {
    dxSummary = await sdk.controlPlane.getDxSummary();
  } catch {
    dxSummary = null;
  }

  return {
    edgeUrl,
    oidcAuthenticated: Boolean(userinfo),
    subject: userinfo?.sub ?? null,
    tasksSynced: pushJson.applied,
    otelSpansAccepted: traceJson.acceptedSpans,
    otelMetricsAccepted: metricJson.acceptedMetrics,
    dxSummary,
  };
}

function renderAsciiDashboard(brainDir: string) {
  const { index, graph } = buildBrainIndex(brainDir);
  const providers = getDualProvidersStatus();
  const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
  const snap = orchestrator.getStatusSnapshot();

  console.log('========================================================================');
  console.log(' CRAFT FORGE LOOM · LOCAL-FIRST CODING AGENT & STARTER MCP RUNTIME');
  console.log('========================================================================');
  console.log(
    ` Providers: ${providers.map((p) => `${p.id}(${p.configured ? 'READY' : 'UNCONFIGURED'}:${p.model})`).join(' | ')}`
  );
  console.log(
    ` Sub-Agents: ${Object.keys(SUB_AGENT_REGISTRY).join(', ')} | MCP Servers: ${snap.mcpServers.length} | Skills: ${snap.skills.length}`
  );
  console.log(
    ` Policy Guard: maxDiff=${snap.policy.maxDiffLinesPerPatch} | autoVerify=${snap.policy.autoVerifyOnApprove} | autoRollback=${snap.policy.autoRollbackOnFail}`
  );
  console.log(
    ` Brain Tasks: ${index.stats.totalTasks} | ADRs: ${index.stats.decisionsCount} | Packs: ${index.stats.contextPacksCount} | Cycles: ${graph.cycles.length}`
  );
  console.log(` Ready Queue: ${graph.readyQueue.join(', ') || '(none)'}`);
  console.log('------------------------------------------------------------------------');
  for (const t of index.tasks) {
    console.log(
      ` [${t.priority}] ${t.id} (${t.status.padEnd(11)}) · ${t.worldSlug.padEnd(14)} · ${t.title}`
    );
  }
  console.log('------------------------------------------------------------------------');
  console.log(' Commands: status | sync | verify | pipeline "<goal>" | doctor');
  console.log('           run [--provider gemini|openai-compatible] "<prompt>" | mcp | skills | policy | snapshot');
  console.log('========================================================================');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cmd = process.argv[2] ?? 'status';
  const brainDir = path.resolve(process.cwd(), 'brain');

  if (cmd === 'sync') {
    runCodingAgentEdgeSync({ brainDir })
      .then((report) => {
        console.log(JSON.stringify(report, null, 2));
      })
      .catch((err) => {
        console.error('[coding-agent] Sync failed:', err);
        process.exit(1);
      });
  } else if (cmd === 'verify') {
    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
    orchestrator
      .runVerifierPipeline({ checks: ['boundaries', 'brain_verify'] })
      .then((session) => {
        console.log(JSON.stringify(session, null, 2));
        if (session.status === 'failed') process.exit(1);
      })
      .catch((err) => {
        console.error('[coding-agent] Verifier pipeline failed:', err);
        process.exit(1);
      });
  } else if (cmd === 'run') {
    const rest = process.argv.slice(3);
    let provider: DualProviderId = 'gemini';
    const promptParts: string[] = [];
    for (let i = 0; i < rest.length; i += 1) {
      if (rest[i] === '--provider' && rest[i + 1]) {
        provider = rest[i + 1] === 'openai-compatible' ? 'openai-compatible' : 'gemini';
        i += 1;
      } else {
        promptParts.push(rest[i]);
      }
    }
    const prompt = promptParts.join(' ').trim();
    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
    orchestrator
      .runAutonomousCodingSession({ prompt, provider })
      .then((session) => {
        console.log(JSON.stringify(session, null, 2));
      })
      .catch((err) => {
        console.error('[coding-agent] Run failed:', err instanceof Error ? err.message : err);
        process.exit(1);
      });
  } else if (cmd === 'mcp') {
    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
    orchestrator.mcpBroker
      .handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      .then((res) => console.log(JSON.stringify(res, null, 2)));
  } else if (cmd === 'skills') {
    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
    console.log(JSON.stringify(orchestrator.store.listSkills(), null, 2));
  } else if (cmd === 'policy') {
    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
    console.log(JSON.stringify(orchestrator.store.getPolicy(), null, 2));
  } else if (cmd === 'pipeline') {
    const goal = process.argv.slice(3).join(' ').trim() || 'Audit polyglot foundation & verify Brain DAG';
    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
    orchestrator.pipelines
      .launchPipeline({ goal })
      .then((pipeline) => {
        console.log(JSON.stringify(pipeline, null, 2));
        if (pipeline.status === 'failed') process.exit(1);
      })
      .catch((err) => {
        console.error('[coding-agent] Pipeline failed:', err instanceof Error ? err.message : err);
        process.exit(1);
      });
  } else if (cmd === 'eval') {
    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
    orchestrator.evalArena
      .runEvaluationSuite({ mode: 'deterministic' })
      .then((run) => {
        console.log(JSON.stringify(run, null, 2));
        if (run.status === 'failed') process.exit(1);
      })
      .catch((err) => {
        console.error('[coding-agent] Eval Arena failed:', err instanceof Error ? err.message : err);
        process.exit(1);
      });
  } else if (cmd === 'doctor') {
    const report = runCraftDoctor();
    console.log(JSON.stringify(report, null, 2));
    if (report.overallStatus === 'fail') process.exit(1);
  } else if (cmd === 'snapshot') {
    const orchestrator = new CodingAgentOrchestrator({ workspaceRoot: process.cwd() });
    console.log(JSON.stringify(orchestrator.store.exportOfflineSnapshot(brainDir), null, 2));
  } else {
    renderAsciiDashboard(brainDir);
  }
}
