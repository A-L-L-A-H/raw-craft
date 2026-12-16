import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { scopeWorkspace } from '../../packages/kernel/src/workspaceScope.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const KERNEL = path.join(ROOT, 'packages', 'kernel', 'src', 'workspaceScope.ts');
const ROUTES = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'oidcWebhooksEdgeRoutes.ts'
);

/**
 * A webhook is of one workspace.
 *
 * The name of the workspace was taken as it was — so a caller could
 * register a webhook in a workspace of its own making, and send the
 * deliveries of it. And the deliveries of that workspace were a secret
 * nobody had to keep: they were written, and no list of any workspace
 * showed them, and nothing could reach them.
 */
test('A webhook is of one workspace', async () => {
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
    const headers = { authorization: `Bearer ${token}` };

    // The registration of a webhook in a workspace of no workspace.
    const registered = await app.inject({
      method: 'POST',
      url: '/api/control-plane/webhooks/endpoints',
      headers,
      payload: {
        workspaceId: 'ws-not-this-one',
        url: 'https://hooks.example.com/x',
        events: ['brain.task.synced'],
      },
    });
    assert.equal(
      registered.statusCode,
      403,
      `a webhook of a workspace of no workspace is refused: ${registered.body}`
    );
    assert.match(registered.body, /WORKSPACE_FORBIDDEN/);

    // And the delivery of one.
    const dispatched = await app.inject({
      method: 'POST',
      url: '/api/control-plane/webhooks/dispatch',
      headers,
      payload: {
        workspaceId: 'ws-not-this-one',
        eventType: 'brain.task.synced',
        payload: { marker: 'LEAK' },
      },
    });
    assert.equal(
      dispatched.statusCode,
      403,
      `a delivery of a workspace of no workspace is refused: ${dispatched.body}`
    );

    // And nothing was written.
    const rows = db.raw
      .prepare('SELECT workspace_id FROM cp_webhook_endpoints')
      .all() as Array<{ workspace_id: string }>;
    assert.deepEqual(rows, [], 'no endpoint of a workspace of no workspace was written');

    const deliveries = db.raw
      .prepare('SELECT workspace_id FROM cp_webhook_deliveries')
      .all() as Array<{ workspace_id: string }>;
    assert.deepEqual(deliveries, [], 'no delivery of a workspace of no workspace was written');
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * A webhook of a workspace that is there is still written.
 *
 * The rule refuses a workspace that is of no workspace — so a caller
 * that names a workspace that is there is not refused by mistake.
 */
test('A webhook of a workspace that is there is still written', async () => {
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

    const registered = await app.inject({
      method: 'POST',
      url: '/api/control-plane/webhooks/endpoints',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        workspaceId: 'ws-studio-zero',
        url: 'https://hooks.example.com/x',
        events: ['brain.task.synced'],
      },
    });
    assert.equal(
      registered.statusCode,
      201,
      `a webhook of a workspace that is there is written: ${registered.body}`
    );

    const listed = await app.inject({
      method: 'GET',
      url: '/api/control-plane/webhooks/endpoints?workspaceId=ws-studio-zero',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(listed.statusCode, 200);
    const { endpoints } = listed.json() as { endpoints: Array<{ workspaceId: string }> };
    assert.equal(endpoints.length, 1, 'the endpoint is listed');
    assert.equal(endpoints[0].workspaceId, 'ws-studio-zero', 'and it is of that workspace');
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The rule of the workspace is the one rule.
 *
 * It was written out again in the routes of the sync and in the routes
 * of the ORM, and the copies did not agree — so a route that named a
 * workspace of no workspace refused it and a route beside it did not.
 */
test('The rule of the workspace is the one rule', () => {
  const kernel = fs.readFileSync(KERNEL, 'utf8');
  const routes = fs.readFileSync(ROUTES, 'utf8');

  assert.match(
    kernel,
    /export function scopeWorkspace\(/,
    'the rule lives in the kernel'
  );
  assert.match(
    routes,
    /scopeWorkspace\(requested, db\.listWorkspaces\(\)/,
    'and the routes of the webhooks hold to it'
  );
});

/**
 * The rule refuses a workspace that is of no workspace.
 *
 * And an empty name is the workspace of the machine — so a caller that
 * names no workspace is not refused by mistake.
 */
test('The rule refuses a workspace that is of no workspace', () => {
  const known = ['ws-studio-zero', 'ws-foundry-nine'];

  const empty = scopeWorkspace(undefined, known);
  assert.equal(empty.ok, true, 'an empty name is the workspace of the machine');
  assert.equal(
    empty.ok && empty.workspaceId,
    'ws-studio-zero',
    'and it is the workspace of the machine'
  );

  const named = scopeWorkspace('ws-foundry-nine', known);
  assert.equal(named.ok, true, 'a workspace that is there is not refused');

  const unknown = scopeWorkspace('ws-not-this-one', known);
  assert.equal(unknown.ok, false, 'a workspace that is of no workspace is refused');
  assert.match(
    unknown.ok ? '' : unknown.reason,
    /ws-not-this-one/,
    'and the refusal says which one'
  );
});
