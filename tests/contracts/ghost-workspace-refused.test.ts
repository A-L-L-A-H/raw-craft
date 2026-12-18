import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const MARKETPLACE = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'marketplaceRoutes.ts');
const DATA_PLANE = path.join(ROOT, 'apps', 'api', 'src', 'routes', 'dataPlane.ts');

/**
 * A workspace of no workspace is not brought into being.
 *
 * The Bazaar installs a module into a workspace and enables the worlds of
 * it — and the settings of a workspace are written when they are read. So
 * a caller could put a module into a workspace of its own making, and the
 * settings of it would be written. So the workspace came into being by
 * asking for the Bazaar of it, and every record of it would be a record
 * of a workspace that nothing else reaches.
 */
test('A workspace of no workspace is not brought into being', async () => {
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
    const ghost = 'ws-ghost-marketplace';

    const before = db.raw
      .prepare('SELECT COUNT(*) AS c FROM craft_workspace_settings')
      .get() as { c: number };

    const probes: Array<[string, string, unknown]> = [
      ['POST', '/api/marketplace/upload', {
        pluginId: 'p',
        wasmBase64: 'AGFzbQ==',
        sha256: 'a'.repeat(64),
        workspaceId: ghost,
      }],
      ['POST', '/api/marketplace/install', { pluginId: 'craft.base', workspaceId: ghost }],
      ['POST', '/api/marketplace/craft.base/toggle', { enabled: true, workspaceId: ghost }],
      ['DELETE', `/api/marketplace/craft.base?workspaceId=${ghost}`, null],
      ['POST', '/api/plugins/craft.base/wasm/invoke', { opcode: 101, workspaceId: ghost }],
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
      assert.equal(
        res.statusCode,
        404,
        `${method} ${url} acts on a workspace of no workspace: ${res.body.slice(0, 160)}`
      );
      assert.match(res.body, /WORKSPACE_NOT_FOUND/, `${method} ${url} says why`);
    }

    const after = db.raw
      .prepare('SELECT COUNT(*) AS c FROM craft_workspace_settings')
      .get() as { c: number };
    assert.equal(
      after.c,
      before.c,
      'the settings of a workspace of no workspace were written'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The bootstrap is of a workspace that is there.
 *
 * The bootstrap is the one round trip the interface makes when it opens,
 * and it reads the settings of the workspace — and reading the settings of
 * a workspace that is of no workspace makes them. So a caller could bring
 * a workspace of its own making into being by asking for the bootstrap of
 * it.
 */
test('The bootstrap is of a workspace that is there', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    const before = db.raw
      .prepare('SELECT COUNT(*) AS c FROM craft_workspace_settings')
      .get() as { c: number };

    const res = await app.inject({
      method: 'GET',
      url: '/api/bootstrap?workspaceId=ws-ghost-bootstrap',
    });
    // A workspace that is not in the registry does not exist — so the
    // answer is a 404, and the code says so.
    assert.equal(
      res.statusCode,
      404,
      `the bootstrap of a workspace of no workspace is refused: ${res.body.slice(0, 160)}`
    );
    assert.match(res.body, /WORKSPACE_NOT_FOUND/);

    const after = db.raw
      .prepare('SELECT COUNT(*) AS c FROM craft_workspace_settings')
      .get() as { c: number };
    assert.equal(
      after.c,
      before.c,
      'the settings of a workspace of no workspace were written'
    );

    // And the bootstrap of a workspace that is there still answers.
    const good = await app.inject({
      method: 'GET',
      url: '/api/bootstrap?workspaceId=ws-studio-zero',
    });
    assert.equal(good.statusCode, 200, `the bootstrap answers: ${good.body.slice(0, 160)}`);
    assert.equal(
      (good.json() as { workspaceId: string }).workspaceId,
      'ws-studio-zero',
      'and it is of the workspace that was named'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The rule is asked of every route of the Bazaar.
 *
 * So a route that is added later holds to it as well.
 */
test('The rule is asked of every route of the Bazaar', () => {
  const source = fs.readFileSync(MARKETPLACE, 'utf8');

  const asks = source.match(/isKnownWorkspace\(db, workspaceId\)/g);
  assert.ok(
    asks && asks.length >= 5,
    `every route of the Bazaar asks: ${JSON.stringify(asks)}`
  );
  assert.match(
    fs.readFileSync(DATA_PLANE, 'utf8'),
    /isKnownWorkspace|listWorkspaces\(\)\.some/,
    'and the bootstrap asks too'
  );
});
