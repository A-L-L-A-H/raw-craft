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

/**
 * A mutation that was already applied is not applied again.
 *
 * It used to be applied again, so the revision of the record rose
 * without anything changing — and every device that compares the revision
 * it holds saw a change that never happened.
 */
test('A mutation that was already applied is not applied again', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const workspaceId = 'ws-studio-zero';
    const recordId = 'sync-probe-4';

    const mutation = {
      mutationId: 'mut-probe-4',
      model: 'craft.notification',
      recordId,
      workspaceId,
      op: 'upsert' as const,
      values: { title: 'Once', body: 'pushed twice' },
      hlc: '1740000000001#0001@web',
      deviceId: 'web',
      baseRev: 0,
    };

    const first = await store.applyLocalFirstMutations([mutation]);
    assert.equal(first.results[0].outcome, 'applied', 'the first push is applied');

    const revisionOf = () =>
      (
        db.raw
          .prepare('SELECT "sync_rev" FROM "craft_notifications" WHERE "id" = ?')
          .get(recordId) as { sync_rev: number }
      ).sync_rev;

    const before = revisionOf();

    // The client retries the push, because the answer never reached it.
    const second = await store.applyLocalFirstMutations([mutation]);
    assert.equal(
      second.results[0].outcome,
      'ignored_stale',
      'the second push is not applied again'
    );
    assert.equal(
      revisionOf(),
      before,
      'the revision of the record does not rise without a change'
    );

    const entries = db.raw
      .prepare('SELECT COUNT(*) as c FROM local_first_sync_log')
      .get() as { c: number };
    assert.equal(entries.c, 1, 'the log holds the mutation once');
  } finally {
    db.close();
  }
});

/**
 * A batch that was pushed before is answered the same way.
 *
 * The protocol declares the header of the batch as the key of the
 * idempotence of the push, but the header was never read — so a client
 * that retried a push whose answer never reached it had its mutations
 * applied a second time.
 */
test('A batch that was pushed before is answered the same way', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const workspaceId = 'ws-studio-zero';
    const recordId = 'sync-probe-5';
    const batchId = 'batch-probe-5';

    const mutation = {
      mutationId: 'mut-probe-5',
      model: 'craft.notification',
      recordId,
      workspaceId,
      op: 'upsert' as const,
      values: { title: 'Once', body: 'pushed as a batch' },
      hlc: '1740000000001#0001@web',
      deviceId: 'web',
      baseRev: 0,
    };

    const first = await store.applyLocalFirstMutations([mutation], batchId);
    assert.equal(first.results[0].outcome, 'applied', 'the first push is applied');

    const revisionOf = () =>
      (
        db.raw
          .prepare('SELECT "sync_rev" FROM "craft_notifications" WHERE "id" = ?')
          .get(recordId) as { sync_rev: number }
      ).sync_rev;
    const before = revisionOf();

    // The client retries the whole batch, because the answer never reached
    // it. The answer is the one it was given the first time.
    const second = await store.applyLocalFirstMutations([mutation], batchId);
    assert.equal(
      second.results[0].outcome,
      'applied',
      'the retry is answered the same way it was answered the first time'
    );
    assert.equal(
      revisionOf(),
      before,
      'the revision of the record does not rise without a change'
    );

    const entries = db.raw
      .prepare('SELECT COUNT(*) as c FROM local_first_sync_log')
      .get() as { c: number };
    assert.equal(entries.c, 1, 'the log holds the mutation once');
  } finally {
    db.close();
  }
});

/**
 * The key of a batch belongs to the workspace it was pushed for.
 *
 * The batch alone was the key, so a client that pushed the same batch
 * id for another workspace was answered the answer of the first
 * workspace — and the mutations of the second workspace were never
 * written, while the answer said they were applied.
 */
test('The same batch id in another workspace is another batch', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const batchId = 'batch-probe-6';
    const mutationOf = (workspaceId: string) => ({
      mutationId: 'mut-probe-6',
      model: 'craft.notification',
      recordId: `rec-probe-6-${workspaceId}`,
      workspaceId,
      op: 'upsert' as const,
      values: { title: `For ${workspaceId}`, body: 'pushed as a batch' },
      hlc: '1740000000001#0001@web',
      deviceId: 'web',
      baseRev: 0,
    });

    await store.applyLocalFirstMutations([mutationOf('ws-studio-zero')], batchId);
    const other = await store.applyLocalFirstMutations(
      [mutationOf('ws-foundry-nine')],
      batchId
    );

    assert.equal(
      other.results[0].outcome,
      'applied',
      'the batch of another workspace is applied'
    );

    const record = db.orm.read(
      'craft.notification',
      'rec-probe-6-ws-foundry-nine',
      'ws-foundry-nine'
    );
    assert.ok(record, 'the record of the other workspace is written');
    assert.equal(record.title, 'For ws-foundry-nine', 'and it is the right one');
  } finally {
    db.close();
  }
});

/**
 * The key of a mutation belongs to the workspace it was pushed for.
 *
 * The mutation alone was the key, so the same mutation id in another
 * workspace was taken for a repeat — and the record of that workspace
 * was never written, while the answer said it was applied.
 */
test('The same mutation id in another workspace is another mutation', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const mutationOf = (workspaceId: string) => ({
      mutationId: 'mut-probe-7',
      model: 'craft.notification',
      recordId: `rec-probe-7-${workspaceId}`,
      workspaceId,
      op: 'upsert' as const,
      values: { title: `For ${workspaceId}`, body: 'pushed twice' },
      hlc: '1740000000001#0001@web',
      deviceId: 'web',
      baseRev: 0,
    });

    const first = await store.applyLocalFirstMutations([mutationOf('ws-studio-zero')]);
    assert.equal(first.results[0].outcome, 'applied', 'the first push is applied');

    const other = await store.applyLocalFirstMutations([mutationOf('ws-foundry-nine')]);
    assert.equal(
      other.results[0].outcome,
      'applied',
      'the same mutation id in another workspace is applied'
    );

    const record = db.orm.read(
      'craft.notification',
      'rec-probe-7-ws-foundry-nine',
      'ws-foundry-nine'
    );
    assert.ok(record, 'the record of the other workspace is written');

    // And the repeat in the same workspace is still refused.
    const repeat = await store.applyLocalFirstMutations([mutationOf('ws-studio-zero')]);
    assert.equal(
      repeat.results[0].outcome,
      'ignored_stale',
      'the repeat in the same workspace is not applied again'
    );
  } finally {
    db.close();
  }
});

/**
 * A change that arrives late is still delivered.
 *
 * The cursor of a pull used to be the clock of the client that made the
 * change, and a device that was offline has a clock that can be older
 * than the one the cursor holds — so its change was behind the cursor for
 * ever and no device ever received it.
 */
test('A change that arrives late is still delivered', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const workspaceId = 'ws-studio-zero';

    // One device pushes, and reads what it has.
    await store.applyLocalFirstMutations([
      {
        mutationId: 'late-1',
        model: 'craft.notification',
        recordId: 'late-a',
        workspaceId,
        op: 'upsert',
        values: { title: 'A', body: 'b' },
        hlc: '1740000000010#0001@deviceA',
        deviceId: 'deviceA',
        baseRev: 0,
      },
    ]);
    const first = store.pullLocalFirstDeltas(workspaceId);
    assert.equal(first.deltas.length, 1, 'the first change is delivered');

    // Another device was offline, and its clock is older than the one the
    // cursor holds.
    await store.applyLocalFirstMutations([
      {
        mutationId: 'late-2',
        model: 'craft.notification',
        recordId: 'late-b',
        workspaceId,
        op: 'upsert',
        values: { title: 'B', body: 'b' },
        hlc: '1740000000005#0001@deviceB',
        deviceId: 'deviceB',
        baseRev: 0,
      },
    ]);

    const second = store.pullLocalFirstDeltas(workspaceId, first.cursorHlc);
    assert.equal(
      second.deltas.length,
      1,
      'the change that arrived late is still delivered'
    );
    assert.equal(second.deltas[0]?.mutationId, 'late-2');
  } finally {
    db.close();
  }
});

/**
 * The cursor of a push is a cursor of a pull.
 *
 * It used to be the clock of the server, which is in another clock than
 * the changes of the clients — so a client that stored it and pulled with
 * it received nothing at all.
 */
test('The cursor of a push is a cursor of a pull', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const workspaceId = 'ws-studio-zero';

    const pushed = await store.applyLocalFirstMutations([
      {
        mutationId: 'push-cursor-1',
        model: 'craft.notification',
        recordId: 'push-cursor-a',
        workspaceId,
        op: 'upsert',
        values: { title: 'A', body: 'b' },
        hlc: '1740000000015#0001@deviceC',
        deviceId: 'deviceC',
        baseRev: 0,
      },
    ]);

    const pulled = store.pullLocalFirstDeltas(workspaceId, pushed.cursorHlc);
    assert.equal(
      pulled.deltas.length,
      0,
      'the change that was just pushed is not delivered again'
    );
  } finally {
    db.close();
  }
});
