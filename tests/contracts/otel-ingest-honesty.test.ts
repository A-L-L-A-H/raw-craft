import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  CraftControlPlaneEngine,
  InMemoryControlPlaneStore,
} from '../../apps/edge-cloudflare/src/controlPlaneCore.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const EDGE_CORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts');
const GO_OTEL = path.join(ROOT, 'apps', 'control-plane', 'internal', 'telemetry', 'otel.go');
const ROUTES = path.join(ROOT, 'apps', 'api', 'src', 'observability', 'observabilityRoutes.ts');

/**
 * The number that is reported is the number that was written.
 *
 * The edge worker reported the number of spans that arrived — so a
 * payload of more spans than the store holds was reported as accepted,
 * and the spans that did not fit were dropped without a word. So the
 * answer was a claim rather than a measurement, and it was the only
 * plane that claimed: the Go plane and the data plane hold the same
 * number and report the same way.
 */
test('The number that is reported is the number that was written', () => {
  const store = new InMemoryControlPlaneStore();
  const engine = new CraftControlPlaneEngine({ store });

  // A payload of many thousands of spans.
  const spans = Array.from({ length: 20000 }, (_, i) => ({
    spanId: `s${i}`,
    traceId: `t${i}`,
    name: `op.${i}`,
    startTimeUnixNano: '1740000000000000000',
    endTimeUnixNano: '1740000000100000000',
    durationMs: 1,
    status: { code: 1 },
    attributes: [],
  }));

  const traces = engine.ingestOtlpTraces({
    resourceSpans: [{ scopeSpans: [{ spans }] }],
  });
  assert.equal(
    traces.acceptedSpans,
    500,
    `the edge worker reports what it kept, not what arrived: ${traces.acceptedSpans}`
  );
  assert.equal(store.listOtelSpans().length, 500, 'and the store holds that many');

  // And the metrics and the logs are the same way.
  const metrics = engine.ingestOtlpMetrics({
    metrics: Array.from({ length: 20000 }, (_, i) => ({
      name: `m${i}`,
      value: 1,
      serviceName: 'craft',
    })),
  });
  assert.equal(
    metrics.acceptedMetrics,
    500,
    `the metrics are counted the same way: ${metrics.acceptedMetrics}`
  );

  const logs = engine.ingestOtlpLogs({
    resourceLogs: [
      {
        scopeLogs: [
          {
            logRecords: Array.from({ length: 20000 }, (_, i) => ({
              body: `line ${i}`,
              timeUnixNano: '1740000000000000000',
              severityNumber: 9,
              attributes: [],
            })),
          },
        ],
      },
    ],
  });
  assert.equal(
    logs.acceptedLogs,
    500,
    `the logs are counted the same way: ${logs.acceptedLogs}`
  );
});

/**
 * The three planes hold the same number of spans.
 *
 * So a payload that is refused by one is refused by the others, and a
 * payload that is held by one is held by them.
 */
test('The three planes hold the same number of spans', () => {
  const edge = fs.readFileSync(EDGE_CORE, 'utf8');
  const go = fs.readFileSync(GO_OTEL, 'utf8');
  const routes = fs.readFileSync(ROUTES, 'utf8');

  assert.match(edge, /const MAX_SPANS_PER_REQUEST = 500;/, 'the edge worker holds five hundred');
  assert.match(go, /if len\(c\.spans\) > 500 \{/, 'the Go plane holds five hundred');
  assert.match(
    routes,
    /const MAX_SPANS_PER_REQUEST = 500;/,
    'and the data plane holds five hundred'
  );
});
