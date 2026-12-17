import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { CONTRACT_TEST_SERVER_OPTIONS } from './helpers/pluginHarness.ts';

const ROOT = process.cwd();
const VIEW_PATH = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'features',
  'observatory',
  'ObservatoryTelemetryView.tsx'
);

/**
 * The Observatory has to show the traffic that happened.
 *
 * It used to describe a boot that never took place: three spans with fixed
 * identifiers, fixed durations and a fixed timestamp, written into the
 * browser collector and then presented as if the server had measured them.
 * The server records a span for every request it handles, so the panel reads
 * those instead.
 */
test('The Observatory reads the spans the server recorded', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    // A request the server handles becomes a span it recorded.
    const health = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(health.statusCode, 200);

    const traces = await app.inject({ method: 'GET', url: '/api/observability/traces' });
    assert.equal(traces.statusCode, 200);

    const body = traces.json() as {
      totalSpans: number;
      traces: Array<{ spans: Array<{ operationName: string; plane: string }> }>;
      recentSpans: Array<{ operationName: string; plane: string }>;
    };

    assert.ok(body.totalSpans > 0, 'the server recorded the request it handled');
    assert.ok(
      body.recentSpans.some((span) => span.operationName.includes('/api/health')),
      `the recorded span names the request it measured, got: ${body.recentSpans
        .map((s) => s.operationName)
        .join(', ')}`
    );
    assert.ok(
      body.recentSpans.some((span) => span.plane === 'ts-api'),
      'the server span names the plane that recorded it'
    );

    // The traces are grouped, so the panel can draw a waterfall.
    assert.ok(body.traces.length > 0, 'the spans are grouped into traces');
    assert.ok(
      body.traces.every((trace) => trace.spans.length > 0),
      'every trace holds at least one span'
    );
  } finally {
    await app.close();
    db.close();
  }
});

test('A span offered to the collector is kept and reported back', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    ...CONTRACT_TEST_SERVER_OPTIONS,
  });

  try {
    const nowIso = new Date().toISOString();
    const ingest = await app.inject({
      method: 'POST',
      url: '/api/observability/ingest',
      payload: {
        spans: [
          {
            spanId: 'span-browser-0001',
            traceId: 'trace-browser-0001',
            serviceName: '@craft/web',
            plane: 'browser-web',
            operationName: 'GET /api/bootstrap',
            kind: 'client',
            statusCode: 'OK',
            durationMs: 12.5,
            startTimeIso: nowIso,
            recordedAt: nowIso,
            attributes: { 'http.method': 'GET' },
          },
        ],
      },
    });
    assert.equal(ingest.statusCode, 200);
    assert.equal(ingest.json().accepted, 1, 'the offered span was accepted');

    const traces = await app.inject({
      method: 'GET',
      url: '/api/observability/traces?plane=browser-web',
    });
    assert.equal(traces.statusCode, 200);

    const body = traces.json() as {
      totalSpans: number;
      recentSpans: Array<{ spanId: string; operationName: string }>;
    };

    // The span of this gate is there — and the count is not taken as
    // the number of every span the collector holds.
    //
    // The collector is shared by the whole process, so another gate may
    // have offered a span of its own. So the count is of the spans of
    // this plane, and the span of this gate is found among them.
    const offered = body.recentSpans.filter(
      (span) => span.spanId === 'span-browser-0001'
    );
    assert.equal(
      offered.length,
      1,
      `the span that was offered is in the answer: ${JSON.stringify(body.recentSpans.slice(0, 5))}`
    );
    assert.ok(
      body.totalSpans >= 1,
      'and the collector counts the span of this plane'
    );
  } finally {
    await app.close();
    db.close();
  }
});

test('The panel does not describe a boot that never happened', () => {
  const source = fs.readFileSync(VIEW_PATH, 'utf8');

  // A span with a fixed identifier is a span somebody wrote by hand.
  assert.equal(
    /span-boot-(web|api|db)/.test(source),
    false,
    'the panel must not carry a span with a made up identifier'
  );

  // The browser collector records nothing on its own; the server is the one
  // that measures.
  assert.equal(
    /browserTelemetryCollector\.recordSpan\(/.test(source),
    false,
    'the panel must not write its own spans'
  );

  // It reads the spans the server recorded.
  assert.match(
    source,
    /observability\.getTraces\(/,
    'the panel reads the traces the server recorded'
  );
  assert.match(
    source,
    /observability\.getInventoryGraph\(/,
    'the panel reads the graph the server indexed'
  );
});
