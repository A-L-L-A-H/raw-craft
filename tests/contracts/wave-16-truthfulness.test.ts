import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const AI = path.join(ROOT, 'apps', 'api', 'src', 'aiService.ts');
const WORKFLOW = path.join(ROOT, 'apps', 'api', 'src', 'workflowEngine.ts');
const OBSERVABILITY = path.join(ROOT, 'packages', 'ts-observability', 'src', 'index.ts');

/**
 * A session that has passed is refused.
 *
 * The deadline was compared as text, and a number of twelve digits comes
 * after a number of thirteen — so a session that had expired in the year
 * two thousand was accepted for another eleven hours.
 */
test('The deadline of a session is compared as a number', () => {
  const auth = fs.readFileSync(
    path.join(ROOT, 'apps', 'api', 'src', 'authService.ts'),
    'utf8'
  );

  assert.match(
    auth,
    /CAST\("expires_at" AS INTEGER\) > CAST\(\? AS INTEGER\)/,
    'the deadline is compared as a number, not as text'
  );
});

/**
 * A change that was not made must not be reported as made.
 */
test('A hand-off that was not made is not reported as made', () => {
  const source = fs.readFileSync(WORKFLOW, 'utf8');

  // The answer of the hand-off is looked at.
  assert.match(
    source,
    /const handed = this\.db\.handoffWorkItem\(/,
    'the answer of the hand-off is looked at'
  );
  assert.match(
    source,
    /if \(!handed\) \{[\s\S]{0,400}committedEventSummary = null;/,
    'a hand-off that was not made is not reported as made'
  );
  assert.match(
    source,
    /eventType: 'workflow\.step_failed'/,
    'and the failure is recorded as an event'
  );
});

/**
 * An answer that says nothing is not an answer.
 *
 * It used to be stored as a finished turn, so the interface showed a
 * conversation that had ended, with nothing in it.
 */
test('An answer that says nothing is refused', () => {
  const source = fs.readFileSync(AI, 'utf8');

  assert.match(
    source,
    /if \(!fullText\.trim\(\)\) \{[\s\S]{0,200}throw new Error\(/,
    'an answer that says nothing is refused'
  );
});

/**
 * What was written before the failure is kept.
 *
 * It used to be lost: the answer was written only after the stream ended
 * without a failure, while the browser had already shown it.
 */
test('What was written before the failure is kept', () => {
  const source = fs.readFileSync(AI, 'utf8');

  assert.match(
    source,
    /let failure: Error \| null = null;/,
    'the failure of the stream is kept'
  );
  assert.match(
    source,
    /if \(fullText\) \{[\s\S]{0,300}INSERT INTO ai_messages/,
    'what was written before the failure is kept'
  );
  assert.match(
    source,
    /if \(failure\) \{\s*throw failure;/,
    'and the failure is reported'
  );
});

/**
 * A world that is already on is not turned off.
 *
 * Only the primary worlds were looked for, so the world of an expansion
 * was never found — and the change was made anyway, which for a world
 * that was already on meant turning it off.
 */
test('A world that is already on is not turned off', () => {
  const source = fs.readFileSync(AI, 'utf8');

  assert.match(
    source,
    /enabledSubWorlds \?\? \[\]\)\.includes\(slug\)/,
    'the world is looked for in both lists'
  );
  assert.match(
    source,
    /settings\.enabledWorlds\.includes\(slug\)/,
    'and in the list of the primary worlds'
  );
  assert.match(
    source,
    /if \(!alreadyActive\) \{[\s\S]{0,120}toggleWorldAddon/,
    'and the change is made only when the world is off'
  );
});

/**
 * The summary says how many of the spans are not listed.
 *
 * The totals were counted over every span while the traces and the recent
 * spans were a view of them, so the two could disagree without anybody
 * being told.
 */
test('The summary says how many of the spans are not listed', () => {
  const source = fs.readFileSync(OBSERVABILITY, 'utf8');

  assert.match(
    source,
    /unlistedSpans: Math\.max\(0, totalSpans - listed\.size\)/,
    'the summary says how many of the spans are not listed'
  );
});
