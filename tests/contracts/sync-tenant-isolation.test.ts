import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

/**
 * A mutation of a device does not change the workspace of another one.
 *
 * The workspace itself is not of a workspace — it belongs to the server,
 * and not to any device of it.
 *
 * And the sync path took no notice of that: so a mutation of a device
 * could rename the workspace of another tenant, delete it, or make a new
 * one. The routes refused a workspace that does not exist — and the sync
 * path was a way around them.
 */
test('A mutation of a device does not change the workspace of another one', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const before = db.raw
      .prepare('SELECT id, name, slug FROM craft_workspaces ORDER BY id')
      .all() as Array<{ id: string; name: string; slug: string }>;
    assert.ok(before.length >= 2, 'there are at least two workspaces to begin with');
    const other = before.find((row) => row.id !== 'ws-studio-zero');
    assert.ok(other, 'and one of them is not the workspace of the caller');

    const now = Date.now();
    const res = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json' },
      payload: {
        mutations: [
          {
            mutationId: 'm-hijack-workspace',
            workspaceId: 'ws-studio-zero',
            model: 'craft.workspace',
            recordId: other.id,
            op: 'upsert',
            values: { name: 'HIJACKED', slug: 'hijacked', motto: 'stolen' },
            hlc: `${now}#0000@attacker`,
            deviceId: 'attacker',
          },
        ],
      },
    });

    assert.equal(res.statusCode, 200, 'the push is answered');
    const body = res.json() as { results: Array<{ outcome: string; reason?: string }> };
    assert.notEqual(
      body.results[0].outcome,
      'applied',
      `the mutation is not applied: ${JSON.stringify(body.results[0])}`
    );

    // And the workspace of the other tenant is as it was.
    const after = db.raw
      .prepare('SELECT id, name, slug FROM craft_workspaces WHERE id = ?')
      .get(other.id) as { id: string; name: string; slug: string };
    assert.equal(after.name, other.name, 'the name of the workspace is as it was');
    assert.equal(after.slug, other.slug, 'and the slug of it');
  } finally {
    await app.close();
  }
});

/**
 * A mutation of a device does not delete the workspace of another one.
 *
 * The delete is worse than the rename — a workspace that is marked as
 * deleted is a workspace that no longer answers, and its records are
 * all of them out of reach.
 */
test('A mutation of a device does not delete the workspace of another one', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const other = db.raw
      .prepare("SELECT id FROM craft_workspaces WHERE id != 'ws-studio-zero' LIMIT 1")
      .get() as { id: string } | undefined;
    assert.ok(other, 'there is a workspace that is not the one of the caller');

    const now = Date.now();
    await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json' },
      payload: {
        mutations: [
          {
            mutationId: 'm-delete-workspace',
            workspaceId: 'ws-studio-zero',
            model: 'craft.workspace',
            recordId: other.id,
            op: 'delete',
            values: {},
            hlc: `${now}#0000@attacker`,
            deviceId: 'attacker',
          },
        ],
      },
    });

    // And the workspace is still there — not even marked as deleted.
    const row = db.raw
      .prepare('SELECT id, sync_deleted_at FROM craft_workspaces WHERE id = ?')
      .get(other.id) as { id: string; sync_deleted_at: string | null } | undefined;

    assert.ok(row, 'the workspace is still there');
    assert.equal(
      row.sync_deleted_at,
      null,
      'and it is not marked as deleted — so its records are still out of reach of nobody'
    );
  } finally {
    await app.close();
  }
});

/**
 * A mutation of a device does not make a workspace that does not exist.
 *
 * A workspace that a device made up is a workspace that the routes
 * refuse — and the settings of it are made when it is asked for. So a
 * device that made one up brought a workspace into being.
 */
test('A mutation of a device does not make a workspace that does not exist', async () => {
  const { app, db } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const now = Date.now();
    await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'content-type': 'application/json' },
      payload: {
        mutations: [
          {
            mutationId: 'm-make-workspace',
            workspaceId: 'ws-studio-zero',
            model: 'craft.workspace',
            recordId: 'ws-invented-by-a-device',
            op: 'upsert',
            values: { name: 'Invented', slug: 'invented', motto: 'pwned' },
            hlc: `${now}#0000@attacker`,
            deviceId: 'attacker',
          },
        ],
      },
    });

    const row = db.raw
      .prepare('SELECT id FROM craft_workspaces WHERE id = ?')
      .get('ws-invented-by-a-device') as { id: string } | undefined;

    assert.equal(
      row,
      undefined,
      'the workspace of the device was not made — so the routes still refuse it'
    );
  } finally {
    await app.close();
  }
});
