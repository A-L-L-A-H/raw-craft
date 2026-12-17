import crypto from 'node:crypto';
import { CONTROL_PLANE_CONTRACT } from '@craft/contracts';
import { compareHlc, parseHlc } from '@craft/sync-client';

export interface OidcAuthCodeRecord {
  code: string;
  clientId: string;
  userId: string;
  email: string;
  name: string;
  role: string;
  scope: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  expiresAt: string;
  consumedAt?: string | null;
}

export interface OidcTokenClaims {
  iss: string;
  sub: string;
  aud: string;
  jti: string;
  email: string;
  name: string;
  role: string;
  scope: string;
  iat: number;
  exp: number;
  /**
   * The kind of the token.
   *
   * It is what tells a token of access from a token of refresh — and the
   * token of refresh is carried in the same place as the token of access.
   */
  tokenType?: 'access' | 'refresh';
}

export interface WebhookEndpointRecord {
  id: string;
  workspaceId: string;
  url: string;
  events: string[];
  secret: string;
  active: boolean;
  createdAt: string;
}

export interface WebhookDeliveryRecord {
  id: string;
  endpointId?: string | null;
  /**
   * The workspace the delivery belongs to.
   *
   * It did not, so the deliveries could not be narrowed to one workspace
   * — and a caller of one workspace read the whole body of the
   * deliveries of every other workspace.
   */
  workspaceId?: string;
  direction: 'outbound' | 'inbound';
  source: string;
  eventType: string;
  signatureValid: boolean;
  statusCode: number;
  /**
   * Whether the endpoint answered. A status without it was never observed.
   */
  delivered?: boolean;
  payloadJson: string;
  createdAt: string;
}

export interface OtelSpanRecord {
  spanId: string;
  traceId: string;
  serviceName: string;
  operationName: string;
  statusCode: 'OK' | 'ERROR';
  durationMs: number;
  attributes: Record<string, unknown>;
  recordedAt: string;
}

export interface OtelMetricRecord {
  id: string;
  serviceName: string;
  metricName: string;
  metricValue: number;
  unit: string;
  attributes: Record<string, unknown>;
  recordedAt: string;
}

/**
 * A log record.
 *
 * The contract declares the endpoint of the logs, and it was never
 * implemented, so the signal was dropped wherever it came from.
 */
export interface OtelLogRecord {
  id: string;
  serviceName: string;
  severity: string;
  body: string;
  traceId: string;
  attributes: Record<string, unknown>;
  recordedAt: string;
}

export interface SyncedBrainTask {
  taskId: string;
  title: string;
  status: string;
  priority: string;
  domain: string;
  worldSlug: string;
  owner: string;
  dependsOn: string[];
  tags: string[];
  contentHash: string;
  hlc: string;
  deviceId: string;
  updatedAt: string;
}

export interface ControlPlaneStore {
  saveAuthCode(rec: OidcAuthCodeRecord): void;
  consumeAuthCode(code: string): OidcAuthCodeRecord | null;
  saveToken(jti: string, tokenType: 'access' | 'refresh', claims: OidcTokenClaims): void;
  isTokenRevoked(jti: string): boolean;
  revokeToken(jti: string): void;
  saveWebhookEndpoint(ep: WebhookEndpointRecord): void;
  listWebhookEndpoints(workspaceId?: string): WebhookEndpointRecord[];
  saveWebhookDelivery(del: WebhookDeliveryRecord): void;
  listWebhookDeliveries(limit?: number, workspaceId?: string): WebhookDeliveryRecord[];
  saveOtelSpans(spans: OtelSpanRecord[]): void;
  /**
   * Every span that was recorded.
   *
   * The summary carries twenty of them, so it is a view and not the
   * record. Writing a payload through the summary kept only twenty of the
   * spans it carried.
   */
  listOtelSpans(limit?: number): OtelSpanRecord[];
  saveOtelMetrics(metrics: OtelMetricRecord[]): void;
  saveOtelLogs(logs: OtelLogRecord[]): void;
  listOtelLogs(limit?: number): OtelLogRecord[];
  getDxSummary(): {
    totalSpans: number;
    errorSpans: number;
    errorRatePct: number;
    avgLatencyMs: number;
    agentTurns: number;
    toolInvocations: number;
    totalTokens: number;
    servicesActive: string[];
    recentSpans: OtelSpanRecord[];
  };
  upsertBrainTasks(tasks: SyncedBrainTask[]): { applied: number; ignoredStale: number };
  pullBrainTasks(sinceHlc?: string): SyncedBrainTask[];
}

const ALLOWED_CLIENTS = new Map(
  CONTROL_PLANE_CONTRACT.oidc.clients.map((c) => [c.clientId, c])
);

/**
 * The signing key of the process, when the environment does not name one.
 *
 * The worker builds an engine for every request, so the key has to be the
 * same for every one of them — otherwise a token that was minted by one
 * request is refused by the next, and every webhook is signed with a key
 * that nobody can check.
 *
 * The key is kept for the life of the process. A deployment that restarts
 * loses it, so the environment has to name one; the health of the worker
 * says so.
 */
let processSigningKey: string | null = null;

/** The key the process signs with, when the environment does not name one. */
function processSigningKeyValue(): string {
  if (!processSigningKey) {
    processSigningKey = crypto.randomBytes(32).toString('hex');
  }
  return processSigningKey;
}

/** The secret the process signs webhooks with, when the environment does not name one. */
let processWebhookSecret: string | null = null;

function processWebhookSecretValue(): string {
  if (!processWebhookSecret) {
    processWebhookSecret = crypto.randomBytes(32).toString('hex');
  }
  return processWebhookSecret;
}

function base64UrlEncode(buf: Buffer | string): string {
  const b = typeof buf === 'string' ? Buffer.from(buf, 'utf8') : buf;
  return b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Buffer {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

function timingSafeCompare(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/**
 * Strict SSRF guard blocking private IPv4/IPv6 ranges, loopback, and cloud metadata IPs.
 */
export function validateSafeWebhookUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Webhook target URL must use https://.' };
  }

  // The host is stripped of its brackets and of the zone a link-local
  // address may carry, because the address a URL keeps is not the shape the
  // rules below are written for.
  //
  // An IPv6 address was kept in its bracketed form, so a unique-local
  // address (`[fd00::1]`) and a mapped loopback (`[::ffff:7f00:1]`) both
  // passed every rule here.
  const rawHost = parsed.hostname.toLowerCase();
  const host = rawHost.replace(/^\[/, '').replace(/\]$/, '').split('%')[0] ?? '';

  // An IPv4 address that an IPv6 address maps. The address is written in
  // hexadecimal, the way the URL keeps it.
  const mappedIpv4 = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
  const mappedIsLoopbackOrPrivate = mappedIpv4
    ? (() => {
        const high = Number.parseInt(mappedIpv4[1], 16);
        const low = Number.parseInt(mappedIpv4[2], 16);
        // The two halves of the address, as an IPv4 address.
        const first = high >> 8;
        const second = high & 0xff;
        const third = low >> 8;
        const fourth = low & 0xff;
        return (
          first === 127 ||
          first === 10 ||
          (first === 172 && second >= 16 && second <= 31) ||
          (first === 192 && second === 168) ||
          (first === 169 && second === 254) ||
          first === 0
        );
      })()
    : false;

  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '0:0:0:0:0:0:0:1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^0\./.test(host) ||
    // An IPv6 unique-local address (fc00::/7).
    /^f[cd][0-9a-f]{2}:/.test(host) ||
    // An IPv6 link-local address (fe80::/10).
    /^fe[89ab][0-9a-f]:/.test(host) ||
    // An IPv6 address that maps a loopback or a private IPv4 address.
    mappedIsLoopbackOrPrivate
  ) {
    return { ok: false, reason: `Blocked private, loopback, or metadata host "${rawHost}".` };
  }
  return { ok: true, url: parsed };
}

export function validateRedirectUri(rawUri: string): boolean {
  try {
    const u = new URL(rawUri);
    if (u.protocol === 'https:') return true;
    if (u.protocol === 'craft:') return true;
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Whether a redirect belongs to a client.
 *
 * The contract registers the redirects of every client, and a redirect
 * that is not registered is a redirect to an address the workspace does
 * not know — so the code of the authorization would be handed to it.
 *
 * The check used to look at the scheme alone, so any address that spoke
 * https could receive the code of any client.
 */
export function redirectUriAllowed(clientId: string, rawUri: string): boolean {
  const client = ALLOWED_CLIENTS.get(clientId);
  if (!client) return false;
  const registered = client.redirectUris ?? [];
  return registered.includes(rawUri);
}

export function computePkceS256(codeVerifier: string): string {
  return base64UrlEncode(crypto.createHash('sha256').update(codeVerifier, 'utf8').digest());
}

/**
 * The name of a severity, from the number the standard carries.
 *
 * The numbers are the ones the standard of the severity defines, from
 * TRACE at 1 to FATAL at 24.
 */
export function severityName(severityNumber?: number): string {
  switch (severityNumber) {
    case 1:
    case 2:
      return 'TRACE';
    case 3:
    case 4:
      return 'DEBUG';
    case 5:
    case 6:
    case 7:
    case 8:
      return 'INFO';
    case 9:
    case 10:
    case 11:
    case 12:
      return 'WARN';
    case 13:
    case 14:
    case 15:
    case 16:
    case 17:
      return 'ERROR';
    case 18:
    case 19:
    case 20:
    case 21:
    case 22:
    case 23:
    case 24:
      return 'FATAL';
    default:
      return 'INFO';
  }
}

/**
 * Writes the body of a webhook delivery.
 *
 * The two planes are two implementations of the same contract, and they
 * have to write the same bytes for the same event — because the
 * signature of a delivery is made over those bytes, and a subscriber
 * that checks the signature made by one plane refuses the delivery of
 * the other.
 *
 * The Go plane used to write the body with json.Marshal, which escapes
 * the characters of HTML. So the Go plane sent the bytes of
 * {"html":"\u003cb\u003ea \u0026 b\u003c/b\u003e"} and this plane sent
 * the bytes of {"html":"<b>a & b</b>"} — so the two planes signed
 * different bytes, and the signature of one plane was refused by the
 * subscriber of the other.
 *
 * So the body is written here, and it is written the way the Go plane
 * writes it now:
 *
 *   - The characters of HTML are not escaped — which is what JSON.stringify
 *     does by itself.
 *
 *   - The line separators are written as they are — which is what
 *     JSON.stringify does by itself, and what the Go plane does now.
 *
 *   - The fields of the envelope are written in the order they are named,
 *     so the order does not depend on the order of the names of a map.
 *
 * The fields of the payload are written in the alphabetical order of
 * their names, so the two planes write the same bytes.
 */
export function buildDispatchBody(
  eventType: string,
  workspaceId: string,
  timestamp: string,
  payload: Record<string, unknown>
): string {
  return JSON.stringify({
    eventType,
    workspaceId,
    timestamp,
    data: sortedByName(payload ?? {}),
  });
}

/**
 * The fields of an object, in the alphabetical order of their names.
 *
 * A map of Go does not carry the order of its names — so the Go plane
 * writes the fields of the payload in the alphabetical order of their
 * names, at every depth, and this plane has to write them in the same
 * order for the two planes to sign the same bytes.
 */
function sortedByName(payload: Record<string, unknown>): Record<string, unknown> {
  const sorted: Record<string, unknown> = {};
  for (const name of Object.keys(payload).sort()) {
    const value = payload[name];
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      sorted[name] = sortedByName(value as Record<string, unknown>);
      continue;
    }
    if (Array.isArray(value)) {
      sorted[name] = value.map((item) =>
        item !== null && typeof item === 'object' && !Array.isArray(item)
          ? sortedByName(item as Record<string, unknown>)
          : item
      );
      continue;
    }
    sorted[name] = value;
  }
  return sorted;
}

export function computeWebhookSignature(secret: string, timestamp: string, rawBody: string): string {
  const mac = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');
  return `sha256=${mac}`;
}

/**
 * The secret of an endpoint, kept in the database.
 *
 * The database used to keep only the hash of the secret, and the hash was
 * never read. A delivery had to be signed with the master secret then, while
 * the subscriber holds the secret of its own endpoint, so the subscriber
 * could not check the signature of anything it received.
 *
 * The secret is kept encrypted with a key that comes from the master secret,
 * so the delivery to an endpoint can be signed with the secret of that
 * endpoint, the way the Go plane does it.
 */
export function encryptWebhookSecret(secret: string, masterSecret: string): string {
  const key = crypto.createHash('sha256').update(`craft-webhook-secret:${masterSecret}`).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const sealed = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${sealed.toString('base64')}`;
}

/**
 * Reads back the secret of an endpoint.
 *
 * A secret that was kept by an older version of the database, which kept
 * only the hash of it, cannot be read back, and the caller is told so.
 */
export function decryptWebhookSecret(
  stored: string,
  masterSecret: string
): { ok: true; secret: string } | { ok: false; reason: string } {
  if (!stored.startsWith('v1:')) {
    return {
      ok: false,
      reason: 'The secret of this endpoint was kept as a hash and cannot be read back.',
    };
  }
  const [, ivB64, tagB64, sealedB64] = stored.split(':');
  if (!ivB64 || !tagB64 || !sealedB64) {
    return { ok: false, reason: 'The stored secret of this endpoint is malformed.' };
  }
  try {
    const key = crypto.createHash('sha256').update(`craft-webhook-secret:${masterSecret}`).digest();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const opened = Buffer.concat([
      decipher.update(Buffer.from(sealedB64, 'base64')),
      decipher.final(),
    ]);
    return { ok: true, secret: opened.toString('utf8') };
  } catch {
    return { ok: false, reason: 'The stored secret of this endpoint could not be opened.' };
  }
}

export function verifyWebhookSignature(params: {
  secret: string;
  timestamp: string;
  rawBody: string;
  signatureHeader: string;
  nowEpochSec?: number;
}): { valid: boolean; reason?: string } {
  const ts = Number(params.timestamp);
  const now = params.nowEpochSec ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > CONTROL_PLANE_CONTRACT.webhooks.maxReplaySkewSeconds) {
    return { valid: false, reason: 'Webhook timestamp outside replay protection window (300s).' };
  }
  const expected = computeWebhookSignature(params.secret, params.timestamp, params.rawBody);
  if (!timingSafeCompare(expected, params.signatureHeader.trim())) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 webhook signature.' };
  }
  return { valid: true };
}

/**
 * Posts a payload to a webhook endpoint and reports what it answered.
 *
 * The webhook used to be recorded as delivered with a fixed status of 202,
 * and nothing ever reached the address it named. The status is now the one
 * the endpoint answered with, and a failure to reach it is reported as such.
 *
 * The delivery is made here so that the memory store and the database store
 * behave the same way.
 */
/**
 * How many spans a request may carry.
 *
 * The data plane and the Go plane hold the same number — so a payload
 * that is refused by one is refused by the others, and a payload that
 * is held by one is held by them.
 */
const MAX_SPANS_PER_REQUEST = 500;

/**
 * How many redirects a delivery follows.
 *
 * It used to follow them without a bound — so an endpoint that answers
 * with a redirect to itself, or to another endpoint that redirects back,
 * was followed for ever. The delivery never ended, and the request that
 * asked for it never answered.
 */
const WEBHOOK_MAX_REDIRECTS = 3;

/**
 * How long a delivery is given.
 *
 * It used to be given no deadline — so an endpoint that accepted the
 * connection and never answered held the delivery for ever.
 */
const WEBHOOK_TIMEOUT_MS = 10_000;

export async function deliverWebhook(
  url: string,
  eventType: string,
  rawBody: string,
  timestamp: string,
  signature: string,
  redirectsLeft = WEBHOOK_MAX_REDIRECTS
): Promise<{ statusCode: number; delivered: boolean }> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Craft-Event': eventType,
          'X-Craft-Timestamp': timestamp,
          'X-Craft-Signature-256': signature,
        },
        body: rawBody,
        // The redirect is not followed on its own.
        //
        // An endpoint that answers with a redirect into the local machine
        // was followed there, so the payload of the workspace was handed
        // to a service that was never registered.
        redirect: 'manual',
        // The delivery is given a deadline.
        //
        // It used to be given none — so an endpoint that accepted the
        // connection and never answered held the delivery for ever.
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
    } catch {
      continue;
    }

    // A redirect is checked before it is followed, the way the address of
    // the endpoint itself is checked.
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) continue;
      // The redirects are followed a few times, and no more.
      if (redirectsLeft <= 0) continue;
      let target: URL;
      try {
        target = new URL(location, url);
      } catch {
        continue;
      }
      const check = validateSafeWebhookUrl(target.toString());
      if (!check.ok) continue;
      return deliverWebhook(
        check.url.toString(),
        eventType,
        rawBody,
        timestamp,
        signature,
        redirectsLeft - 1
      );
    }
    if (response.ok) return { statusCode: response.status, delivered: true };
    // The endpoint answered and refused, so trying again would not help.
    if (response.status < 500 && response.status !== 429) {
      return { statusCode: response.status, delivered: true };
    }
  }
  return { statusCode: 0, delivered: false };
}

export class CraftControlPlaneEngine {
  readonly issuer: string;
  private readonly signingKey: string;
  private readonly webhookMasterSecret: string;
  readonly store: ControlPlaneStore;

  constructor(params: {
    store: ControlPlaneStore;
    issuer?: string;
    signingKey?: string;
    webhookMasterSecret?: string;
  }) {
    // The store is never absent.
    //
    // It was left as it was given, and the engine reached for it — so an
    // engine that was made without one refused every token it was asked
    // about, and the answer was the same as the answer of a token that
    // was not good.
    this.store = params.store ?? new InMemoryControlPlaneStore();
    this.issuer = (params.issuer ?? process.env.OIDC_ISSUER ?? 'http://localhost:3000/api/control-plane').replace(
      /\/+$/,
      ''
    );
    // The key is the same for the life of the process.
    //
    // It used to be a fresh random key for every engine, and the worker
    // built an engine for every request, so a token that was minted by one
    // request was refused by the next — and every webhook was signed with
    // a key nobody could check.
    this.signingKey =
      (params.signingKey ?? process.env.OIDC_SIGNING_KEY ?? '').trim() ||
      processSigningKeyValue();
    this.webhookMasterSecret =
      (params.webhookMasterSecret ?? process.env.WEBHOOK_SIGNING_SECRET ?? '').trim() ||
      processWebhookSecretValue();
  }

  getDiscoveryDocument() {
    const base = this.issuer;
    return {
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      userinfo_endpoint: `${base}/oauth/userinfo`,
      introspection_endpoint: `${base}/oauth/introspect`,
      revocation_endpoint: `${base}/oauth/revoke`,
      jwks_uri: `${base}/.well-known/jwks.json`,
      response_types_supported: ['code'],
      grant_types_supported: CONTROL_PLANE_CONTRACT.oidc.grantTypesSupported,
      code_challenge_methods_supported: CONTROL_PLANE_CONTRACT.oidc.codeChallengeMethodsSupported,
      scopes_supported: CONTROL_PLANE_CONTRACT.oidc.scopesSupported,
      id_token_signing_alg_values_supported: ['HS256'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
    };
  }

  getJwksDocument() {
    const kid = crypto.createHash('sha256').update(this.issuer).digest('hex').slice(0, 12);
    return {
      keys: [
        {
          kty: 'oct',
          use: 'sig',
          alg: 'HS256',
          kid: `craft-edge-${kid}`,
        },
      ],
    };
  }

  signJwt(claims: OidcTokenClaims): string {
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64UrlEncode(JSON.stringify(claims));
    const sig = base64UrlEncode(
      crypto.createHmac('sha256', this.signingKey).update(`${header}.${payload}`).digest()
    );
    return `${header}.${payload}.${sig}`;
  }

  verifyJwt(token: string): OidcTokenClaims | null {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', this.signingKey).update(`${header}.${payload}`).digest()
    );
    if (!timingSafeCompare(expectedSig, sig)) return null;
    try {
      const claims = JSON.parse(base64UrlDecode(payload).toString('utf8')) as OidcTokenClaims;
      const now = Math.floor(Date.now() / 1000);
      if (typeof claims.exp !== 'number' || claims.exp < now) return null;
      if (this.store.isTokenRevoked(claims.jti)) return null;

      // The issuer is this one, and the audience is a client the contract
      // declares.
      //
      // Neither was checked — so a token that was signed with the shared
      // key for another issuer, or for a client that is not in the
      // contract, was taken as one of ours, with whatever role it
      // carried. The key is symmetric and shared, so any disclosure of it
      // was a way to any privilege.
      if (claims.iss !== this.issuer) return null;
      if (!ALLOWED_CLIENTS.has(claims.aud)) return null;

      // A token of refresh is not a token of access.
      //
      // The refresh token is carried in the same place as the access
      // token — so it was accepted as one — and it lives for fourteen
      // days while the access token lives for one hour. So ending the
      // session did not end the access it had given.
      if (typeof claims.tokenType === 'string' && claims.tokenType !== 'access') {
        return null;
      }
      if (typeof claims.jti === 'string' && claims.jti.startsWith('rt_')) {
        return null;
      }
      if (typeof claims.jti === 'string' && claims.jti.startsWith('id_')) {
        return null;
      }

      return claims;
    } catch {
      return null;
    }
  }

  issueAuthorizationCode(input: {
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    codeChallengeMethod?: string;
    scope?: string;
    user: { id: string; email: string; name: string; role: string };
  }): { code: string; expiresIn: number } {
    const client = ALLOWED_CLIENTS.get(input.clientId);
    if (!client) {
      throw new Error(`Unknown OIDC client_id "${input.clientId}".`);
    }
    if (!validateRedirectUri(input.redirectUri)) {
      throw new Error('Invalid redirect_uri scheme.');
    }
    // The redirect has to be one the contract registers for this client.
    //
    // The scheme alone was checked, so any address that spoke https could
    // receive the code of the authorization.
    if (!redirectUriAllowed(input.clientId, input.redirectUri)) {
      throw new Error('redirect_uri is not registered for this client');
    }
    if ((input.codeChallengeMethod ?? 'S256') !== 'S256' || input.codeChallenge.length < 32) {
      throw new Error('PKCE S256 code_challenge is required.');
    }
    const requestedScopes = (input.scope ?? 'openid profile craft:role').split(/\s+/).filter(Boolean);
    const allowedSet = new Set<string>(client.allowedScopes);
    const grantedScopes = requestedScopes.filter((s) => allowedSet.has(s));
    const scope = grantedScopes.length > 0 ? grantedScopes.join(' ') : client.allowedScopes[0];

    const code = `craft_ac_${crypto.randomBytes(24).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 60_000).toISOString();

    this.store.saveAuthCode({
      code,
      clientId: input.clientId,
      userId: input.user.id,
      email: input.user.email,
      name: input.user.name,
      role: input.user.role,
      scope,
      redirectUri: input.redirectUri,
      codeChallenge: input.codeChallenge,
      codeChallengeMethod: 'S256',
      expiresAt,
      consumedAt: null,
    });
    return { code, expiresIn: 60 };
  }

  exchangeCodeForTokens(input: {
    code: string;
    clientId: string;
    redirectUri: string;
    codeVerifier: string;
  }) {
    const record = this.store.consumeAuthCode(input.code);
    if (!record) {
      throw new Error('Invalid, expired, or already consumed authorization code.');
    }
    if (record.clientId !== input.clientId || record.redirectUri !== input.redirectUri) {
      throw new Error('OIDC client_id or redirect_uri mismatch.');
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      throw new Error('Authorization code expired.');
    }
    const computedChallenge = computePkceS256(input.codeVerifier);
    if (!timingSafeCompare(computedChallenge, record.codeChallenge)) {
      throw new Error('PKCE S256 code_verifier verification failed.');
    }

    const now = Math.floor(Date.now() / 1000);
    const accessJti = `at_${crypto.randomUUID()}`;
    const refreshJti = `rt_${crypto.randomUUID()}`;

    const accessClaims: OidcTokenClaims = {
      iss: this.issuer,
      sub: record.userId,
      aud: record.clientId,
      jti: accessJti,
      email: record.email,
      name: record.name,
      role: record.role,
      scope: record.scope,
      iat: now,
      exp: now + 3600,
      tokenType: 'access',
    };

    const refreshClaims: OidcTokenClaims = {
      ...accessClaims,
      jti: refreshJti,
      exp: now + 86400 * 14,
      tokenType: 'refresh',
    };

    this.store.saveToken(accessJti, 'access', accessClaims);
    this.store.saveToken(refreshJti, 'refresh', refreshClaims);

    const accessToken = this.signJwt(accessClaims);
    const idToken = this.signJwt({ ...accessClaims, jti: `id_${crypto.randomUUID()}` });
    const refreshToken = this.signJwt(refreshClaims);

    return {
      token_type: 'Bearer',
      expires_in: 3600,
      scope: record.scope,
      access_token: accessToken,
      id_token: idToken,
      refresh_token: refreshToken,
    };
  }

  registerWebhookEndpoint(input: {
    workspaceId: string;
    url: string;
    events: string[];
  }): { endpoint: Omit<WebhookEndpointRecord, 'secret'>; signingSecret: string } {
    const check = validateSafeWebhookUrl(input.url);
    if (!check.ok) {
      throw new Error(check.reason);
    }
    const secret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const ep: WebhookEndpointRecord = {
      id: `wh_${crypto.randomUUID().slice(0, 12)}`,
      workspaceId: input.workspaceId,
      url: check.url.toString(),
      events: input.events.length > 0 ? input.events : ['brain.task.synced'],
      secret,
      active: true,
      createdAt: new Date().toISOString(),
    };
    this.store.saveWebhookEndpoint(ep);
    const { secret: _hidden, ...safeEp } = ep;
    return {
      endpoint: safeEp,
      // The secret is given whole and once. It used to be cut short, so the
      // subscriber had no way of checking the signature of a delivery.
      signingSecret: secret,
    };
  }

  async dispatchSignedWebhook(input: {
    workspaceId: string;
    eventType: string;
    payload: Record<string, unknown>;
  }): Promise<{ deliveries: WebhookDeliveryRecord[]; signatureHeader: string; timestamp: string }> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    // The body is written by the builder — so the two planes write the
    // same bytes, and the signature of one plane is the signature of the
    // other.
    const rawBody = buildDispatchBody(
      input.eventType,
      input.workspaceId,
      timestamp,
      input.payload
    );
    // The dispatch only reaches the endpoints of the workspace it names.
    //
    // A workspace that is not named used to reach every endpoint of the
    // workspace, so the payload of one workspace was handed to the
    // subscriber of another one.
    const workspaceId = String(input.workspaceId ?? '').trim();
    const endpoints = workspaceId
      ? this.store
          .listWebhookEndpoints(workspaceId)
          .filter(
            (ep) =>
              ep.active &&
              ep.workspaceId === workspaceId &&
              (ep.events.includes('*') || ep.events.includes(input.eventType))
          )
      : [];

    const deliveries: WebhookDeliveryRecord[] = [];

    if (endpoints.length === 0) {
      const synthetic: WebhookDeliveryRecord = {
        id: `whd_${crypto.randomUUID().slice(0, 12)}`,
        endpointId: null,
        workspaceId: input.workspaceId,
        direction: 'outbound',
        source: 'craft-control-plane',
        eventType: input.eventType,
        signatureValid: true,
        statusCode: 202,
        delivered: false,
        payloadJson: rawBody,
        createdAt: new Date().toISOString(),
      };
      this.store.saveWebhookDelivery(synthetic);
      deliveries.push(synthetic);
    } else {
      for (const ep of endpoints) {
        // The webhook is posted to the address it names. It used to be
        // recorded as delivered with a fixed status, and nothing ever
        // reached the address.
        // The memory store keeps the secret of the endpoint, so each one is
        // signed with its own.
        const signature = computeWebhookSignature(ep.secret, timestamp, rawBody);
        const outcome = await deliverWebhook(ep.url, input.eventType, rawBody, timestamp, signature);
        const del: WebhookDeliveryRecord = {
          id: `whd_${crypto.randomUUID().slice(0, 12)}`,
          endpointId: ep.id,
          workspaceId: input.workspaceId,
          direction: 'outbound',
          source: ep.url,
          eventType: input.eventType,
          signatureValid: true,
          statusCode: outcome.statusCode,
          delivered: outcome.delivered,
          payloadJson: rawBody,
          createdAt: new Date().toISOString(),
        };
        this.store.saveWebhookDelivery(del);
        deliveries.push(del);
      }
    }

    // The signature of the master secret is not given to anybody.
    //
    // It used to be returned to the caller of the dispatch — and the
    // inbound route checks the very same secret. So any caller of the
    // dispatch could sign a webhook of its own, and the inbound route
    // would take it as one that was really sent.
    return { deliveries, signatureHeader: '', timestamp };
  }

  receiveInboundWebhook(input: {
    source: string;
    eventType: string;
    timestamp: string;
    signatureHeader: string;
    rawBody: string;
    secretOverride?: string;
    /**
     * The workspace the delivery belongs to.
     *
     * It was not carried — so the delivery was filed under the empty
     * workspace, and it never appeared in the list of the deliveries of
     * any workspace. So it was written and nobody ever saw it.
     */
    workspaceId?: string;
  }): WebhookDeliveryRecord {
    const check = verifyWebhookSignature({
      secret: input.secretOverride ?? this.webhookMasterSecret,
      timestamp: input.timestamp,
      rawBody: input.rawBody,
      signatureHeader: input.signatureHeader,
    });
    const del: WebhookDeliveryRecord = {
      id: `whd_${crypto.randomUUID().slice(0, 12)}`,
      endpointId: null,
      workspaceId: input.workspaceId ?? '',
      direction: 'inbound',
      source: input.source,
      eventType: input.eventType,
      signatureValid: check.valid,
      statusCode: check.valid ? 200 : 401,
      payloadJson: input.rawBody,
      createdAt: new Date().toISOString(),
    };
    this.store.saveWebhookDelivery(del);
    if (!check.valid) {
      throw new Error(check.reason ?? 'Invalid webhook signature.');
    }
    return del;
  }

  ingestOtlpTraces(body: {
    resourceSpans?: Array<{
      resource?: { attributes?: Array<{ key: string; value?: { stringValue?: string } }> };
      scopeSpans?: Array<{
        spans?: Array<{
          spanId?: string;
          traceId?: string;
          name?: string;
          startTimeUnixNano?: string | number;
          endTimeUnixNano?: string | number;
          durationMs?: number;
          status?: { code?: number | string };
          attributes?: Array<{ key: string; value?: { stringValue?: string; intValue?: number; doubleValue?: number } }>;
        }>;
      }>;
    }>;
  }): { acceptedSpans: number } {
    const records: OtelSpanRecord[] = [];
    const nowIso = new Date().toISOString();

    for (const rs of body.resourceSpans ?? []) {
      const svcAttr = rs.resource?.attributes?.find((a) => a.key === 'service.name');
      const serviceName = svcAttr?.value?.stringValue ?? 'craft-coding-agent';

      for (const ss of rs.scopeSpans ?? []) {
        for (const sp of ss.spans ?? []) {
          const attrs: Record<string, unknown> = {};
          for (const a of sp.attributes ?? []) {
            attrs[a.key] =
              a.value?.stringValue ?? a.value?.intValue ?? a.value?.doubleValue ?? '';
          }
          let durationMs = Number(sp.durationMs ?? 0);
          if (!durationMs && sp.startTimeUnixNano && sp.endTimeUnixNano) {
            durationMs = Math.max(
              0,
              (Number(sp.endTimeUnixNano) - Number(sp.startTimeUnixNano)) / 1_000_000
            );
          }
          const isErr = sp.status?.code === 2 || sp.status?.code === 'ERROR';
          records.push({
            spanId: sp.spanId || crypto.randomBytes(8).toString('hex'),
            traceId: sp.traceId || crypto.randomBytes(16).toString('hex'),
            serviceName,
            operationName: sp.name || 'agent.operation',
            statusCode: isErr ? 'ERROR' : 'OK',
            durationMs: Math.round(durationMs * 100) / 100,
            attributes: attrs,
            recordedAt: nowIso,
          });
        }
      }
    }

    if (records.length > 0) {
      this.store.saveOtelSpans(records);
    }
    // The number that is reported is the number that was written.
    //
    // It used to be the number that arrived — so a payload of more spans
    // than the store holds was reported as accepted, and the spans that
    // did not fit were dropped without a word. The Go plane and the data
    // plane report the same way, and they hold the same number.
    return { acceptedSpans: Math.min(records.length, MAX_SPANS_PER_REQUEST) };
  }

  ingestOtlpMetrics(body: {
    metrics?: Array<{
      serviceName?: string;
      name: string;
      value: number;
      unit?: string;
      attributes?: Record<string, unknown>;
    }>;
  }): { acceptedMetrics: number } {
    const nowIso = new Date().toISOString();
    const list: OtelMetricRecord[] = (body.metrics ?? []).map((m) => ({
      id: `mt_${crypto.randomUUID().slice(0, 12)}`,
      serviceName: m.serviceName ?? 'craft-coding-agent',
      metricName: m.name,
      // The value of a metric is a number.
      //
      // It used to be whatever the number of it was — so a value that was
      // not a number became a number that is not a number, and it was
      // written to the store. And the summary adds the values up, so the
      // sum of them was a number that is not a number too.
      metricValue: Number.isFinite(Number(m.value)) ? Number(m.value) : 0,
      unit: m.unit ?? '1',
      attributes: m.attributes ?? {},
      recordedAt: nowIso,
    }));
    if (list.length > 0) {
      this.store.saveOtelMetrics(list);
    }
    // The number that is reported is the number that was written.
    //
    // It used to be the number that arrived — so a payload of more
    // metrics than the store holds was reported as accepted, and the
    // metrics that did not fit were dropped without a word.
    return { acceptedMetrics: Math.min(list.length, MAX_SPANS_PER_REQUEST) };
  }

  /**
   * Reads the logs of OTLP/JSON.
   *
   * The contract declares the endpoint of the logs, and it was never
   * implemented, so the signal was dropped wherever it came from.
   */
  ingestOtlpLogs(body: {
    resourceLogs?: Array<{
      resource?: { attributes?: Array<{ key: string; value?: { stringValue?: string } }> };
      scopeLogs?: Array<{
        logRecords?: Array<{
          timeUnixNano?: string | number;
          severityNumber?: number;
          severityText?: string;
          body?: { stringValue?: string };
          traceId?: string;
          spanId?: string;
          attributes?: Array<{
            key: string;
            value?: { stringValue?: string; intValue?: number; doubleValue?: number };
          }>;
        }>;
      }>;
    }>;
  }): { acceptedLogs: number } {
    const records: OtelLogRecord[] = [];
    const nowIso = new Date().toISOString();

    for (const rl of body.resourceLogs ?? []) {
      const svcAttr = rl.resource?.attributes?.find((a) => a.key === 'service.name');
      const serviceName = svcAttr?.value?.stringValue ?? 'craft-coding-agent';

      for (const sl of rl.scopeLogs ?? []) {
        for (const lr of sl.logRecords ?? []) {
          const attrs: Record<string, unknown> = {};
          for (const a of lr.attributes ?? []) {
            attrs[a.key] =
              a.value?.stringValue ?? a.value?.intValue ?? a.value?.doubleValue ?? '';
          }
          records.push({
            id: `lg_${crypto.randomUUID().slice(0, 12)}`,
            serviceName,
            severity: lr.severityText ?? severityName(lr.severityNumber),
            body: lr.body?.stringValue ?? '',
            traceId: lr.traceId ?? '',
            attributes: attrs,
            recordedAt: nowIso,
          });
        }
      }
    }

    if (records.length > 0) {
      this.store.saveOtelLogs(records);
    }
    // The number that is reported is the number that was written.
    return { acceptedLogs: Math.min(records.length, MAX_SPANS_PER_REQUEST) };
  }

  syncBrainTasksPush(tasks: SyncedBrainTask[]) {
    return this.store.upsertBrainTasks(tasks);
  }

  syncBrainTasksPull(sinceHlc?: string) {
    return this.store.pullBrainTasks(sinceHlc);
  }

  getMasterWebhookSecretForTesting(): string {
    return this.webhookMasterSecret;
  }
}

/**
 * How many tasks the store holds.
 *
 * The store is in memory, and it grows with every task that is pushed
 * to it — so a service that pushed fifty thousand tasks filled the
 * memory of the edge worker, and a pull handed all of them back in one
 * answer.
 *
 * So the store holds a bounded number of tasks, and the oldest are
 * removed when there are more. The oldest are the ones with the
 * smallest clock — and a device that asks for them again gets them from
 * the device that has them.
 *
 * The bound is the same the Go plane gives — so the two planes hold the
 * same number of tasks, and a client that syncs with both sees the same
 * thing.
 */
const MAX_BRAIN_TASKS = 10000;

/**
 * How many codes of the sign in the store holds.
 *
 * A code is used once, and it is only of use for a few minutes. So a
 * code that was used long ago is of no use to anyone — and keeping it
 * for ever filled the memory of the edge worker.
 */
const MAX_AUTH_CODES = 10000;

/**
 * How many revoked tokens the store holds.
 *
 * A revoked token is remembered so that a token that was revoked is
 * refused. And a token that was revoked long ago is one that no client
 * holds any more — so it may be forgotten.
 */
const MAX_REVOKED_TOKENS = 10000;

export class InMemoryControlPlaneStore implements ControlPlaneStore {
  private codes = new Map<string, OidcAuthCodeRecord>();
  private revoked = new Set<string>();
  private webhooks = new Map<string, WebhookEndpointRecord>();
  private deliveries: WebhookDeliveryRecord[] = [];
  private spans: OtelSpanRecord[] = [];
  private metrics: OtelMetricRecord[] = [];
  private logs: OtelLogRecord[] = [];
  private brainTasks = new Map<string, SyncedBrainTask>();

  saveAuthCode(rec: OidcAuthCodeRecord): void {
    this.codes.set(rec.code, rec);
    this.evictAuthCodes();
  }

  /**
   * Removes the codes that are of no use.
   *
   * The codes are removed in the order of their deadline — and the
   * deadline of a code is when it stops being of use. So the code that
   * is removed first is the one that was going to expire first.
   */
  private evictAuthCodes(): void {
    if (this.codes.size <= MAX_AUTH_CODES) return;
    const ordered = Array.from(this.codes.values()).sort((a, b) =>
      String(a.expiresAt ?? '').localeCompare(String(b.expiresAt ?? ''))
    );
    const excess = this.codes.size - Math.floor(MAX_AUTH_CODES * 0.9);
    for (const code of ordered.slice(0, excess)) {
      this.codes.delete(code.code);
    }
  }

  consumeAuthCode(code: string): OidcAuthCodeRecord | null {
    const rec = this.codes.get(code);
    if (!rec || rec.consumedAt) return null;
    rec.consumedAt = new Date().toISOString();
    return rec;
  }

  saveToken(_jti: string, _tokenType: 'access' | 'refresh', _claims: OidcTokenClaims): void {}

  isTokenRevoked(jti: string): boolean {
    return this.revoked.has(jti);
  }

  revokeToken(jti: string): void {
    this.revoked.add(jti);
    // The revoked tokens are remembered so that a token that was revoked
    // is refused — and a list that grows for ever filled the memory of
    // the edge worker.
    //
    // So the list is bounded — and the oldest is forgotten, because a
    // token that was revoked long ago is one that no client holds any
    // more.
    if (this.revoked.size > MAX_REVOKED_TOKENS) {
      const first = this.revoked.values().next();
      if (!first.done) this.revoked.delete(first.value);
    }
  }

  saveWebhookEndpoint(ep: WebhookEndpointRecord): void {
    this.webhooks.set(ep.id, ep);
  }

  listWebhookEndpoints(workspaceId?: string): WebhookEndpointRecord[] {
    const all = Array.from(this.webhooks.values());
    return workspaceId ? all.filter((e) => e.workspaceId === workspaceId) : all;
  }

  saveWebhookDelivery(del: WebhookDeliveryRecord): void {
    this.deliveries.unshift(del);
    if (this.deliveries.length > 200) this.deliveries.length = 200;
  }

  listWebhookDeliveries(limit = 50, workspaceId?: string): WebhookDeliveryRecord[] {
    // The deliveries are of one workspace.
    //
    // They were of every workspace — so a caller of one workspace read
    // the whole body of the deliveries of every other workspace.
    const ofThisWorkspace = workspaceId
      ? this.deliveries.filter((delivery) => delivery.workspaceId === workspaceId)
      : this.deliveries;
    return ofThisWorkspace.slice(0, limit);
  }

  saveOtelSpans(spans: OtelSpanRecord[]): void {
    this.spans.unshift(...spans);
    if (this.spans.length > 500) this.spans.length = 500;
  }

  listOtelSpans(limit = 500): OtelSpanRecord[] {
    return this.spans.slice(0, limit);
  }

  saveOtelMetrics(metrics: OtelMetricRecord[]): void {
    this.metrics.unshift(...metrics);
    if (this.metrics.length > 500) this.metrics.length = 500;
  }

  saveOtelLogs(logs: OtelLogRecord[]): void {
    this.logs.unshift(...logs);
    if (this.logs.length > 500) this.logs.length = 500;
  }

  listOtelLogs(limit = 50): OtelLogRecord[] {
    return this.logs.slice(0, limit);
  }

  getDxSummary() {
    const totalSpans = this.spans.length;
    const errorSpans = this.spans.filter((s) => s.statusCode === 'ERROR').length;
    const avgLatencyMs =
      totalSpans > 0
        ? Math.round((this.spans.reduce((acc, s) => acc + s.durationMs, 0) / totalSpans) * 100) /
          100
        : 0;
    const agentTurns = this.spans.filter((s) => s.operationName.startsWith('agent.turn')).length;
    const toolInvocations = this.spans.filter((s) =>
      s.operationName.startsWith('agent.tool')
    ).length;
    const totalTokens = this.metrics
      .filter((m) => m.metricName === 'agent.tokens.total')
      .reduce((acc, m) => acc + m.metricValue, 0);
    const servicesActive = Array.from(new Set(this.spans.map((s) => s.serviceName)));
    return {
      totalSpans,
      errorSpans,
      errorRatePct: totalSpans > 0 ? Math.round((errorSpans / totalSpans) * 10000) / 100 : 0,
      avgLatencyMs,
      agentTurns,
      toolInvocations,
      totalTokens,
      servicesActive,
      recentSpans: this.spans.slice(0, 20),
    };
  }

  upsertBrainTasks(tasks: SyncedBrainTask[]): { applied: number; ignoredStale: number } {
    let applied = 0;
    let ignoredStale = 0;
    for (const incoming of tasks) {
      // A clock that is not a clock is refused.
      //
      // It used to be stored, so a task with a malformed clock came back
      // in the pull and was handed to every client — while the Go plane
      // refused it.
      if (!parseHlc(incoming.hlc)) {
        ignoredStale += 1;
        continue;
      }
      const existing = this.brainTasks.get(incoming.taskId);
      if (existing && compareHlc(incoming.hlc, existing.hlc) < 0) {
        ignoredStale += 1;
        continue;
      }
      this.brainTasks.set(incoming.taskId, incoming);
      applied += 1;
    }
    // The store holds a bounded number of tasks — so a push that brings
    // more than it holds does not fill the memory of the worker.
    //
    // The removal is done when the store is over its bound and not on
    // every push — so a push of many tasks does not sort them all every
    // time.
    if (this.brainTasks.size > MAX_BRAIN_TASKS) {
      this.evictBrainTasks();
    }
    return { applied, ignoredStale };
  }

  /**
   * Removes the tasks that are over the bound.
   *
   * The oldest are the ones with the smallest clock — so the tasks that
   * are removed are the ones a device that is behind would ask for
   * first, and the ones a device that is up to date would not.
   *
   * Enough are removed to bring the store well under its bound — so a
   * push of a great many tasks does not sort them all every time.
   */
  private evictBrainTasks(): void {
    if (this.brainTasks.size <= MAX_BRAIN_TASKS) return;
    const ordered = Array.from(this.brainTasks.values()).sort((a, b) =>
      compareHlc(a.hlc, b.hlc)
    );
    const excess = this.brainTasks.size - Math.floor(MAX_BRAIN_TASKS * 0.9);
    for (const task of ordered.slice(0, excess)) {
      this.brainTasks.delete(task.taskId);
    }
  }

  pullBrainTasks(sinceHlc?: string): SyncedBrainTask[] {
    const all = Array.from(this.brainTasks.values());
    // The tasks are ordered by their clock, whether there is a cursor or
    // not.
    //
    // Without a cursor they were ordered by their name, so the same three
    // tasks came back in a different order depending on which plane and
    // which storage answered — and a client that applies them in the
    // order it got them applies them in a different sequence each time.
    const ordered = all.sort((a, b) => compareHlc(a.hlc, b.hlc));
    if (!sinceHlc) return ordered;
    return ordered.filter((t) => compareHlc(t.hlc, sinceHlc) > 0);
  }
}
