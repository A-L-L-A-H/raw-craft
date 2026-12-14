import assert from 'node:assert/strict';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { SqliteControlPlaneStore } from '../../apps/api/src/bridge/controlPlaneStore.ts';

/**
 * A mutation that could not be written is not reported as applied.
 *
 * It used to be, so a later pull handed the same mutation back while the
 * record was never there.
 */
test('A mutation that could not be written is not reported as applied', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const result = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-rejected',
        model: 'craft.notification',
        recordId: 'sync-rejected-1',
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        // The title of a notification is required, so a record without one
        // cannot be written.
        values: { body: 'The body' },
        hlc: '1740000000000#0001@web',
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    assert.equal(result.results.length, 1);
    assert.notEqual(
      result.results[0].outcome,
      'applied',
      'a mutation that was not written must not be reported as applied'
    );
    assert.ok(
      result.results[0].reason && result.results[0].reason.length > 0,
      'the refusal says why'
    );

    // And the record is not there.
    const record = db.orm.read('craft.notification', 'sync-rejected-1', 'ws-studio-zero');
    assert.equal(record, null, 'the record was never written');
  } finally {
    db.close();
  }
});

test('A mutation that was written is reported as applied', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const result = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-applied',
        model: 'craft.notification',
        recordId: 'sync-applied-1',
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        values: { title: 'A notification', body: 'The body' },
        hlc: '1740000000000#0001@web',
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    assert.equal(result.results[0].outcome, 'applied');

    const record = db.orm.read('craft.notification', 'sync-applied-1', 'ws-studio-zero');
    assert.ok(record, 'the record was written');
    assert.equal(record.title, 'A notification');
  } finally {
    db.close();
  }
});

/**
 * The chain of the audit is a chain.
 *
 * The head of the chain was read, then the hash computed, then the entry
 * written, without anything in between. Two entries that arrived together
 * read the same head, so the chain forked and a reader could not prove the
 * order of the entries.
 */
test('The chain of the audit does not fork when entries arrive together', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    // Twenty entries, written at the same time.
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        store.appendAuditEntry({
          workspaceId: 'ws-studio-zero',
          actorId: 'usr-mina',
          action: 'test.action',
          target: `target-${i}`,
          payload: { index: i },
        })
      )
    );

    // The chain is read back in order, and every entry points at the one
    // before it.
    const entries = db.raw
      .prepare('SELECT seq, previous_hash, entry_hash FROM audit_hash_chain ORDER BY seq ASC')
      .all() as Array<{ seq: number; previous_hash: string; entry_hash: string }>;

    assert.equal(entries.length, 20, 'every entry was written');

    let expectedPrevious = '0'.repeat(64);
    for (const entry of entries) {
      assert.equal(
        entry.previous_hash,
        expectedPrevious,
        `the entry ${entry.seq} does not point at the one before it`
      );
      expectedPrevious = entry.entry_hash;
    }
  } finally {
    db.close();
  }
});

test('A chain that was written in order points at itself', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    for (let i = 0; i < 5; i += 1) {
      await store.appendAuditEntry({
        workspaceId: 'ws-studio-zero',
        actorId: 'usr-mina',
        action: 'test.action',
        target: `target-${i}`,
        payload: { index: i },
      });
    }

    const entries = db.raw
      .prepare('SELECT seq, previous_hash, entry_hash FROM audit_hash_chain ORDER BY seq ASC')
      .all() as Array<{ seq: number; previous_hash: string; entry_hash: string }>;

    let expectedPrevious = '0'.repeat(64);
    for (const entry of entries) {
      assert.equal(entry.previous_hash, expectedPrevious);
      expectedPrevious = entry.entry_hash;
    }
  } finally {
    db.close();
  }
});
