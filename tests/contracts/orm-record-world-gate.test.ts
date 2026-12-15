import assert from 'node:assert/strict';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

/**
 * A record of a world is read under the policy of that world.
 *
 * The gate of the ORM looked at the world of the *model* and never at the
 * world of the *record* — so a caller could write a record of a world it
 * may not touch, while the route that is written for the same record
 * refused it. And a record of a closed world was handed over with
 * everything in it.
 */
test('A record of a world the caller may not touch is refused', async () => {
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    const registered = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      headers: { 'Content-Type': 'application/json' },
      payload: { email: 'operator@craft.os', name: 'Operator', password: 'secret123' },
    });
    assert.equal(registered.statusCode, 201, 'the operator is registered');
    const token = (registered.json() as { token: string }).token;

    // The worlds that are closed to an operator.
    for (const world of [
      'payroll-mint',
      'tax-bureau',
      'identity-keep',
      'boardroom',
      'capital-desk',
    ]) {
      const response = await app.inject({
        method: 'POST',
        url: '/api/orm/craft.work_item?workspaceId=ws-studio-zero',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        payload: {
          destination_slug: world,
          title: 'secret',
          kind: 'task',
          status: 'open',
          priority: 'normal',
        },
      });

      assert.equal(
        response.statusCode,
        403,
        `a record of "${world}" is refused: ${response.body}`
      );
    }

    // And a world that is open is still open.
    const allowed = await app.inject({
      method: 'POST',
      url: '/api/orm/craft.work_item?workspaceId=ws-studio-zero',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      payload: {
        destination_slug: 'mission-yard',
        title: 'ordinary',
        kind: 'task',
        status: 'open',
        priority: 'normal',
      },
    });
    assert.equal(allowed.statusCode, 201, 'a record of an open world is accepted');
  } finally {
    await app.close();
  }
});

/**
 * A record of a closed world is not handed over.
 */
test('A record of a world the caller may not read is not read', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    const registered = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      headers: { 'Content-Type': 'application/json' },
      payload: { email: 'reader@craft.os', name: 'Reader', password: 'secret123' },
    });
    const token = (registered.json() as { token: string }).token;

    // A record that holds a secret of a world that is closed.
    db.orm.create(
      'craft.work_item',
      {
        id: 'secret-item',
        workspace_id: 'ws-studio-zero',
        destination_slug: 'payroll-mint',
        title: 'BOARD SECRET',
        kind: 'task',
        status: 'open',
        priority: 'normal',
      },
      { workspaceId: 'ws-studio-zero' }
    );
    db.orm.create(
      'craft.work_item',
      {
        id: 'open-item',
        workspace_id: 'ws-studio-zero',
        destination_slug: 'mission-yard',
        title: 'Open item',
        kind: 'task',
        status: 'open',
        priority: 'normal',
      },
      { workspaceId: 'ws-studio-zero' }
    );

    const response = await app.inject({
      method: 'GET',
      url: '/api/orm/craft.work_item?workspaceId=ws-studio-zero',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.statusCode, 200);

    const records = (response.json() as { records: Array<{ id: string; title: string }> })
      .records;

    assert.equal(
      records.some((record) => record.title === 'BOARD SECRET'),
      false,
      'the record of the closed world is not handed over'
    );
    assert.equal(
      records.some((record) => record.id === 'open-item'),
      true,
      'and the record of the open world is'
    );
  } finally {
    await app.close();
  }
});
