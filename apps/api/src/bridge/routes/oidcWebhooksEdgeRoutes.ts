import type { FastifyInstance } from 'fastify';
import { getContractParitySummary } from '@craft/contracts';
import { scopeWorkspace } from '@craft/kernel';
import type { SyncedBrainTask } from '../../../../edge-cloudflare/src/controlPlaneCore.ts';
import { getRawBody } from '../rawBody.ts';
import {
  asParams,
  getBearer,
  queryStr,
  type ControlPlaneBridgeContext,
} from './bridgeContext.ts';

export function registerOidcWebhooksEdgeRoutes(
  fastify: FastifyInstance,
  ctx: ControlPlaneBridgeContext
): void {
  const { db, store, engine, edgeBridge, broadcastSse, resolveCaller } = ctx;

  /**
   * The workspace a webhook belongs to.
   *
   * A webhook is of one workspace — so a caller that names a workspace
   * that is of no workspace is refused. Without that check a caller
   * could register a webhook in a workspace of its own making, and the
   * deliveries of that workspace would be a secret nobody had to keep.
   */
  const workspaceOf = (requested: unknown) =>
    scopeWorkspace(requested, db.listWorkspaces().map((workspace) => workspace.id), {
      refusalCode: 'WORKSPACE_FORBIDDEN',
    });

  // 1. CENTRALIZED OIDC PROVIDER (Cloudflare Edge Mirror + Local Dev Parity)
  fastify.get('/api/control-plane/.well-known/openid-configuration', (_req, reply) => {
    return reply.send(engine.getDiscoveryDocument());
  });

  fastify.get('/api/control-plane/.well-known/jwks.json', (_req, reply) => {
    return reply.send(engine.getJwksDocument());
  });

  fastify.post('/api/control-plane/oauth/authorize', (req, reply) => {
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
      if (!user && body.demoUserId && db.auth) {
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
        return reply.code(401).send({ error: 'Authentication required to authorize OIDC client.' });
      }
      const issued = engine.issueAuthorizationCode({
        clientId: String(body.clientId ?? ''),
        redirectUri: String(body.redirectUri ?? ''),
        codeChallenge: String(body.codeChallenge ?? ''),
        codeChallengeMethod: body.codeChallengeMethod,
        scope: body.scope,
        user,
      });
      return reply.code(201).send(issued);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'OIDC authorize failed' });
    }
  });

  fastify.post('/api/control-plane/oauth/token', (req, reply) => {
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
      return reply.send(tokens);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'OIDC token exchange failed' });
    }
  });

  fastify.get('/api/control-plane/oauth/userinfo', (req, reply) => {
    const token = getBearer(req);
    const claims = token ? engine.verifyJwt(token) : null;
    if (!claims) {
      return reply.code(401).send({ error: 'Invalid or expired OIDC access token.' });
    }
    return reply.send({
      sub: claims.sub,
      email: claims.email,
      name: claims.name,
      role: claims.role,
      scope: claims.scope,
      iss: claims.iss,
    });
  });

  // The revocation of an access token.
  //
  // The control plane had this route and the data plane did not, so a
  // caller that wanted to end a session had no way to ask for it.
  fastify.post('/api/control-plane/oauth/revoke', (req, reply) => {
    const token = getBearer(req);
    const claims = token ? engine.verifyJwt(token) : null;
    if (!claims) {
      return reply.code(401).send({ error: 'Invalid or expired OIDC access token.' });
    }
    store.revokeToken(claims.jti);
    return reply.send({ revoked: true, jti: claims.jti });
  });

  // 2. CENTRALIZED HMAC-SHA256 WEBHOOK HUB (SSRF-Guarded)
  fastify.post('/api/control-plane/webhooks/endpoints', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'SecOps'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Only Admin, Director, or SecOps may register webhooks.' });
    }
    try {
      const body = req.body as { workspaceId?: string; url?: string; events?: string[] };
      // The webhook is of one workspace.
      //
      // The name of the workspace was taken as it was — so a caller
      // could register a webhook in a workspace of its own making, and
      // the deliveries of that workspace would be a secret nobody had
      // to keep.
      const workspace = workspaceOf(body.workspaceId);
      if (!workspace.ok) {
        return reply.code(403).send({
          error: workspace.reason,
          code: workspace.code,
        });
      }
      const result = engine.registerWebhookEndpoint({
        workspaceId: workspace.workspaceId,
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
      return reply.code(201).send(result);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Webhook registration failed' });
    }
  });

  fastify.get('/api/control-plane/webhooks/endpoints', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required.' });
    }
    // The endpoints are of one workspace.
    //
    // Without a workspace the list was of every workspace — so a caller
    // of one workspace read the addresses of the webhooks of every other
    // workspace.
    const workspaceId = queryStr(req, 'workspaceId');
    if (!workspaceId) {
      return reply
        .code(400)
        .send({ error: 'A workspace is required to list the webhook endpoints.' });
    }
    return reply.send({
      endpoints: store.listWebhookEndpoints(workspaceId).map(({ secret: _s, ...ep }) => ep),
    });
  });

  fastify.post('/api/control-plane/webhooks/dispatch', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required.' });
    }
    const body = req.body as {
      workspaceId?: string;
      eventType?: string;
      payload?: Record<string, unknown>;
    };
    // The deliveries are of one workspace.
    //
    // The name of the workspace was taken as it was — so a caller could
    // send the deliveries of a workspace of its own making, and the
    // deliveries of that workspace would be a secret nobody had to keep.
    const workspace = workspaceOf(body.workspaceId);
    if (!workspace.ok) {
      return reply.code(403).send({
        error: workspace.reason,
        code: workspace.code,
      });
    }
    const out = await engine.dispatchSignedWebhook({
      workspaceId: workspace.workspaceId,
      eventType: String(body.eventType ?? 'brain.task.synced'),
      payload: body.payload ?? {},
    });
    broadcastSse('webhook.dispatched', { eventType: body.eventType, count: out.deliveries.length });
    return reply.code(202).send(out);
  });

  fastify.post('/api/control-plane/webhooks/inbound/:source', (req, reply) => {
    try {
      const source = String(asParams(req).source || 'external');
      // The signature is checked over the bytes that arrived.
      //
      // It used to be checked over a body that had been parsed and written
      // out again — so the bytes the sender signed were not the bytes
      // that were checked, and any whitespace in the body made the two
      // differ. So a webhook that was signed properly was refused.
      const rawBody = getRawBody(req);
      const del = engine.receiveInboundWebhook({
        source,
        // The workspace the delivery belongs to.
        //
        // It was not carried — so the delivery was filed under the empty
        // workspace, and it never appeared in the list of the deliveries
        // of any workspace. So it was written and nobody ever saw it.
        workspaceId: String(req.headers['x-craft-workspace'] ?? 'ws-studio-zero'),
        eventType: String(req.headers['x-craft-event'] ?? 'external.webhook'),
        timestamp: String(req.headers['x-craft-timestamp'] ?? ''),
        signatureHeader: String(req.headers['x-craft-signature-256'] ?? ''),
        rawBody,
      });
      return reply.send({ accepted: true, delivery: del });
    } catch (err) {
      return reply.code(401).send({ error: err instanceof Error ? err.message : 'Invalid signature' });
    }
  });

  fastify.get('/api/control-plane/webhooks/deliveries', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required.' });
    }
    // The deliveries are of one workspace.
    //
    // They were of every workspace — so a caller of one workspace read
    // the whole body of the deliveries of every other workspace.
    const workspaceId = queryStr(req, 'workspaceId');
    if (!workspaceId) {
      return reply
        .code(400)
        .send({ error: 'A workspace is required to list the webhook deliveries.' });
    }
    return reply.send({ deliveries: store.listWebhookDeliveries(50, workspaceId) });
  });

  // The introspection of a token.
  //
  // The document of the discovery names the endpoint, and it was never
  // implemented, so a resource server had no way of asking whether a token
  // is still good.
  fastify.post('/api/control-plane/oauth/introspect', (req, reply) => {
    // The introspection says whether a token is good, so it is an
    // oracle: anybody who has seen a token could learn whether it is
    // still good, and who it belongs to.
    //
    // The edge worker refuses this without a caller and without a
    // privileged role, and the Go control plane refuses it outright — so
    // this side was the only one that answered, and it answered
    // everybody.
    const caller = resolveCaller(req);
    if (!caller) {
      return reply
        .code(401)
        .send({ error: 'unauthorized', message: 'Authentication required to introspect a token.' });
    }
    if (!['Admin', 'Director', 'SecOps'].includes(caller.role)) {
      return reply
        .code(403)
        .send({
          error: 'forbidden',
          message: 'Admin, Director, or SecOps role required to introspect a token.',
        });
    }

    const body = req.body as { token?: string };
    const token = String(body?.token ?? '').trim();
    if (!token) {
      return reply.code(400).send({ error: 'invalid_request', error_description: 'A token is required.' });
    }
    const claims = engine.verifyJwt(token);
    if (!claims) {
      // The standard says a token that is not good is not an error, it is
      // an answer that says the token is not active.
      return reply.send({ active: false });
    }
    return reply.send({
      active: true,
      sub: claims.sub,
      email: claims.email,
      name: claims.name,
      role: claims.role,
      scope: claims.scope,
      aud: claims.aud,
      iss: claims.iss,
      jti: claims.jti,
      iat: claims.iat,
      exp: claims.exp,
      token_type: 'Bearer',
    });
  });

  // 3. OPENTELEMETRY (OTel) DX TRACKER + BRAIN TASK SYNC
  fastify.post('/api/control-plane/v1/traces', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Valid OIDC or session token required for OTel ingestion.' });
    }
    const result = engine.ingestOtlpTraces((req.body ?? {}) as Parameters<typeof engine.ingestOtlpTraces>[0]);
    broadcastSse('otel.traces', result);
    return reply.code(202).send(result);
  });

  fastify.post('/api/control-plane/v1/metrics', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Valid OIDC or session token required for OTel metrics.' });
    }
    const result = engine.ingestOtlpMetrics((req.body ?? {}) as Parameters<typeof engine.ingestOtlpMetrics>[0]);
    return reply.code(202).send(result);
  });

  fastify.get('/api/control-plane/v1/dx/summary', (req, reply) => {
    // The summary of the state of the workspace is read by a caller that
    // has to say who it is.
    //
    // The Go control plane refuses it without a caller, and the two planes
    // answer the same address differently — so the state of the workspace
    // leaked to whoever asked.
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required.' });
    }
    return reply.send({
      edgeUpstreamConfigured: Boolean(process.env.CRAFT_EDGE_URL),
      ...store.getDxSummary(),
    });
  });

  // The logs of OTLP/JSON. The contract declares the endpoint, and it was
  // never implemented, so the signal was dropped.
  fastify.post('/api/control-plane/v1/logs', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Valid OIDC or session token required for OTel logs.' });
    }
    const result = engine.ingestOtlpLogs((req.body ?? {}) as Parameters<typeof engine.ingestOtlpLogs>[0]);
    return reply.code(202).send(result);
  });

  fastify.get('/api/control-plane/v1/logs', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required.' });
    }
    return reply.send({ logs: store.listOtelLogs(50) });
  });

  fastify.post('/api/control-plane/v1/brain/sync/push', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required for Brain Task Sync.' });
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
    return reply.send({ synced: true, ...result });
  });

  fastify.get('/api/control-plane/v1/brain/sync/pull', (req, reply) => {
    // The tasks of the brain are the state of the workspace, so the caller
    // has to say who it is — the way the Go control plane asks.
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required.' });
    }
    const sinceHlc = queryStr(req, 'sinceHlc');
    const tasks = engine.syncBrainTasksPull(sinceHlc);
    return reply.send({ tasks, count: tasks.length });
  });

  fastify.get('/api/control-plane/v1/brain/status', (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller) {
      return reply.code(401).send({ error: 'Authentication required.' });
    }
    const tasks = engine.syncBrainTasksPull();
    return reply.send({
      syncedTasksCount: tasks.length,
      dx: store.getDxSummary(),
      contracts: getContractParitySummary(),
    });
  });

  // 4. PHASE 2 HYBRID CLOUDFLARE EDGE CONTROL PLANE BRIDGE (D1 + OIDC + HLC)
  fastify.get('/api/control-plane/edge/status', (_req, reply) => {
    try {
      return reply.send(edgeBridge.getReadinessStatus());
    } catch (err) {
      return reply.code(500).send({ error: err instanceof Error ? err.message : 'Edge bridge status check failed' });
    }
  });

  fastify.post('/api/control-plane/edge/probe', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'SecOps'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, Engineer, or SecOps role required to probe Edge Control Plane.' });
    }
    try {
      const body = req.body as { forceDryRun?: boolean };
      const result = await edgeBridge.probeOrDryRun({
        forceDryRun: Boolean(body?.forceDryRun),
      });
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'edge.bridge.probed',
        target: result.entry.targetOrigin,
        payload: { mode: result.entry.mode, ok: result.entry.ok, tasksCount: result.entry.tasksCount },
      });
      return reply.send({ ...result, status: edgeBridge.getReadinessStatus() });
    } catch (err) {
      // The inside of the server is not sent.
      //
      // The message of the error carries the path of the machine — the
      // name of the migration that was missing, and the folder it was
      // looked for in. So it is logged on the server, and the answer is a
      // short sentence with the code that says what happened.
      req.log.error({ err, route: '/api/control-plane/edge/probe' }, 'the edge probe failed');
      return reply.code(500).send({
        error: 'The Edge Control Plane could not be probed.',
        code: 'EDGE_PROBE_FAILED',
      });
    }
  });

  fastify.post('/api/control-plane/edge/push', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'SecOps'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, Engineer, or SecOps role required to push to Edge Control Plane.' });
    }
    try {
      const result = await edgeBridge.pushLocalStateToEdge();
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'edge.bridge.pushed',
        target: result.entry.targetOrigin,
        payload: {
          mode: result.entry.mode,
          pushedTasks: result.pushedTasks,
          pushedSpans: result.pushedSpans,
        },
      });
      broadcastSse('brain.synced', { edgeMode: result.entry.mode, pushedTasks: result.pushedTasks });
      return reply.send({ ...result, status: edgeBridge.getReadinessStatus() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Edge sync push failed';
      const status = message.includes('CRAFT_INGEST_TOKEN') ? 503 : 400;
      return reply.code(status).send({ error: message });
    }
  });

  fastify.post('/api/control-plane/edge/pull', async (req, reply) => {
    const caller = resolveCaller(req);
    if (!caller || !['Admin', 'Director', 'Engineer', 'SecOps'].includes(caller.role)) {
      return reply.code(403).send({ error: 'Admin, Director, Engineer, or SecOps role required to pull from Edge Control Plane.' });
    }
    try {
      const body = req.body as { sinceHlc?: string };
      const result = await edgeBridge.pullDeltasFromEdge(
        typeof body?.sinceHlc === 'string' && body.sinceHlc.trim() ? body.sinceHlc.trim() : undefined
      );
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: caller.id,
        action: 'edge.bridge.pulled',
        target: result.entry.targetOrigin,
        payload: {
          mode: result.entry.mode,
          applied: result.applied,
          ignoredStale: result.ignoredStale,
        },
      });
      return reply.send({ ...result, status: edgeBridge.getReadinessStatus() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Edge sync pull failed';
      const status = message.includes('CRAFT_INGEST_TOKEN') ? 503 : 400;
      return reply.code(status).send({ error: message });
    }
  });
}
