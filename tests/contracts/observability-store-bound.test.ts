import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TS_OBSERVABILITY = path.join(ROOT, 'packages', 'ts-observability', 'src', 'index.ts');
const TS_STORE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts');
const EDGE_CORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts');
const GO_OTEL = path.join(ROOT, 'apps', 'control-plane', 'internal', 'telemetry', 'otel.go');

/**
 * The three planes hold the same number of spans.
 *
 * The data plane held six hundred and the Go plane and the edge worker
 * held five hundred — so the same workspace reported two different
 * numbers, depending on which plane answered.
 */
test('The three planes hold the same number of spans', () => {
  const tsObservability = fs.readFileSync(TS_OBSERVABILITY, 'utf8');
  const tsStore = fs.readFileSync(TS_STORE, 'utf8');
  const edge = fs.readFileSync(EDGE_CORE, 'utf8');
  const go = fs.readFileSync(GO_OTEL, 'utf8');

  assert.match(
    tsObservability,
    /constructor\(maxSpans = 500\)/,
    'the data plane holds five hundred'
  );
  assert.match(
    tsStore,
    /listOtelSpans\(limit = 500\)/,
    'and it reads five hundred of them'
  );
  assert.match(
    edge,
    /if \(this\.spans\.length > 500\) this\.spans\.length = 500;/,
    'the edge worker holds five hundred'
  );
  assert.match(
    edge,
    /listOtelSpans\(limit = 500\)/,
    'and it reads five hundred of them'
  );
  assert.match(
    go,
    /if len\(c\.spans\) > 500 \{/,
    'and the Go plane holds five hundred'
  );
});

/**
 * The limits of the other two kinds are the same as well.
 *
 * The metrics and the logs are counted the same way the spans are — so
 * they are held the same number too.
 */
test('The limits of the other two kinds are the same as well', () => {
  const edge = fs.readFileSync(EDGE_CORE, 'utf8');
  const go = fs.readFileSync(GO_OTEL, 'utf8');

  assert.match(
    edge,
    /if \(this\.metrics\.length > 500\) this\.metrics\.length = 500;/,
    'the edge worker holds five hundred metrics'
  );
  assert.match(
    edge,
    /if \(this\.logs\.length > 500\) this\.logs\.length = 500;/,
    'and five hundred logs'
  );
  assert.match(
    go,
    /if len\(c\.metrics\) > 500 \{/,
    'and the Go plane holds five hundred metrics'
  );
  assert.match(
    go,
    /if len\(c\.logs\) > 500 \{/,
    'and five hundred logs'
  );
});
