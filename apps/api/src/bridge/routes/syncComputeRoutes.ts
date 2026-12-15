import type { FastifyInstance } from 'fastify';
import { getContractParitySummary } from '@craft/contracts';
import { defaultComputeBridge, type LedgerEntryInput } from '@craft/compute-bridge';
import type { SyncMutation } from '@craft/sync-client';
import { craftEventBus } from '../../realtime/eventBus.ts';
import { asQuery, queryStr, type ControlPlaneBridgeContext } from './bridgeContext.ts';

export function registerSyncComputeRoutes(
  fastify: FastifyInstance,
  ctx: ControlPlaneBridgeContext
): void {
  const { store, sseClients, broadcastSse, resolveCaller } = ctx;

  // 1. LOCAL-FIRST HLC SYNC & SSE STREAM
  fastify.post('/api/sync/push', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required for local-first sync push.' });
    }
    const body = req.body as { mutations?: SyncMutation[] };
    const mutations = Array.isArray(body.mutations) ? body.mutations : [];

    // The header of the batch is the key of the idempotence of the push,
    // the way the protocol declares it. A client that retries a push whose
    // answer never reached it is answered the same way it was answered the
    // first time, instead of the mutations being applied a second time.
    const batchId =
      typeof req.headers['x-craft-sync-batch-id'] === 'string'
        ? req.headers['x-craft-sync-batch-id'].trim()
        : '';

    const out = await store.applyLocalFirstMutations(mutations, batchId);
    broadcastSse('sync.delta', { count: mutations.length, cursorHlc: out.cursorHlc });
    craftEventBus.publish({
      type: 'sync:applied',
      workspaceId: mutations[0]?.workspaceId ?? 'ws-studio-zero',
      summary: `Applied ${mutations.length} local-first HLC mutation(s)`,
      payload: { count: mutations.length, cursorHlc: out.cursorHlc },
    });
    return reply.send(out);
  });

  fastify.get('/api/sync/pull', (req, reply) => {
    const workspaceId = String(asQuery(req).workspaceId ?? 'ws-studio-zero');
    const sinceHlc = queryStr(req, 'sinceHlc');
    // The limit is a number, and a limit that is not a number is the
    // default one.
    //
    // It used to be passed as it was, so a limit of "abc" reached the
    // database as nothing and the request failed with a server error.
    const asked = Number(asQuery(req).limit ?? 100);
    const limit = Number.isFinite(asked) ? asked : 100;
    return reply.send(store.pullLocalFirstDeltas(workspaceId, sinceHlc, limit));
  });

  fastify.get('/api/sync/stream', (req, reply) => {
    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    reply.raw.write(
      `event: connected\ndata: ${JSON.stringify({ ok: true, contracts: getContractParitySummary() })}\n\n`
    );
    sseClients.add(reply.raw);
    req.raw.on('close', () => {
      sseClients.delete(reply.raw);
    });
  });

  // 2. POLYGLOT COMPUTE BRIDGE & HASH-CHAINED AUDIT LEDGER
  fastify.get('/api/compute/status', async (_req, reply) => {
    const health = await defaultComputeBridge.checkHealth();
    return reply.send({
      mode: health.mode,
      activeEngine: health.activeEngine,
      rustReachable: health.rustReachable,
      rustUrl: health.rustUrl,
      rustUrlError: health.rustUrlError,
      contractChecksum: health.contractChecksum,
      checksumAligned: health.checksumAligned,
      latencyMs: health.latencyMs,
      endpoints: health.endpoints,
      contracts: getContractParitySummary(),
      auditChainHead: store.listAuditEntries(1)[0] ?? null,
    });
  });

  fastify.post('/api/compute/rbac/evaluate', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required for RBAC compute evaluation.' });
    }
    const body = req.body as { role?: string; worldSlug?: string; mode?: 'read' | 'write' };
    const role = String(body.role ?? caller.role);
    const worldSlug = String(body.worldSlug ?? 'headquarters');
    const mode = body.mode === 'write' ? 'write' : 'read';
    const result = await defaultComputeBridge.evaluateRbac({ role, worldSlug, mode });
    return reply.send(result);
  });

  fastify.post('/api/compute/reconcile', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required for ledger reconciliation.' });
    }
    const body = req.body as { entries?: LedgerEntryInput[] };
    const entries = Array.isArray(body.entries) ? body.entries : [];
    const result = await defaultComputeBridge.reconcileLedger(entries);
    return reply.send(result);
  });

  fastify.post('/api/compute/workflow/plan', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required for workflow planning.' });
    }
    const body = req.body as { code?: string };
    const code = String(body.code ?? 'A').trim();
    const plan = await defaultComputeBridge.buildWorkflowPlan(code);
    if (!plan) {
      return reply.code(404).send({ error: `Workflow '${code}' not found in central contract.` });
    }
    return reply.send(plan);
  });

  fastify.post('/api/compute/graph/analyze', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required for constellation graph analysis.' });
    }
    const body = req.body as {
      edges?: Array<{ from: string; to: string }>;
      queueDepths?: Record<string, number>;
    };
    const edges = Array.isArray(body.edges) ? body.edges : [];
    const queueDepths =
      body.queueDepths && typeof body.queueDepths === 'object' ? body.queueDepths : {};
    const result = await defaultComputeBridge.analyzeConstellation(edges, queueDepths);
    return reply.send(result);
  });

  fastify.post('/api/compute/benchmark', async (_req, reply) => {
    const report = await defaultComputeBridge.runParitySelfTest();
    return reply.send(report);
  });

  fastify.get('/api/audit/chain', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'SecOps'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Audit chain requires Admin, Director, or SecOps role.' });
    }
    const limit = Math.min(200, Math.max(1, Number(asQuery(req).limit ?? 100)));
    return reply.send({ entries: store.listAuditEntries(limit) });
  });
}
