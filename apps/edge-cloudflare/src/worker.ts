import {
  CraftControlPlaneEngine,
  InMemoryControlPlaneStore,
  type SyncedBrainTask,
} from './controlPlaneCore.ts';

export interface CloudflareEnv {
  OIDC_ISSUER?: string;
  OIDC_SIGNING_KEY?: string;
  WEBHOOK_SIGNING_SECRET?: string;
  CRAFT_INGEST_TOKEN?: string;
}

const edgeStore = new InMemoryControlPlaneStore();

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function getBearer(req: Request): string | null {
  const auth = req.headers.get('Authorization') ?? '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
}

/**
 * Cloudflare Worker Entrypoint — CRAFT Centralized Edge Control Plane:
 * - OIDC Discovery, JWKS, PKCE S256 Authorize, Token Exchange, UserInfo, Revoke
 * - HMAC-SHA256 SSRF-Protected Webhook Hub (Inbound + Outbound + Deliveries)
 * - OpenTelemetry OTLP/HTTP DX Tracker (/v1/traces, /v1/metrics, /v1/dx/summary)
 * - Coding Agent Internal Brain Task Sync (/v1/brain/sync/push & /pull)
 */
export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);
    const engine = new CraftControlPlaneEngine({
      store: edgeStore,
      issuer: env.OIDC_ISSUER ?? url.origin,
      signingKey: env.OIDC_SIGNING_KEY,
      webhookMasterSecret: env.WEBHOOK_SIGNING_SECRET,
    });

    try {
      // 1. OIDC Discovery & JWKS
      if (request.method === 'GET' && url.pathname === '/.well-known/openid-configuration') {
        return json(engine.getDiscoveryDocument());
      }
      if (request.method === 'GET' && url.pathname === '/.well-known/jwks.json') {
        return json(engine.getJwksDocument());
      }
      if (request.method === 'GET' && url.pathname === '/health') {
        return json({
          status: 'ok',
          plane: 'craft-cloudflare-edge-control-plane',
          issuer: engine.issuer,
          timestamp: new Date().toISOString(),
        });
      }

      // 2. OIDC PKCE Authorize, Token, UserInfo, Revoke
      if (request.method === 'POST' && url.pathname === '/oauth/authorize') {
        const body = (await request.json()) as {
          clientId: string;
          redirectUri: string;
          codeChallenge: string;
          codeChallengeMethod?: string;
          scope?: string;
          user: { id: string; email: string; name: string; role: string };
        };
        return json(engine.issueAuthorizationCode(body), 201);
      }
      if (request.method === 'POST' && url.pathname === '/oauth/token') {
        const body = (await request.json()) as {
          code: string;
          clientId: string;
          redirectUri: string;
          codeVerifier: string;
        };
        return json(engine.exchangeCodeForTokens(body));
      }
      if (request.method === 'GET' && url.pathname === '/oauth/userinfo') {
        const token = getBearer(request);
        const claims = token ? engine.verifyJwt(token) : null;
        if (!claims) return json({ error: 'invalid_token' }, 401);
        return json({
          sub: claims.sub,
          email: claims.email,
          name: claims.name,
          role: claims.role,
          scope: claims.scope,
        });
      }

      // 3. Authenticated Control Plane Routes (Webhooks, OTel DX, Brain Sync)
      const bearer = getBearer(request);
      const jwtClaims = bearer ? engine.verifyJwt(bearer) : null;
      const serviceAuthorized = Boolean(
        env.CRAFT_INGEST_TOKEN && bearer && bearer === env.CRAFT_INGEST_TOKEN
      );

      // Inbound Webhooks authenticate via HMAC-SHA256 signature
      if (request.method === 'POST' && url.pathname.startsWith('/webhooks/inbound/')) {
        const source = url.pathname.slice('/webhooks/inbound/'.length) || 'external';
        const rawBody = await request.text();
        const del = engine.receiveInboundWebhook({
          source,
          eventType: request.headers.get('X-Craft-Event') ?? 'external.webhook',
          timestamp: request.headers.get('X-Craft-Timestamp') ?? '',
          signatureHeader: request.headers.get('X-Craft-Signature-256') ?? '',
          rawBody,
        });
        return json({ accepted: true, delivery: del });
      }

      if (!jwtClaims && !serviceAuthorized) {
        return json({ error: 'unauthorized', message: 'Valid OIDC Bearer token required.' }, 401);
      }

      if (request.method === 'POST' && url.pathname === '/webhooks/endpoints') {
        const body = (await request.json()) as {
          workspaceId: string;
          url: string;
          events?: string[];
        };
        return json(
          engine.registerWebhookEndpoint({
            workspaceId: body.workspaceId,
            url: body.url,
            events: body.events ?? [],
          }),
          201
        );
      }
      if (request.method === 'GET' && url.pathname === '/webhooks/endpoints') {
        const ws = url.searchParams.get('workspaceId') ?? undefined;
        return json({
          endpoints: engine.store.listWebhookEndpoints(ws).map(({ secret: _s, ...ep }) => ep),
        });
      }
      if (request.method === 'POST' && url.pathname === '/webhooks/dispatch') {
        const body = (await request.json()) as {
          workspaceId: string;
          eventType: string;
          payload?: Record<string, unknown>;
        };
        return json(
          engine.dispatchSignedWebhook({
            workspaceId: body.workspaceId,
            eventType: body.eventType,
            payload: body.payload ?? {},
          })
        );
      }
      if (request.method === 'GET' && url.pathname === '/webhooks/deliveries') {
        return json({ deliveries: engine.store.listWebhookDeliveries(50) });
      }

      // 4. OpenTelemetry OTLP/HTTP DX Tracker
      if (request.method === 'POST' && url.pathname === '/v1/traces') {
        const body = (await request.json()) as Parameters<typeof engine.ingestOtlpTraces>[0];
        return json(engine.ingestOtlpTraces(body), 202);
      }
      if (request.method === 'POST' && url.pathname === '/v1/metrics') {
        const body = (await request.json()) as Parameters<typeof engine.ingestOtlpMetrics>[0];
        return json(engine.ingestOtlpMetrics(body), 202);
      }
      if (request.method === 'GET' && url.pathname === '/v1/dx/summary') {
        return json(engine.store.getDxSummary());
      }

      // 5. Coding Agent Brain Task Sync
      if (request.method === 'POST' && url.pathname === '/v1/brain/sync/push') {
        const body = (await request.json()) as { tasks?: SyncedBrainTask[] };
        const result = engine.syncBrainTasksPush(body.tasks ?? []);
        return json({ synced: true, ...result });
      }
      if (request.method === 'GET' && url.pathname === '/v1/brain/sync/pull') {
        const sinceHlc = url.searchParams.get('sinceHlc') ?? undefined;
        const tasks = engine.syncBrainTasksPull(sinceHlc);
        return json({ tasks, count: tasks.length });
      }
      if (request.method === 'GET' && url.pathname === '/v1/brain/status') {
        const tasks = engine.syncBrainTasksPull();
        return json({
          syncedTasksCount: tasks.length,
          dx: engine.store.getDxSummary(),
        });
      }

      return json({ error: 'not_found', path: url.pathname }, 404);
    } catch (err) {
      return json(
        { error: 'bad_request', message: err instanceof Error ? err.message : 'Request failed' },
        400
      );
    }
  },
};
