import type { FastifyReply, FastifyRequest } from 'fastify';
import { isPrivateOrMetadataHost } from '@craft/kernel';
import { getRequestTraceContext } from '../observability/telemetry.ts';

/**
 * Routes owned by the Rust Core Server (`apps/server`).
 *
 * The core server lives under a prefix of its own, so the data plane can
 * tell its routes from its own and hand them to the right server.
 */
const CORE_SERVER_PREFIX = '/api/core';

/**
 * SSRF guard for CRAFT_CORE_SERVER_URL.
 *
 * The same rule the Go control plane follows: an address over https, or
 * over http on the local machine for development, and never a private or
 * metadata address.
 */
export function validateSafeCoreServerUrl(
  rawUrl: string
): { ok: true; origin: string; baseUrl: string } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid CRAFT_CORE_SERVER_URL format.' };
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
        'CRAFT_CORE_SERVER_URL must use https:// (or http://localhost for local Rust core dev).',
    };
  }

  // The rules of the address are in one place, so every upstream of the
  // workspace is held to the same ones.
  if (!isLocalDev && isPrivateOrMetadataHost(host)) {
    return {
      ok: false,
      reason: `Blocked private or metadata host "${host}" for the Rust core server.`,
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
      reason: `Blocked private or metadata host "${host}" for the Rust core server.`,
    };
  }

  return {
    ok: true,
    origin: parsed.origin,
    baseUrl: parsed.toString().replace(/\/+$/, ''),
  };
}

/** Whether a path belongs to the Rust core server. */
export function isCoreServerOwnedPath(pathname: string): boolean {
  return pathname === CORE_SERVER_PREFIX || pathname.startsWith(`${CORE_SERVER_PREFIX}/`);
}

/**
 * Hands a request to the Rust core server, when there is one.
 *
 * The answer is true when the request was handed over, so the data plane
 * stops and lets the core server answer.
 */
export async function tryProxyToCoreServer(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<boolean> {
  const rawUrl = (process.env.CRAFT_CORE_SERVER_URL ?? '').trim();
  if (!rawUrl) return false;

  const urlPath = request.url.split('?')[0] ?? '';
  if (!isCoreServerOwnedPath(urlPath)) return false;

  const check = validateSafeCoreServerUrl(rawUrl);
  if (!check.ok) return false;

  const headers: Record<string, string> = {};
  if (typeof request.headers.authorization === 'string') {
    headers.authorization = request.headers.authorization;
  }
  if (typeof request.headers['content-type'] === 'string') {
    headers['content-type'] = request.headers['content-type'];
  }
  // The trace is carried on to the core server — so the work it does
  // belongs to the same trace as the work that was asked for.
  //
  // It was not carried on — so the core server started a trace of its
  // own for every request, and the two halves of one request could not
  // be put together.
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

    const upstream = await fetch(`${check.baseUrl}${request.url}`, {
      method,
      headers,
      body: serializedBody,
      signal: controller.signal,
    });

    const payload = await upstream.text();
    reply.code(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) reply.header('content-type', contentType);
    return reply.send(payload);
  } catch {
    // The core server could not be reached. The data plane answers instead,
    // so the caller is never left without an answer.
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** What the core server upstream looks like from here. */
export interface CoreServerUpstreamStatus {
  configuredUrl: string | null;
  urlValid: boolean;
  urlError: string | null;
  reachable: boolean;
  latencyMs: number | null;
}

/**
 * Asks whether the core server is there.
 *
 * The answer is what the interface shows about the plane, so it is asked
 * rather than assumed.
 */
export async function probeCoreServer(): Promise<CoreServerUpstreamStatus> {
  const rawUrl = (process.env.CRAFT_CORE_SERVER_URL ?? '').trim();
  if (!rawUrl) {
    return {
      configuredUrl: null,
      urlValid: false,
      urlError: null,
      reachable: false,
      latencyMs: null,
    };
  }

  const check = validateSafeCoreServerUrl(rawUrl);
  if (!check.ok) {
    return {
      configuredUrl: rawUrl,
      urlValid: false,
      urlError: check.reason,
      reachable: false,
      latencyMs: null,
    };
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${check.baseUrl}/api/core/health`, {
      signal: controller.signal,
    });
    return {
      configuredUrl: rawUrl,
      urlValid: true,
      urlError: null,
      reachable: res.ok,
      latencyMs: Date.now() - started,
    };
  } catch {
    return {
      configuredUrl: rawUrl,
      urlValid: true,
      urlError: null,
      reachable: false,
      latencyMs: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Hands the routes of the core server to it, when there is one.
 *
 * The data plane answers every route it owns, and hands the routes of the
 * core server to it, so the two can run beside each other.
 */
export function registerCoreServerProxy(fastify: import('fastify').FastifyInstance): void {
  fastify.addHook('preHandler', async (request, reply) => {
    const proxied = await tryProxyToCoreServer(request, reply);
    if (proxied) {
      return reply;
    }
  });
}
