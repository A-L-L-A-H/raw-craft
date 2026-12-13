import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const APP = path.join(ROOT, 'apps', 'web', 'src', 'App.tsx');

/**
 * The interface has to say what happened.
 *
 * Signing out swallowed the failure of the server and said the person was
 * signed out all the same, while the session was still good there. The
 * person saw a message that was not true and had no way of knowing.
 */
test('Signing out says when the session could not be ended', () => {
  const source = fs.readFileSync(APP, 'utf8');

  const start = source.indexOf('const signOut = useCallback');
  assert.ok(start > 0, 'the interface has a sign out');

  const block = source.slice(start, source.indexOf('const openAtlas', start));

  // The failure is handled, not ignored.
  assert.match(block, /catch\s*\{/, 'the sign out handles a failure');
  assert.equal(
    /ignore if token already expired/.test(block),
    false,
    'the failure of the sign out is not ignored'
  );

  // And it is told to the person.
  assert.match(
    block,
    /could not be ended on the server/,
    'the person is told the session is still good on the server'
  );
  assert.match(
    block,
    /Signed out of CRAFT operator session/,
    'the person is told when the session was ended'
  );
});

/**
 * The interface has to say it is looking.
 *
 * The flag that says the identity of the operator is being looked for was
 * only ever set to false, so the part of the interface that waits for it
 * never waited for anything.
 */
test('The interface says it is looking for the identity of the operator', () => {
  const source = fs.readFileSync(APP, 'utf8');

  const start = source.indexOf('const refreshAuthMe = useCallback');
  assert.ok(start > 0, 'the interface looks for the identity of the operator');

  const block = source.slice(start, source.indexOf('useEffect', start));

  assert.match(
    block,
    /setAuthBootstrapping\(true\)/,
    'the interface says it is looking'
  );
  assert.match(
    block,
    /setAuthBootstrapping\(false\)/,
    'the interface says it has stopped looking'
  );
});
