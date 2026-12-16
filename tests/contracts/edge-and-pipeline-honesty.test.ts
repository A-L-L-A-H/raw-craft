import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const EDGE_CORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts');
const EDGE_WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');
const PIPELINE = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'pipelineOrchestrator.ts');
const SWARM = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'swarmOrchestrator.ts');

/**
 * A pipeline that was stopped stays stopped.
 *
 * The state of the pipeline was read once, before the loop of the stages
 * — so an abort that happened while the pipeline was running was never
 * seen. The stages that were left ran anyway, and the pipeline was
 * written as completed over the abort. So a person who stopped a
 * pipeline was told that it had finished.
 */
test('A pipeline that was stopped stays stopped', () => {
  const source = fs.readFileSync(PIPELINE, 'utf8');

  assert.match(
    source,
    /const stored = this\.store\.getPipeline\(pipeline\.id\);[\s\S]{0,300}stored\.status !== 'running'/,
    'the state of the pipeline is read again in the loop of the stages'
  );
  assert.match(
    source,
    /const finalState = this\.store\.getPipeline\(pipeline\.id\);[\s\S]{0,300}finalState\.status !== 'running'/,
    'and the write of the completion is held back when it was stopped'
  );
});

/**
 * The redirects of a delivery are followed a few times, and no more.
 *
 * They used to be followed without a bound — so an endpoint that answers
 * with a redirect to itself, or to another endpoint that redirects back,
 * was followed for ever. The delivery never ended, and the request that
 * asked for it never answered.
 */
test('The redirects of a delivery are followed a few times, and no more', () => {
  const source = fs.readFileSync(EDGE_CORE, 'utf8');

  assert.match(source, /const WEBHOOK_MAX_REDIRECTS = \d+;/, 'the redirects are bounded');
  assert.match(
    source,
    /redirectsLeft <= 0/,
    'and the bound is checked'
  );
  assert.match(
    source,
    /redirectsLeft - 1/,
    'and one is taken off at every redirect'
  );
});

/**
 * A delivery is given a deadline.
 *
 * It used to be given none — so an endpoint that accepted the
 * connection and never answered held the delivery for ever.
 */
test('A delivery is given a deadline', () => {
  const source = fs.readFileSync(EDGE_CORE, 'utf8');

  assert.match(source, /const WEBHOOK_TIMEOUT_MS = [\d_]+;/, 'the deadline is named');
  assert.match(source, /signal: AbortSignal\.timeout\(WEBHOOK_TIMEOUT_MS\)/, 'and it is given');
});

/**
 * The value of a metric is a number.
 *
 * It used to be whatever the number of it was — so a value that was not
 * a number became a number that is not a number, and it was written to
 * the store. And the summary adds the values up, so the sum of them was
 * a number that is not a number too.
 */
test('The value of a metric is a number', () => {
  for (const file of [EDGE_CORE, EDGE_WORKER]) {
    const source = fs.readFileSync(file, 'utf8');
    assert.match(
      source,
      /metricValue: Number\.isFinite\(Number\(m\.value\)\)/,
      `${path.basename(file)} writes a number`
    );
    assert.doesNotMatch(
      source,
      /metricValue: Number\(m\.value \?\? 0\)/,
      `${path.basename(file)} writes no number of its own`
    );
  }
});

/**
 * The delivery that comes in belongs to a workspace.
 *
 * It did not — so it was filed under the empty workspace, and it never
 * appeared in the list of the deliveries of any workspace. So it was
 * written and nobody ever saw it.
 */
test('The delivery that comes in belongs to a workspace', () => {
  for (const file of [EDGE_CORE, EDGE_WORKER]) {
    const source = fs.readFileSync(file, 'utf8');
    assert.match(
      source,
      /workspaceId: (input\.workspaceId|request\.headers\.get\('X-Craft-Workspace'\))/,
      `${path.basename(file)} carries the workspace of the delivery`
    );
  }
});

/**
 * One run is read by its identifier.
 *
 * It used to be found by reading the hundred newest runs and looking for
 * it among them — so a run that was older than that was reported as
 * though it did not exist, and the answer was a "not found" for a run
 * that was there.
 */
test('One run is read by its identifier', () => {
  const source = fs.readFileSync(SWARM, 'utf8');

  assert.match(
    source,
    /getRun\(runId: string\): SwarmRunRecord \| null \{/,
    'the run is read by its identifier'
  );
  assert.match(
    source,
    /SELECT \* FROM forge_swarm_runs WHERE id = \?/,
    'and the database is asked for it directly'
  );
  assert.doesNotMatch(
    source,
    /this\.listRuns\(100\)\.find\(/,
    'and it is not looked for among the hundred newest'
  );
});
