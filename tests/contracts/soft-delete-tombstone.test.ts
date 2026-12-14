import assert from 'node:assert/strict';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { SqliteControlPlaneStore } from '../../apps/api/src/bridge/controlPlaneStore.ts';

/**
 * A record that was deleted has to stay deleted.
 *
 * The delete removed the row, so the tombstone the sync protocol declares
 * was written to a row that was already gone — it never held a value. A
 * device that was offline never learned that the record had been deleted,
 * and the column the protocol promises was always empty.
 */
test('A deleted record is not read any more', () => {
  const db = new CraftDatabase(':memory:');

  try {
    const created = db.orm.create(
      'craft.notification',
      {
        workspace_id: 'ws-studio-zero',
        destination_slug: 'headquarters',
        title: 'Doomed',
        body: 'The body',
        is_read: false,
      },
      { workspaceId: 'ws-studio-zero' }
    );

    const removed = db.orm.unlink('craft.notification', created.id, 'ws-studio-zero');
    assert.equal(removed, true, 'the record is removed');

    // It is not read any more.
    assert.equal(
      db.orm.read('craft.notification', created.id, 'ws-studio-zero'),
      null,
      'a record that was deleted is not read'
    );
    const found = db.orm.search('craft.notification', { workspaceId: 'ws-studio-zero' });
    assert.equal(
      found.some((record) => record.id === created.id),
      false,
      'a record that was deleted is not found'
    );
  } finally {
    db.close();
  }
});

test('The tombstone of a deleted record stays', () => {
  const db = new CraftDatabase(':memory:');

  try {
    const created = db.orm.create(
      'craft.notification',
      {
        workspace_id: 'ws-studio-zero',
        destination_slug: 'headquarters',
        title: 'Doomed',
        body: 'The body',
        is_read: false,
      },
      { workspaceId: 'ws-studio-zero' }
    );

    db.orm.unlink('craft.notification', created.id, 'ws-studio-zero');

    // The mark is what says the record is gone, so it has to be there.
    const row = db.raw
      .prepare(
        'SELECT "sync_deleted_at" FROM "craft_notifications" WHERE "id" = ?'
      )
      .get(created.id) as { sync_deleted_at: string | null } | undefined;

    assert.ok(row, 'the row of a deleted record stays');
    assert.ok(
      row?.sync_deleted_at,
      'the tombstone holds the time the record was deleted'
    );
  } finally {
    db.close();
  }
});

test('A record that is written again comes back', () => {
  const db = new CraftDatabase(':memory:');

  try {
    const created = db.orm.create(
      'craft.notification',
      {
        workspace_id: 'ws-studio-zero',
        destination_slug: 'headquarters',
        title: 'Doomed',
        body: 'The body',
        is_read: false,
      },
      { workspaceId: 'ws-studio-zero' }
    );

    db.orm.unlink('craft.notification', created.id, 'ws-studio-zero');

    // A write that comes after the delete clears the mark, so the record
    // is held again instead of staying gone for ever.
    const written = db.orm.write(
      'craft.notification',
      created.id,
      { title: 'Back again' },
      'ws-studio-zero'
    );
    assert.ok(written, 'the record is written again');
    assert.equal(written.title, 'Back again', 'the write is the one that was asked for');

    const found = db.orm.read('craft.notification', created.id, 'ws-studio-zero');
    assert.ok(found, 'the record is read again');
  } finally {
    db.close();
  }
});

test('A delete that arrives through the sync leaves a tombstone', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const workspaceId = 'ws-studio-zero';
    const recordId = 'sync-tombstone-1';

    await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-tombstone-1a',
        model: 'craft.notification',
        recordId,
        workspaceId,
        op: 'upsert',
        values: { title: 'Doomed', body: 'arrived through the sync path' },
        hlc: '1740000000001#0001@web',
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    const deleted = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-tombstone-1b',
        model: 'craft.notification',
        recordId,
        workspaceId,
        op: 'delete',
        values: {},
        hlc: '1740000000002#0001@web',
        deviceId: 'web',
        baseRev: 1,
      },
    ]);
    assert.equal(deleted.results[0].outcome, 'applied', 'the delete is applied');

    // The record is not read any more.
    assert.equal(
      db.orm.read('craft.notification', recordId, workspaceId),
      null,
      'a record that was deleted is not read'
    );

    // And the tombstone is there, so a device that was offline can learn
    // that the record is gone.
    const row = db.raw
      .prepare(
        'SELECT "sync_deleted_at" FROM "craft_notifications" WHERE "id" = ?'
      )
      .get(recordId) as { sync_deleted_at: string | null } | undefined;
    assert.ok(row, 'the row of a deleted record stays');
    assert.ok(
      row?.sync_deleted_at,
      'the tombstone holds the time the record was deleted'
    );
  } finally {
    db.close();
  }
});

test('The count of a model does not count the records that were deleted', () => {
  const db = new CraftDatabase(':memory:');

  try {
    const before = db.orm.count('craft.notification', 'ws-studio-zero');
    const created = db.orm.create(
      'craft.notification',
      {
        workspace_id: 'ws-studio-zero',
        destination_slug: 'headquarters',
        title: 'Doomed',
        body: 'The body',
        is_read: false,
      },
      { workspaceId: 'ws-studio-zero' }
    );
    const during = db.orm.count('craft.notification', 'ws-studio-zero');
    assert.equal(during, before + 1, 'the record is counted');

    db.orm.unlink('craft.notification', created.id, 'ws-studio-zero');
    const after = db.orm.count('craft.notification', 'ws-studio-zero');
    assert.equal(after, before, 'a record that was deleted is not counted');
  } finally {
    db.close();
  }
});
