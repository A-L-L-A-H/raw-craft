import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ROUTE = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'syncComputeRoutes.ts'
);

/**
 * The changes of a workspace are the changes of that workspace.
 *
 * Nothing said so: a caller could write into a workspace that did not
 * exist and read the changes of it — so a record could be put into a
 * workspace of its own making, where nothing could reach it.
 *
 * The workspaces the workspace really holds are of course still read and
 * written.
 */
test('A push for another workspace is refused', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const response = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'Content-Type': 'application/json' },
      payload: {
        mutations: [
          {
            mutationId: 'tenant-probe-push',
            model: 'craft.notification',
            recordId: 'tenant-probe-record',
            workspaceId: 'ws-not-this-one',
            op: 'upsert',
            values: { title: 'Injected', body: 'b' },
            hlc: '1797000000001#0001@web',
            deviceId: 'web',
            baseRev: 0,
          },
        ],
      },
    });

    assert.equal(
      response.statusCode,
      403,
      `a push for another workspace is refused: ${response.body}`
    );
    assert.match(response.body, /SYNC_TENANT_FORBIDDEN/);
  } finally {
    await app.close();
  }
});

test('A pull of a workspace that does not exist is refused', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const response = await app.inject({
      method: 'GET',
      url: '/api/sync/pull?workspaceId=ws-not-this-one',
    });

    assert.equal(
      response.statusCode,
      403,
      `a pull of another workspace is refused: ${response.body}`
    );
    assert.match(response.body, /SYNC_TENANT_FORBIDDEN/);
  } finally {
    await app.close();
  }
});

test('The changes of the own workspace are still read and written', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const pushed = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      headers: { 'Content-Type': 'application/json' },
      payload: {
        mutations: [
          {
            mutationId: 'tenant-probe-own',
            model: 'craft.notification',
            recordId: 'tenant-probe-own-record',
            workspaceId: 'ws-studio-zero',
            op: 'upsert',
            values: { title: 'Mine', body: 'b' },
            hlc: '1797000000002#0001@web',
            deviceId: 'web',
            baseRev: 0,
          },
        ],
      },
    });
    assert.equal(pushed.statusCode, 200, 'the push of the own workspace is accepted');

    const pulled = await app.inject({
      method: 'GET',
      url: '/api/sync/pull?workspaceId=ws-studio-zero',
    });
    assert.equal(pulled.statusCode, 200, 'the pull of the own workspace is accepted');
    assert.match(pulled.body, /tenant-probe-own-record/);
  } finally {
    await app.close();
  }
});

test('Every workspace the workspace holds is still reached', async () => {
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const workspaces = await app.inject({ method: 'GET', url: '/api/workspaces' });
    const listed = (await workspaces.json()) as { workspaces: Array<{ id: string }> };
    assert.ok(listed.workspaces.length >= 2, 'the workspace holds more than one');

    for (const workspace of listed.workspaces) {
      const response = await app.inject({
        method: 'GET',
        url: `/api/sync/pull?workspaceId=${workspace.id}`,
      });
      assert.equal(
        response.statusCode,
        200,
        `the changes of "${workspace.id}" are read: ${response.body}`
      );
    }
  } finally {
    await app.close();
  }
});

test('The route knows the workspace of the caller', () => {
  const source = fs.readFileSync(ROUTE, 'utf8');

  assert.match(
    source,
    /const workspaceOf = /,
    'the route knows the workspace of the caller'
  );
  assert.match(
    source,
    /SYNC_TENANT_FORBIDDEN/,
    'the refusal has a code the client understands'
  );
});
