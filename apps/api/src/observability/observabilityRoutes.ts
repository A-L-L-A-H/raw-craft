import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { KnowledgeGraphSnapshot, OtelSpanRecord } from '@craft/ts-types';
import { createRequestRbacHelpers } from '../plugins/pluginHost.ts';
import type { CraftDatabase } from '../db.ts';
import { tsApiTelemetry } from './telemetry.ts';
import { renderPrometheusMetrics } from './metrics.ts';

/**
 * The root of the monorepo.
 *
 * The root used to be the working directory of the process — and in a
 * container the working directory is the folder of the data plane, so
 * every path the index needed was looked for one folder too low. So the
 * root is resolved from the place of this module: it is in
 * `apps/api/src/observability/`, and the root is four folders above it.
 */
const MONOREPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');

async function loadKnowledgeGraphSnapshot(forceRefresh: boolean): Promise<KnowledgeGraphSnapshot> {
  const rootDir = MONOREPO_ROOT;
  const cachedPath = path.join(rootDir, 'brain', 'knowledge-graph.json');
  if (!forceRefresh && fs.existsSync(cachedPath)) {
    try {
      return JSON.parse(fs.readFileSync(cachedPath, 'utf8')) as KnowledgeGraphSnapshot;
    } catch {
      // fall through and rebuild dynamically
    }
  }
  const mod = await import('../../../../tooling/graph-index.ts');
  const snapshot = mod.buildMonorepoKnowledgeGraph(rootDir);
  try {
    fs.mkdirSync(path.dirname(cachedPath), { recursive: true });
    fs.writeFileSync(cachedPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  } catch {
    // ignore read-only fs errors if any
  }
  return snapshot;
}

/**
 * The most spans one request may carry.
 *
 * The body of a request is bounded, so a caller cannot send an endless
 * stream, but a body of two megabytes still holds tens of thousands of
 * spans and the collector has to walk every one of them.
 */
const MAX_SPANS_PER_REQUEST = 500;

export function registerObservabilityRoutes(
  fastify: FastifyInstance,
  db: CraftDatabase
): void {
  const { enforceReadAuth } = createRequestRbacHelpers(db);

  fastify.get('/api/observability/traces', (request, reply) => {
    // The spans are the state of the workspace, and a span carries the
    // attributes of the work it measured — so they may carry the name and
    // the address of the person the work was for.
    //
    // The route asked nobody — so anybody who could reach the server read
    // them: every span of every request the server had handled, and every
    // attribute of it.
    if (!enforceReadAuth(request, reply)) return;
    const query = (request.query ?? {}) as { limit?: string | number; plane?: string };
    const limitNum = query.limit !== undefined ? Number(query.limit) : 40;
    const limit = Number.isFinite(limitNum) ? Math.min(Math.max(Math.trunc(limitNum), 1), 200) : 40;
    const plane = typeof query.plane === 'string' && query.plane.trim() ? query.plane.trim() : undefined;
    return reply.send(tsApiTelemetry.getTracesSummary(limit, plane));
  });

  fastify.post('/api/observability/ingest', (request, reply) => {
    const body = (request.body ?? {}) as { spans?: OtelSpanRecord[] };
    const incoming = Array.isArray(body.spans) ? body.spans : [];
    if (incoming.length > MAX_SPANS_PER_REQUEST) {
      return reply.code(413).send({
        error: `A request may carry at most ${MAX_SPANS_PER_REQUEST} spans, but it carried ${incoming.length}.`,
        code: 'TOO_MANY_SPANS',
      });
    }
    const accepted = tsApiTelemetry.ingestSpans(incoming);
    return reply.send({ accepted });
  });

  // The metrics of the server, in the format Prometheus reads.
  //
  // They carry no record of the workspace — they are counts and
  // durations — so a scraper may read them without being a caller of
  // the workspace. And the route is open, because a monitor that has to
  // sign in to be watched is a monitor that stops watching.
  fastify.get('/api/metrics', (request, reply) => {
    const spans = tsApiTelemetry.listServerSpans(800);
    return reply
      .header('content-type', 'text/plain; version=0.0.4; charset=utf-8')
      .send(renderPrometheusMetrics(spans));
  });

  fastify.get('/api/inventory/graph', async (request, reply) => {
    // The index of the workspace is the state of the workspace — it names
    // every package, every route and every world of it — and the refresh
    // rebuilds it and writes it to the disk.
    //
    // The route asked nobody — so anybody who could reach the server read
    // the index, and could ask for it to be rebuilt as often as they
    // liked.
    if (!enforceReadAuth(request, reply)) return;
    const query = (request.query ?? {}) as { refresh?: string };
    const forceRefresh = query.refresh === '1' || query.refresh === 'true';
    try {
      const snapshot = await loadKnowledgeGraphSnapshot(forceRefresh);
      return reply.send(snapshot);
    } catch (err) {
      // The inside of the server is not sent.
      //
      // The message of the error carries the path of the machine — the
      // name of the file that was missing, and the folder it was looked
      // for in. So it is logged on the server, and the answer is a short
      // sentence with the code that says what happened.
      request.log.error(
        { err, route: '/api/inventory/graph' },
        'the knowledge graph of the workspace could not be read'
      );
      return reply.code(500).send({
        error: 'The knowledge graph of the workspace could not be read.',
        code: 'KNOWLEDGE_GRAPH_UNAVAILABLE',
      });
    }
  });
}
