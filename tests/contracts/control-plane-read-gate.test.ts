import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ROUTES = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'oidcWebhooksEdgeRoutes.ts'
);
const ROUTER = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneRouter.ts');
const PROXY = path.join(ROOT, 'apps', 'api', 'src', 'routes', 'controlPlaneProxy.ts');

/**
 * The state of the workspace is not read by anyone who asks.
 *
 * The Go control plane refuses the read without a caller, and the plane
 * of TypeScript served it to anyone — so the state of the workspace
 * leaked to whoever asked, and the answer depended on which plane was in
 * front.
 */
test('The state of the workspace is read by a caller that says who it is', async () => {
  // The auth plugin is installed, so the workspace is not the one operator
  // of a machine — a caller has to say who it is.
  const { app } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
  });

  try {
    await app.ready();

    for (const url of [
      '/api/control-plane/v1/dx/summary',
      '/api/control-plane/v1/brain/sync/pull',
      '/api/control-plane/v1/brain/status',
      '/api/control-plane/policy',
    ]) {
      const response = await app.inject({ method: 'GET', url });
      assert.equal(
        response.statusCode,
        401,
        `${url} asks the caller who it is: ${response.body.slice(0, 160)}`
      );
    }
  } finally {
    await app.close();
  }
});

test('Every route that reads the state asks the caller', () => {
  const routes = fs.readFileSync(ROUTES, 'utf8');
  const router = fs.readFileSync(ROUTER, 'utf8');

  for (const [source, route] of [
    [routes, '/api/control-plane/v1/dx/summary'],
    [routes, '/api/control-plane/v1/brain/sync/pull'],
    [routes, '/api/control-plane/v1/brain/status'],
    [router, '/api/control-plane/policy'],
  ] as Array<[string, string]>) {
    const start = source.indexOf(`'${route}'`);
    assert.ok(start !== -1, `the route ${route} is there`);
    const block = source.slice(start, start + 500);
    assert.match(
      block,
      /resolveCaller\(req\)/,
      `the route ${route} asks the caller who it is`
    );
  }
});

/**
 * The routes the Go plane owns are handed over to it.
 *
 * The logs and the status of the brain were answered here, so the store of
 * the Go plane never held the logs that were sent through this plane.
 */
test('The logs and the status of the brain are handed to the Go plane', () => {
  const source = fs.readFileSync(PROXY, 'utf8');

  assert.match(
    source,
    /'\/api\/control-plane\/v1\/logs'/,
    'the logs are handed to the Go plane'
  );
  assert.match(
    source,
    /'\/api\/control-plane\/v1\/brain\/status'/,
    'the status of the brain is handed to the Go plane'
  );
});
