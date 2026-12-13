import assert from 'node:assert/strict';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { SqliteControlPlaneStore } from '../../apps/api/src/bridge/controlPlaneStore.ts';

/**
 * The local-first sync path has to reach the records themselves.
 *
 * It used to append every accepted mutation to the sync log and stop there,
 * so the outbox drained without the data ever converging.
 */
test('A pushed local-first mutation reaches the record it targets', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const workspaceId = 'ws-studio-zero';
    const recordId = 'sync-probe-1';

    const result = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-probe-1',
        model: 'craft.notification',
        recordId,
        workspaceId,
        op: 'upsert',
        values: {
          title: 'Synced notification',
          body: 'arrived through the sync path',
          kind: 'info',
        },
        hlc: '1740000000001#0001@web',
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    assert.equal(result.results.length, 1);
    assert.equal(result.results[0].outcome, 'applied');

    // The record itself must exist now, not only the sync log entry.
    const record = db.orm.read('craft.notification', recordId, workspaceId);
    assert.ok(record, 'the pushed mutation must reach the record');
    assert.equal(record.title, 'Synced notification');
    assert.equal(record.body, 'arrived through the sync path');

    // The sync metadata is stored alongside the record.
    const row = db.raw
      .prepare('SELECT "sync_hlc", "sync_rev", "sync_device_id" FROM "craft_notifications" WHERE "id" = ?')
      .get(recordId) as { sync_hlc: string; sync_rev: number; sync_device_id: string } | undefined;
    assert.ok(row, 'the record must carry the sync metadata columns');
    assert.equal(row.sync_device_id, 'web');
    assert.ok(row.sync_hlc.length > 0, 'the record must carry the server HLC');
  } finally {
    db.close();
  }
});

test('A later local-first mutation updates the same record', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const workspaceId = 'ws-studio-zero';
    const recordId = 'sync-probe-2';

    await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-probe-2a',
        model: 'craft.notification',
        recordId,
        workspaceId,
        op: 'upsert',
        values: { title: 'First', body: 'one', kind: 'info' },
        hlc: '1740000000001#0001@web',
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    const second = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-probe-2b',
        model: 'craft.notification',
        recordId,
        workspaceId,
        op: 'upsert',
        values: { title: 'Second', body: 'two', kind: 'info' },
        hlc: '1740000000002#0001@web',
        deviceId: 'web',
        baseRev: 1,
      },
    ]);

    assert.equal(second.results[0].outcome, 'applied');
    const record = db.orm.read('craft.notification', recordId, workspaceId);
    assert.ok(record);
    assert.equal(record.title, 'Second', 'the newer mutation must win');
    assert.equal(record.body, 'two');
  } finally {
    db.close();
  }
});

test('A stale local-first mutation is ignored and leaves the record alone', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const workspaceId = 'ws-studio-zero';
    const recordId = 'sync-probe-3';

    await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-probe-3a',
        model: 'craft.notification',
        recordId,
        workspaceId,
        op: 'upsert',
        values: { title: 'Current', body: 'kept', kind: 'info' },
        hlc: '1740000000005#0001@web',
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    const stale = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-probe-3b',
        model: 'craft.notification',
        recordId,
        workspaceId,
        op: 'upsert',
        values: { title: 'Stale', body: 'must not win', kind: 'info' },
        hlc: '1740000000001#0001@web',
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    assert.equal(stale.results[0].outcome, 'ignored_stale');
    const record = db.orm.read('craft.notification', recordId, workspaceId);
    assert.ok(record);
    assert.equal(record.title, 'Current', 'a stale mutation must not overwrite the record');
  } finally {
    db.close();
  }
});
