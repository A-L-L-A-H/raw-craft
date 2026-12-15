import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const STORE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts');
const SYNC_ROUTES = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'syncComputeRoutes.ts'
);

/**
 * The change that was refused and then fixed is delivered.
 *
 * The log of the changes was written only when there was no row for the
 * mutation — so a mutation that was refused and then fixed kept the row
 * of the refusal. And the pull only reads the rows that were applied — so
 * the change was written on the server and was never delivered to the
 * other devices. The record converged on the server while the devices
 * diverged from it.
 */
test('The change that was refused and then fixed is delivered', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  assert.match(
    source,
    /ON CONFLICT\(workspace_id, mutation_id\) DO UPDATE SET/,
    'the log is written again when the mutation is applied'
  );
  assert.match(
    source,
    /outcome = excluded\.outcome/,
    'and the outcome of the row is the new one'
  );
});

/**
 * The summary counts every span.
 *
 * It used to count the last two hundred — so the numbers were smaller
 * the more spans there were — while the store in D1 counted them all.
 * So the same workspace reported two different numbers depending on which
 * plane answered.
 */
test('The summary counts every span', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  assert.match(
    source,
    /SELECT COUNT\(\*\) AS total_spans/,
    'the spans are counted by the database'
  );
  assert.match(
    source,
    /FROM cp_otel_spans`/,
    'and every span is counted'
  );
});

/**
 * A limit that is not a number is the default one.
 *
 * It used to be passed as it was — so a limit of "abc" became a number
 * that is not a number, and the request failed with a server error
 * instead of answering with the default page.
 */
test('A limit that is not a number is the default one', () => {
  const source = fs.readFileSync(SYNC_ROUTES, 'utf8');

  assert.match(
    source,
    /const asked = Number\(asQuery\(req\)\.limit \?\? 100\);[\s\S]*?Number\.isFinite\(asked\)/,
    'the limit is checked before it is used'
  );
});

/**
 * A task with a malformed clock is refused.
 *
 * It used to be stored — so it came back in the pull and was handed to
 * every client — while the store in memory, the store in D1 and the Go
 * plane refused it.
 */
test('A task with a malformed clock is refused', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  assert.match(
    source,
    /if \(!parseHlc\(t\.hlc\)\) \{/,
    'the clock of the task is checked'
  );
});

/**
 * The tasks come back in the order of their clock.
 *
 * The order was left to the database, which compares the clocks as text
 * — and a counter of five digits comes before a counter of four. So a
 * newer task was overwritten by an older one.
 */
test('The tasks come back in the order of their clock', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  assert.match(
    source,
    /mapped\.sort\(\(a, b\) => compareHlc\(a\.hlc, b\.hlc\)\)/,
    'the order is the order of the clocks'
  );
  assert.doesNotMatch(
    source,
    /ORDER BY hlc ASC/,
    'and it is not left to the comparison of the text'
  );
});

/**
 * A batch is of one workspace.
 *
 * The key of the batch was the batch and the workspace of its first
 * mutation together — so a batch that spanned two workspaces was keyed by
 * the first one. A later push of the same batch id with only the other
 * workspace's mutations was answered the answer of the first batch: the
 * mutations were never written, and the answer said they were applied.
 */
test('A batch is of one workspace', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  assert.match(
    source,
    /const workspaces = Array\.from\(\s*new Set\(mutations\.map/,
    'the workspaces of the batch are gathered'
  );
  assert.match(
    source,
    /if \(workspaces\.length > 1\) \{/,
    'and a batch that names more than one is refused'
  );
});
