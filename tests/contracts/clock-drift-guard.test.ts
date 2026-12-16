import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { SqliteControlPlaneStore } from '../../apps/api/src/bridge/controlPlaneStore.ts';
import {
  MAX_CLOCK_DRIFT_MS,
  clockWithinDrift,
} from '../../packages/sync-client/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_HLC = path.join(ROOT, 'apps', 'control-plane', 'internal', 'brain', 'hlc.go');
const GO_SYNC = path.join(ROOT, 'apps', 'control-plane', 'internal', 'brain', 'hlc_sync.go');
const RUST_SYNC = path.join(
  ROOT,
  'crates',
  'craft-sync-core',
  'src',
  'lib.rs'
);
const PROTOCOL = path.join(ROOT, 'contracts', 'sync-protocol.json');

/**
 * A clock that is too far ahead is refused.
 *
 * The protocol declares how far a clock may be from the clock of the
 * server, and nothing read it — so a device whose clock was an hour
 * ahead was taken at its word, and its change won against every change
 * of every other device. And it kept winning: the change of the other
 * device was older than the change of the device that was ahead, so it
 * was dropped as stale. So one device with a wrong clock silenced every
 * other device of the workspace.
 */
test('A clock that is too far ahead is refused', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const now = Date.now();
    const ahead = `${now + 60 * 60 * 1000}#0001@web`;

    const result = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-ahead',
        model: 'craft.notification',
        recordId: 'n-ahead',
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        values: { title: 'From the future', body: 'b' },
        hlc: ahead,
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    assert.equal(
      result.results[0].outcome,
      'rejected',
      `a clock that is too far ahead is refused: ${result.results[0].outcome}`
    );

    // And the change of a device whose clock is right still wins.
    const after = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-now',
        model: 'craft.notification',
        recordId: 'n-now',
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        values: { title: 'Now', body: 'b' },
        hlc: `${now}#0001@web`,
        deviceId: 'web',
        baseRev: 0,
      },
    ]);
    assert.equal(
      after.results[0].outcome,
      'applied',
      'and the change of a device whose clock is right is still applied'
    );
  } finally {
    db.close();
  }
});

/**
 * A clock that is behind is not refused.
 *
 * A device that was offline for a while has a clock that is older, and
 * its change is the one the server was waiting for.
 */
test('A clock that is behind is not refused', async () => {
  const now = Date.now();

  assert.equal(
    clockWithinDrift(`${now - 60 * 60 * 1000}#0001@web`, now),
    true,
    'a clock that is behind is within the drift'
  );
  assert.equal(
    clockWithinDrift(`${now + MAX_CLOCK_DRIFT_MS + 1000}#0001@web`, now),
    false,
    'and a clock that is too far ahead is not'
  );
  assert.equal(
    clockWithinDrift(`${now + MAX_CLOCK_DRIFT_MS}#0001@web`, now),
    true,
    'and a clock that is exactly at the edge is'
  );
  assert.equal(clockWithinDrift('not-a-clock', now), false, 'and a value that is not a clock is not');
});

/**
 * The three planes hold the same rule.
 *
 * So a change that is refused by one is refused by the others, and a
 * change that is held by one is held by them.
 */
test('The three planes hold the same rule', () => {
  const protocol = JSON.parse(fs.readFileSync(PROTOCOL, 'utf8')) as {
    clock: { maxDriftMs: number };
  };
  const go = fs.readFileSync(GO_HLC, 'utf8');
  const goSync = fs.readFileSync(GO_SYNC, 'utf8');
  const rust = fs.readFileSync(RUST_SYNC, 'utf8');

  assert.equal(MAX_CLOCK_DRIFT_MS, protocol.clock.maxDriftMs, 'the drift is the one of the protocol');

  assert.match(
    go,
    /const MaxClockDriftMs = 60000/,
    'the Go plane holds the same number'
  );
  assert.match(
    go,
    /func ClockWithinDrift\(raw string, nowMs int64\) bool \{/,
    'and it asks the same question'
  );
  assert.match(
    goSync,
    /if !ClockWithinDrift\(t\.HLC, now\) \{/,
    'and the store of the brain holds to it'
  );

  assert.match(
    rust,
    /pub fn within_drift\(&self, now_ms: u64, max_drift_ms: u64\) -> bool \{/,
    'and the Rust engine holds to it as well'
  );
});
