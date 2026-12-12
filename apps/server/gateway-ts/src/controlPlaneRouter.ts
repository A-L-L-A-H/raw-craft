import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import {
  buildBrainIndex,
  deleteBrainTaskMarkdown,
  upsertBrainTaskMarkdown,
  type BrainTaskUpsertInput,
} from '@craft/brain-engine';
import { getContractParitySummary } from '@craft/contracts';
import { defaultComputeBridge, type LedgerEntryInput } from '@craft/compute-bridge';
import { HybridLogicalClock, type SyncMutation } from '@craft/sync-client';
import type { CraftDatabase } from '../../../../src/server/db.ts';
import type { SyncedBrainTask } from '../../../edge-cloudflare/src/controlPlaneCore.ts';
import {
  CodingAgentOrchestrator,
  evaluatePatchPolicy,
  type AgentSkillRecord,
  type AllowlistedCheckName,
  type DualProviderId,
  type OfflineWorkspaceSnapshot,
  type PolicyGuardConfig,
  type PortableCartridgePack,
} from '../../../coding-agent/ts-cli/src/index.ts';
import { createSqliteControlPlaneEngine } from './controlPlaneStore.ts';
import { runCraftDoctor } from '../../../../tooling/craft-doctor.ts';

function getBearer(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

export function createControlPlaneRouter(db: CraftDatabase) {
  const router = express.Router();
  const { store, engine } = createSqliteControlPlaneEngine(db.raw);
  const sseClients = new Set<Response>();
  const brainHlc = new HybridLogicalClock('gateway-control-plane');

  const broadcastSse = (event: string, data: unknown) => {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  const codingAgent = new CodingAgentOrchestrator({
    workspaceRoot: process.cwd(),
    db: db.raw,
    onLiveEvent: (ev) => {
      broadcastSse('forge.event', ev);
    },
    emitter: {
      emitSpans: (spans) => {
        engine.ingestOtlpTraces({
          resourceSpans: [
            {
              resource: {
                attributes: [{ key: 'service.name', value: { stringValue: 'craft-coding-agent' } }],
              },
              scopeSpans: [
                {
                  spans: spans.map((sp) => ({
                    traceId: sp.traceId,
                    spanId: sp.spanId,
                    parentSpanId: sp.parentSpanId,
                    name: sp.name,
                    durationMs: sp.durationMs,
                    status: { code: sp.status },
                    attributes: Object.entries(sp.attributes).map(([key, value]) => ({
                      key,
                      value:
                        typeof value === 'number'
                          ? { intValue: Math.round(value) }
                          : { stringValue: String(value) },
                    })),
                  })),
                },
              ],
            },
          ],
        });
      },
      emitMetrics: (metrics) => {
        engine.ingestOtlpMetrics({ metrics });
      },
    },
  });

  /**
   * Helper verifying either a centralized OIDC JWT OR an active CRAFT Gateway session token.
   */
  const resolveCaller = (req: Request) => {
    const token = getBearer(req);
    if (!token) return null;
    const jwtClaims = engine.verifyJwt(token);
    if (jwtClaims) {
      return {
        id: jwtClaims.sub,
        email: jwtClaims.email,
        name: jwtClaims.name,
        role: jwtClaims.role,
        authType: 'oidc-jwt' as const,
      };
    }
    const session = db.auth.getSessionUser(token);
    if (session?.user) {
      return {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        role: session.user.role,
        authType: 'gateway-session' as const,
      };
    }
    return null;
  };

  // =========================================================================
  // 1. CENTRALIZED OIDC PROVIDER (Cloudflare Edge Mirror + Local Dev Parity)
  // =========================================================================
  router.get('/api/control-plane/.well-known/openid-configuration', (_req, res) => {
    res.json(engine.getDiscoveryDocument());
  });

  router.get('/api/control-plane/.well-known/jwks.json', (_req, res) => {
    res.json(engine.getJwksDocument());
  });

  router.post('/api/control-plane/oauth/authorize', (req, res) => {
    try {
      const caller = resolveCaller(req);
      const body = req.body as {
        clientId?: string;
        redirectUri?: string;
        codeChallenge?: string;
        codeChallengeMethod?: string;
        scope?: string;
        demoUserId?: string;
      };
      let user = caller;
      if (!user && body.demoUserId) {
        const demo = db.auth.demoLogin(body.demoUserId);
        user = {
          id: demo.user.id,
          email: demo.user.email,
          name: demo.user.name,
          role: demo.user.role,
          authType: 'gateway-session',
        };
      }
      if (!user) {
        res.status(401).json({ error: 'Authentication required to authorize OIDC client.' });
        return;
      }
      const issued = engine.issueAuthorizationCode({
        clientId: String(body.clientId ?? ''),
        redirectUri: String(body.redirectUri ?? ''),
        codeChallenge: String(body.codeChallenge ?? ''),
        codeChallengeMethod: body.codeChallengeMethod,
        scope: body.scope,
        user,
      });
      res.status(201).json(issued);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'OIDC authorize failed' });
    }
  });

  router.post('/api/control-plane/oauth/token', (req, res) => {
    try {
      const body = req.body as {
        code?: string;
        clientId?: string;
        redirectUri?: string;
        codeVerifier?: string;
      };
      const tokens = engine.exchangeCodeForTokens({
        code: String(body.code ?? ''),
        clientId: String(body.clientId ?? ''),
        redirectUri: String(body.redirectUri ?? ''),
        codeVerifier: String(body.codeVerifier ?? ''),
      });
      res.json(tokens);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'OIDC token exchange failed' });
    }
  });

  router.get('/api/control-plane/oauth/userinfo', (req, res) => {
    const token = getBearer(req);
    const claims = token ? engine.verifyJwt(token) : null;
    if (!claims) {
      res.status(401).json({ error: 'Invalid or expired OIDC access token.' });
      return;
    }
    res.json({
      sub: claims.sub,
      email: claims.email,
      name: claims.name,
      role: claims.role,
      scope: claims.scope,
      iss: claims.iss,
    });
  });

  // =========================================================================
  // 2. CENTRALIZED HMAC-SHA256 WEBHOOK HUB (SSRF-Guarded)
  // =========================================================================
  router.post('/api/control-plane/webhooks/endpoints', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'SecOps'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or SecOps may register webhooks.' });
      return;
    }
    try {
      const body = req.body as { workspaceId?: string; url?: string; events?: string[] };
      const result = engine.registerWebhookEndpoint({
        workspaceId: String(body.workspaceId ?? 'ws-studio-zero'),
        url: String(body.url ?? ''),
        events: Array.isArray(body.events) ? body.events.map(String) : ['brain.task.synced'],
      });
      await store.appendAuditEntry({
        workspaceId: result.endpoint.workspaceId,
        actorId: caller.id,
        action: 'webhook.endpoint.registered',
        target: result.endpoint.id,
        payload: { url: result.endpoint.url, events: result.endpoint.events },
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Webhook registration failed' });
    }
  });

  router.get('/api/control-plane/webhooks/endpoints', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const workspaceId = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    res.json({
      endpoints: store.listWebhookEndpoints(workspaceId).map(({ secret: _s, ...ep }) => ep),
    });
  });

  router.post('/api/control-plane/webhooks/dispatch', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = req.body as {
      workspaceId?: string;
      eventType?: string;
      payload?: Record<string, unknown>;
    };
    const out = engine.dispatchSignedWebhook({
      workspaceId: String(body.workspaceId ?? 'ws-studio-zero'),
      eventType: String(body.eventType ?? 'brain.task.synced'),
      payload: body.payload ?? {},
    });
    broadcastSse('webhook.dispatched', { eventType: body.eventType, count: out.deliveries.length });
    res.status(202).json(out);
  });

  router.post('/api/control-plane/webhooks/inbound/:source', (req, res) => {
    try {
      const source = String(req.params.source || 'external');
      const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
      const del = engine.receiveInboundWebhook({
        source,
        eventType: String(req.headers['x-craft-event'] ?? 'external.webhook'),
        timestamp: String(req.headers['x-craft-timestamp'] ?? ''),
        signatureHeader: String(req.headers['x-craft-signature-256'] ?? ''),
        rawBody,
      });
      res.json({ accepted: true, delivery: del });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Invalid signature' });
    }
  });

  router.get('/api/control-plane/webhooks/deliveries', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ deliveries: store.listWebhookDeliveries(50) });
  });

  // =========================================================================
  // 3. OPENTELEMETRY (OTel) DX TRACKER + BRAIN TASK SYNC
  // =========================================================================
  router.post('/api/control-plane/v1/traces', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Valid OIDC or session token required for OTel ingestion.' });
      return;
    }
    const result = engine.ingestOtlpTraces(req.body ?? {});
    broadcastSse('otel.traces', result);
    res.status(202).json(result);
  });

  router.post('/api/control-plane/v1/metrics', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Valid OIDC or session token required for OTel metrics.' });
      return;
    }
    const result = engine.ingestOtlpMetrics(req.body ?? {});
    res.status(202).json(result);
  });

  router.get('/api/control-plane/v1/dx/summary', (_req, res) => {
    res.json({
      edgeUpstreamConfigured: Boolean(process.env.CRAFT_EDGE_URL),
      ...store.getDxSummary(),
    });
  });

  router.post('/api/control-plane/v1/brain/sync/push', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required for Brain Task Sync.' });
      return;
    }
    const body = req.body as { tasks?: SyncedBrainTask[] };
    const tasks = Array.isArray(body.tasks) ? body.tasks : [];
    const result = engine.syncBrainTasksPush(tasks);
    await store.appendAuditEntry({
      workspaceId: 'ws-studio-zero',
      actorId: caller.id,
      action: 'brain.tasks.synced',
      target: 'brain/index.json',
      payload: { applied: result.applied, ignoredStale: result.ignoredStale },
    });
    broadcastSse('brain.synced', result);
    res.json({ synced: true, ...result });
  });

  router.get('/api/control-plane/v1/brain/sync/pull', (req, res) => {
    const sinceHlc = typeof req.query.sinceHlc === 'string' ? req.query.sinceHlc : undefined;
    const tasks = engine.syncBrainTasksPull(sinceHlc);
    res.json({ tasks, count: tasks.length });
  });

  router.get('/api/control-plane/v1/brain/status', (_req, res) => {
    const tasks = engine.syncBrainTasksPull();
    res.json({
      syncedTasksCount: tasks.length,
      dx: store.getDxSummary(),
      contracts: getContractParitySummary(),
    });
  });

  // =========================================================================
  // 4. LOCAL-FIRST HLC SYNC (Desktop Tauri + Mobile Tauri + Web) & SSE STREAM
  // =========================================================================
  router.post('/api/sync/push', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required for local-first sync push.' });
      return;
    }
    const body = req.body as { mutations?: SyncMutation[] };
    const mutations = Array.isArray(body.mutations) ? body.mutations : [];
    const out = await store.applyLocalFirstMutations(mutations);
    broadcastSse('sync.delta', { count: mutations.length, cursorHlc: out.cursorHlc });
    res.json(out);
  });

  router.get('/api/sync/pull', (req, res) => {
    const workspaceId = String(req.query.workspaceId ?? 'ws-studio-zero');
    const sinceHlc = typeof req.query.sinceHlc === 'string' ? req.query.sinceHlc : undefined;
    const limit = Number(req.query.limit ?? 100);
    res.json(store.pullLocalFirstDeltas(workspaceId, sinceHlc, limit));
  });

  router.get('/api/sync/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, contracts: getContractParitySummary() })}\n\n`);
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  // =========================================================================
  // 5. POLYGLOT COMPUTE BRIDGE & HASH-CHAINED AUDIT LEDGER
  // =========================================================================
  router.get('/api/compute/status', async (_req, res) => {
    const health = await defaultComputeBridge.checkHealth();
    res.json({
      mode: health.mode,
      activeEngine: health.activeEngine,
      rustReachable: health.rustReachable,
      rustUrl: health.rustUrl,
      contractChecksum: health.contractChecksum,
      checksumAligned: health.checksumAligned,
      latencyMs: health.latencyMs,
      endpoints: health.endpoints,
      contracts: getContractParitySummary(),
      auditChainHead: store.listAuditEntries(1)[0] ?? null,
    });
  });

  router.post('/api/compute/rbac/evaluate', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required for RBAC compute evaluation.' });
      return;
    }
    const body = req.body as { role?: string; worldSlug?: string; mode?: 'read' | 'write' };
    const role = String(body.role ?? caller.role);
    const worldSlug = String(body.worldSlug ?? 'headquarters');
    const mode = body.mode === 'write' ? 'write' : 'read';
    const result = await defaultComputeBridge.evaluateRbac({ role, worldSlug, mode });
    res.json(result);
  });

  router.post('/api/compute/reconcile', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required for ledger reconciliation.' });
      return;
    }
    const body = req.body as { entries?: LedgerEntryInput[] };
    const entries = Array.isArray(body.entries) ? body.entries : [];
    const result = await defaultComputeBridge.reconcileLedger(entries);
    res.json(result);
  });

  router.post('/api/compute/workflow/plan', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required for workflow planning.' });
      return;
    }
    const body = req.body as { code?: string };
    const code = String(body.code ?? 'A').trim();
    const plan = await defaultComputeBridge.buildWorkflowPlan(code);
    if (!plan) {
      res.status(404).json({ error: `Workflow '${code}' not found in central contract.` });
      return;
    }
    res.json(plan);
  });

  router.post('/api/compute/graph/analyze', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required for constellation graph analysis.' });
      return;
    }
    const body = req.body as {
      edges?: Array<{ from: string; to: string }>;
      queueDepths?: Record<string, number>;
    };
    const edges = Array.isArray(body.edges) ? body.edges : [];
    const queueDepths =
      body.queueDepths && typeof body.queueDepths === 'object' ? body.queueDepths : {};
    const result = await defaultComputeBridge.analyzeConstellation(edges, queueDepths);
    res.json(result);
  });

  router.post('/api/compute/benchmark', async (_req, res) => {
    const report = await defaultComputeBridge.runParitySelfTest();
    res.json(report);
  });

  router.get('/api/desktop/harness', async (_req, res) => {
    const rootDir = process.cwd();
    const tauriConfPath = path.join(rootDir, 'apps', 'desktop', 'src-tauri', 'tauri.conf.json');
    const tauriSrcDir = path.join(rootDir, 'apps', 'desktop', 'src-tauri', 'src');
    const tuiSrcDir = path.join(rootDir, 'apps', 'coding-agent', 'rust-tui', 'src');
    const computeHealth = await defaultComputeBridge.checkHealth();

    let tauriProductName = 'CRAFT 99 Bellum';
    let tauriDevUrl = 'http://localhost:3000';
    let tauriCsp = '';
    if (fs.existsSync(tauriConfPath)) {
      const conf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8')) as {
        productName?: string;
        build?: { devUrl?: string };
        app?: { security?: { csp?: string } };
      };
      tauriProductName = conf.productName ?? tauriProductName;
      tauriDevUrl = conf.build?.devUrl ?? tauriDevUrl;
      tauriCsp = conf.app?.security?.csp ?? '';
    }

    const desktopModules = ['lib.rs', 'outbox.rs', 'agent_bridge.rs'].filter((f) =>
      fs.existsSync(path.join(tauriSrcDir, f))
    );
    const tuiModules = ['main.rs', 'app.rs', 'sse.rs', 'ui.rs'].filter((f) =>
      fs.existsSync(path.join(tuiSrcDir, f))
    );
    const packagesDir = path.join(rootDir, 'packages');
    const packages = fs.existsSync(packagesDir)
      ? fs
          .readdirSync(packagesDir, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => `@craft/${d.name}`)
          .sort()
      : [];

    res.json({
      contractChecksum: computeHealth.contractChecksum,
      gatewayUrl: tauriDevUrl,
      rustComputeUrl: computeHealth.rustUrl ?? 'http://localhost:4000',
      computeMode: computeHealth.activeEngine,
      rustReachable: computeHealth.rustReachable,
      desktop: {
        runtime: 'craft-tauri-v2-local-first',
        productName: tauriProductName,
        modules: desktopModules,
        localComputeAllowedInCsp: tauriCsp.includes('localhost:4000'),
        localGatewayAllowedInCsp: tauriCsp.includes('localhost:3000'),
        commands: [
          'desktop_runtime_info',
          'outbox_enqueue_mutation',
          'outbox_list_pending',
          'outbox_mark_synced',
          'forge_fetch_agent_status',
          'forge_dispatch_pipeline',
          'forge_resume_pipeline',
          'forge_run_doctor',
          'forge_list_patch_batches',
          'forge_stage_patch_batch',
          'forge_approve_patch_batch',
          'forge_reject_patch_batch',
          'forge_rollback_patch_batch',
          'forge_list_cartridge_catalog',
          'forge_install_starter_cartridge',
          'forge_export_cartridge_pack',
          'forge_import_cartridge_pack',
          'compute_probe_sidecar',
        ],
      },
      surfaces: [
        {
          id: 'web-workbench',
          name: 'Web Workbench (Forge Loom)',
          transport: 'HTTP + Live SSE (/api/control-plane/agent/stream)',
          status: 'active',
          capabilities:
            'Sessions, 4-Stage Pipeline Baton, Atomic Batches + Collective Rollback, Offline Cartridge Marketplace, Brain DAG, MCP, Doctor',
        },
        {
          id: 'rust-ratatui-tui',
          name: 'Rust Ratatui TUI v2',
          transport: 'Tokio Non-Blocking SSE + JSON Control Plane',
          status: tuiModules.length === 4 ? 'parity-ready' : 'partial',
          capabilities: `${tuiModules.length}/4 modular Rust files (${tuiModules.join(', ')}) · 4 Tabs + Atomic Batch HITL + Offline Cartridges + Pipeline Resume`,
        },
        {
          id: 'tauri-desktop',
          name: 'Desktop Tauri v2 Harness',
          transport: 'Local SQLite Outbox + HLC + Gateway/Sidecar Bridge',
          status: desktopModules.length === 3 ? 'parity-ready' : 'partial',
          capabilities: `${desktopModules.length}/3 modular Rust files (${desktopModules.join(', ')}) · Local CSP + 18 Parity Commands (Batches + Cartridges + Pipeline)`,
        },
      ],
      isolatedPackages: packages,
    });
  });

  router.get('/api/audit/chain', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'SecOps'].includes(caller.role)) {
      res.status(403).json({ error: 'Audit chain requires Admin, Director, or SecOps role.' });
      return;
    }
    res.json({ entries: store.listAuditEntries(100) });
  });

  // =========================================================================
  // 6. CRAFT FORGE LOOM: CODING AGENT, SSE STREAM, AUTO-VERIFY & ROLLBACK
  // =========================================================================
  router.get('/api/control-plane/agent/status', (_req, res) => {
    res.json(codingAgent.getStatusSnapshot());
  });

  router.get('/api/control-plane/agent/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        ok: true,
        providers: codingAgent.getStatusSnapshot().providers,
        timestamp: new Date().toISOString(),
      })}\n\n`
    );
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  router.post('/api/control-plane/agent/verify', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to invoke Verifier Sub-Agent.' });
      return;
    }
    try {
      const body = req.body as {
        checks?: AllowlistedCheckName[];
        taskId?: string;
        inspectQuery?: string;
        pinnedFiles?: string[];
      };
      const allowedSet = new Set<AllowlistedCheckName>([
        'lint',
        'boundaries',
        'brain_verify',
        'contracts_test',
        'git_status',
        'git_diff',
      ]);
      const checks = Array.isArray(body.checks)
        ? body.checks.filter((c): c is AllowlistedCheckName => allowedSet.has(c))
        : undefined;
      const session = await codingAgent.runVerifierPipeline({
        checks,
        taskId: body.taskId,
        inspectQuery: body.inspectQuery,
        pinnedFiles: Array.isArray(body.pinnedFiles) ? body.pinnedFiles.map(String) : undefined,
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.verifier.executed',
        target: session.id,
        payload: { status: session.status, durationMs: session.durationMs },
      });
      broadcastSse('agent.session', { id: session.id, status: session.status });
      res.status(201).json({ session, dx: store.getDxSummary() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Verifier pipeline failed' });
    }
  });

  router.post('/api/control-plane/agent/sessions', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'Operator'].includes(caller.role)) {
      res.status(403).json({ error: 'Authorized operator role required to launch Coding Agent.' });
      return;
    }
    try {
      const body = req.body as {
        prompt?: string;
        provider?: DualProviderId;
        taskId?: string;
        pinnedFiles?: string[];
      };
      const provider: DualProviderId =
        body.provider === 'openai-compatible' ? 'openai-compatible' : 'gemini';
      const session = await codingAgent.runAutonomousCodingSession({
        prompt: String(body.prompt ?? ''),
        provider,
        taskId: body.taskId ?? null,
        pinnedFiles: Array.isArray(body.pinnedFiles) ? body.pinnedFiles.map(String) : [],
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.session.completed',
        target: session.id,
        payload: {
          provider,
          status: session.status,
          subAgents: session.subAgentRuns.length,
          stagedPatches: session.stagedPatchIds.length,
        },
      });
      broadcastSse('agent.session', { id: session.id, status: session.status });
      res.status(201).json({
        session,
        stagedPatches: codingAgent.store.listPatches(40),
        dx: store.getDxSummary(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Coding Agent session failed';
      const status =
        message.includes('GEMINI_API_KEY') || message.includes('CRAFT_OPENAI_BASE_URL') ? 503 : 400;
      res.status(status).json({ error: message });
    }
  });

  router.post('/api/control-plane/agent/patches/stage', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or Engineer may stage code patches.' });
      return;
    }
    try {
      const body = req.body as {
        filePath?: string;
        oldSnippet?: string;
        newSnippet?: string;
        rationale?: string;
        subAgent?: string;
      };
      const patch = codingAgent.stageDurablePatch({
        sessionId: 'manual-workbench',
        subAgent: String(body.subAgent || 'coder'),
        filePath: String(body.filePath ?? ''),
        oldSnippet: String(body.oldSnippet ?? ''),
        newSnippet: String(body.newSnippet ?? ''),
        rationale: String(body.rationale ?? 'Workbench staged surgical patch'),
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.patch.staged',
        target: patch.filePath,
        payload: { patchId: patch.id, allowed: patch.policyEval?.allowed ?? true },
      });
      res.status(201).json({ patch });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Patch staging failed' });
    }
  });

  router.post('/api/control-plane/agent/patches/:id/approve', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or Engineer may approve code patches.' });
      return;
    }
    try {
      const result = await codingAgent.approveAndVerifyPatch(String(req.params.id), {
        id: caller.id,
        role: caller.role,
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: result.autoRolledBack ? 'agent.patch.auto_rolled_back' : 'agent.patch.approved',
        target: result.patch.filePath,
        payload: {
          patchId: result.patch.id,
          autoRolledBack: result.autoRolledBack,
          verifyChecks: result.patch.verifyResults.length,
        },
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Patch approval failed' });
    }
  });

  router.post('/api/control-plane/agent/patches/:id/reject', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or Engineer may reject code patches.' });
      return;
    }
    try {
      const patch = codingAgent.rejectPatch(String(req.params.id), caller.id);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.patch.rejected',
        target: patch.filePath,
        payload: { patchId: patch.id },
      });
      res.json({ patch });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Patch rejection failed' });
    }
  });

  router.post('/api/control-plane/agent/patches/:id/rollback', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or Engineer may rollback patches.' });
      return;
    }
    try {
      const body = req.body as { reason?: string };
      const patch = codingAgent.rollbackAppliedPatch(
        String(req.params.id),
        caller.id,
        typeof body?.reason === 'string' ? body.reason : undefined
      );
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.patch.rolled_back',
        target: patch.filePath,
        payload: { patchId: patch.id, reason: patch.rollbackReason },
      });
      res.json({ patch });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Patch rollback failed' });
    }
  });

  // === ATOMIC MULTI-FILE PATCH BATCHES ===
  router.get('/api/control-plane/agent/batches', (_req, res) => {
    res.json({ batches: codingAgent.store.listPatchBatches(30) });
  });

  router.post('/api/control-plane/agent/batches/stage', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or Engineer may stage atomic patch batches.' });
      return;
    }
    try {
      const body = req.body as {
        title?: string;
        subAgent?: string;
        edits?: Array<{
          filePath: string;
          oldSnippet: string;
          newSnippet: string;
          rationale?: string;
        }>;
      };
      const result = codingAgent.stagePatchBatch({
        title: String(body.title || 'Atomic multi-file refactor batch'),
        sessionId: 'manual-workbench',
        subAgent: String(body.subAgent || 'coder'),
        edits: Array.isArray(body.edits) ? body.edits : [],
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.batch.staged',
        target: result.batch.id,
        payload: { title: result.batch.title, files: result.batch.filePaths },
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Atomic batch staging failed' });
    }
  });

  router.post('/api/control-plane/agent/batches/:id/approve', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or Engineer may approve atomic patch batches.' });
      return;
    }
    try {
      const result = await codingAgent.approveAndVerifyPatchBatch(String(req.params.id), {
        id: caller.id,
        role: caller.role,
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: result.autoRolledBack ? 'agent.batch.auto_rolled_back' : 'agent.batch.approved',
        target: result.batch.id,
        payload: {
          files: result.batch.filePaths,
          autoRolledBack: result.autoRolledBack,
          verifyChecks: result.batch.verifyResults.length,
        },
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Atomic batch approval failed' });
    }
  });

  router.post('/api/control-plane/agent/batches/:id/reject', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or Engineer may reject atomic patch batches.' });
      return;
    }
    try {
      const result = codingAgent.rejectPatchBatch(String(req.params.id), caller.id);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.batch.rejected',
        target: result.batch.id,
        payload: { files: result.batch.filePaths },
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Atomic batch reject failed' });
    }
  });

  router.post('/api/control-plane/agent/batches/:id/rollback', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or Engineer may rollback atomic patch batches.' });
      return;
    }
    try {
      const body = req.body as { reason?: string };
      const result = codingAgent.rollbackAppliedPatchBatch(
        String(req.params.id),
        caller.id,
        typeof body?.reason === 'string' ? body.reason : undefined
      );
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.batch.rolled_back',
        target: result.batch.id,
        payload: { files: result.batch.filePaths, reason: result.batch.rollbackReason },
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Atomic batch rollback failed' });
    }
  });

  // =========================================================================
  // 7. SANDBOXED LOCAL CODE EXPLORER (Tree, Line Reader, Workspace Grep)
  // =========================================================================
  router.get('/api/control-plane/explorer/tree', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to inspect workspace files.' });
      return;
    }
    try {
      const dir = typeof req.query.dir === 'string' && req.query.dir.trim() ? req.query.dir : '.';
      const raw = codingAgent.sandbox.listFiles(dir, 160);
      const prefix = raw.directory === '.' ? '' : `${raw.directory}/`;
      const seen = new Set<string>();
      const entries: Array<{ path: string; kind: 'file' | 'dir'; sizeBytes?: number }> = [];

      for (const item of raw.entries) {
        const isDir = item.endsWith('/');
        const clean = isDir ? item.slice(0, -1) : item;
        const remainder = prefix ? (clean.startsWith(prefix) ? clean.slice(prefix.length) : clean) : clean;
        if (!remainder || remainder.includes('/')) continue;
        if (seen.has(clean)) continue;
        seen.add(clean);
        entries.push({ path: clean, kind: isDir ? 'dir' : 'file' });
      }

      entries.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
        return a.path.localeCompare(b.path);
      });

      res.json({ directory: raw.directory, entries });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Tree listing failed' });
    }
  });

  router.get('/api/control-plane/explorer/file', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to read workspace files.' });
      return;
    }
    try {
      const filePath = typeof req.query.path === 'string' ? req.query.path : '';
      const startLine = Number(req.query.start ?? 1) || 1;
      const endLine = Number(req.query.end ?? 260) || 260;
      const raw = codingAgent.sandbox.readFile(filePath, startLine, endLine);
      const cleanContent = raw.content
        .split('\n')
        .map((ln) => ln.replace(/^\d+:\s?/, ''))
        .join('\n');
      res.json({ ...raw, content: cleanContent });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'File read failed' });
    }
  });

  router.get('/api/control-plane/explorer/grep', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to search workspace.' });
      return;
    }
    try {
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const dir = typeof req.query.dir === 'string' && req.query.dir.trim() ? req.query.dir : '.';
      const raw = codingAgent.sandbox.grepSearch(query, dir, 40);
      res.json({
        query: raw.query,
        matches: raw.matches.map((m) => ({
          filePath: m.file,
          line: m.line,
          preview: m.text,
        })),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Workspace grep failed' });
    }
  });

  // =========================================================================
  // 8. BUILT-IN STARTER MCP BROKER (JSON-RPC 2.0) & LOCAL SKILL MARKETPLACE
  // =========================================================================
  router.get('/api/control-plane/mcp/servers', (_req, res) => {
    res.json({ servers: codingAgent.store.listMcpServers() });
  });

  router.patch('/api/control-plane/mcp/servers/:id', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Admin, Director, or Engineer role required to configure MCP servers.' });
      return;
    }
    const existing = codingAgent.store.getMcpServer(String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: 'MCP server not found.' });
      return;
    }
    const body = req.body as { enabled?: boolean; assignedSubAgents?: string[] };
    const updated = codingAgent.store.saveMcpServer({
      ...existing,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled,
      assignedSubAgents: Array.isArray(body.assignedSubAgents)
        ? body.assignedSubAgents.map(String)
        : existing.assignedSubAgents,
    });
    await store.appendAuditEntry({
      workspaceId: 'ws-studio-zero',
      actorId: caller.id,
      action: 'mcp.server.updated',
      target: updated.uri,
      payload: { enabled: updated.enabled, assignedSubAgents: updated.assignedSubAgents },
    });
    res.json({ server: updated });
  });

  router.post('/api/control-plane/mcp/rpc', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to execute local MCP JSON-RPC calls.' });
      return;
    }
    const rpcRes = await codingAgent.mcpBroker.handleJsonRpc({
      jsonrpc: '2.0',
      id: req.body?.id ?? 1,
      method: req.body?.method === 'tools/call' ? 'tools/call' : 'tools/list',
      params: req.body?.params,
    });
    res.json(rpcRes);
  });

  router.get('/api/control-plane/skills', (_req, res) => {
    res.json({ skills: codingAgent.store.listSkills() });
  });

  router.post('/api/control-plane/skills', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Admin, Director, or Engineer role required to author skills.' });
      return;
    }
    try {
      const body = req.body as Partial<AgentSkillRecord>;
      const name = String(body.name ?? '').trim();
      const instructionPrompt = String(body.instructionPrompt ?? '').trim();
      if (!name || !instructionPrompt) {
        res.status(400).json({ error: 'Skill name and instructionPrompt are required.' });
        return;
      }
      const slug =
        String(body.slug ?? '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-') ||
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
      const created = codingAgent.store.saveSkill({
        id: `skill-${crypto.randomBytes(5).toString('hex')}`,
        slug,
        name,
        category:
          body.category &&
          ['architecture', 'security', 'verification', 'planning', 'ui-craft'].includes(body.category)
            ? body.category
            : 'architecture',
        version: String(body.version || '1.0.0'),
        description: String(body.description || name).trim(),
        instructionPrompt,
        requiredMcpUris: Array.isArray(body.requiredMcpUris) ? body.requiredMcpUris.map(String) : [],
        mountedSubAgents: Array.isArray(body.mountedSubAgents)
          ? body.mountedSubAgents.map(String)
          : ['coder'],
        safetyTier:
          body.safetyTier && ['read-only', 'staged-diff', 'governance'].includes(body.safetyTier)
            ? body.safetyTier
            : 'staged-diff',
        enabled: body.enabled ?? true,
        builtIn: false,
        updatedAt: new Date().toISOString(),
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'skill.created',
        target: created.slug,
        payload: { id: created.id, mountedSubAgents: created.mountedSubAgents },
      });
      res.status(201).json({ skill: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Skill creation failed' });
    }
  });

  router.patch('/api/control-plane/skills/:id', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Admin, Director, or Engineer role required to update skills.' });
      return;
    }
    const existing = codingAgent.store.getSkill(String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }
    const body = req.body as Partial<AgentSkillRecord>;
    const updated = codingAgent.store.saveSkill({
      ...existing,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      description:
        typeof body.description === 'string' ? body.description.trim() : existing.description,
      instructionPrompt:
        typeof body.instructionPrompt === 'string' && body.instructionPrompt.trim()
          ? body.instructionPrompt.trim()
          : existing.instructionPrompt,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled,
      mountedSubAgents: Array.isArray(body.mountedSubAgents)
        ? body.mountedSubAgents.map(String)
        : existing.mountedSubAgents,
    });
    res.json({ skill: updated });
  });

  router.delete('/api/control-plane/skills/:id', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Admin, Director, or Engineer role required to delete custom skills.' });
      return;
    }
    try {
      codingAgent.store.deleteCustomSkill(String(req.params.id));
      res.json({ deleted: true, id: String(req.params.id) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Skill delete failed' });
    }
  });

  // === PORTABLE SKILL & MCP CARTRIDGE MARKETPLACE ===
  router.get('/api/control-plane/cartridges/catalog', (_req, res) => {
    res.json({ catalog: codingAgent.store.listStarterCartridgeCatalog() });
  });

  router.post('/api/control-plane/cartridges/install', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Admin, Director, or Engineer role required to install cartridges.' });
      return;
    }
    try {
      const body = req.body as { packId?: string };
      const packId = String(body.packId ?? '').trim();
      const installed = codingAgent.store.installStarterCartridge(packId);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'cartridge.starter.installed',
        target: installed.packId,
        payload: installed,
      });
      res.status(201).json(installed);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Cartridge install failed' });
    }
  });

  router.get('/api/control-plane/cartridges/export', (req, res) => {
    const name = typeof req.query.name === 'string' ? req.query.name : undefined;
    const pack = codingAgent.store.exportCartridgePack(name);
    res.json(pack);
  });

  router.post('/api/control-plane/cartridges/import', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Admin, Director, or Engineer role required to import cartridges.' });
      return;
    }
    try {
      const pack = req.body as PortableCartridgePack;
      const imported = codingAgent.store.importCartridgePack(pack);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'cartridge.portable.imported',
        target: imported.packId,
        payload: imported,
      });
      res.status(201).json(imported);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Cartridge import rejected' });
    }
  });

  // =========================================================================
  // 9. POLICY GUARD (RULES-AS-CODE) & OFFLINE SHA-256 WORKSPACE SNAPSHOTS
  // =========================================================================
  router.get('/api/control-plane/policy', (_req, res) => {
    res.json({ policy: codingAgent.store.getPolicy() });
  });

  router.put('/api/control-plane/policy', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'SecOps'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin, Director, or SecOps may update Policy Guard rules.' });
      return;
    }
    const body = req.body as Partial<PolicyGuardConfig>;
    const current = codingAgent.store.getPolicy();
    const saved = codingAgent.store.savePolicy({
      ...current,
      protectedReadOnlyGlobs: Array.isArray(body.protectedReadOnlyGlobs)
        ? body.protectedReadOnlyGlobs.map((s) => String(s).trim()).filter(Boolean)
        : current.protectedReadOnlyGlobs,
      adminOnlyWriteGlobs: Array.isArray(body.adminOnlyWriteGlobs)
        ? body.adminOnlyWriteGlobs.map((s) => String(s).trim()).filter(Boolean)
        : current.adminOnlyWriteGlobs,
      maxDiffLinesPerPatch:
        typeof body.maxDiffLinesPerPatch === 'number'
          ? body.maxDiffLinesPerPatch
          : current.maxDiffLinesPerPatch,
      allowedApprovalRoles: Array.isArray(body.allowedApprovalRoles)
        ? body.allowedApprovalRoles.map(String)
        : current.allowedApprovalRoles,
      autoVerifyOnApprove:
        typeof body.autoVerifyOnApprove === 'boolean'
          ? body.autoVerifyOnApprove
          : current.autoVerifyOnApprove,
      autoRollbackOnFail:
        typeof body.autoRollbackOnFail === 'boolean'
          ? body.autoRollbackOnFail
          : current.autoRollbackOnFail,
      autoVerifyChecks: Array.isArray(body.autoVerifyChecks)
        ? (body.autoVerifyChecks.filter((c) =>
            ['lint', 'boundaries', 'brain_verify', 'contracts_test'].includes(String(c))
          ) as AllowlistedCheckName[])
        : current.autoVerifyChecks,
    });
    await store.appendAuditEntry({
      workspaceId: 'ws-studio-zero',
      actorId: caller.id,
      action: 'policy.guard.updated',
      target: 'forge_policy:default',
      payload: {
        maxDiffLinesPerPatch: saved.maxDiffLinesPerPatch,
        autoVerifyOnApprove: saved.autoVerifyOnApprove,
        autoRollbackOnFail: saved.autoRollbackOnFail,
      },
    });
    res.json({ policy: saved });
  });

  router.post('/api/control-plane/policy/evaluate', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to evaluate Policy Guard rules.' });
      return;
    }
    const body = req.body as { filePath?: string; unifiedDiff?: string; actorRole?: string };
    const policy = codingAgent.store.getPolicy();
    const evaluation = evaluatePatchPolicy(policy, {
      filePath: String(body.filePath ?? ''),
      unifiedDiff: String(body.unifiedDiff ?? ''),
      actorRole: body.actorRole || caller.role,
    });
    res.json({ evaluation });
  });

  router.get('/api/control-plane/snapshot/export', (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to export local workspace snapshot.' });
      return;
    }
    const brainDir = path.resolve(process.cwd(), 'brain');
    const snapshot = codingAgent.store.exportOfflineSnapshot(brainDir);
    res.json(snapshot);
  });

  router.post('/api/control-plane/snapshot/import', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director'].includes(caller.role)) {
      res.status(403).json({ error: 'Only Admin or Director may restore an offline workspace snapshot.' });
      return;
    }
    try {
      const snapshot = req.body as OfflineWorkspaceSnapshot;
      const result = codingAgent.store.importOfflineSnapshot(snapshot);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'snapshot.imported',
        target: snapshot.checksumSha256.slice(0, 16),
        payload: result.restored,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Snapshot import failed' });
    }
  });

  // =========================================================================
  // 10. VISUAL BRAIN TASK DAG DIRECT MARKDOWN CRUD + LOCAL SYNC
  // =========================================================================
  router.get('/api/control-plane/brain/dag', (_req, res) => {
    try {
      const brainDir = path.resolve(process.cwd(), 'brain');
      const compiled = buildBrainIndex(brainDir);
      res.json(compiled);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Brain DAG read failed' });
    }
  });

  router.post('/api/control-plane/brain/tasks', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'Operator'].includes(caller.role)) {
      res.status(403).json({ error: 'Authorized operator role required to edit Brain tasks.' });
      return;
    }
    try {
      const brainDir = path.resolve(process.cwd(), 'brain');
      const body = req.body as BrainTaskUpsertInput;
      const result = upsertBrainTaskMarkdown(brainDir, body);

      // Keep Control Plane SQLite table synchronized automatically
      const syncedTasks: SyncedBrainTask[] = result.index.tasks.map((t) => ({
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
        hlc: brainHlc.tick(),
        deviceId: 'craft-forge-loom-web',
        updatedAt: t.updatedAt,
      }));
      engine.syncBrainTasksPush(syncedTasks);

      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'brain.task.upserted',
        target: result.task.id,
        payload: { status: result.task.status, dependsOn: result.task.dependsOn },
      });
      broadcastSse('brain.synced', { taskId: result.task.id, checksum: result.index.checksum });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Brain task upsert failed' });
    }
  });

  router.delete('/api/control-plane/brain/tasks/:id', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Admin, Director, or Engineer role required to delete Brain tasks.' });
      return;
    }
    try {
      const brainDir = path.resolve(process.cwd(), 'brain');
      const result = deleteBrainTaskMarkdown(brainDir, String(req.params.id));
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'brain.task.deleted',
        target: result.deletedId,
        payload: { checksum: result.index.checksum },
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Brain task deletion failed' });
    }
  });

  router.post('/api/control-plane/v1/brain/sync/local', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to sync local Brain index.' });
      return;
    }
    try {
      const started = Date.now();
      const brainDir = path.resolve(process.cwd(), 'brain');
      const { index, graph } = buildBrainIndex(brainDir);
      const syncedTasks: SyncedBrainTask[] = index.tasks.map((t) => ({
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
        hlc: brainHlc.tick(),
        deviceId: 'craft-web-control-plane',
        updatedAt: t.updatedAt,
      }));
      const result = engine.syncBrainTasksPush(syncedTasks);
      const durationMs = Math.max(1, Date.now() - started);
      engine.ingestOtlpTraces({
        resourceSpans: [
          {
            resource: {
              attributes: [{ key: 'service.name', value: { stringValue: 'craft-brain-sync' } }],
            },
            scopeSpans: [
              {
                spans: [
                  {
                    name: 'brain.sync.local_to_control_plane',
                    durationMs,
                    status: { code: 'OK' },
                    attributes: [
                      { key: 'brain.tasks.applied', value: { intValue: result.applied } },
                      { key: 'brain.checksum', value: { stringValue: index.checksum } },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'brain.sync.local',
        target: 'brain/index.json',
        payload: { applied: result.applied, checksum: index.checksum },
      });
      broadcastSse('brain.synced', result);
      res.json({
        synced: true,
        applied: result.applied,
        ignoredStale: result.ignoredStale,
        checksum: index.checksum,
        readyQueue: graph.readyQueue,
        cycles: graph.cycles,
        tasks: engine.syncBrainTasksPull(),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Local brain sync failed' });
    }
  });

  // =========================================================================
  // 11. AUTONOMOUS 4-STAGE PIPELINE ORCHESTRATOR (WITH HITL CHECKPOINTS)
  // =========================================================================
  router.get('/api/control-plane/agent/pipelines', (_req, res) => {
    res.json({ pipelines: codingAgent.pipelines.listPipelines(25) });
  });

  router.post('/api/control-plane/agent/pipelines', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'Operator'].includes(caller.role)) {
      res.status(403).json({ error: 'Authorized operator role required to launch 4-stage pipelines.' });
      return;
    }
    try {
      const body = req.body as {
        goal?: string;
        taskId?: string | null;
        provider?: DualProviderId;
        pinnedFiles?: string[];
        checks?: AllowlistedCheckName[];
        stagePatch?: {
          filePath: string;
          oldSnippet: string;
          newSnippet: string;
          rationale: string;
        };
      };
      const pipeline = await codingAgent.pipelines.launchPipeline({
        goal: String(body?.goal ?? ''),
        taskId: body?.taskId ?? null,
        provider: body?.provider,
        pinnedFiles: Array.isArray(body?.pinnedFiles) ? body.pinnedFiles : [],
        checks: Array.isArray(body?.checks) ? body.checks : undefined,
        stagePatch: body?.stagePatch,
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.pipeline.launched',
        target: pipeline.id,
        payload: { status: pipeline.status, mode: pipeline.mode, goal: pipeline.goal.slice(0, 120) },
      });
      res.status(201).json({
        pipeline,
        stagedPatches: codingAgent.store.listPatches(40),
        dx: store.getDxSummary(),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Pipeline launch failed' });
    }
  });

  router.post('/api/control-plane/agent/pipelines/:id/resume', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Admin, Director, or Engineer role required to resume HITL pipelines.' });
      return;
    }
    try {
      const body = req.body as { checks?: AllowlistedCheckName[] };
      const pipeline = await codingAgent.pipelines.resumePipeline(
        String(req.params.id),
        { id: caller.id, role: caller.role },
        { checks: Array.isArray(body?.checks) ? body.checks : undefined }
      );
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.pipeline.resumed',
        target: pipeline.id,
        payload: { status: pipeline.status },
      });
      res.json({ pipeline, dx: store.getDxSummary() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Pipeline resume failed' });
    }
  });

  router.post('/api/control-plane/agent/pipelines/:id/abort', async (req, res) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      res.status(403).json({ error: 'Admin, Director, or Engineer role required to abort pipelines.' });
      return;
    }
    try {
      const body = req.body as { reason?: string };
      const pipeline = codingAgent.pipelines.abortPipeline(String(req.params.id), body?.reason);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.pipeline.aborted',
        target: pipeline.id,
        payload: { reason: pipeline.error },
      });
      res.json({ pipeline });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Pipeline abort failed' });
    }
  });

  // =========================================================================
  // 12. POLYGLOT MONOREPO DOCTOR DIAGNOSTIC ENGINE
  // =========================================================================
  router.get('/api/control-plane/doctor', (_req, res) => {
    try {
      const report = runCraftDoctor({ rootDir: process.cwd(), db: db.raw });
      res.json(report);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Monorepo doctor audit failed' });
    }
  });

  return { router, controlPlaneEngine: engine, controlPlaneStore: store, codingAgent };
}
