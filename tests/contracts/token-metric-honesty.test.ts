import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PROVIDERS = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'providers.ts');
const CLI = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'index.ts');
const RUNTIME = path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src', 'agentRuntime.ts');

/**
 * The count of the tokens is the count that was measured.
 *
 * The count of the tokens of a turn used to be a number of its own when
 * the provider reported none — so the count was a number that was never
 * measured, and the dashboard of the workspace showed it as if it had
 * been.
 */
test('The count of the tokens is the count that was measured', () => {
  const providers = fs.readFileSync(PROVIDERS, 'utf8');

  // The count is the one that was reported, or nothing at all — and
  // "nothing at all" is zero, not a number of its own.
  assert.match(
    providers,
    /totalTokenCount \?\? 0,/,
    'the count of the provider is the count that was reported'
  );
  assert.match(
    providers,
    /total_tokens \?\? 0,/,
    'and so is the count of the other provider'
  );
  assert.doesNotMatch(
    providers,
    /tokenCount: [^\n]*\?\? [1-9]\d*/,
    'and it is never a number of its own'
  );
});

/**
 * The metric of the tokens carries no number of its own.
 *
 * It used to carry one — so the dashboard of the workspace showed a
 * count of tokens that was never measured, and it was the same number
 * every time.
 */
test('The metric of the tokens carries no number of its own', () => {
  const cli = fs.readFileSync(CLI, 'utf8');

  const metricBlock = cli.slice(
    cli.indexOf("name: 'agent.tokens.total'") - 200,
    cli.indexOf("name: 'agent.tokens.total'") + 200
  );
  assert.match(metricBlock, /value: 0,/, 'the count that was measured is reported');
  assert.doesNotMatch(
    metricBlock,
    /value: \d{2,}/,
    'and it is not a number of its own'
  );
});

/**
 * The count of the session is the count of its turns.
 *
 * The session adds up the count of every turn — so the count of the
 * session is the count that was measured, and not a number that was made
 * up.
 */
test('The count of the session is the count of its turns', () => {
  const runtime = fs.readFileSync(RUNTIME, 'utf8');

  assert.match(
    runtime,
    /totalTokens \+= turnRes\.tokenCount;/,
    'the count of the session is the sum of the counts of the turns'
  );
  assert.match(
    runtime,
    /name: 'agent\.tokens\.total', value: totalTokens/,
    'and it is the count that is reported'
  );
});
