import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const AWAIT = path.join(ROOT, '.github', 'scripts', 'release-await-ci.mjs');

/**
 * A run that has not been given its answer yet never hides a run that has
 * one.
 *
 * A run of the pull request is held for approval, and it says "action
 * required" — and it says it with no job at all. So it was read as the
 * newest answer, and the promotion of a run whose gates had already
 * passed was held back for the length of the wait.
 */
test('A run that has not been given its answer yet never hides a run that has one', () => {
  const source = fs.readFileSync(AWAIT, 'utf8');

  assert.match(
    source,
    /if \(conclusion === 'action_required'\) \{[\s\S]{0,400}existing\.conclusion === 'action_required'/,
    'a run without an answer only stands when there is no answer'
  );
  assert.match(
    source,
    /existing\.conclusion === 'action_required' \|\| startedAt > existing\.startedAt/,
    'and a run with an answer wins over a run without one'
  );
});

/**
 * A run that has not been given its answer yet is a wait, not a failure.
 *
 * It used to be read as a failure — so the promotion of a run whose
 * gates had already passed was held back, and it said the gates had
 * failed when they had not.
 */
test('A run that has not been given its answer yet is a wait, not a failure', () => {
  const source = fs.readFileSync(AWAIT, 'utf8');

  assert.match(
    source,
    /found\.conclusion === 'cancelled' \|\| found\.conclusion === 'action_required'/,
    'the run that is waiting is waited for'
  );
});
