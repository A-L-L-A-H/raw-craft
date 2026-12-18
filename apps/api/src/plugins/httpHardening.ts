import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import fastifyCompress from '@fastify/compress';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyRateLimit from '@fastify/rate-limit';
import { redactSecretsInUrl } from '@craft/kernel';

export interface HttpHardeningOptions {
  isProduction: boolean;
  enableStructuredLogs?: boolean;
  rateLimitMax?: number;
}

/**
 * Registers production-grade HTTP perimeter hardening on the Fastify 5 instance:
 * - Explicit correlation Request-ID on every request/response
 * - Security headers via @fastify/helmet (iframe-friendly CSP for AI Studio & Tauri)
 * - Explicit CORS policy via @fastify/cors
 * - Response compression (gzip/deflate/brotli) via @fastify/compress
 * - Per-client rate limiting via @fastify/rate-limit (exempting health & SSE streams)
 * - Structured JSON request telemetry logging (opt-in via CRAFT_HTTP_LOGS=1 or production)
 */
export async function registerHttpHardening(
  app: FastifyInstance,
  options: HttpHardeningOptions
): Promise<void> {
  const allowedOrigins = (process.env.CRAFT_CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  // 1. Correlation Request-ID & Structured Telemetry Hook
  app.addHook('onRequest', async (request, reply) => {
    const incoming = request.headers['x-request-id'];
    const reqId =
      typeof incoming === 'string' && incoming.trim().length > 0 && incoming.length <= 64
        ? incoming.trim()
        : `req_${crypto.randomBytes(6).toString('hex')}`;
    (request as unknown as { craftRequestId: string; craftStartMs: number }).craftRequestId = reqId;
    (request as unknown as { craftStartMs: number }).craftStartMs = Date.now();
    reply.header('X-Request-Id', reqId);
  });

  const emitStructuredLogs =
    options.enableStructuredLogs ??
    (process.env.CRAFT_HTTP_LOGS === '1' || (options.isProduction && process.env.NODE_ENV !== 'test'));

  if (emitStructuredLogs) {
    app.addHook('onResponse', async (request, reply) => {
      if (!request.url.startsWith('/api/')) return;
      const meta = request as unknown as { craftRequestId?: string; craftStartMs?: number };
      const durationMs = meta.craftStartMs ? Date.now() - meta.craftStartMs : 0;
      console.log(
        JSON.stringify({
          level: reply.statusCode >= 500 ? 'error' : reply.statusCode >= 400 ? 'warn' : 'info',
          service: 'craft-api',
          requestId: meta.craftRequestId ?? request.id,
          method: request.method,
          // The address is written without the secrets it may carry.
          //
          // The token of the caller travels in the address of a stream —
          // the browser cannot name itself in a header of an
          // `EventSource`. So the address of every stream carried the
          // token of the caller, and the access log wrote it down — so
          // the log of the server held the sessions of every caller.
          url: redactSecretsInUrl(request.url),
          statusCode: reply.statusCode,
          durationMs,
          timestamp: new Date().toISOString(),
        })
      );
    });
  }

  // 2. Security Headers (Helmet with iframe-safe frame-ancestors & Vite/inline style compatibility)
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: options.isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
            imgSrc: ["'self'", 'data:', 'blob:'],
            connectSrc: ["'self'", 'https:', 'ws:', 'wss:'],
            frameAncestors: ["'self'", 'https://*.aistudio.google.com', 'https://aistudio.google.com', 'https://*.run.app'],
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    frameguard: false,
  });

  // 3. Explicit CORS Policy
  //
  // The origins that are allowed are the ones that were named, and the
  // ones of the machine itself when the workspace runs on it.
  //
  // Every origin was allowed when none was named — so a site that was not
  // part of the workspace could ask the server for anything, and it was
  // handed the answer with the credentials of the caller with it. So the
  // origins of the machine are allowed, and nothing else is.
  // The origins of the machine are the ones the interface runs on: the
  // workbench of the browser, and the surface that is served from the
  // next door.
  const localOrigins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
  ];
  const allowedOriginList =
    allowedOrigins.length > 0 ? allowedOrigins : options.isProduction ? [] : localOrigins;

  await app.register(fastifyCors, {
    origin: (origin, cb) => {
      // A request without an origin is not a request from a site — it is
      // a request from a program, and it carries no credentials of a
      // browser with it.
      if (!origin) {
        cb(null, true);
        return;
      }
      cb(null, allowedOriginList.includes(origin));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Craft-Signature'],
    exposedHeaders: ['X-Request-Id', 'X-Craft-Contract-Checked', 'X-RateLimit-Remaining'],
    credentials: true,
    maxAge: 600,
  });

  // 4. Response Compression (skip SSE streams so chunks flush immediately)
  await app.register(fastifyCompress, {
    global: true,
    threshold: 1024,
    encodings: ['br', 'gzip', 'deflate'],
    customTypes: /^text\/|^application\/json|^application\/javascript|^image\/svg\+xml/,
  });

  // 5. Rate Limiting (generous for interactive workspace & tests, strict protection on abuse)
  const maxPerMinute =
    options.rateLimitMax ?? Number(process.env.CRAFT_RATE_LIMIT_MAX ?? (options.isProduction ? 300 : 1200));

  await app.register(fastifyRateLimit, {
    global: true,
    max: maxPerMinute,
    timeWindow: '1 minute',
    allowList: (request) => {
      const url = request.url.split('?')[0] ?? '';
      return (
        url === '/api/health' ||
        url === '/api/health/deep' ||
        // The scraper of the metrics asks for them every few seconds —
        // so it is not slowed down by the limit of the requests.
        url === '/api/metrics' ||
        url === '/api/data-plane/health' ||
        url === '/api/events/stream' ||
        url === '/api/control-plane/agent/stream' ||
        // The stream of the changes is a stream too — so a client that
        // reconnects to it is not slowed down by the limit of the
        // requests.
        url === '/api/sync/stream' ||
        !url.startsWith('/api/')
      );
    },
    // The refusal is an error with the status the client expects.
    //
    // It used to be a plain object, and the framework turned it into a
    // server error — so a caller that was told to slow down was told the
    // server had crashed, and the retry that waits for a 429 never ran.
    errorResponseBuilder: (_request, context) => {
      const error = new Error('Too many requests. Please slow down and retry shortly.') as Error & {
        statusCode: number;
        code: string;
        retryAfter: string;
      };
      error.statusCode = context.statusCode;
      error.code = 'RATE_LIMIT_EXCEEDED';
      error.retryAfter = context.after;
      return error;
    },
  });
}
