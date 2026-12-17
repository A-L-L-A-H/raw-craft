import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  createTelemetryCollector,
  generateTraceparent,
  type TraceparentContext,
} from '@craft/ts-observability';

export const tsApiTelemetry = createTelemetryCollector(800);

const requestTraceMap = new WeakMap<
  FastifyRequest,
  { ctx: TraceparentContext; startedAtMs: number; startIso: string }
>();

export function getRequestTraceContext(request: FastifyRequest): TraceparentContext | undefined {
  return requestTraceMap.get(request)?.ctx;
}

export function registerFastifyTelemetryHooks(app: FastifyInstance): void {
  app.addHook('onRequest', async (request, reply) => {
    const pathname = request.url.split('?')[0] ?? '';
    if (!pathname.startsWith('/api/')) return;
    const rawHeader =
      typeof request.headers.traceparent === 'string' ? request.headers.traceparent : undefined;
    const ctx = generateTraceparent(rawHeader);
    requestTraceMap.set(request, {
      ctx,
      startedAtMs: performance.now(),
      startIso: new Date().toISOString(),
    });
    reply.header('traceparent', ctx.header);
  });

  app.addHook('onResponse', async (request, reply) => {
    const pathname = request.url.split('?')[0] ?? '';
    if (!pathname.startsWith('/api/')) return;
    if (pathname === '/api/observability/ingest') return;
    const trace = requestTraceMap.get(request);
    if (!trace) return;

    const routePattern = request.routeOptions?.url ?? pathname;
    const durationMs = Math.max(0.1, performance.now() - trace.startedAtMs);
    tsApiTelemetry.recordServerSpan({
      spanId: trace.ctx.spanId,
      traceId: trace.ctx.traceId,
      parentSpanId: trace.ctx.parentSpanId,
      serviceName: 'craft-ts-api',
      plane: 'ts-api',
      operationName: `${request.method.toUpperCase()} ${routePattern}`,
      kind: 'server',
      statusCode: reply.statusCode >= 500 ? 'ERROR' : 'OK',
      durationMs,
      startTimeIso: trace.startIso,
      attributes: {
        'http.method': request.method.toUpperCase(),
        'http.route': routePattern,
        'http.status_code': reply.statusCode,
      },
    });
  });
}
