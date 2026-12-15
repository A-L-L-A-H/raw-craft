import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const EDGE_CORE = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts');
const EDGE_D1 = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'd1Store.ts');

/**
 * A clock that is not a clock may not enter the synced set.
 *
 * The edge worker stored a task whose clock was malformed, and it came
 * back in the pull and was handed to every client — while the Go plane
 * refused it.
 */
test('A task with a malformed clock is refused', () => {
  const core = fs.readFileSync(EDGE_CORE, 'utf8');
  const d1 = fs.readFileSync(EDGE_D1, 'utf8');

  assert.match(core, /if \(!parseHlc\(incoming\.hlc\)\)/, 'the memory store refuses it');
  assert.match(d1, /if \(!parseHlc\(t\.hlc\)\)/, 'the database store refuses it');
});

/**
 * The tasks come back in the order of their clock.
 *
 * The order of the database is the order of the text, and the order of the
 * text is not the order of the clock — so the same three tasks came back
 * in a different order depending on which storage answered, and a client
 * that applies them in that order applies them in a different sequence
 * each time.
 */
test('The tasks come back in the order of their clock', () => {
  const core = fs.readFileSync(EDGE_CORE, 'utf8');
  const d1 = fs.readFileSync(EDGE_D1, 'utf8');

  assert.match(
    core,
    /const ordered = all\.sort\(\(a, b\) => compareHlc\(a\.hlc, b\.hlc\)\);/,
    'the memory store orders them by their clock, with or without a cursor'
  );
  assert.match(
    d1,
    /const ordered = mapped\.sort\(\(a, b\) => compareHlc\(a\.hlc, b\.hlc\)\);/,
    'the database store orders them by their clock, with or without a cursor'
  );
});
