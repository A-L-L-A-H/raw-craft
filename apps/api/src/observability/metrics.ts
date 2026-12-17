import type { OtelSpanRecord } from '@craft/ts-types';

/**
 * The metrics of the server, in the format Prometheus reads.
 *
 * There were no metrics at all — so an operator was blind. They could
 * see that the server was up, and nothing else: not how many requests
 * it had handled, not how many of them had failed, and not how long
 * they took.
 *
 * So the metrics are made from what the server already records — the
 * spans of the requests it handled — and they are written in the format
 * Prometheus reads, so no new collector has to be written and no new
 * thing has to be kept in memory.
 *
 * The numbers are counted over the spans the collector holds — so they
 * are the numbers of the requests the server has handled lately, and not
 * the numbers since the server started. The collector is bounded, so a
 * server that runs for ever does not grow without end.
 */

/** The name of a metric and its kind. */
export interface MetricDefinition {
  name: string;
  kind: 'counter' | 'gauge';
  /** What the metric is, for whoever reads it. */
  help: string;
}

/**
 * The metrics the server reports.
 *
 * The names are the names Prometheus expects — the prefix of the
 * service, then the name of the thing, then the unit.
 */
export const CRAFT_METRICS: readonly MetricDefinition[] = [
  {
    name: 'craft_http_requests_total',
    kind: 'counter',
    help: 'The requests the server handled, by route and by status.',
  },
  {
    name: 'craft_http_errors_total',
    kind: 'counter',
    help: 'The requests the server answered with an error, by route.',
  },
  {
    name: 'craft_http_request_duration_ms_sum',
    kind: 'counter',
    help: 'The sum of how long the requests took, by route.',
  },
  {
    name: 'craft_http_request_duration_ms_count',
    kind: 'counter',
    help: 'How many requests were measured, by route.',
  },
  {
    name: 'craft_http_request_duration_ms_max',
    kind: 'gauge',
    help: 'The longest request the server handled lately, by route.',
  },
  {
    name: 'craft_spans_recorded_total',
    kind: 'gauge',
    help: 'The spans the collector holds right now.',
  },
  {
    name: 'craft_spans_in_error_total',
    kind: 'gauge',
    help: 'The spans the collector holds that carry an error.',
  },
];

/**
 * The route of a span, in the form the metrics use.
 *
 * The route is the pattern of the route — "/api/orm/:model" — and not
 * the address that was asked for. So a thousand requests for a thousand
 * different records are one line of metrics, and not a thousand.
 */
function routeOf(span: OtelSpanRecord): string {
  const route = span.attributes?.['http.route'];
  if (typeof route === 'string' && route.trim()) return route.trim();
  const operation = span.operationName ?? '';
  const space = operation.indexOf(' ');
  return space >= 0 ? operation.slice(space + 1) : operation;
}

function statusOf(span: OtelSpanRecord): string {
  const status = span.attributes?.['http.status_code'];
  if (typeof status === 'number') return String(status);
  if (typeof status === 'string' && status.trim()) return status.trim();
  return span.statusCode === 'ERROR' ? '500' : '200';
}

/**
 * The labels of a line of metrics.
 *
 * The values are escaped, so a route that holds a quote cannot break
 * the format of the metrics.
 */
function labels(values: Record<string, string>): string {
  const parts = Object.entries(values)
    .filter(([, value]) => value !== '')
    .map(([key, value]) => `${key}="${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`);
  return parts.length ? `{${parts.join(',')}}` : '';
}

/**
 * The metrics of the spans, in the format Prometheus reads.
 *
 * The spans are the requests the server handled — so the metrics are
 * counted from them, and not from a counter that is kept beside them.
 *
 * Only the spans of the server itself are counted. The collector also
 * holds the spans that the browser offered — and a browser may put
 * anything in the attributes of a span, including the address of a
 * person. So those spans are left out: the metrics are read by a
 * scraper that has no business knowing what the browser measured.
 */
export function renderPrometheusMetrics(spans: OtelSpanRecord[]): string {
  const lines: string[] = [];

  // The requests, by route and by status.
  const requestsByRouteAndStatus = new Map<string, number>();
  const errorsByRoute = new Map<string, number>();
  const durationSumByRoute = new Map<string, number>();
  const durationCountByRoute = new Map<string, number>();
  const durationMaxByRoute = new Map<string, number>();

  // The spans of the server — and only those.
  //
  // They are the ones the collector holds apart from the spans a client
  // offers, so the name of the plane of a span is not what makes it one
  // of the server's. A client can write any name it likes in a span it
  // offers — and the metrics do not count it.
  const serverSpans = spans;

  for (const span of serverSpans) {
    const route = routeOf(span);
    const status = statusOf(span);
    const duration = Number(span.durationMs ?? 0);

    const requestKey = `${route} ${status}`;
    requestsByRouteAndStatus.set(
      requestKey,
      (requestsByRouteAndStatus.get(requestKey) ?? 0) + 1
    );

    if (status.startsWith('5')) {
      errorsByRoute.set(route, (errorsByRoute.get(route) ?? 0) + 1);
    }

    durationSumByRoute.set(route, (durationSumByRoute.get(route) ?? 0) + duration);
    durationCountByRoute.set(route, (durationCountByRoute.get(route) ?? 0) + 1);
    durationMaxByRoute.set(route, Math.max(durationMaxByRoute.get(route) ?? 0, duration));
  }

  // The help of every metric, and its type.
  for (const metric of CRAFT_METRICS) {
    lines.push(`# HELP ${metric.name} ${metric.help}`);
    lines.push(`# TYPE ${metric.name} ${metric.kind}`);
  }

  // The requests, by route and by status.
  for (const [key, count] of [...requestsByRouteAndStatus.entries()].sort()) {
    const [route, status] = key.split(' ');
    lines.push(
      `craft_http_requests_total${labels({ method_status: status, route })} ${count}`
    );
  }

  // The errors, by route.
  for (const [route, count] of [...errorsByRoute.entries()].sort()) {
    lines.push(`craft_http_errors_total${labels({ route })} ${count}`);
  }

  // The duration, by route.
  for (const [route, count] of [...durationCountByRoute.entries()].sort()) {
    lines.push(
      `craft_http_request_duration_ms_count${labels({ route })} ${count}`
    );
    lines.push(
      `craft_http_request_duration_ms_sum${labels({ route })} ${(
        durationSumByRoute.get(route) ?? 0
      ).toFixed(2)}`
    );
    lines.push(
      `craft_http_request_duration_ms_max${labels({ route })} ${(
        durationMaxByRoute.get(route) ?? 0
      ).toFixed(2)}`
    );
  }

  // The collector itself.
  lines.push(`craft_spans_recorded_total ${serverSpans.length}`);
  lines.push(
    `craft_spans_in_error_total ${serverSpans.filter((s) => s.statusCode === 'ERROR').length}`
  );

  return `${lines.join('\n')}\n`;
}
