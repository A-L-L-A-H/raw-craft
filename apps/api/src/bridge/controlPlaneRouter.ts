import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ServerResponse } from 'node:http';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  buildBrainIndex,
  deleteBrainTaskMarkdown,
  upsertBrainTaskMarkdown,
  type BrainTaskUpsertInput,
} from '@craft/brain-engine';
import { defaultComputeBridge } from '@craft/compute-bridge';
import { SKILL_CATEGORIES } from '@craft/contracts';
import { HybridLogicalClock } from '@craft/sync-client';
import type { SyncedBrainTask } from '../../../edge-cloudflare/src/controlPlaneCore.ts';
import type { CraftDatabase } from '../db.ts';
import {
  CodingAgentOrchestrator,
  SwarmDagOrchestrator,
  allowlistedCheckNames,
  evaluatePatchPolicy,
  isAllowlistedCheckName,
  type AgentSkillRecord,
  type AllowlistedCheckName,
  type DualProviderId,
  type EvalProviderId,
  type EvalRunMode,
  type OfflineWorkspaceSnapshot,
  type PolicyGuardConfig,
  type PortableCartridgePack,
} from '../../../coding-agent/ts-cli/src/index.ts';
import { createSqliteControlPlaneEngine } from './controlPlaneStore.ts';
import { HybridEdgeSyncBridge } from './edgeSyncBridge.ts';
import { runCraftDoctor } from '../../../../tooling/craft-doctor.ts';
import {
  asParams,
  asQuery,
  getBearer,
  getBearerOrQueryToken,
  queryStr,
  type ControlPlaneBridgeContext,
} from './routes/bridgeContext.ts';
import { registerOidcWebhooksEdgeRoutes } from './routes/oidcWebhooksEdgeRoutes.ts';
import { registerSyncComputeRoutes } from './routes/syncComputeRoutes.ts';
import { registerSwarmRoutes } from './routes/swarmRoutes.ts';
import { registerRawBodyCapture } from './rawBody.ts';
import { replyWithError } from '../errors.ts';

/**
 * The root of the monorepo.
 *
 * The root used to be the working directory of the process — and in a
 * container the working directory is the folder of the data plane, so
 * every path of the workspace was looked for one folder too low: the
 * brain of the workspace was not there, the doctor read no file of the
 * monorepo, and the sandbox of the agent could not see the code it was
 * asked to change.
 *
 * So the root is resolved from the place of this module: it is in
 * `apps/api/src/bridge/`, and the root is four folders above it.
 */
const MONOREPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');



export function registerControlPlaneRoutes(fastify: FastifyInstance, db: CraftDatabase) {
  // The bytes of the body that arrived are kept, because a webhook is
  // signed over them.
  //
  // The hook runs before the parser of the body, so it sees the bytes as
  // they arrived — whichever parser reads them. The parser of the
  // framework is used as it is: it was replaced here, and a second parser
  // of the same kind was refused by the framework — so the router could
  // not keep the bytes on its own.
  registerRawBodyCapture(fastify);

  const { store, engine } = createSqliteControlPlaneEngine(db.raw, db.orm);
  const edgeBridge = new HybridEdgeSyncBridge({ db: db.raw, store, engine });
  /**
   * The subscribers of the stream of the changes.
   *
   * Every subscriber is held with the workspace it asked for, so a change
   * of one workspace is only told to the subscribers of that workspace.
   *
   * They used to be held on their own, so every subscriber was told about
   * every change — and a client of one workspace was told that changes
   * happened that it must not see.
   */
  const sseClients = new Map<ServerResponse, string | undefined>();
  const brainHlc = new HybridLogicalClock('gateway-control-plane');

  const broadcastSse = (event: string, data: unknown, workspaceId?: string) => {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const [res, subscriberWorkspace] of sseClients) {
      // A subscriber of no workspace hears everything; a subscriber of a
      // workspace hears only that workspace.
      if (
        workspaceId !== undefined &&
        subscriberWorkspace !== undefined &&
        subscriberWorkspace !== workspaceId
      ) {
        continue;
      }
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  const codingAgent = new CodingAgentOrchestrator({
    workspaceRoot: MONOREPO_ROOT,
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
  const resolveCaller = (req: FastifyRequest) => {
    const token = getBearer(req);
    if (token) {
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
      const session = db.resolveSession(token);
      if (session?.user) {
        return {
          id: session.user.id,
          email: session.user.email,
          name: session.user.name,
          role: session.user.role,
          authType: 'gateway-session' as const,
        };
      }
    }
    // The workspace of one operator on one machine.
    //
    // It is the workspace BEFORE an administrator is claimed — and not
    // the mode of the identity. The auth of the workspace is always
    // there, so the mode of the identity says nothing about whether a
    // password has been set.
    //
    // It used to be the mode of the identity — so a workspace that had
    // been claimed still behaved as though nobody had claimed it, and
    // every route of it answered whoever asked.
    if (!db.getIdentityStatus().claimed) {
      return {
        id: 'solo-local',
        email: 'solo@local.craft',
        name: 'Solo Operator',
        role: 'Admin' as const,
        authType: 'gateway-session' as const,
      };
    }
    return null;
  };

  /**
   * The caller of a stream.
   *
   * A stream is opened by the browser, and the browser cannot name the
   * caller — an `EventSource` sends no header of its own. So the token
   * travels in the address of the stream, the way it travels in the
   * address of the authorization of the OAuth flow.
   *
   * It is a stream alone that reads the token from the address — so a
   * route that is not a stream keeps reading the header alone, and a
   * token in an address of a request that is not a stream buys nothing.
   */
  const resolveStreamCaller = (req: FastifyRequest) => {
    const token = getBearerOrQueryToken(req);
    if (token) {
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
      const session = db.resolveSession(token);
      if (session?.user) {
        return {
          id: session.user.id,
          email: session.user.email,
          name: session.user.name,
          role: session.user.role,
          authType: 'gateway-session' as const,
        };
      }
    }
    // The workspace of one operator on one machine has no session to ask
    // for — and the stream of such a workspace is opened without one, the
    // way every other route of it is answered.
    // The workspace of one operator on one machine.
    //
    // It is the workspace BEFORE an administrator is claimed — and not
    // the mode of the identity. The auth of the workspace is always
    // there, so the mode of the identity says nothing about whether a
    // password has been set.
    //
    // It used to be the mode of the identity — so a workspace that had
    // been claimed still behaved as though nobody had claimed it, and
    // every route of it answered whoever asked.
    if (!db.getIdentityStatus().claimed) {
      return {
        id: 'solo-local',
        email: 'solo@local.craft',
        name: 'Solo Operator',
        role: 'Admin' as const,
        authType: 'gateway-session' as const,
      };
    }
    return null;
  };

  const swarmOrchestrator = new SwarmDagOrchestrator({
    db: db.raw,
    workspaceRoot: MONOREPO_ROOT,
    onEvent: (ev) => {
      broadcastSse('swarm.event', ev);
    },
  });

  const bridgeCtx: ControlPlaneBridgeContext = {
    db,
    store,
    engine,
    edgeBridge,
    codingAgent,
    swarmOrchestrator,
    sseClients,
    broadcastSse,
    resolveCaller,
    resolveStreamCaller,
  };

  // Modular Domain Route Plugins (OIDC/Webhooks/OTel/Edge, Sync/Compute/Audit, Parallel Swarm DAG)
  registerOidcWebhooksEdgeRoutes(fastify, bridgeCtx);
  registerSyncComputeRoutes(fastify, bridgeCtx);
  registerSwarmRoutes(fastify, bridgeCtx);

  // Desktop / Tauri / Ratatui TUI 3-Surface Harness Manifest

  fastify.get('/api/desktop/harness', async (_req, reply) => {
    const rootDir = MONOREPO_ROOT;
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

    return reply.send({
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
          'forge_sign_in',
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



  // =========================================================================
  // 6. CRAFT FORGE LOOM: CODING AGENT, SSE STREAM, AUTO-VERIFY & ROLLBACK
  // =========================================================================
  fastify.get('/api/control-plane/agent/status', (req, reply) => {
    // The status carries the work of the workspace: the patches that are
    // staged, the sessions, the skills and the servers.
    //
    // It used to be served to anybody — so the contents of the diffs
    // that were waiting to be applied were read by anybody who asked.
    if (!resolveCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to read the agent status.' });
    }
    return reply.send(codingAgent.getStatusSnapshot());
  });

  fastify.get('/api/control-plane/agent/stream', (req, reply) => {
    // The stream carries the state of the agent.
    //
    // The caller of a stream may be a browser — which cannot name
    // itself — so the token of the caller travels in the address of the
    // stream.
    if (!resolveStreamCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to watch the agent.' });
    }
    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    reply.raw.write(
      `event: connected\ndata: ${JSON.stringify({
        ok: true,
        providers: codingAgent.getStatusSnapshot().providers,
        timestamp: new Date().toISOString(),
      })}\n\n`
    );
    // The subscriber is held with the workspace it asked for, so a change
    // of another workspace is never told to it.
    const query = (req.query ?? {}) as { workspaceId?: string };
    const subscriberWorkspace =
      typeof query.workspaceId === 'string' && query.workspaceId.trim()
        ? query.workspaceId.trim()
        : undefined;
    sseClients.set(reply.raw, subscriberWorkspace);
    req.raw.on('close', () => {
      sseClients.delete(reply.raw);
    });
  });

  fastify.post('/api/control-plane/agent/verify', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to invoke Verifier Sub-Agent.' });
    }
    try {
      const body = req.body as {
        checks?: AllowlistedCheckName[];
        taskId?: string;
        inspectQuery?: string;
        pinnedFiles?: string[];
      };
      // The checks are the ones of the allowlist.
      //
      // The list was written out again here — so a check of the
      // allowlist was refused by the route, and a check of the route
      // was refused by the sandbox.
      const allowedSet = new Set<AllowlistedCheckName>(
        allowlistedCheckNames() as AllowlistedCheckName[]
      );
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
      return reply.code(201).send({ session, dx: store.getDxSummary() });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Verifier pipeline failed' });
    }
  });

  fastify.post('/api/control-plane/agent/sessions', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'Operator'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Authorized operator role required to launch Coding Agent.' });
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
      return reply.code(201).send({
        session,
        stagedPatches: codingAgent.store.listPatches(40),
        dx: store.getDxSummary(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Coding Agent session failed';
      const status =
        message.includes('GEMINI_API_KEY') || message.includes('CRAFT_OPENAI_BASE_URL') ? 503 : 400;
      return reply.code(status).send({ error: message });
    }
  });

  fastify.post('/api/control-plane/agent/patches/stage', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or Engineer may stage code patches.' });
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
      return reply.code(201).send({ patch });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Patch staging failed' });
    }
  });

  fastify.post('/api/control-plane/agent/patches/:id/approve', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or Engineer may approve code patches.' });
    }
    try {
      const result = await codingAgent.approveAndVerifyPatch(String(asParams(req).id), {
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
      return reply.send(result);
    } catch (err) {
      // A patch that is not there is a 404 — and a mistake of the body is
      // still a 400.
      return replyWithError(reply, err, 'Patch approval failed');
    }
  });

  fastify.post('/api/control-plane/agent/patches/:id/reject', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or Engineer may reject code patches.' });
    }
    try {
      const patch = codingAgent.rejectPatch(String(asParams(req).id), caller.id);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.patch.rejected',
        target: patch.filePath,
        payload: { patchId: patch.id },
      });
      return reply.send({ patch });
    } catch (err) {
      // A patch that is not there is a 404 — and a mistake of the body is
      // still a 400.
      return replyWithError(reply, err, 'Patch rejection failed');
    }
  });

  fastify.post('/api/control-plane/agent/patches/:id/rollback', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or Engineer may rollback patches.' });
    }
    try {
      const body = req.body as { reason?: string };
      const patch = codingAgent.rollbackAppliedPatch(
        String(asParams(req).id),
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
      return reply.send({ patch });
    } catch (err) {
      // A patch that is not there is a 404 — and a mistake of the body is
      // still a 400.
      return replyWithError(reply, err, 'Patch rollback failed');
    }
  });

  // === ATOMIC MULTI-FILE PATCH BATCHES ===
  fastify.get('/api/control-plane/agent/batches', (req, reply) => {
    // The batches carry the diffs that were staged.
    if (!resolveCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to read the patch batches.' });
    }
    return reply.send({ batches: codingAgent.store.listPatchBatches(30) });
  });

  fastify.post('/api/control-plane/agent/batches/stage', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or Engineer may stage atomic patch batches.' });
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
      return reply.code(201).send(result);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Atomic batch staging failed' });
    }
  });

  fastify.post('/api/control-plane/agent/batches/:id/approve', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or Engineer may approve atomic patch batches.' });
    }
    try {
      const result = await codingAgent.approveAndVerifyPatchBatch(String(asParams(req).id), {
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
      return reply.send(result);
    } catch (err) {
      // A batch that is not there is a 404 — and a mistake of the body is
      // still a 400.
      return replyWithError(reply, err, 'Atomic batch approval failed');
    }
  });

  fastify.post('/api/control-plane/agent/batches/:id/reject', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or Engineer may reject atomic patch batches.' });
    }
    try {
      const result = codingAgent.rejectPatchBatch(String(asParams(req).id), caller.id);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.batch.rejected',
        target: result.batch.id,
        payload: { files: result.batch.filePaths },
      });
      return reply.send(result);
    } catch (err) {
      // A batch that is not there is a 404 — and a mistake of the body is
      // still a 400.
      return replyWithError(reply, err, 'Atomic batch reject failed');
    }
  });

  fastify.post('/api/control-plane/agent/batches/:id/rollback', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or Engineer may rollback atomic patch batches.' });
    }
    try {
      const body = req.body as { reason?: string };
      const result = codingAgent.rollbackAppliedPatchBatch(
        String(asParams(req).id),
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
      return reply.send(result);
    } catch (err) {
      // A batch that is not there is a 404 — and a mistake of the body is
      // still a 400.
      return replyWithError(reply, err, 'Atomic batch rollback failed');
    }
  });

  // =========================================================================
  // 7. SANDBOXED LOCAL CODE EXPLORER (Tree, Line Reader, Workspace Grep)
  // =========================================================================
  fastify.get('/api/control-plane/explorer/tree', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to inspect workspace files.' });
    }
    try {
      const dir = queryStr(req, 'dir')?.trim() || '.';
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

      return reply.send({ directory: raw.directory, entries });
    } catch (err) {
      // The inside of the server is not sent — the message of the error
      // carries the path of the machine.
      req.log.error({ err, route: '/api/control-plane/explorer/tree' }, 'the tree of the workspace could not be listed');
      return reply.code(400).send({
        error: 'The tree of the workspace could not be listed.',
        code: 'EXPLORER_TREE_FAILED',
      });
    }
  });

  fastify.get('/api/control-plane/explorer/file', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to read workspace files.' });
    }
    try {
      const filePath = queryStr(req, 'path') ?? '';
      const startLine = Number(asQuery(req).start ?? 1) || 1;
      const endLine = Number(asQuery(req).end ?? 260) || 260;
      const raw = codingAgent.sandbox.readFile(filePath, startLine, endLine);
      const cleanContent = raw.content
        .split('\n')
        .map((ln) => ln.replace(/^\d+:\s?/, ''))
        .join('\n');
      return reply.send({ ...raw, content: cleanContent });
    } catch (err) {
      // The inside of the server is not sent — the message of the error
      // carries the path of the machine.
      req.log.error({ err, route: '/api/control-plane/explorer/file' }, 'the file could not be read');
      return reply.code(400).send({
        error: 'The file could not be read.',
        code: 'EXPLORER_FILE_FAILED',
      });
    }
  });

  fastify.get('/api/control-plane/explorer/grep', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to search workspace.' });
    }
    try {
      const query = queryStr(req, 'q') ?? '';
      const dir = queryStr(req, 'dir')?.trim() || '.';
      const raw = codingAgent.sandbox.grepSearch(query, dir, 40);
      return reply.send({
        query: raw.query,
        matches: raw.matches.map((m) => ({
          filePath: m.file,
          line: m.line,
          preview: m.text,
        })),
      });
    } catch (err) {
      // The inside of the server is not sent — the message of the error
      // carries the path of the machine.
      req.log.error({ err, route: '/api/control-plane/explorer/grep' }, 'the workspace could not be searched');
      return reply.code(400).send({
        error: 'The workspace could not be searched.',
        code: 'EXPLORER_GREP_FAILED',
      });
    }
  });

  // =========================================================================
  // 8. BUILT-IN STARTER MCP BROKER (JSON-RPC 2.0) & LOCAL SKILL MARKETPLACE
  // =========================================================================
  fastify.get('/api/control-plane/mcp/servers', (req, reply) => {
    // The servers carry the addresses the agent talks to.
    if (!resolveCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to read the MCP servers.' });
    }
    return reply.send({ servers: codingAgent.store.listMcpServers() });
  });

  fastify.patch('/api/control-plane/mcp/servers/:id', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, or Engineer role required to configure MCP servers.' });
    }
    const existing = codingAgent.store.getMcpServer(String(asParams(req).id));
    if (!existing) {
      return reply.code(404).send({ error: 'MCP server not found.' });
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
    return reply.send({ server: updated });
  });

  fastify.post('/api/control-plane/mcp/rpc', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to execute local MCP JSON-RPC calls.' });
    }
    const rpcBody = (req.body ?? {}) as { id?: string | number; method?: string; params?: Record<string, unknown> };
    const rpcRes = await codingAgent.mcpBroker.handleJsonRpc({
      jsonrpc: '2.0',
      id: rpcBody.id ?? 1,
      method: rpcBody.method === 'tools/call' ? 'tools/call' : 'tools/list',
      params: rpcBody.params,
    });
    return reply.send(rpcRes);
  });

  fastify.get('/api/control-plane/skills', (req, reply) => {
    // The skills carry the instructions the agent follows.
    if (!resolveCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to read the skills.' });
    }
    return reply.send({ skills: codingAgent.store.listSkills() });
  });

  fastify.post('/api/control-plane/skills', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, or Engineer role required to author skills.' });
    }
    try {
      const body = req.body as Partial<AgentSkillRecord>;
      const name = String(body.name ?? '').trim();
      const instructionPrompt = String(body.instructionPrompt ?? '').trim();
      if (!name || !instructionPrompt) {
        return reply.code(400).send({ error: 'Skill name and instructionPrompt are required.' });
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
        // The categories are the ones the contract names.
        category:
          body.category && SKILL_CATEGORIES.includes(body.category) ? body.category : 'architecture',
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
      return reply.code(201).send({ skill: created });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Skill creation failed' });
    }
  });

  fastify.patch('/api/control-plane/skills/:id', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, or Engineer role required to update skills.' });
    }
    const existing = codingAgent.store.getSkill(String(asParams(req).id));
    if (!existing) {
      return reply.code(404).send({ error: 'Skill not found.' });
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
    return reply.send({ skill: updated });
  });

  fastify.delete('/api/control-plane/skills/:id', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, or Engineer role required to delete custom skills.' });
    }
    const id = String(asParams(req).id);
    // The skill has to be there to be deleted.
    //
    // It was not checked — so a skill that was not there was answered
    // with a 400 and a message that read like a bad request, while the
    // sibling that changes a skill answers a 404 for the very same
    // thing. A client cannot tell the two apart.
    if (!codingAgent.store.getSkill(id)) {
      return reply.code(404).send({ error: 'Skill not found.' });
    }
    try {
      codingAgent.store.deleteCustomSkill(id);
      return reply.send({ deleted: true, id });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Skill delete failed' });
    }
  });

  // === PORTABLE SKILL & MCP CARTRIDGE MARKETPLACE ===
  fastify.get('/api/control-plane/cartridges/catalog', (_req, reply) => {
    return reply.send({ catalog: codingAgent.store.listStarterCartridgeCatalog() });
  });

  fastify.post('/api/control-plane/cartridges/install', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, or Engineer role required to install cartridges.' });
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
      return reply.code(201).send(installed);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Cartridge install failed' });
    }
  });

  fastify.get('/api/control-plane/cartridges/export', (req, reply) => {
    // The pack carries the skills and the servers the agent talks to.
    //
    // The route asked nobody — so the pack was handed to anybody who
    // could reach the server, while the routes of the skills and of the
    // servers ask who the caller is.
    if (!resolveCaller(req)) {
      return reply
        .code(401)
        .send({ error: 'Authentication required to export the cartridges.' });
    }
    const name = queryStr(req, 'name');
    const pack = codingAgent.store.exportCartridgePack(name);
    return reply.send(pack);
  });

  fastify.post('/api/control-plane/cartridges/import', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, or Engineer role required to import cartridges.' });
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
      return reply.code(201).send(imported);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Cartridge import rejected' });
    }
  });

  // =========================================================================
  // 9. POLICY GUARD (RULES-AS-CODE) & OFFLINE SHA-256 WORKSPACE SNAPSHOTS
  // =========================================================================
  fastify.get('/api/control-plane/policy', (req, reply) => {
    // The rules of the Policy Guard are the state of the workspace, so the
    // caller has to say who it is — the way the Go control plane asks.
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required.' });
    }
    return reply.send({ policy: codingAgent.store.getPolicy() });
  });

  fastify.put('/api/control-plane/policy', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'SecOps'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or SecOps may update Policy Guard rules.' });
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
      // The checks are the ones of the allowlist.
      //
      // The list was written out again here — so a check of the
      // allowlist was refused by the route, and a check of the route
      // was refused by the sandbox.
      autoVerifyChecks: Array.isArray(body.autoVerifyChecks)
        ? (body.autoVerifyChecks.filter((c) =>
            isAllowlistedCheckName(String(c))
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
    return reply.send({ policy: saved });
  });

  fastify.post('/api/control-plane/policy/evaluate', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to evaluate Policy Guard rules.' });
    }
    const body = req.body as { filePath?: string; unifiedDiff?: string; actorRole?: string };
    const policy = codingAgent.store.getPolicy();
    const evaluation = evaluatePatchPolicy(policy, {
      filePath: String(body.filePath ?? ''),
      unifiedDiff: String(body.unifiedDiff ?? ''),
      actorRole: body.actorRole || caller.role,
      requireRole: true,
    });
    return reply.send({ evaluation });
  });

  fastify.get('/api/control-plane/snapshot/export', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to export local workspace snapshot.' });
    }
    const brainDir = path.join(MONOREPO_ROOT, 'brain');
    const snapshot = codingAgent.store.exportOfflineSnapshot(brainDir);
    return reply.send(snapshot);
  });

  fastify.post('/api/control-plane/snapshot/import', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin or Director may restore an offline workspace snapshot.' });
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
      return reply.send(result);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Snapshot import failed' });
    }
  });

  // =========================================================================
  // 10. VISUAL BRAIN TASK DAG DIRECT MARKDOWN CRUD + LOCAL SYNC
  // =========================================================================
  fastify.get('/api/control-plane/brain/dag', (req, reply) => {
    // The graph of the brain carries the tasks of the workspace.
    if (!resolveCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to read the brain graph.' });
    }
    try {
      const brainDir = path.join(MONOREPO_ROOT, 'brain');
      const compiled = buildBrainIndex(brainDir);
      return reply.send(compiled);
    } catch (err) {
      // The inside of the server is not sent — the message of the error
      // carries the path of the machine.
      req.log.error({ err, route: '/api/control-plane/brain/dag' }, 'the graph of the brain could not be read');
      return reply.code(500).send({
        error: 'The graph of the brain could not be read.',
        code: 'BRAIN_DAG_UNAVAILABLE',
      });
    }
  });

  fastify.post('/api/control-plane/brain/tasks', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'Operator'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Authorized operator role required to edit Brain tasks.' });
    }
    try {
      const brainDir = path.join(MONOREPO_ROOT, 'brain');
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
      return reply.code(201).send(result);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Brain task upsert failed' });
    }
  });

  fastify.delete('/api/control-plane/brain/tasks/:id', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, or Engineer role required to delete Brain tasks.' });
    }
    try {
      const brainDir = path.join(MONOREPO_ROOT, 'brain');
      const result = deleteBrainTaskMarkdown(brainDir, String(asParams(req).id));
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'brain.task.deleted',
        target: result.deletedId,
        payload: { checksum: result.index.checksum },
      });
      return reply.send(result);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Brain task deletion failed' });
    }
  });

  fastify.post('/api/control-plane/v1/brain/sync/local', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to sync local Brain index.' });
    }
    try {
      const started = Date.now();
      const brainDir = path.join(MONOREPO_ROOT, 'brain');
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
      return reply.send({
        synced: true,
        applied: result.applied,
        ignoredStale: result.ignoredStale,
        checksum: index.checksum,
        readyQueue: graph.readyQueue,
        cycles: graph.cycles,
        tasks: engine.syncBrainTasksPull(),
      });
    } catch (err) {
      return reply.code(500).send({ error: err instanceof Error ? err.message : 'Local brain sync failed' });
    }
  });

  // =========================================================================
  // 11. AUTONOMOUS 4-STAGE PIPELINE ORCHESTRATOR (WITH HITL CHECKPOINTS)
  // =========================================================================
  fastify.get('/api/control-plane/agent/pipelines', (req, reply) => {
    // The pipelines carry the work of the workspace.
    if (!resolveCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to read the pipelines.' });
    }
    return reply.send({ pipelines: codingAgent.pipelines.listPipelines(25) });
  });

  fastify.post('/api/control-plane/agent/pipelines', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'Operator'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Authorized operator role required to launch 4-stage pipelines.' });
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
      return reply.code(201).send({
        pipeline,
        stagedPatches: codingAgent.store.listPatches(40),
        dx: store.getDxSummary(),
      });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Pipeline launch failed' });
    }
  });

  fastify.post('/api/control-plane/agent/pipelines/:id/resume', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, or Engineer role required to resume HITL pipelines.' });
    }
    try {
      const body = req.body as { checks?: AllowlistedCheckName[] };
      const pipeline = await codingAgent.pipelines.resumePipeline(
        String(asParams(req).id),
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
      return reply.send({ pipeline, dx: store.getDxSummary() });
    } catch (err) {
      // A pipeline that is not there is a 404 — and a mistake of the body
      // is still a 400.
      return replyWithError(reply, err, 'Pipeline resume failed');
    }
  });

  fastify.post('/api/control-plane/agent/pipelines/:id/abort', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, or Engineer role required to abort pipelines.' });
    }
    try {
      const body = req.body as { reason?: string };
      const pipeline = codingAgent.pipelines.abortPipeline(String(asParams(req).id), body?.reason);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.pipeline.aborted',
        target: pipeline.id,
        payload: { reason: pipeline.error },
      });
      return reply.send({ pipeline });
    } catch (err) {
      // A pipeline that is not there is a 404 — and a mistake of the body
      // is still a 400.
      return replyWithError(reply, err, 'Pipeline abort failed');
    }
  });

  // =========================================================================
  // 12. POLYGLOT MONOREPO DOCTOR DIAGNOSTIC ENGINE
  // =========================================================================
  fastify.get('/api/control-plane/doctor', (req, reply) => {
    try {
      const report = runCraftDoctor({ rootDir: MONOREPO_ROOT, db: db.raw });
      return reply.send(report);
    } catch (err) {
      // The inside of the server is not sent — the message of the error
      // carries the path of the machine.
      req.log.error({ err, route: '/api/control-plane/doctor' }, 'the doctor of the monorepo failed');
      return reply.code(500).send({
        error: 'The doctor of the monorepo could not be run.',
        code: 'DOCTOR_FAILED',
      });
    }
  });

  // =========================================================================
  // 13. CODING AGENT EVAL ARENA & DETERMINISTIC SESSION REPLAY (LOCAL SQLITE)
  // =========================================================================
  fastify.get('/api/control-plane/agent/evals', (req, reply) => {
    // The runs and the replays carry the work of the workspace.
    if (!resolveCaller(req)) {
      return reply.code(401).send({ error: 'Authentication required to read the evaluations.' });
    }
    try {
      return reply.send({
        cases: codingAgent.evalArena.listCases(),
        runs: codingAgent.evalArena.listRuns(30),
        replays: codingAgent.evalArena.listReplays(30),
        scorecard: codingAgent.evalArena.getScorecard(),
      });
    } catch (err) {
      return reply.code(500).send({ error: err instanceof Error ? err.message : 'Failed to load Eval Arena data' });
    }
  });

  fastify.post('/api/control-plane/agent/evals/run', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'Operator'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Authorized operator role required to run Eval Arena suites.' });
    }
    try {
      const body = req.body as {
        mode?: EvalRunMode;
        provider?: EvalProviderId;
        caseIds?: string[];
        label?: string;
      };
      const run = await codingAgent.evalArena.runEvaluationSuite({
        mode: body?.mode === 'live_hybrid' ? 'live_hybrid' : 'deterministic',
        provider: body?.provider,
        caseIds: Array.isArray(body?.caseIds) ? body.caseIds.map(String) : undefined,
        label: typeof body?.label === 'string' ? body.label : undefined,
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.eval.completed',
        target: run.id,
        payload: {
          mode: run.mode,
          provider: run.provider,
          status: run.status,
          overallScorePct: run.overallScorePct,
          patchAccuracyPct: run.patchAccuracyPct,
          autoVerifyPassRatePct: run.autoVerifyPassRatePct,
        },
      });
      broadcastSse('forge.event', {
        id: `ev-${crypto.randomBytes(4).toString('hex')}`,
        type: 'eval.completed',
        timestamp: new Date().toISOString(),
        message: `Eval run ${run.id} (${run.provider}) finished: ${run.overallScorePct}% (${run.passedCases}/${run.totalCases})`,
        payload: { runId: run.id, overallScorePct: run.overallScorePct },
      });
      return reply.code(201).send({
        run,
        scorecard: codingAgent.evalArena.getScorecard(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Eval Arena run failed';
      const status =
        message.includes('GEMINI_API_KEY') || message.includes('CRAFT_OPENAI_BASE_URL') ? 503 : 400;
      return reply.code(status).send({ error: message });
    }
  });

  fastify.post('/api/control-plane/agent/evals/replay', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'Operator'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Authorized operator role required to replay Coding Agent sessions.' });
    }
    try {
      const body = req.body as { sessionId?: string };
      const sessionId = String(body?.sessionId ?? '').trim();
      if (!sessionId) {
        return reply.code(400).send({ error: 'sessionId is required for deterministic replay.' });
      }
      const replay = await codingAgent.evalArena.replaySession(sessionId);
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'agent.eval.replayed',
        target: replay.sourceSessionId,
        payload: {
          replayId: replay.id,
          reproducibilityScorePct: replay.reproducibilityScorePct,
          driftCount: replay.driftCount,
        },
      });
      broadcastSse('forge.event', {
        id: `ev-${crypto.randomBytes(4).toString('hex')}`,
        type: 'eval.replayed',
        timestamp: new Date().toISOString(),
        message: `Replayed ${replay.sourceSessionId}: ${replay.reproducibilityScorePct}% reproducible (${replay.driftCount} drift)`,
        payload: { replayId: replay.id, sourceSessionId: replay.sourceSessionId },
      });
      return reply.code(201).send({ replay });
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Session replay failed' });
    }
  });

  return { controlPlaneEngine: engine, controlPlaneStore: store, codingAgent, edgeBridge, swarmOrchestrator };
}
