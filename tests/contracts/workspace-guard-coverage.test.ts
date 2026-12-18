import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ORM_ROUTER = path.join(ROOT, 'apps', 'api', 'src', 'ormRouter.ts');

/**
 * The routes of the state of a workspace ask for a workspace that is
 * there.
 *
 * They did not — so a caller could put a record into a workspace of its
 * own making, and read a record of another one. And one of the routes
 * did worse than that: it read the settings of a workspace, and reading
 * the settings of a workspace that is of no workspace *makes* them. So
 * asking for the add-ons of a workspace of the caller's own making
 * brought that workspace into being — and every record of it would be a
 * record of a workspace that nothing else reaches.
 */
test('The routes of the state of a workspace ask for a workspace that is there', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const { token } = login.json() as { token: string };
    const headers = { authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const ghost = 'ws-not-this-one';

    const probes: Array<[string, string, unknown]> = [
      ['GET', '/api/work-items?workspaceId=' + ghost, null],
      ['POST', '/api/work-items', { workspaceId: ghost, title: 'x', destinationSlug: 'garage' }],
      ['GET', '/api/bellum?workspaceId=' + ghost, null],
      ['GET', '/api/nexus/events?workspaceId=' + ghost, null],
      [
        'POST',
        '/api/nexus/events',
        {
          workspaceId: ghost,
          fromWorldSlug: 'garage',
          toWorldSlug: 'bazaar',
          summary: 'A handoff',
        },
      ],
      ['GET', '/api/notifications?workspaceId=' + ghost, null],
      ['POST', '/api/notifications/read-all', { workspaceId: ghost }],
      ['GET', '/api/workflows/runs?workspaceId=' + ghost, null],
      ['POST', '/api/workflows/runs', { workspaceId: ghost, workflowCode: 'A', mode: 'preview' }],
      ['GET', `/api/workspaces/${ghost}/settings`, null],
      ['PATCH', `/api/workspaces/${ghost}/settings`, { focusMode: true }],
      ['GET', '/api/addons?workspaceId=' + ghost, null],
      ['POST', '/api/addons/garage/toggle', { workspaceId: ghost }],
    ];

    for (const [method, url, payload] of probes) {
      const res = await app.inject({
        method,
        url,
        headers,
        ...(payload ? { payload } : {}),
      });
      // A workspace that is not in the registry does not exist — so the
      // answer is a 404, and the code says so.
      //
      // It used to be a 403, which says "it is not yours" — and a caller
      // that named a workspace that had never existed could not tell a
      // mistake of its own from a refusal.
      assert.equal(
        res.statusCode,
        404,
        `${method} ${url} reads a workspace of no workspace: ${res.body.slice(0, 160)}`
      );
      assert.match(res.body, /WORKSPACE_NOT_FOUND/, `${method} ${url} says why`);
    }

    // And no workspace of the caller's own making was brought into being.
    const settings = db.raw
      .prepare('SELECT id FROM craft_workspace_settings WHERE workspace_id = ?')
      .all(ghost);
    assert.deepEqual(
      settings,
      [],
      'reading the state of a workspace of no workspace made the workspace'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * A workspace that is there is not refused by mistake.
 *
 * The rule refuses a workspace that is of no workspace — so a caller
 * that names a workspace that is there is let through.
 */
test('A workspace that is there is not refused by mistake', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/demo-login',
      payload: { userId: 'usr-mina' },
    });
    const { token } = login.json() as { token: string };
    const headers = { authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const res = await app.inject({
      method: 'GET',
      url: '/api/addons?workspaceId=ws-studio-zero',
      headers,
    });
    assert.equal(res.statusCode, 200, `the add-ons are read: ${res.body.slice(0, 160)}`);

    const settings = await app.inject({
      method: 'GET',
      url: '/api/workspaces/ws-studio-zero/settings',
      headers,
    });
    assert.equal(settings.statusCode, 200);
    assert.equal(
      (settings.json() as { settings: { workspaceId: string } }).settings.workspaceId,
      'ws-studio-zero',
      'and the settings are of that workspace'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The rule is asked of every route that names a workspace.
 *
 * So a route that is added later holds to it as well — and a route that
 * stops asking is reported by the gate.
 */
test('The rule is asked of every route that names a workspace', () => {
  const source = fs.readFileSync(ORM_ROUTER, 'utf8');

  assert.match(
    source,
    /function refuseUnknownWorkspace\(/,
    'the rule is one thing'
  );
  assert.match(
    source,
    /refuseUnknownWorkspace\(db, workspaceId, reply\)/,
    'and the routes that name a workspace ask it'
  );
  assert.match(
    source,
    /refuseUnknownWorkspace\(db, wsId, reply\)/,
    'and so do the routes that name a workspace of their own'
  );
  assert.match(
    source,
    /refuseUnknownWorkspace\(db, params\.id, reply\)/,
    'and so do the routes that name it in the path'
  );
});
