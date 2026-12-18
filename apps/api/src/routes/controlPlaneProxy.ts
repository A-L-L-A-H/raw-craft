import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { isPrivateOrMetadataHost } from '@craft/kernel';
import { getRequestTraceContext } from '../observability/telemetry.ts';

export interface ControlPlaneUpstreamStatus {
  mode: 'go-remote' | 'local-embedded-fallback';
  configuredUrl: string | null;
  urlValid: boolean;
  urlError: string | null;
  reachable: boolean;
  latencyMs: number | null;
}

/**
 * SSRF guard for CRAFT_CONTROL_PLANE_GO_URL.
 * Allows https:// public origins or http://localhost / 127.0.0.1 for local Go Control Plane dev,
 * while strictly blocking RFC1918 LAN ranges and cloud metadata endpoints.
 */
export function validateSafeControlPlaneUrl(rawUrl: string):
  | { ok: true; origin: string; baseUrl: string }
  | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid CRAFT_CONTROL_PLANE_GO_URL format.' };
  }

  const host = parsed.hostname.toLowerCase();
/**
 * The hosts that are the services of the workspace.
 *
 * The compose file names them, and they are on the network of the
 * workspace, so they are as local as the machine that runs them. They
 * were refused, so the data plane answered every route of the core plane
 * and of the control plane itself while the services that should answer
 * them were running.
 */
const WORKSPACE_SERVICE_HOSTS = ['core-server-rust', 'control-plane-go', 'server-rust'];

  const isLocalDev =
    host === 'localhost' || host === '127.0.0.1' || WORKSPACE_SERVICE_HOSTS.includes(host);

  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalDev)) {
    return {
      ok: false,
      reason:
        'CRAFT_CONTROL_PLANE_GO_URL must use https:// (or http://localhost for local Go dev).',
    };
  }

  // The rules of the address are in one place, so every upstream of the
  // workspace is held to the same ones.
  if (!isLocalDev && isPrivateOrMetadataHost(host)) {
    return {
      ok: false,
      reason: `Blocked private or metadata host "${host}" for Go Control Plane upstream.`,
    };
  }

  // The loopback over https is not the machine of the developer.
  //
  // The address of the developer is served over http, and only there. So
  // an address that says the loopback over https is refused — and the
  // address written as a number is refused too, because the parser of the
  // address turns it into the loopback.
  if (isLocalDev && parsed.protocol !== 'http:' && !WORKSPACE_SERVICE_HOSTS.includes(host)) {
    return {
      ok: false,
      reason: `Blocked private or metadata host "${host}" for Go Control Plane upstream.`,
    };
  }

  return {
    ok: true,
    origin: parsed.origin,
    baseUrl: parsed.toString().replace(/\/+$/, ''),
  };
}

/**
 * Routes owned by the isolated Go Control Plane (`apps/control-plane`) when deployed externally.
 */
const GO_CONTROL_PLANE_PREFIXES = [
  '/api/control-plane/.well-known/',
  // The handshake of the sign-in is NOT handed over to the Go plane.
  //
  // The code of the authorization is held by the engine that issued it —
  // so the authorization and the exchange of the code have to be
  // answered by the SAME plane. And the session of the caller of the
  // interface is a session of the data plane, and the Go plane knows
  // only the tokens of its own issuer.
  //
  // So the authorization was answered here — because the Go plane
  // refused the session of the caller — and the exchange was answered
  // there — because the Go plane was asked first. So the code was
  // offered to a plane that had never issued it, and the exchange was
  // refused as a code that was "invalid, expired, or already consumed".
  //
  // So the whole of the handshake is answered by the plane that reads
  // the session of the caller.
  '/api/control-plane/webhooks/',
  '/api/control-plane/v1/traces',
  '/api/control-plane/v1/metrics',
  '/api/control-plane/v1/dx/summary',
  '/api/control-plane/v1/brain/sync/push',
  '/api/control-plane/v1/brain/sync/pull',
  // The logs and the status of the brain are owned by the Go plane too, so
  // they are handed over to it — the way the traces and the metrics are.
  //
  // They were answered here, so the store of the Go plane never held the
  // logs that were sent through this plane.
  '/api/control-plane/v1/logs',
  '/api/control-plane/v1/brain/status',
];

export function isGoControlPlaneOwnedPath(pathname: string): boolean {
  return GO_CONTROL_PLANE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function probeGoControlPlane(): Promise<ControlPlaneUpstreamStatus> {
  const rawUrl = (process.env.CRAFT_CONTROL_PLANE_GO_URL ?? '').trim();
  if (!rawUrl) {
    return {
      mode: 'local-embedded-fallback',
      configuredUrl: null,
      urlValid: false,
      urlError: null,
      reachable: false,
      latencyMs: null,
    };
  }

  const check = validateSafeControlPlaneUrl(rawUrl);
  if (!check.ok) {
    return {
      mode: 'local-embedded-fallback',
      configuredUrl: null,
      urlValid: false,
      urlError: check.reason,
      reachable: false,
      latencyMs: null,
    };
  }

  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${check.baseUrl}/health`, { signal: controller.signal });
    clearTimeout(timer);
    return {
      mode: res.ok ? 'go-remote' : 'local-embedded-fallback',
      configuredUrl: check.origin,
      urlValid: true,
      urlError: null,
      reachable: res.ok,
      latencyMs: Math.max(1, Date.now() - started),
    };
  } catch {
    return {
      mode: 'local-embedded-fallback',
      configuredUrl: check.origin,
      urlValid: true,
      urlError: null,
      reachable: false,
      latencyMs: Math.max(1, Date.now() - started),
    };
  }
}

/**
 * Proxies Go-owned Control Plane requests to the external Go service when CRAFT_CONTROL_PLANE_GO_URL
 * is configured and passes SSRF validation. Returns true if proxied, false to fall back locally.
 */
export async function tryProxyToGoControlPlane(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<boolean> {
  const rawUrl = (process.env.CRAFT_CONTROL_PLANE_GO_URL ?? '').trim();
  if (!rawUrl) return false;

  const urlPath = request.url.split('?')[0] ?? '';
  if (!isGoControlPlaneOwnedPath(urlPath)) return false;

  const check = validateSafeControlPlaneUrl(rawUrl);
  if (!check.ok) return false;

  const targetUrl = `${check.baseUrl}${request.url}`;
  const headers: Record<string, string> = {};
  if (typeof request.headers.authorization === 'string') {
    headers.authorization = request.headers.authorization;
  }
  if (typeof request.headers['content-type'] === 'string') {
    headers['content-type'] = request.headers['content-type'];
  }
  for (const h of ['x-craft-event', 'x-craft-timestamp', 'x-craft-signature-256']) {
    const val = request.headers[h];
    if (typeof val === 'string') headers[h] = val;
  }
  // The trace is carried on to the control plane — so the work it does
  // belongs to the same trace as the work that was asked for.
  const traceparent = getRequestTraceContext(request)?.header;
  if (traceparent) {
    headers.traceparent = traceparent;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const method = request.method.toUpperCase();
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const serializedBody =
      hasBody && request.body !== undefined
        ? typeof request.body === 'string'
          ? request.body
          : JSON.stringify(request.body)
        : undefined;
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: serializedBody,
      signal: controller.signal,
    });

    // The upstream refused the caller — so the request is handed to the
    // plane of this process.
    //
    // The Go plane knows the tokens of its own issuer — and the session
    // of the caller of the interface is a session of the data plane. So
    // the upstream refused every request that carried one, and the
    // handshake of the sign-in of the browser could never begin.
    //
    // And the plane of this process accepts the session — so the
    // request is handed to it, and the answer is the answer of the
    // plane that CAN read the session.
    //
    // And the whole of the handshake goes to ONE plane — because the
    // code of the authorization is held by the engine that issued it.
    // So the exchange of the code is held by the same plane as the
    // authorization of it — and the answer of the exchange is a
    // refusal of a code that the other plane never saw.
    if (upstream.status === 401) {
      return false;
    }

    const text = await upstream.text();
    const ct = upstream.headers.get('content-type') ?? 'application/json';
    reply
      .code(upstream.status)
      .header('content-type', ct)
      .header('x-craft-plane', 'go-control-plane')
      .send(text);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Native Fastify preHandler hook that intercepts Go-owned Control Plane routes before local fallback handlers.
 */
export function registerGoControlPlaneProxy(fastify: FastifyInstance): void {
  fastify.addHook('preHandler', async (request, reply) => {
    const proxied = await tryProxyToGoControlPlane(request, reply);
    if (proxied) {
      return reply;
    }
  });
}
