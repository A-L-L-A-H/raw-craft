import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { createCraftKernel } from '../../packages/addons/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SIGNAL_TOWER = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'signalTowerPlugin.ts');
const OBSERVATORY = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'observatoryPlugin.ts');
const PLUGIN_HOST = path.join(ROOT, 'apps', 'api', 'src', 'plugins', 'pluginHost.ts');

const PLUGINS = ['addon.signal_tower', 'addon.observatory'] as const;

/**
 * The words the people of the workspace said are read by a caller that
 * says who it is.
 *
 * The sessions carry the content of every message — so they carry what
 * the people of the workspace said, and what they wrote about. The route
 * asked nobody — so anybody who could reach the server read the whole of
 * every conversation of the workspace.
 */
test('The words the people of the workspace said are read by a caller that says who it is', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
    installPlugins: [...PLUGINS],
    kernel: createCraftKernel(),
  });

  try {
    await app.ready();

    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(
      claim.statusCode,
      201,
      `the administrator is claimed: ${claim.statusCode} ${claim.body.slice(0, 200)}`
    );

    // A session with a message in it.
    db.raw
      .prepare(
        'INSERT INTO ai_sessions (id, workspace_id, world_slug, title, model, created_at, updated_at) VALUES (?,?,?,?,?,?,?)'
      )
      .run(
        'ses-secret',
        'ws-studio-zero',
        'garage',
        'A session',
        'gemini',
        '2026-12-17T00:00:00Z',
        '2026-12-17T00:00:00Z'
      );
    db.raw
      .prepare(
        'INSERT INTO ai_messages (id, session_id, role, content, created_at) VALUES (?,?,?,?,?)'
      )
      .run(
        'msg-secret',
        'ses-secret',
        'user',
        'My salary is 250000 and my SSN is 123-45-6789',
        '2026-12-17T00:00:00Z'
      );

    const anonymous = await app.inject({
      method: 'GET',
      url: '/api/ai/sessions?workspaceId=ws-studio-zero',
    });
    assert.equal(
      anonymous.statusCode,
      401,
      `the sessions are not read without a caller: ${anonymous.body.slice(0, 160)}`
    );
    assert.doesNotMatch(
      anonymous.body,
      /123-45-6789|250000/,
      'and the words of the people of the workspace are not in the answer'
    );

    // And a caller that says who it is reads them.
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    assert.equal(
      login.statusCode,
      200,
      `the administrator signs in: ${login.statusCode} ${login.body.slice(0, 200)}`
    );
    const { token } = login.json() as { token: string };
    assert.ok(token, 'and the answer carries the token of the session');

    const authed = await app.inject({
      method: 'GET',
      url: '/api/ai/sessions?workspaceId=ws-studio-zero',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(authed.statusCode, 200, 'the caller that says who it is reads the sessions');
    assert.match(
      authed.body,
      /123-45-6789/,
      'and the words of the people of the workspace are in its answer'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The proposals of the agent are read by a caller that says who it is.
 *
 * They carry the task the agent was given and the arguments of the tool
 * it asked for — so they carry the work of the workspace, and what was
 * read for it.
 */
test('The proposals of the agent are read by a caller that says who it is', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
    installPlugins: [...PLUGINS],
    kernel: createCraftKernel(),
  });

  try {
    await app.ready();

    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, 'the administrator is claimed');

    const anonymous = await app.inject({
      method: 'GET',
      url: '/api/ai/proposals?workspaceId=ws-studio-zero',
    });
    assert.equal(
      anonymous.statusCode,
      401,
      `the proposals are not read without a caller: ${anonymous.body.slice(0, 160)}`
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The gate of a read is handed to every plugin.
 *
 * So a plugin that reads the state of the workspace holds to it — and a
 * plugin that is added later holds to it as well.
 */
test('The gate of a read is handed to every plugin', () => {
  const host = fs.readFileSync(PLUGIN_HOST, 'utf8');
  const tower = fs.readFileSync(SIGNAL_TOWER, 'utf8');
  const observatory = fs.readFileSync(OBSERVATORY, 'utf8');

  assert.match(
    host,
    /enforceReadAuth: MutationAuthEnforcer;/,
    'the gate of a read is part of what a plugin is handed'
  );
  assert.match(
    host,
    /enforceReadAuth: this\.rbac\.enforceReadAuth,/,
    'and it is handed over'
  );

  assert.match(
    tower,
    /if \(!enforceReadAuth\(request, reply\)\) return;/,
    'the routes of the Signal Tower hold to it'
  );
  assert.match(
    observatory,
    /if \(!enforceReadAuth\(request, reply\)\) return;/,
    'and so do the routes of the Observatory'
  );
});

/**
 * The state of the workspace is read by a caller that says who it is.
 *
 * The work items, the notifications, the counts of the bellum, the
 * events of the Nexus, the runs of the workflow and the add-ons that are
 * on are the state of the workspace — so a caller that names no one is
 * nobody, and the routes that read them ask who the caller is.
 */
test('The state of the workspace is read by a caller that says who it is', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
    installPlugins: [...PLUGINS],
    kernel: createCraftKernel(),
  });

  try {
    await app.ready();

    const claim = await app.inject({
      method: 'POST',
      url: '/api/auth/claim-admin',
      payload: { email: 'owner@craft.dev', name: 'Owner', password: 'supersecret1' },
    });
    assert.equal(claim.statusCode, 201, 'the administrator is claimed');

    db.raw
      .prepare(
        'INSERT INTO craft_work_items (id, workspace_id, destination_slug, title, status, kind, priority, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)'
      )
      .run(
        'wi-secret',
        'ws-studio-zero',
        'garage',
        'Secret payroll item',
        'open',
        'task',
        'normal',
        '2026-12-17T00:00:00Z',
        '2026-12-17T00:00:00Z'
      );

    const routes = [
      '/api/work-items?workspaceId=ws-studio-zero',
      '/api/notifications?workspaceId=ws-studio-zero',
      '/api/bellum?workspaceId=ws-studio-zero',
      '/api/nexus/events?workspaceId=ws-studio-zero',
      '/api/addons?workspaceId=ws-studio-zero',
      '/api/workflows/runs?workspaceId=ws-studio-zero',
    ];

    for (const url of routes) {
      const anonymous = await app.inject({ method: 'GET', url });
      assert.equal(
        anonymous.statusCode,
        401,
        `${url} is read without a caller: ${anonymous.body.slice(0, 160)}`
      );
      assert.doesNotMatch(
        anonymous.body,
        /Secret payroll item/,
        `the state of the workspace is in the answer of ${url}`
      );
    }

    // And a caller that says who it is reads them.
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'owner@craft.dev', password: 'supersecret1' },
    });
    const { token } = login.json() as { token: string };

    for (const url of routes) {
      const authed = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(authed.statusCode, 200, `the caller reads ${url}`);
    }

    const items = await app.inject({
      method: 'GET',
      url: '/api/work-items?workspaceId=ws-studio-zero',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.match(items.body, /Secret payroll item/, 'and the items are in its answer');
  } finally {
    await app.close();
    db.close();
  }
});
