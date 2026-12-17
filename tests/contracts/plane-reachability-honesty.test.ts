import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createCraftFastifyApp } from '../../apps/api/src/index.ts';
import { createCraftKernel } from '../../packages/addons/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DATA_PLANE = path.join(ROOT, 'apps', 'api', 'src', 'routes', 'dataPlane.ts');

/**
 * Every plane is asked whether it is there.
 *
 * The core server was not asked — so the topology said that it was
 * there as long as the file of it was on the disk, and a core server
 * that was down looked like a core server that was up.
 */
test('Every plane is asked whether it is there', async () => {
  const { app, db } = await createCraftFastifyApp({
    dbPath: ':memory:',
    serveWeb: false,
    installAuth: true,
    kernel: createCraftKernel(),
  });

  try {
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/planes/topology' });
    assert.equal(res.statusCode, 200);

    const { planes } = res.json() as {
      planes: Record<string, Record<string, unknown>>;
    };

    assert.ok(
      'coreServerReachable' in planes.coreServer,
      'the core server is asked whether it is there'
    );
    assert.equal(
      planes.coreServer.coreServerReachable,
      false,
      'and the answer is honest — no core server was running'
    );
    assert.ok(
      'reachable' in planes.controlPlane,
      'and the control plane is asked as well'
    );
    assert.ok(
      'rustReachable' in planes.coreServer,
      'and so is the compute sidecar'
    );
  } finally {
    await app.close();
    db.close();
  }
});

/**
 * The topology asks the core server with the probe of it.
 *
 * So the answer of the topology and the answer of the probe are one
 * answer — and not two that could drift.
 */
test('The topology asks the core server with the probe of it', () => {
  const source = fs.readFileSync(DATA_PLANE, 'utf8');

  assert.match(
    source,
    /probeCoreServer\(\)/,
    'the core server is probed'
  );
  assert.match(
    source,
    /coreServerReachable: rustCoreServer\.reachable/,
    'and the answer of the probe is the answer of the topology'
  );
});
