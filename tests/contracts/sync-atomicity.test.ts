import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { SqliteControlPlaneStore } from '../../apps/api/src/bridge/controlPlaneStore.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const STORE = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts');

/**
 * The record and the log of a change are written together.
 *
 * They used to be written one after the other — so a process that died
 * between them left the record written and the log unwritten. And the
 * pull only reads the log — so the change was never delivered to the
 * other devices of the workspace, and it never would be.
 */
test('The record and the log of a change are written together', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    // The log refuses the write, so the record must be undone with it.
    db.raw.exec(`
      CREATE TRIGGER fail_log BEFORE INSERT ON local_first_sync_log
      BEGIN SELECT RAISE(ABORT, 'the log could not be written'); END;
    `);

    const result = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-atomic',
        model: 'craft.notification',
        recordId: 'n-atomic',
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        values: { title: 'Should not survive', body: 'b' },
        hlc: `${Date.now()}#0001@web`,
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    assert.equal(
      result.results[0].outcome,
      'rejected',
      `a change that was not written is not reported as applied: ${result.results[0].outcome}`
    );
    assert.match(
      result.results[0].reason ?? '',
      /the log could not be written/,
      'and the refusal says why'
    );

    // And the record is not there — the change was undone with the log.
    const record = db.orm.read('craft.notification', 'n-atomic', 'ws-studio-zero');
    assert.equal(
      record,
      null,
      'the record of a change that was undone is not there'
    );

    // The log holds nothing of it either.
    const logged = db.raw
      .prepare(
        'SELECT COUNT(*) AS c FROM local_first_sync_log WHERE mutation_id = ?'
      )
      .get('mut-atomic') as { c: number };
    assert.equal(logged.c, 0, 'and the log holds nothing of it');
  } finally {
    db.close();
  }
});

/**
 * The transaction is of one change.
 *
 * So a change that cannot be written does not undo the ones that were
 * written before it.
 */
test('The transaction is of one change', async () => {
  const db = new CraftDatabase(':memory:');
  const store = new SqliteControlPlaneStore(db.raw, db.orm);

  try {
    const now = Date.now();
    const result = await store.applyLocalFirstMutations([
      {
        mutationId: 'mut-first',
        model: 'craft.notification',
        recordId: 'n-first',
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        values: { title: 'The first one', body: 'b' },
        hlc: `${now}#0001@web`,
        deviceId: 'web',
        baseRev: 0,
      },
      {
        mutationId: 'mut-second',
        model: 'craft.notification',
        recordId: 'n-second',
        workspaceId: 'ws-studio-zero',
        op: 'upsert',
        // A title the model does not accept — so the record cannot be
        // written.
        values: { title: '', body: 'b' },
        hlc: `${now + 1}#0001@web`,
        deviceId: 'web',
        baseRev: 0,
      },
    ]);

    assert.equal(
      result.results[0].outcome,
      'applied',
      'the change that could be written was written'
    );
    assert.equal(
      result.results[1].outcome,
      'rejected',
      'and the change that could not be written was refused'
    );
    assert.ok(
      db.orm.read('craft.notification', 'n-first', 'ws-studio-zero'),
      'and the first change is still there'
    );
  } finally {
    db.close();
  }
});

/**
 * The record and the log are written in one transaction.
 *
 * So a change that was undone is undone in both of them.
 */
test('The record and the log are written in one transaction', () => {
  const source = fs.readFileSync(STORE, 'utf8');

  assert.match(
    source,
    /this\.db\.exec\('BEGIN IMMEDIATE'\);/,
    'the change is written in a transaction'
  );
  assert.match(
    source,
    /this\.db\.exec\('COMMIT'\);/,
    'and it is committed'
  );
  assert.match(
    source,
    /this\.db\.exec\('ROLLBACK'\);/,
    'and it is undone when it could not be written'
  );
});
