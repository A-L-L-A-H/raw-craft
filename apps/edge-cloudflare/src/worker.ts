import crypto from 'node:crypto';
import {
  CraftControlPlaneEngine,
  InMemoryControlPlaneStore,
  computePkceS256,
  computeWebhookSignature,
  decryptWebhookSecret,
  deliverWebhook,
  encryptWebhookSecret,
  redirectUriAllowed,
  validateRedirectUri,
  validateSafeWebhookUrl,
  verifyWebhookSignature,
  type OidcTokenClaims,
  type SyncedBrainTask,
  type WebhookDeliveryRecord,
  type WebhookEndpointRecord,
} from './controlPlaneCore.ts';
import {
  D1ControlPlaneStore,
  type D1DatabaseLike,
  type KvNamespaceLike,
} from './d1Store.ts';
import { CONTROL_PLANE_CONTRACT, isKnownWorkspaceId } from '@craft/contracts';

export interface CloudflareEnv {
  OIDC_ISSUER?: string;
  OIDC_SIGNING_KEY?: string;
  WEBHOOK_SIGNING_SECRET?: string;
  CRAFT_INGEST_TOKEN?: string;
  CONTROL_PLANE_DB?: D1DatabaseLike;
  OIDC_SESSIONS_KV?: KvNamespaceLike;
}

const fallbackMemoryStore = new InMemoryControlPlaneStore();
const ALLOWED_CLIENTS = new Map(
  CONTROL_PLANE_CONTRACT.oidc.clients.map((c) => [c.clientId, c])
);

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

function timingSafeStrEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/**
 * The identity of a caller.
 *
 * The role is part of it, because the role decides what the caller may do,
 * so it is read from the token the caller carries and never from the body
 * of a request.
 */
interface EdgeCaller {
  id: string;
  email: string;
  name: string;
  role: string;
}

/**
 * The identity of the caller of a request.
 *
 * A caller is either an operator with a valid access token or a service
 * holding the ingest token. Without either there is no caller, and the
 * caller decides what the request may do.
 */
async function resolveCaller(
  request: Request,
  env: CloudflareEnv,
  engine: CraftControlPlaneEngine,
  d1Store: D1ControlPlaneStore | null
): Promise<EdgeCaller | null> {
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ?? '';
  if (!bearer) return null;

  // A service that holds the ingest token acts on its own behalf.
  if (env.CRAFT_INGEST_TOKEN && timingSafeStrEqual(bearer, env.CRAFT_INGEST_TOKEN)) {
    return { id: 'craft-service', email: 'service@craft.local', name: 'CRAFT Service', role: 'Service' };
  }

  const claims = engine.verifyJwt(bearer);
  if (!claims) return null;
  if (d1Store && (await d1Store.isTokenRevoked(claims.jti))) return null;

  return {
    id: claims.sub,
    email: claims.email,
    name: claims.name,
    role: claims.role,
  };
}

/**
 * Cloudflare Worker Entrypoint — CRAFT Phase 2 Centralized Edge Control Plane:
 * - Persists to Cloudflare D1 (`CONTROL_PLANE_DB`) + KV (`OIDC_SESSIONS_KV`) when bound,
 *   with automatic in-memory fallback for zero-config unit tests.
 * - OIDC Discovery, JWKS, PKCE S256 Authorize, Token Exchange, UserInfo, Revoke
 * - HMAC-SHA256 SSRF-Protected Webhook Hub (Inbound + Outbound + Deliveries)
 * - OpenTelemetry OTLP/HTTP DX Tracker (/v1/traces, /v1/metrics, /v1/dx/summary)
 * - Coding Agent Internal Brain Task Sync (/v1/brain/sync/push, /pull, /status)
 */
export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);
    const useD1 = Boolean(env.CONTROL_PLANE_DB);
    const d1Store = env.CONTROL_PLANE_DB
      ? new D1ControlPlaneStore(env.CONTROL_PLANE_DB, env.OIDC_SESSIONS_KV)
      : null;

    const engine = new CraftControlPlaneEngine({
      store: fallbackMemoryStore,
      issuer: env.OIDC_ISSUER ?? url.origin,
      signingKey: env.OIDC_SIGNING_KEY,
      webhookMasterSecret: env.WEBHOOK_SIGNING_SECRET,
    });

    const verifyTokenWithRevocation = async (token: string | null): Promise<OidcTokenClaims | null> => {
      if (!token) return null;
      const claims = engine.verifyJwt(token);
      if (!claims) return null;
      if (d1Store && (await d1Store.isTokenRevoked(claims.jti))) {
        return null;
      }
      return claims;
    };

    try {
      // 1. OIDC Discovery, JWKS & Edge Health
      if (request.method === 'GET' && url.pathname === '/.well-known/openid-configuration') {
        return json(engine.getDiscoveryDocument());
      }
      if (request.method === 'GET' && url.pathname === '/.well-known/jwks.json') {
        return json(engine.getJwksDocument());
      }
      if (request.method === 'GET' && url.pathname === '/health') {
        // A secret the environment does not name is a secret the process
        // made up for itself. It works, but it is lost when the worker
        // restarts, and it is not the secret the operator thinks it is, so
        // the health says so.
        const missingSecrets: string[] = [];
        if (!env.OIDC_SIGNING_KEY?.trim()) missingSecrets.push('OIDC_SIGNING_KEY');
        if (!env.WEBHOOK_SIGNING_SECRET?.trim()) missingSecrets.push('WEBHOOK_SIGNING_SECRET');

        return json({
          status: missingSecrets.length > 0 ? 'degraded' : 'ok',
          plane: 'craft-cloudflare-edge-control-plane',
          phase: 'phase-2-d1',
          storageBackend: useD1 ? 'cloudflare-d1' : 'in-memory-fallback',
          d1Bound: useD1,
          kvBound: Boolean(env.OIDC_SESSIONS_KV),
          missingSecrets,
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
        };

        // The caller has to say who they are. The identity is taken from the
        // token they carry, never from the request, so an anonymous caller
        // cannot ask for an authorization code that carries a role they
        // chose for themselves.
        const caller = await resolveCaller(request, env, engine, d1Store);
        if (!caller) {
          return json(
            { error: 'unauthorized', message: 'Authentication required to authorize OIDC client.' },
            401
          );
        }

        const client = ALLOWED_CLIENTS.get(body.clientId);
        if (!client) throw new Error(`Unknown OIDC client_id "${body.clientId}".`);
        if (!validateRedirectUri(body.redirectUri)) throw new Error('Invalid redirect_uri scheme.');
        // The redirect has to be one the contract registers for this
        // client.
        //
        // The scheme alone was checked, so any address that spoke https
        // could receive the code of the authorization.
        if (!redirectUriAllowed(body.clientId, body.redirectUri)) {
          throw new Error('redirect_uri is not registered for this client');
        }
        if ((body.codeChallengeMethod ?? 'S256') !== 'S256' || body.codeChallenge.length < 32) {
          throw new Error('PKCE S256 code_challenge is required.');
        }
        const requestedScopes = (body.scope ?? 'openid profile craft:role').split(/\s+/).filter(Boolean);
        const allowedSet = new Set<string>(client.allowedScopes);
        const granted = requestedScopes.filter((s) => allowedSet.has(s));
        const scope = granted.length > 0 ? granted.join(' ') : client.allowedScopes[0];
        const code = `craft_ac_${crypto.randomBytes(24).toString('hex')}`;
        const expiresAt = new Date(Date.now() + 60_000).toISOString();

        if (!d1Store) {
          return json(
            engine.issueAuthorizationCode({
              clientId: body.clientId,
              redirectUri: body.redirectUri,
              codeChallenge: body.codeChallenge,
              codeChallengeMethod: body.codeChallengeMethod,
              scope: body.scope,
              user: caller,
            }),
            201
          );
        }

        await d1Store.saveAuthCode({
          code,
          clientId: body.clientId,
          userId: caller.id,
          email: caller.email,
          name: caller.name,
          role: caller.role,
          scope,
          redirectUri: body.redirectUri,
          codeChallenge: body.codeChallenge,
          codeChallengeMethod: 'S256',
          expiresAt,
          consumedAt: null,
        });
        return json({ code, expiresIn: 60 }, 201);
      }

      if (request.method === 'POST' && url.pathname === '/oauth/token') {
        const body = (await request.json()) as {
          code: string;
          clientId: string;
          redirectUri: string;
          codeVerifier: string;
        };
        if (!d1Store) {
          return json(engine.exchangeCodeForTokens(body));
        }

        const record = await d1Store.consumeAuthCode(body.code);
        if (!record) throw new Error('Invalid, expired, or already consumed authorization code.');
        if (record.clientId !== body.clientId || record.redirectUri !== body.redirectUri) {
          throw new Error('OIDC client_id or redirect_uri mismatch.');
        }
        if (new Date(record.expiresAt).getTime() < Date.now()) {
          throw new Error('Authorization code expired.');
        }
        const computedChallenge = computePkceS256(body.codeVerifier);
        if (!timingSafeStrEqual(computedChallenge, record.codeChallenge)) {
          throw new Error('PKCE S256 code_verifier verification failed.');
        }

        const now = Math.floor(Date.now() / 1000);
        const accessJti = `at_${crypto.randomUUID()}`;
        const refreshJti = `rt_${crypto.randomUUID()}`;
        const accessClaims: OidcTokenClaims = {
          iss: engine.issuer,
          sub: record.userId,
          aud: record.clientId,
          jti: accessJti,
          email: record.email,
          name: record.name,
          role: record.role,
          scope: record.scope,
          iat: now,
          exp: now + 3600,
        };
        const refreshClaims: OidcTokenClaims = {
          ...accessClaims,
          jti: refreshJti,
          exp: now + 86400 * 14,
        };

        await d1Store.saveToken(accessJti, 'access', accessClaims);
        await d1Store.saveToken(refreshJti, 'refresh', refreshClaims);

        return json({
          token_type: 'Bearer',
          expires_in: 3600,
          scope: record.scope,
          access_token: engine.signJwt(accessClaims),
          id_token: engine.signJwt({ ...accessClaims, jti: `id_${crypto.randomUUID()}` }),
          refresh_token: engine.signJwt(refreshClaims),
        });
      }

      if (request.method === 'GET' && url.pathname === '/oauth/userinfo') {
        const claims = await verifyTokenWithRevocation(getBearer(request));
        if (!claims) return json({ error: 'invalid_token' }, 401);
        return json({
          sub: claims.sub,
          email: claims.email,
          name: claims.name,
          role: claims.role,
          scope: claims.scope,
          iss: claims.iss,
        });
      }

      if (request.method === 'POST' && url.pathname === '/oauth/revoke') {
        const claims = await verifyTokenWithRevocation(getBearer(request));
        if (!claims) return json({ error: 'invalid_token' }, 401);
        if (d1Store) {
          await d1Store.revokeToken(claims.jti);
        } else {
          engine.store.revokeToken(claims.jti);
        }
        return json({ revoked: true, jti: claims.jti });
      }

      // The introspection of a token.
      //
      // The document of the discovery names the endpoint, and it was never
      // implemented, so a resource server had no way of asking whether a
      // token is still good.
      if (request.method === 'POST' && url.pathname === '/oauth/introspect') {
        // The introspection says whether a token is good, so it is an
        // oracle: anybody who has seen a token could learn whether it is
        // still good, and who it belongs to.
        //
        // The Go control plane refuses this outright, and the two planes
        // must agree.
        const caller = await resolveCaller(request, env, engine, d1Store);
        if (!caller) {
          return json(
            {
              error: 'unauthorized',
              message: 'Authentication required to introspect a token.',
            },
            401
          );
        }
        if (!['Admin', 'Director', 'SecOps'].includes(caller.role)) {
          return json(
            {
              error: 'forbidden',
              message: 'Admin, Director, or SecOps role required to introspect a token.',
            },
            403
          );
        }

        const body = (await request.json().catch(() => ({}))) as { token?: string };
        const token = String(body.token ?? '').trim();
        if (!token) {
          return json({ error: 'invalid_request', error_description: 'A token is required.' }, 400);
        }
        const claims = await verifyTokenWithRevocation(token);
        if (!claims) {
          // The standard says a token that is not good is not an error, it
          // is an answer that says the token is not active.
          return json({ active: false });
        }
        return json({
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
      }

      // 3. Inbound Webhooks (authenticated via HMAC-SHA256 signature)
      if (request.method === 'POST' && url.pathname.startsWith('/webhooks/inbound/')) {
        const source = url.pathname.slice('/webhooks/inbound/'.length) || 'external';
        const rawBody = await request.text();
        const eventType = request.headers.get('X-Craft-Event') ?? 'external.webhook';
        const timestamp = request.headers.get('X-Craft-Timestamp') ?? '';
        const signatureHeader = request.headers.get('X-Craft-Signature-256') ?? '';

        if (!d1Store) {
          // A signature that is not good is refused with a 401.
          //
          // It used to be a 400, while the same refusal on the path of
          // the database was a 401 — so the two paths of the same worker
          // answered the same refusal differently.
          let del: WebhookDeliveryRecord;
          try {
            del = engine.receiveInboundWebhook({
              source,
              // The workspace the delivery belongs to.
              //
              // It was not carried — so the delivery was filed under the
              // empty workspace, and it never appeared in the list of the
              // deliveries of any workspace.
              workspaceId: request.headers.get('X-Craft-Workspace') ?? 'ws-studio-zero',
              eventType,
              timestamp,
              signatureHeader,
              rawBody,
            });
          } catch {
            return json(
              {
                error: 'invalid_signature',
                message: 'Invalid HMAC-SHA256 webhook signature.',
              },
              401
            );
          }
          return json({ accepted: true, delivery: del });
        }

        const check = verifyWebhookSignature({
          secret: env.WEBHOOK_SIGNING_SECRET ?? engine.getMasterWebhookSecretForTesting(),
          timestamp,
          rawBody,
          signatureHeader,
        });
        const del: WebhookDeliveryRecord = {
          id: `whd_${crypto.randomUUID().slice(0, 12)}`,
          endpointId: null,
          // The workspace the delivery belongs to.
          //
          // It was not carried — so the delivery was filed under the
          // empty workspace, and it never appeared in the list of the
          // deliveries of any workspace.
          workspaceId: request.headers.get('X-Craft-Workspace') ?? 'ws-studio-zero',
          direction: 'inbound',
          source,
          eventType,
          signatureValid: check.valid,
          statusCode: check.valid ? 200 : 401,
          payloadJson: rawBody,
          createdAt: new Date().toISOString(),
        };
        await d1Store.saveWebhookDelivery(del);
        if (!check.valid) {
          return json({ error: 'invalid_signature', message: check.reason }, 401);
        }
        return json({ accepted: true, delivery: del });
      }

      // 4. Authenticated Control Plane Routes (OIDC JWT or Service Ingest Token)
      const bearer = getBearer(request);
      const jwtClaims = await verifyTokenWithRevocation(bearer);
      const serviceAuthorized = Boolean(
        env.CRAFT_INGEST_TOKEN &&
          bearer &&
          timingSafeStrEqual(bearer, env.CRAFT_INGEST_TOKEN)
      );

      if (!jwtClaims && !serviceAuthorized) {
        return json({ error: 'unauthorized', message: 'Valid OIDC Bearer token required.' }, 401);
      }

      if (request.method === 'POST' && url.pathname === '/webhooks/endpoints') {
        // Registering a webhook hands the subscriber the signing secret
        // and the payloads of the workspace, so only a role that may
        // manage the webhooks may do it. The Go plane and the data plane
        // both refuse anything else.
        const caller = await resolveCaller(request, env, engine, d1Store);
        if (!caller || !['Admin', 'Director', 'SecOps'].includes(caller.role)) {
          return json(
            {
              error: 'forbidden',
              message: 'Only Admin, Director, or SecOps may register webhooks.',
            },
            403
          );
        }
        const body = (await request.json()) as {
          workspaceId: string;
          url: string;
          events?: string[];
        };
        // The webhook is of one workspace.
        //
        // The name of the workspace was taken as it was — so a caller
        // could register a webhook in a workspace of its own making, and
        // the deliveries of that workspace would be a secret nobody had
        // to keep.
        const namedWorkspace = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
        if (!isKnownWorkspaceId(namedWorkspace)) {
          return json(
            {
              error: 'forbidden',
              message: `The workspace "${namedWorkspace}" is not one of this workspace.`,
              code: 'WORKSPACE_FORBIDDEN',
            },
            403
          );
        }
        if (!d1Store) {
          return json(
            engine.registerWebhookEndpoint({
              workspaceId: body.workspaceId,
              url: body.url,
              events: body.events ?? [],
            }),
            201
          );
        }

        const check = validateSafeWebhookUrl(body.url);
        if (!check.ok) throw new Error(check.reason);
        const secret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
        const ep: WebhookEndpointRecord = {
          id: `wh_${crypto.randomUUID().slice(0, 12)}`,
          workspaceId: body.workspaceId,
          url: check.url.toString(),
          events: body.events && body.events.length > 0 ? body.events : ['brain.task.synced'],
          secret,
          active: true,
          createdAt: new Date().toISOString(),
        };
        // The secret is kept encrypted, so a delivery to this endpoint can
        // be signed with the secret of the endpoint itself.
        await d1Store.saveWebhookEndpoint(
          ep,
          encryptWebhookSecret(secret, env.WEBHOOK_SIGNING_SECRET ?? engine.getMasterWebhookSecretForTesting())
        );
        const { secret: _hidden, ...safeEp } = ep;
        // The secret is given whole and once. It used to be cut short, so
        // the subscriber had no way of checking the signature of a delivery.
        return json({ endpoint: safeEp, signingSecret: secret }, 201);
      }

      if (request.method === 'GET' && url.pathname === '/webhooks/endpoints') {
        // The endpoints are of one workspace.
        //
        // Without a workspace the list was of every workspace — so a
        // caller of one workspace read the addresses of the webhooks of
        // every other workspace.
        const ws = url.searchParams.get('workspaceId') ?? undefined;
        if (!ws) {
          return json(
            {
              error: 'bad_request',
              message: 'A workspace is required to list the webhook endpoints.',
            },
            400
          );
        }
        const endpoints = d1Store
          ? (await d1Store.listWebhookEndpoints(ws)).map(({ secretCipher: _c, ...ep }) => ep)
          : engine.store.listWebhookEndpoints(ws).map(({ secret: _s, ...ep }) => ep);
        return json({ endpoints });
      }

      if (request.method === 'POST' && url.pathname === '/webhooks/dispatch') {
        const body = (await request.json()) as {
          workspaceId: string;
          eventType: string;
          payload?: Record<string, unknown>;
        };
        // The deliveries are of one workspace.
        //
        // The name of the workspace was taken as it was — so a caller
        // could send the deliveries of a workspace of its own making.
        const namedWorkspace = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
        if (!isKnownWorkspaceId(namedWorkspace)) {
          return json(
            {
              error: 'forbidden',
              message: `The workspace "${namedWorkspace}" is not one of this workspace.`,
              code: 'WORKSPACE_FORBIDDEN',
            },
            403
          );
        }
        if (!d1Store) {
          return json(
            await engine.dispatchSignedWebhook({
              workspaceId: body.workspaceId,
              eventType: body.eventType,
              payload: body.payload ?? {},
            }),
            202
          );
        }

        const timestamp = String(Math.floor(Date.now() / 1000));
        const rawBody = JSON.stringify({
          eventType: body.eventType,
          workspaceId: body.workspaceId,
          timestamp,
          data: body.payload ?? {},
        });
        // The dispatch only reaches the endpoints of the workspace it
        // names, so the payload of one workspace is never handed to the
        // subscriber of another one.
        const workspaceId = String(body.workspaceId ?? '').trim();
        const endpoints = (workspaceId
          ? await d1Store.listWebhookEndpoints(workspaceId)
          : []
        ).filter(
          (ep) =>
            ep.active &&
            ep.workspaceId === workspaceId &&
            (ep.events.includes('*') || ep.events.includes(body.eventType))
        );
        const deliveries: WebhookDeliveryRecord[] = [];
        if (endpoints.length === 0) {
          const synthetic: WebhookDeliveryRecord = {
            id: `whd_${crypto.randomUUID().slice(0, 12)}`,
            endpointId: null,
            direction: 'outbound',
            source: 'craft-cloudflare-edge',
            eventType: body.eventType,
            signatureValid: true,
            statusCode: 202,
            delivered: false,
            payloadJson: rawBody,
            createdAt: new Date().toISOString(),
          };
          await d1Store.saveWebhookDelivery(synthetic);
          deliveries.push(synthetic);
        } else {
          for (const ep of endpoints) {
            // The webhook is posted to the address it names. It used to be
            // recorded as delivered with a fixed status, and nothing ever
            // reached the address.
            //
            // The signature is made with the secret of the endpoint itself,
            // so the subscriber can check it with the secret it was given
            // when it registered.
            const opened = decryptWebhookSecret(
              ep.secretCipher,
              env.WEBHOOK_SIGNING_SECRET ?? engine.getMasterWebhookSecretForTesting()
            );
            if (!opened.ok) {
              // The secret of this endpoint cannot be read back, so there is
              // no way to sign a delivery the subscriber could check.
              const del: WebhookDeliveryRecord = {
                id: `whd_${crypto.randomUUID().slice(0, 12)}`,
                endpointId: ep.id,
                direction: 'outbound',
                source: ep.url,
                eventType: body.eventType,
                signatureValid: false,
                statusCode: 0,
                delivered: false,
                payloadJson: rawBody,
                createdAt: new Date().toISOString(),
              };
              await d1Store.saveWebhookDelivery(del);
              deliveries.push(del);
              continue;
            }
            const signature = computeWebhookSignature(opened.secret, timestamp, rawBody);
            const outcome = await deliverWebhook(ep.url, body.eventType, rawBody, timestamp, signature);
            const del: WebhookDeliveryRecord = {
              id: `whd_${crypto.randomUUID().slice(0, 12)}`,
              endpointId: ep.id,
              direction: 'outbound',
              source: ep.url,
              eventType: body.eventType,
              signatureValid: true,
              statusCode: outcome.statusCode,
              delivered: outcome.delivered,
              payloadJson: rawBody,
              createdAt: new Date().toISOString(),
            };
            await d1Store.saveWebhookDelivery(del);
            deliveries.push(del);
          }
        }
        // The signature of the master secret is not given to anybody.
        //
        // It used to be returned to the caller of the dispatch — and the
        // inbound route checks the very same secret. So any caller of the
        // dispatch could sign a webhook of its own, and the inbound route
        // would take it as one that was really sent.
        return json({ deliveries, signatureHeader: '', timestamp }, 202);
      }

      if (request.method === 'GET' && url.pathname === '/webhooks/deliveries') {
        // The deliveries are of one workspace.
        //
        // They were of every workspace — so a caller of one workspace read
        // the whole body of the deliveries of every other workspace.
        const ws = url.searchParams.get('workspaceId') ?? undefined;
        if (!ws) {
          return json(
            {
              error: 'bad_request',
              message: 'A workspace is required to list the webhook deliveries.',
            },
            400
          );
        }
        const deliveries = d1Store
          ? await d1Store.listWebhookDeliveries(50, ws)
          : engine.store.listWebhookDeliveries(50, ws);
        return json({ deliveries });
      }

      // 5. OpenTelemetry OTLP/HTTP DX Tracker
      if (request.method === 'POST' && url.pathname === '/v1/traces') {
        const body = (await request.json()) as Parameters<typeof engine.ingestOtlpTraces>[0];
        if (!d1Store) {
          return json(engine.ingestOtlpTraces(body), 202);
        }
        // The spans are read by the core parser, then written to D1.
        //
        // They used to be taken from the summary, which carries twenty of
        // them, so a payload of fifty spans was reported as accepted and
        // only twenty were kept.
        const tempMem = new InMemoryControlPlaneStore();
        const parserEngine = new CraftControlPlaneEngine({ store: tempMem });
        const parsed = parserEngine.ingestOtlpTraces(body);
        const spans = tempMem.listOtelSpans();
        if (spans.length > 0) await d1Store.saveOtelSpans(spans);
        // The number that is reported is the number that was written.
        //
        // The parser counted every span of the payload, while the store
        // holds a bounded number of them — so a payload of more spans
        // than the store holds was reported as accepted, and the spans
        // that did not fit were dropped without a word.
        return json({ acceptedSpans: spans.length }, 202);
      }

      if (request.method === 'POST' && url.pathname === '/v1/metrics') {
        const body = (await request.json()) as Parameters<typeof engine.ingestOtlpMetrics>[0];
        if (!d1Store) {
          return json(engine.ingestOtlpMetrics(body), 202);
        }
        const nowIso = new Date().toISOString();
        const metrics = (body.metrics ?? []).map((m) => ({
          id: `mt_${crypto.randomUUID().slice(0, 12)}`,
          serviceName: m.serviceName ?? 'craft-coding-agent',
          metricName: m.name,
          // The value of a metric is a number.
          //
          // It used to be whatever the number of it was — so a value
          // that was not a number became a number that is not a number,
          // and it was written to the store.
          metricValue: Number.isFinite(Number(m.value)) ? Number(m.value) : 0,
          unit: m.unit ?? '1',
          attributes: m.attributes ?? {},
          recordedAt: nowIso,
        }));
        if (metrics.length > 0) await d1Store.saveOtelMetrics(metrics);
        return json({ acceptedMetrics: metrics.length }, 202);
      }

      if (request.method === 'GET' && url.pathname === '/v1/dx/summary') {
        const summary = d1Store ? await d1Store.getDxSummary() : engine.store.getDxSummary();
        return json(summary);
      }

      // The logs of OTLP/JSON. The contract declares the endpoint, and it
      // was never implemented, so the signal was dropped.
      if (request.method === 'POST' && url.pathname === '/v1/logs') {
        const body = (await request.json()) as Parameters<typeof engine.ingestOtlpLogs>[0];
        if (!d1Store) {
          return json(engine.ingestOtlpLogs(body), 202);
        }
        // The records are read by the engine and then written to the
        // database, so both stores read a log the same way.
        const tempMem = new InMemoryControlPlaneStore();
        const parserEngine = new CraftControlPlaneEngine({ store: tempMem });
        parserEngine.ingestOtlpLogs(body);
        const logs = tempMem.listOtelLogs(500);
        if (logs.length > 0) await d1Store.saveOtelLogs(logs);
        return json({ acceptedLogs: logs.length }, 202);
      }

      if (request.method === 'GET' && url.pathname === '/v1/logs') {
        const logs = d1Store
          ? await d1Store.listOtelLogs(50)
          : engine.store.listOtelLogs(50);
        return json({ logs });
      }

      // 6. Coding Agent Brain Task Sync (HLC)
      if (request.method === 'POST' && url.pathname === '/v1/brain/sync/push') {
        const body = (await request.json()) as { tasks?: SyncedBrainTask[] };
        const result = d1Store
          ? await d1Store.upsertBrainTasks(body.tasks ?? [])
          : engine.syncBrainTasksPush(body.tasks ?? []);
        return json({ synced: true, storageBackend: useD1 ? 'cloudflare-d1' : 'in-memory', ...result });
      }

      if (request.method === 'GET' && url.pathname === '/v1/brain/sync/pull') {
        const sinceHlc = url.searchParams.get('sinceHlc') ?? undefined;
        const tasks = d1Store
          ? await d1Store.pullBrainTasks(sinceHlc)
          : engine.syncBrainTasksPull(sinceHlc);
        return json({ tasks, count: tasks.length });
      }

      if (request.method === 'GET' && url.pathname === '/v1/brain/status') {
        const tasks = d1Store ? await d1Store.pullBrainTasks() : engine.syncBrainTasksPull();
        const dx = d1Store ? await d1Store.getDxSummary() : engine.store.getDxSummary();
        return json({
          syncedTasksCount: tasks.length,
          storageBackend: useD1 ? 'cloudflare-d1' : 'in-memory',
          dx,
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
