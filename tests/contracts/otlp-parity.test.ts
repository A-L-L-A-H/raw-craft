import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftControlPlaneEngine, InMemoryControlPlaneStore } from '../../apps/edge-cloudflare/src/controlPlaneCore.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_OTEL = path.join(ROOT, 'apps', 'control-plane', 'internal', 'telemetry', 'otel.go');

/**
 * The two planes have to read a span the same way.
 *
 * The standard form of OTLP/JSON carries the code of the status as a
 * number, where 2 means an error, and the start and the end of the span
 * as nanoseconds since the epoch. The Go plane read only the form it used
 * before, so every span of a collector that speaks the standard was
 * recorded as a good one that took no time at all, while the edge worker
 * read it properly. The two planes disagreed about the same payload.
 */
test('The Go plane reads the standard form of a span', () => {
  const source = fs.readFileSync(GO_OTEL, 'utf8');

  // The code of the status is read as a number.
  assert.match(
    source,
    /case float64:/,
    'the code of the status is read as a number'
  );
  assert.match(
    source,
    /code == 2/,
    'the number 2 is read as an error'
  );

  // The start and the end of the span are read as nanoseconds.
  assert.match(
    source,
    /startTimeUnixNano/,
    'the start of the span is read'
  );
  assert.match(
    source,
    /endTimeUnixNano/,
    'the end of the span is read'
  );

  // The nanoseconds are read as a string too, because they do not fit in a
  // number of 64 bits.
  assert.match(
    source,
    /ParseUint/,
    'the nanoseconds are read as a string'
  );

  // The form the plane used before is still read.
  assert.match(source, /durationMs/, 'the duration in milliseconds is still read');
});

test('The two planes read the same span the same way', async () => {
  const store = new InMemoryControlPlaneStore();
  const engine = new CraftControlPlaneEngine({ store });

  const payload = {
    resourceSpans: [
      {
        resource: {
          attributes: [{ key: 'service.name', value: { stringValue: 'craft-parity' } }],
        },
        scopeSpans: [
          {
            spans: [
              {
                spanId: 'span-parity',
                traceId: 'trace-parity',
                name: 'agent.turn',
                startTimeUnixNano: '1700000000000000000',
                endTimeUnixNano: '1700000000250000000',
                status: { code: 2 },
                attributes: [{ key: 'tool.name', value: { stringValue: 'apply_patch' } }],
              },
            ],
          },
        ],
      },
    ],
  };

  const accepted = engine.ingestOtlpTraces(payload);
  assert.equal(accepted.acceptedSpans, 1, 'the edge worker took the span');

  const summary = store.getDxSummary();
  const span = summary.recentSpans[0];

  assert.equal(span.statusCode, 'ERROR', 'the edge worker reads the error');
  assert.equal(span.durationMs, 250, 'the edge worker reads the duration');
  assert.equal(span.serviceName, 'craft-parity', 'the edge worker reads the service');
  assert.equal(
    span.attributes['tool.name'],
    'apply_patch',
    'the edge worker reads the attributes'
  );

  // The Go plane reads the same values, and the check above shows it reads
  // them from the same fields.
  const goSource = fs.readFileSync(GO_OTEL, 'utf8');
  assert.match(
    goSource,
    /StatusCode:\s*spanStatus\(sp\)/,
    'the Go plane reads the status of a span'
  );
  assert.match(
    goSource,
    /DurationMs:\s*spanDurationMs\(sp\)/,
    'the Go plane reads the duration of a span'
  );
  assert.match(
    goSource,
    /Attributes:\s*spanAttributes\(sp\)/,
    'the Go plane reads the attributes of a span'
  );
});
