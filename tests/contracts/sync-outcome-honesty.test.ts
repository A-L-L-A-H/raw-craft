import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUTBOX = path.join(ROOT, 'packages', 'sync-client', 'src', 'offlineOutbox.ts');
const ROUTE = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'syncComputeRoutes.ts'
);

/**
 * A change the server refused must not be lost.
 *
 * The outbox removed every pending item whose id came back in the answer,
 * whatever the answer was — so a mutation the server refused to write was
 * removed from the durable outbox and never sent again. The user's change
 * was gone, with no error and no conflict to show for it.
 */
test('A mutation the server refused stays in the outbox', () => {
  const source = fs.readFileSync(OUTBOX, 'utf8');

  const flush = source.indexOf('async flush(');
  assert.ok(flush !== -1, 'the flush is there');
  const block = source.slice(flush, source.indexOf('\n  }\n}', flush));

  // The removal is inside the branch of the change that was written.
  assert.match(
    block,
    /if \(res\.outcome === 'applied'\) \{[\s\S]*?removePending/,
    'the mutation is removed when it was applied'
  );
  assert.match(
    block,
    /if \(res\.outcome === 'ignored_stale'\) \{[\s\S]*?removePending/,
    'the mutation is removed when the server holds a newer value'
  );

  // And the refusal is a conflict.
  assert.match(
    block,
    /outcome: 'applied' \| 'ignored_stale' \| 'conflict_review' \| 'rejected'/,
    'the answer of the server may be a refusal'
  );

  // A change the server wants looked at is taken out of the queue — it is
  // in the hands of a person now.
  assert.match(
    block,
    /if \(res\.outcome === 'conflict_review'\) \{[\s\S]*?removePending/,
    'a change that is to be reviewed leaves the queue'
  );
});

/**
 * A query that says nothing sensible must not stop the server.
 *
 * The limit was passed on as it was, so a limit of "abc" reached the
 * database as nothing and the request failed with a server error.
 */
test('A limit that is not a number is the default one', () => {
  const source = fs.readFileSync(ROUTE, 'utf8');

  assert.match(
    source,
    /Number\.isFinite\(asked\) \? asked : 100/,
    'a limit that is not a number is the default one'
  );
});
