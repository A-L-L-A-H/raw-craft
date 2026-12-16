import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TELEMETRY = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'telemetry',
  'otel.go'
);
const ROUTER = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'httpapi',
  'router.go'
);

/**
 * The number that is reported is the number that was written.
 *
 * It used to be the number that was read — so a payload of more spans
 * than the collector holds was reported as accepted, and the spans that
 * did not fit were dropped without a word.
 */
test('The number that is reported is the number that was written', () => {
  const source = fs.readFileSync(TELEMETRY, 'utf8');

  assert.match(source, /retained := len\(c\.spans\)/, 'the spans keep the ones that fit');
  assert.match(source, /retained := len\(c\.metrics\)/, 'and so do the metrics');
  assert.match(source, /retained := len\(c\.logs\)/, 'and so do the logs');
  assert.doesNotMatch(
    source,
    /return len\(ingested\)/,
    'the number that was read is not the number that is reported'
  );
});

/**
 * The summary says what the client expects to read.
 *
 * The client declares the turns of the agent, the calls of its tools and
 * the tokens of the workspace as fields of the summary — and the plane
 * that answered did not send them. So the client read nothing where it
 * expected a number, and any arithmetic on it gave a number that was not
 * a number.
 */
test('The summary says what the client expects to read', () => {
  const source = fs.readFileSync(TELEMETRY, 'utf8');
  const router = fs.readFileSync(ROUTER, 'utf8');

  for (const field of ['agentTurns', 'toolInvocations', 'totalTokens']) {
    assert.match(source, new RegExp(`"${field}"`), `the summary carries ${field}`);
  }
  assert.match(
    router,
    /summary\["edgeUpstreamConfigured"\]/,
    'and the route names the edge of the workspace'
  );
});
