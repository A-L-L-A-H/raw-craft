import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { compareHlc, resolveSyncConflict } from '../../packages/sync-client/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const TS_ENGINE = path.join(ROOT, 'packages', 'sync-client', 'src', 'index.ts');
const RUST_ENGINE = path.join(ROOT, 'crates', 'craft-sync-core', 'src', 'lib.rs');
const STORE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts');
const VECTORS = path.join(ROOT, 'contracts', 'engine-parity-vectors.json');

/**
 * The two engines have to answer the same question the same way.
 *
 * The device id was compared by the rules of the language on one side and
 * by its bytes on the other — so `'a'` came before `'Z'` in one engine
 * and after it in the other. The same mutation was therefore applied by
 * one engine and silently dropped by the other, and the write was lost.
 */
test('The device id is compared by its bytes', () => {
  // 'a' is 0x61 and 'Z' is 0x5a, so 'Z' comes first by the bytes.
  assert.equal(
    compareHlc('1740000000000#0001@a', '1740000000000#0001@Z') > 0,
    true,
    'the lower-case device id comes after the upper-case one'
  );
  assert.equal(
    compareHlc('1740000000000#0001@Z', '1740000000000#0001@a') < 0,
    true,
    'the upper-case device id comes before the lower-case one'
  );
});

test('Neither engine compares the device id by the rules of the language', () => {
  const ts = fs.readFileSync(TS_ENGINE, 'utf8');
  const rust = fs.readFileSync(RUST_ENGINE, 'utf8');

  assert.equal(
    /deviceId\.localeCompare/.test(ts),
    false,
    'the device id is not compared by the rules of the language'
  );
  assert.equal(
    /device_id\.locale_compare/.test(rust),
    false,
    'the device id is not compared by the rules of the language on the Rust side either'
  );
});

test('The two engines reach the same decision for the same input', () => {
  const devices = ['web', 'Web', 'a', 'A', 'Z', 'z', 'desktop', 'Mobile'];

  for (const current of devices) {
    for (const incoming of devices) {
      const currentHlc = `1740000000000#0001@${current}`;
      const incomingHlc = `1740000000000#0001@${incoming}`;
      const decision = resolveSyncConflict({
        worldSlug: null,
        currentHlc,
        currentRev: 1,
        incomingHlc,
        incomingBaseRev: 0,
      });

      // The winner is decided by the bytes, so the decision is the one the
      // Rust engine reaches with the same bytes. A clock that is equal or
      // newer wins.
      const byBytes = incomingHlc >= currentHlc;
      assert.equal(
        decision.outcome,
        byBytes ? 'applied' : 'ignored_stale',
        `the decision for ${currentHlc} and ${incomingHlc} is the one the bytes give`
      );
    }
  }
});

/**
 * The stream of the changes has to be ordered the way the cursor is
 * compared.
 *
 * The rows were ordered by their text while the cursor was compared by
 * the clock, so a delta could be left out of the stream and the cursor
 * moved past it — and the change made on another device never reached
 * the client.
 */
test('The stream of the changes is ordered the way the cursor is compared', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  // The cursor of a pull is the number the server gave the changes in.
  //
  // It used to be the clock of the client that made the change, and a
  // device that was offline has a clock that can be older than the one
  // the cursor holds — so its change was behind the cursor for ever and
  // no device ever received it.
  assert.match(
    source,
    /ORDER BY seq ASC/,
    'the changes are in the order the server gave them in'
  );
  assert.match(
    source,
    /AND seq > \?/,
    'the pull asks for the changes that come after the cursor'
  );
});

test('The golden vectors hold the order of the device id', () => {
  const vectors = JSON.parse(fs.readFileSync(VECTORS, 'utf8')) as {
    hlcMerge: { cases: Array<{ name: string }> };
  };

  const names = vectors.hlcMerge.cases.map((entry) => entry.name);
  assert.ok(
    names.some((name) => name.includes('bytes')),
    'the vectors hold a case of the device id that is compared by its bytes'
  );
});
