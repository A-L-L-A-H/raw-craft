import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { compareHlc } from '@craft/sync-client';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_DIR = path.join(ROOT, 'apps', 'control-plane');

/**
 * The two planes order the changes of the workspace the same way.
 *
 * The gate of the order read the source of both sides and looked for the
 * comparison. So it passed as long as the comparison was written down —
 * and an order that was wrong passed it too.
 *
 * So the Go plane is asked — by a program that answers with the order
 * of the clocks it was given — and the answer is compared with the
 * order of the other plane, pair by pair.
 */

/**
 * The wait of the compiler is named.
 *
 * The default of the test runner is five seconds, and the build of Go
 * when it is cold takes far longer than that — so the runner killed the
 * compiler at the five second mark, and the gate reported the killing
 * as a broken build. The failure was of the wait, and not of the
 * plane.
 */
const GO_BUILD_WAIT_MS = 240_000;

/** The clocks that are asked about. */
const CLOCKS = [
  // The same moment, different counters.
  '1700000000000#2@device-b',
  '1700000000000#1@device-a',
  '1700000000000#1@device-b',
  // An earlier moment.
  '1600000000000#5@device-a',
  // A later moment.
  '1700000000001#0@device-a',
  // The same moment and the same counter, different devices — the tie
  // is broken by the bytes of the device, and not by the rules of the
  // language, which would put an upper case letter before a lower one.
  '1700000000002#0@device-A',
  '1700000000002#0@device-a',
  '1700000000002#0@device-Z',
];

interface GoAnswer {
  ordered: string[];
  signs: number[];
}

function askGo(): GoAnswer {
  const build = spawnSync('go', ['build', '-o', '/tmp/craft-hlc-probe', './cmd/hlc-probe'], {
    cwd: GO_DIR,
    encoding: 'utf8',
    timeout: GO_BUILD_WAIT_MS,
  });
  assert.equal(build.status, 0, `the probe is built: ${build.stderr.slice(0, 600)}`);

  const answer = spawnSync('/tmp/craft-hlc-probe', [], {
    input: JSON.stringify({ clocks: CLOCKS }),
    encoding: 'utf8',
  });
  assert.equal(answer.status, 0, `the probe answers: ${answer.stderr.slice(0, 600)}`);

  return JSON.parse(answer.stdout) as GoAnswer;
}

test('The two planes order the changes of the workspace the same way', { timeout: 300_000 }, () => {
  const go = askGo();

  // The order of every pair is the same on both sides.
  const mismatch: string[] = [];
  let index = 0;
  for (const a of CLOCKS) {
    for (const b of CLOCKS) {
      const goSign = go.signs[index];
      const tsSign = Math.sign(compareHlc(a, b));
      if (Math.sign(goSign) !== tsSign) {
        mismatch.push(`${a} vs ${b}: Go says ${goSign}, TypeScript says ${tsSign}`);
      }
      index += 1;
    }
  }

  assert.deepEqual(
    mismatch,
    [],
    `both planes order the changes the same way: ${mismatch.slice(0, 8).join(' | ')}`
  );
});

test('The order of the changes is the order of the clock', { timeout: 300_000 }, () => {
  const go = askGo();

  // The order the Go plane gives.
  const goOrdered = go.ordered;

  // The order the TypeScript plane gives — the same clocks, sorted by
  // the comparison of the other plane.
  const tsOrdered = [...CLOCKS].sort((a, b) => compareHlc(a, b));

  assert.deepEqual(
    goOrdered,
    tsOrdered,
    'both planes give the same order of the same clocks'
  );

  // And the order is right on its own terms — the earlier moment comes
  // first, and the tie is broken by the bytes of the device.
  const positionOf = (clock: string) => goOrdered.indexOf(clock);
  assert.ok(
    positionOf('1600000000000#5@device-a') < positionOf('1700000000000#1@device-a'),
    'the earlier moment comes first'
  );
  assert.ok(
    positionOf('1700000000001#0@device-a') > positionOf('1700000000000#2@device-b'),
    'and the later moment comes last'
  );
  assert.ok(
    positionOf('1700000000000#1@device-a') < positionOf('1700000000000#1@device-b'),
    'the same moment with a smaller counter comes first'
  );
});

/**
 * The tie is broken by the bytes of the device.
 *
 * The rules of the language would put an upper case letter before a
 * lower one — the bytes put the lower one first, because the byte of
 * 'a' is the larger one. And the two planes have to agree — so a
 * change is not lost because one side ordered it differently from the
 * other.
 */
test('The tie is broken by the bytes of the device', { timeout: 300_000 }, () => {
  const go = askGo();

  const positionOf = (clock: string) => go.ordered.indexOf(clock);

  // The byte of 'A' is 65, of 'Z' is 90, of 'a' is 97. So the order by
  // the bytes is A, then Z, then a — and not the order the rules of the
  // language would give, which puts 'a' before 'Z'.
  assert.ok(
    positionOf('1700000000002#0@device-A') < positionOf('1700000000002#0@device-Z'),
    'the upper case letter comes first — the bytes decide, and not the language'
  );
  assert.ok(
    positionOf('1700000000002#0@device-Z') < positionOf('1700000000002#0@device-a'),
    'and the lower case letter comes last'
  );

  // And the other plane agrees — which is the thing that matters.
  const tsOrder = [...CLOCKS]
    .filter((clock) => clock.startsWith('1700000000002'))
    .sort((a, b) => compareHlc(a, b));
  assert.deepEqual(
    go.ordered.filter((clock) => clock.startsWith('1700000000002')),
    tsOrder,
    'and both planes break the tie the same way'
  );
});
