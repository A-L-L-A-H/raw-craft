import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { renderPrometheusMetrics } from '../../apps/api/src/observability/metrics.ts';
import type { OtelSpanRecord } from '@craft/ts-types';

/**
 * The operator can see what the server is doing.
 *
 * There were no metrics at all — so an operator was blind. They could
 * see that the server was up, and nothing else: not how many requests
 * it had handled, not how many of them had failed, and not how long
 * they took.
 *
 * So the metrics are made from the requests the server actually handled,
 * and the gate proves the numbers are the numbers — not only that there
 * is a file of text.
 */

function span(input: {
  route: string;
  status: number;
  durationMs: number;
}): OtelSpanRecord {
  return {
    spanId: `span-${input.route}-${input.status}`,
    traceId: `trace-${input.route}-${input.status}`,
    serviceName: 'craft-ts-api',
    plane: 'ts-api',
    operationName: `GET ${input.route}`,
    kind: 'server',
    statusCode: input.status >= 500 ? 'ERROR' : 'OK',
    durationMs: input.durationMs,
    startTimeIso: '2026-12-17T00:00:00.000Z',
    recordedAt: '2026-12-17T00:00:00.000Z',
    attributes: {
      'http.method': 'GET',
      'http.route': input.route,
      'http.status_code': input.status,
    },
    kind: 'server',
    plane: 'ts-api',
  } as unknown as OtelSpanRecord;
}

test('The metrics say what actually happened', () => {
  const metrics = renderPrometheusMetrics([
    span({ route: '/api/workspaces', status: 200, durationMs: 10 }),
    span({ route: '/api/workspaces', status: 200, durationMs: 20 }),
    span({ route: '/api/workspaces', status: 500, durationMs: 30 }),
    span({ route: '/api/orm/:model', status: 200, durationMs: 5 }),
  ]);

  // The number of requests, by route and by status.
  assert.match(
    metrics,
    /craft_http_requests_total\{method_status="200",route="\/api\/workspaces"\} 2/,
    'the two requests that were answered are counted'
  );
  assert.match(
    metrics,
    /craft_http_requests_total\{method_status="500",route="\/api\/workspaces"\} 1/,
    'and the one that failed is counted apart'
  );

  // The number of errors.
  assert.match(
    metrics,
    /craft_http_errors_total\{route="\/api\/workspaces"\} 1/,
    'the error is counted'
  );
  assert.ok(
    !/craft_http_errors_total\{route="\/api\/orm\/:model"\}/.test(metrics),
    'and a route that did not fail is not counted as one that did'
  );

  // The duration — the sum, the count, and the longest.
  assert.match(
    metrics,
    /craft_http_request_duration_ms_sum\{route="\/api\/workspaces"\} 60\.00/,
    'the sum of the durations is the sum of them'
  );
  assert.match(
    metrics,
    /craft_http_request_duration_ms_count\{route="\/api\/workspaces"\} 3/,
    'and the count is the count'
  );
  assert.match(
    metrics,
    /craft_http_request_duration_ms_max\{route="\/api\/workspaces"\} 30\.00/,
    'and the longest is the longest'
  );

  // The format Prometheus reads.
  for (const name of [
    'craft_http_requests_total',
    'craft_http_errors_total',
    'craft_http_request_duration_ms_sum',
    'craft_http_request_duration_ms_count',
    'craft_http_request_duration_ms_max',
    'craft_spans_recorded_total',
    'craft_spans_in_error_total',
  ]) {
    assert.match(
      metrics,
      new RegExp(`# TYPE ${name} (counter|gauge)`),
      `the metric ${name} says what it is`
    );
    assert.match(
      metrics,
      new RegExp(`# HELP ${name} `),
      `the metric ${name} says what it measures`
    );
  }

  // And the collector itself.
  assert.match(metrics, /craft_spans_recorded_total 4/, 'the collector holds four spans');
  assert.match(metrics, /craft_spans_in_error_total 1/, 'and one of them is an error');
});

/**
 * The route of a request is the pattern of the route.
 *
 * A thousand requests for a thousand different records are one line of
 * metrics — and not a thousand. So the metrics do not grow with the
 * traffic.
 */
test('The route of a request is the pattern of the route', () => {
  const metrics = renderPrometheusMetrics([
    span({ route: '/api/orm/:model', status: 200, durationMs: 5 }),
    span({ route: '/api/orm/:model', status: 200, durationMs: 5 }),
    span({ route: '/api/orm/:model', status: 200, durationMs: 5 }),
  ]);

  assert.match(
    metrics,
    /craft_http_requests_total\{method_status="200",route="\/api\/orm\/:model"\} 3/,
    'the three requests of the route are one line'
  );

  // And the address that was asked for is not in the metrics.
  assert.ok(
    !metrics.includes('craft.work_item'),
    'the record that was asked for is not in the metrics'
  );
});

/**
 * The metrics rise after a request.
 *
 * So the operator sees the traffic of the workspace as it happens — and
 * not a file that says the server is up.
 */
test('The metrics rise after a request', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const before = await app.inject({ method: 'GET', url: '/api/metrics' });
    assert.equal(before.statusCode, 200, 'the metrics answer');
    assert.match(
      before.headers['content-type'] ?? '',
      /text\/plain/,
      'and they are text — the format Prometheus reads'
    );

    const beforeCount = Number(
      /craft_spans_recorded_total (\d+)/.exec(before.body)?.[1] ?? '0'
    );

    // A request is made.
    await app.inject({ method: 'GET', url: '/api/workspaces' });

    const after = await app.inject({ method: 'GET', url: '/api/metrics' });
    const afterCount = Number(
      /craft_spans_recorded_total (\d+)/.exec(after.body)?.[1] ?? '0'
    );

    assert.ok(
      afterCount > beforeCount,
      `the metrics rose after the request: ${beforeCount} -> ${afterCount}`
    );

    // And the request is counted by its route.
    assert.match(
      after.body,
      /craft_http_requests_total\{method_status="200",route="\/api\/workspaces"\} \d+/,
      'and the request is counted by the route it was for'
    );
  } finally {
    await app.close();
  }
});

/**
 * The metrics carry no record of the workspace.
 *
 * They are counts and durations — so a scraper may read them without
 * being a caller of the workspace. But they must not carry the name of
 * a record, or the address of a person, or a query.
 */
test('The metrics carry no record of the workspace', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    // A request that names a record and a workspace.
    await app.inject({
      method: 'GET',
      url: '/api/orm/craft.work_item?workspaceId=ws-studio-zero&search=secret',
    });

    const res = await app.inject({ method: 'GET', url: '/api/metrics' });
    const body = res.body;

    // The collector is one for the whole process — so the metrics hold
    // the spans of every gate that ran before this one. So the check is
    // of the route of THIS request, and not of every route there is.
    assert.ok(
      !/route="\/api\/orm\/craft\.work_item"/.test(body),
      'the model that was asked for is not in the metrics'
    );
    assert.ok(
      !/route="[^"]*ws-studio-zero[^"]*"/.test(body),
      'and the workspace is not in the metrics'
    );
    assert.ok(
      !body.includes('secret'),
      'and neither is what was searched for'
    );
  } finally {
    await app.close();
  }
});

/**
 * The metrics cannot be forged by a span a client offers.
 *
 * The collector holds the spans that the server measured apart from the
 * spans that a client offers — so a client that offers a span which
 * says it is the server does not change the metrics.
 *
 * It used to be counted by the name of its plane, which is a field the
 * client chooses — so a client could offer a span with the plane of the
 * server, and the metrics counted it as a request the server had
 * handled. And the scraper read the count of a request that never
 * happened.
 */
test('The metrics cannot be forged by a span a client offers', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    // A request that the server really handled.
    await app.inject({ method: 'GET', url: '/api/workspaces' });
    const before = await app.inject({ method: 'GET', url: '/api/metrics' });
    const beforeCount = Number(
      /craft_http_requests_total\{method_status="200",route="\/api\/workspaces"\} (\d+)/.exec(
        before.body
      )?.[1] ?? '0'
    );
    assert.ok(beforeCount > 0, 'the request the server handled is counted');

    // A span that a client offers, claiming to be the server.
    const nowIso = new Date().toISOString();
    const ingest = await app.inject({
      method: 'POST',
      url: '/api/observability/ingest',
      payload: {
        spans: [
          {
            spanId: 'span-forged-metric',
            traceId: 'trace-forged-metric',
            serviceName: 'craft-ts-api',
            // The plane of the server — and the kind of the server.
            plane: 'ts-api',
            operationName: 'GET /api/workspaces',
            kind: 'server',
            statusCode: 'OK',
            durationMs: 999_999,
            startTimeIso: nowIso,
            recordedAt: nowIso,
            attributes: {
              'http.method': 'GET',
              'http.route': '/api/workspaces',
              'http.status_code': 200,
            },
          },
        ],
      },
    });
    assert.equal(ingest.statusCode, 200, 'the span is accepted');

    // And the metrics do not count it.
    const after = await app.inject({ method: 'GET', url: '/api/metrics' });
    const afterCount = Number(
      /craft_http_requests_total\{method_status="200",route="\/api\/workspaces"\} (\d+)/.exec(
        after.body
      )?.[1] ?? '0'
    );

    assert.equal(
      afterCount,
      beforeCount,
      `the forged span is not counted: ${beforeCount} -> ${afterCount}`
    );
    assert.ok(
      !after.body.includes('999999'),
      'and its duration is not in the metrics'
    );
  } finally {
    await app.close();
  }
});

/**
 * The metrics carry nothing the browser measured.
 *
 * The collector holds the spans that the browser offered as well as the
 * ones the server recorded — and a browser may put anything in the
 * attributes of a span. So the metrics are made from the spans of the
 * server only, and the spans of the browser are left out.
 *
 * It was not left out — so the metrics carried the address of a person
 * that a browser had measured, and a scraper that had no business
 * knowing it could read it.
 */
test('The metrics carry nothing the browser measured', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    // A span that the browser offers, with the attributes it likes.
    const nowIso = new Date().toISOString();
    const ingest = await app.inject({
      method: 'POST',
      url: '/api/observability/ingest',
      payload: {
        spans: [
          {
            spanId: 'span-browser-metric-probe',
            traceId: 'trace-browser-metric-probe',
            serviceName: '@craft/web',
            plane: 'browser-web',
            operationName: 'GET /api/orm/craft.work_item',
            kind: 'client',
            statusCode: 'OK',
            durationMs: 12.5,
            startTimeIso: nowIso,
            recordedAt: nowIso,
            attributes: {
              'http.method': 'GET',
              'http.route': '/api/orm/craft.work_item',
              'user.email': 'victim@corp.dev',
              'workspace.id': 'ws-studio-zero',
            },
          },
        ],
      },
    });
    assert.equal(ingest.statusCode, 200, 'the span is accepted');

    // And it is in the collector — the collector holds it, and the
    // metrics do not.
    const traces = await app.inject({
      method: 'GET',
      url: '/api/observability/traces?plane=browser-web',
    });
    assert.equal(traces.statusCode, 200, 'the collector holds it');

    const metrics = await app.inject({ method: 'GET', url: '/api/metrics' });
    const body = metrics.body;

    // The collector is one for the whole process — so the metrics hold
    // the spans of every gate that ran before this one. So the check is
    // of what THIS span carried, and not of every span there is.
    assert.ok(
      !body.includes('victim@corp.dev'),
      'the address of the person is not in the metrics'
    );
    assert.ok(
      !body.includes('browser-web'),
      'and the plane of the browser is not in the metrics'
    );
    assert.ok(
      !/route="\/api\/orm\/craft\.work_item"/.test(body),
      'and neither is the model the browser measured'
    );
  } finally {
    await app.close();
  }
});
