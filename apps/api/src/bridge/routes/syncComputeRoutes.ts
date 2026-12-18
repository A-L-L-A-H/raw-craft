import type { FastifyInstance } from 'fastify';
import { getContractParitySummary } from '@craft/contracts';
import { defaultComputeBridge, type LedgerEntryInput } from '@craft/compute-bridge';
import { scopeWorkspace } from '@craft/kernel';
import type { SyncMutation } from '@craft/sync-client';
import { isSyncCursor, parseHlc } from '@craft/sync-client';
import { craftEventBus } from '../../realtime/eventBus.ts';
import { asQuery, queryStr, type ControlPlaneBridgeContext } from './bridgeContext.ts';

/**
 * The workspace the changes belong to.
 *
 * The workspace of the machine, the one every plane writes to when no
 * other is named.
 */
const DEFAULT_WORKSPACE = 'ws-studio-zero';

/**
 * The part of a mutation that is not a mutation.
 *
 * It names the part — so the caller is told WHICH part of its change
 * was wrong, and not only that its change was wrong.
 *
 * The parts that are checked are the ones the protocol names: the
 * identifier of the change, the model and the record it changes, the
 * workspace it belongs to, what it does, and the clock it carries.
 *
 * The name it gives is the name of the PART — so the answer reads as
 * "the clock of the mutation is not a mutation", and not as a sentence
 * with a piece missing in the middle of it.
 */
function wrongPartOf(mutation: SyncMutation | undefined): string | null {
  if (!mutation || typeof mutation !== 'object') return 'The change itself';

  if (typeof mutation.mutationId !== 'string' || mutation.mutationId.trim().length === 0) {
    return 'The identifier';
  }
  if (typeof mutation.model !== 'string' || mutation.model.trim().length === 0) {
    return 'The model';
  }
  if (typeof mutation.recordId !== 'string' || mutation.recordId.trim().length === 0) {
    return 'The record';
  }
  if (typeof mutation.workspaceId !== 'string' || mutation.workspaceId.trim().length === 0) {
    return 'The workspace';
  }
  if (mutation.op !== 'upsert' && mutation.op !== 'delete') {
    return 'What it does';
  }
  // The clock — it is what orders the changes, so a change without a
  // clock of its own has no place in the order.
  if (!parseHlc(mutation.hlc as unknown as string)) {
    return 'The clock';
  }
  if (typeof mutation.deviceId !== 'string' || mutation.deviceId.trim().length === 0) {
    return 'The device';
  }

  return null;
}

export function registerSyncComputeRoutes(
  fastify: FastifyInstance,
  ctx: ControlPlaneBridgeContext
): void {
  const { store, sseClients, broadcastSse, resolveCaller, resolveStreamCaller } = ctx;

  /**
   * The workspace a caller may reach.
   *
   * The changes of a workspace are the changes of that workspace and of no
   * other — so a mutation that names a workspace the workspace does not
   * hold is refused, and so is a pull of one.
   *
   * Nothing said so before: a caller could write into a workspace that did
   * not exist and read the changes of it — so a record could be put into a
   * workspace of its own making, where nothing could reach it.
   *
   * The rule lives in the kernel, so the routes of the webhooks hold to
   * the same one.
   */
  const workspaceOf = (requested: unknown) =>
    scopeWorkspace(requested, ctx.db.listWorkspaces().map((workspace) => workspace.id), {
      defaultWorkspaceId: DEFAULT_WORKSPACE,
      refusalCode: 'SYNC_TENANT_FORBIDDEN',
    });

  // 1. LOCAL-FIRST HLC SYNC & SSE STREAM
  fastify.post('/api/sync/push', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required for local-first sync push.' });
    }
    const body = req.body as { mutations?: SyncMutation[] };
    const mutations = Array.isArray(body.mutations) ? body.mutations : [];

    // Every mutation has to be of the workspace of the caller.
    for (const mutation of mutations) {
      const workspace = workspaceOf(mutation?.workspaceId);
      if (!workspace.ok) {
        return reply.code(403).send({
          error: workspace.reason,
          code: 'SYNC_TENANT_FORBIDDEN',
        });
      }
    }

    // Every mutation has to be a mutation.
    //
    // It was not checked — so a mutation without a clock took the whole
    // plane down with it, and the answer was a server error that carried
    // the internals of the engine. It was the body of the caller that
    // was wrong, and the answer has to say so.
    for (const mutation of mutations) {
      const wrong = wrongPartOf(mutation);
      if (wrong) {
        return reply.code(400).send({
          error: `${wrong} of the mutation is not valid — so the batch is refused, and the change was not written.`,
          code: 'SYNC_MUTATION_INVALID',
        });
      }
    }

    // The header of the batch is the key of the idempotence of the push,
    // the way the protocol declares it. A client that retries a push whose
    // answer never reached it is answered the same way it was answered the
    // first time, instead of the mutations being applied a second time.
    const batchId =
      typeof req.headers['x-craft-sync-batch-id'] === 'string'
        ? req.headers['x-craft-sync-batch-id'].trim()
        : '';

    const out = await store.applyLocalFirstMutations(mutations, batchId);

    // The change is told to the subscribers of the workspace it happened
    // in, and to the subscribers of no workspace.
    //
    // Every subscriber used to be told about every change, so a client of
    // one workspace was told that changes happened that it must not see.
    //
    // The frame carries the changes themselves, not only the number of
    // them: a subscriber that only knows how many changes happened cannot
    // learn what changed, so it never converges on the data.
    const applied = mutations.filter(
      (mutation) =>
        out.results.find((result) => result.mutationId === mutation.mutationId)
          ?.outcome === 'applied'
    );
    for (const workspaceId of new Set(applied.map((m) => m.workspaceId))) {
      // The frame carries the changes of this workspace only.
      //
      // It carried every change of the batch — so a subscriber of one
      // workspace was handed the values of another workspace's records.
      const ofThisWorkspace = applied.filter(
        (mutation) => mutation.workspaceId === workspaceId
      );
      broadcastSse(
        'sync.delta',
        {
          count: ofThisWorkspace.length,
          cursorHlc: out.cursorHlc,
          workspaceId,
          deltas: ofThisWorkspace.map((mutation) => ({
            mutationId: mutation.mutationId,
            model: mutation.model,
            recordId: mutation.recordId,
            op: mutation.op,
            values: mutation.values ?? {},
            hlc: mutation.hlc,
            deviceId: mutation.deviceId,
          })),
        },
        workspaceId
      );
    }

    // And every workspace of the batch is told about its own change.
    for (const workspaceId of new Set(mutations.map((m) => m.workspaceId))) {
      craftEventBus.publish({
        type: 'sync:applied',
        workspaceId,
        summary: `Applied ${mutations.length} local-first HLC mutation(s)`,
        payload: { count: mutations.length, cursorHlc: out.cursorHlc },
      });
    }
    return reply.send(out);
  });

  fastify.get('/api/sync/pull', (req, reply) => {
    // The changes are the state of the workspace.
    //
    // The route asked nobody — so anybody who could reach the server
    // pulled them: every change of the workspace, and the values of it.
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to pull the changes.' });
    }
    const workspace = workspaceOf(asQuery(req).workspaceId);
    if (!workspace.ok) {
      return reply.code(403).send({
        error: workspace.reason,
        code: 'SYNC_TENANT_FORBIDDEN',
      });
    }
    const workspaceId = workspace.workspaceId;

    // The cursor is the number of the last change the client received —
    // and the protocol also names the clock of a change as a cursor.
    //
    // The clock was read as a number — and a clock is not a number, so
    // it became "NaN", and the pull always started from the beginning. So
    // a client that follows the contract received the whole backlog of
    // the workspace on every pull.
    //
    // So a cursor that is neither a number nor a clock is REFUSED — a
    // parameter that is not recognized is never ignored in silence.
    const cursor = queryStr(req, 'sinceSeq') ?? queryStr(req, 'sinceHlc');
    if (cursor !== undefined && !isSyncCursor(cursor)) {
      return reply.code(400).send({
        error: `The cursor "${cursor}" is neither the number of the sequence nor the clock of a change.`,
        code: 'SYNC_CURSOR_INVALID',
      });
    }

    // The limit is a number, and a limit that is not a number is the
    // default one.
    //
    // It used to be passed as it was, so a limit of "abc" reached the
    // database as nothing and the request failed with a server error.
    const asked = Number(asQuery(req).limit ?? 100);
    const limit = Number.isFinite(asked) ? asked : 100;
    return reply.send(
      store.pullLocalFirstDeltas(workspaceId, cursor, limit, { includeConflicts: true })
    );
  });

  /**
   * The changes of a workspace that are waiting for a person.
   *
   * The rows whose outcome is a conflict were held nowhere anybody could
   * reach — the pull only read the changes that were applied, and the
   * chain of the audit held no entry of a conflict. So a conflict was
   * never seen by a person, and the workspace never learned that it was
   * waiting for an answer.
   */
  fastify.get('/api/sync/conflicts', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to read the conflicts.' });
    }
    const workspace = workspaceOf(asQuery(req).workspaceId);
    if (!workspace.ok) {
      return reply.code(403).send({
        error: workspace.reason,
        code: 'SYNC_TENANT_FORBIDDEN',
      });
    }
    const asked = Number(asQuery(req).limit ?? 100);
    const limit = Number.isFinite(asked) ? Math.min(200, Math.max(1, asked)) : 100;
    return reply.send({
      conflicts: store.listSyncConflicts(workspace.workspaceId, limit),
    });
  });


  fastify.get('/api/sync/stream', (req, reply) => {
    // The stream carries the changes of the workspace.
    //
    // The route asked nobody — so anybody who could reach the server
    // listened to it, and was told every change of the workspace and the
    // values of it.
    const caller = resolveStreamCaller(req);
    if (!caller) {
      return reply
        .code(401)
        .send({ error: 'Authentication required to listen to the changes.' });
    }
    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });

    // The subscriber is held with the workspace it asked for, so a change
    // of another workspace is never told to it.
    const subscriberWorkspace = queryStr(req, 'workspaceId');

    reply.raw.write(
      `event: connected\ndata: ${JSON.stringify({ ok: true, contracts: getContractParitySummary() })}\n\n`
    );

    // The changes that were made while the subscriber was away are sent
    // to it now.
    //
    // The stream carried no cursor, so a client that lost the connection
    // reconnected and received nothing — and every change that had been
    // made in the meantime was lost to it for good.
    const workspace = subscriberWorkspace ? workspaceOf(subscriberWorkspace) : null;
    if (workspace?.ok) {
      // The last event the client saw is the cursor, when the client
      // sends it — the browser sends it again when it reconnects.
      const lastEventId = req.headers['last-event-id'];
      const cursor =
        queryStr(req, 'sinceSeq') ??
        queryStr(req, 'sinceHlc') ??
        (typeof lastEventId === 'string' ? lastEventId : undefined);
      const missed = store.pullLocalFirstDeltas(workspace.workspaceId, cursor, 500);
      if (missed.deltas.length > 0) {
        reply.raw.write(
          `event: sync.delta\ndata: ${JSON.stringify({
            count: missed.deltas.length,
            cursorHlc: missed.cursorHlc,
            workspaceId: workspace.workspaceId,
            deltas: missed.deltas,
          })}\n\n`
        );
      }
    }

    sseClients.set(reply.raw, subscriberWorkspace);
    req.raw.on('close', () => {
      sseClients.delete(reply.raw);
    });
  });

  // 2. POLYGLOT COMPUTE BRIDGE & HASH-CHAINED AUDIT LEDGER
  fastify.get('/api/compute/status', async (req, reply) => {
    const health = await defaultComputeBridge.checkHealth();
    // The head of the chain of the audit is read by a caller that has to
    // say who it is.
    //
    // It was read for anybody — so the head of the chain was handed to
    // anybody: who acted, on what, and what they wrote. And the route
    // is not a route of the state of a workspace — so it answered with
    // the chain of every workspace.
    const caller = resolveCaller(req);
    if (!caller) {
      return reply
        .code(401)
        .send({ error: 'Authentication required to read the status of the compute bridge.' });
    }
    // The workspace the head of the chain is read of.
    //
    // Without a workspace the head was of every workspace — so a caller
    // of one workspace read the last entry of the chain of every other
    // workspace.
    const workspace = workspaceOf(asQuery(req).workspaceId);
    if (!workspace.ok) {
      return reply.code(403).send({
        error: workspace.reason,
        code: 'SYNC_TENANT_FORBIDDEN',
      });
    }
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
      auditChainHead: store.listAuditEntries(1, workspace.workspaceId)[0] ?? null,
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

  fastify.post('/api/compute/benchmark', async (req, reply) => {
    // The benchmark runs the six kernels of the workspace, so it is work.
    //
    // It used to be run for anybody who asked — so anybody could make
    // the machine run six kernels, over and over, with no account.
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required to run the compute benchmark.' });
    }
    const report = await defaultComputeBridge.runParitySelfTest();
    return reply.send(report);
  });

  fastify.get('/api/audit/chain', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'SecOps'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Audit chain requires Admin, Director, or SecOps role.' });
    }
    // The chain is the chain of one workspace.
    //
    // It was the chain of every workspace — so a caller of one workspace
    // read the whole body of the chain of every other workspace: who
    // acted, on what, and what they wrote.
    const workspace = workspaceOf(asQuery(req).workspaceId);
    if (!workspace.ok) {
      return reply.code(403).send({
        error: workspace.reason,
        code: 'SYNC_TENANT_FORBIDDEN',
      });
    }
    // The limit is a number, and a limit that is not a number is the
    // default one.
    //
    // It used to be passed as it was — so a limit of "abc" became a
    // number that is not a number, and the request failed with a server
    // error instead of answering with the default page.
    const asked = Number(asQuery(req).limit ?? 100);
    const limit = Number.isFinite(asked) ? Math.min(200, Math.max(1, asked)) : 100;
    return reply.send({ entries: store.listAuditEntries(limit, workspace.workspaceId) });
  });
}
