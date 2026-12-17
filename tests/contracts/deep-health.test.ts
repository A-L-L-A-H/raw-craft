import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';

/**
 * The workspace says which plane is broken.
 *
 * `/api/health` said "ok" as long as the database of the data plane was
 * there — so an operator who asked the server how it was got an answer
 * that said the workspace was fine while a third of it was down.
 *
 * And a monitor that watched that answer saw a healthy workspace for as
 * long as the process was alive.
 */
test('The workspace says which plane is broken', async () => {
  // A core server that is there — it answers its health.
  const coreServer = http.createServer((req, res) => {
    if (req.url === '/api/core/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((resolve) => coreServer.listen(0, '127.0.0.1', resolve));
  const coreServerPort = (coreServer.address() as { port: number }).port;

  const previousUrl = process.env.CRAFT_CORE_SERVER_URL;
  process.env.CRAFT_CORE_SERVER_URL = `http://127.0.0.1:${coreServerPort}`;

  // The app is imported after the address is set — because the modules
  // that hold an address take it when they are made, and the answer of
  // the health has to be about the address the workspace is running with.
  const { createCraftFastifyApp } = await import('../../apps/api/src/index.ts');
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    // With every plane there, the workspace is well.
    const healthy = await app.inject({ method: 'GET', url: '/api/health/deep' });
    assert.equal(healthy.statusCode, 200, 'the deep health answers');
    const healthyBody = healthy.json();
    assert.equal(healthyBody.status, 'ok', 'the workspace is well');
    assert.equal(healthyBody.planes.coreServer.state, 'ok', 'the core server is there');
    assert.equal(healthyBody.planes.coreServer.configured, true, 'and it is configured');
    assert.equal(
      healthyBody.planes.coreServer.url,
      `http://127.0.0.1:${coreServerPort}`,
      'and where it is, is said'
    );

    // Now the core server goes away.
    //
    // The sockets are destroyed as well as the server, because a socket
    // that is kept alive would hold the close open — and the gate would
    // wait for a connection that is never closed.
    coreServer.closeAllConnections?.();
    await new Promise<void>((resolve) => coreServer.close(() => resolve()));

    const broken = await app.inject({ method: 'GET', url: '/api/health/deep' });
    assert.equal(broken.statusCode, 503, 'the deep health says the workspace is not well');
    const brokenBody = broken.json();
    assert.equal(brokenBody.status, 'degraded', 'the workspace is degraded');
    assert.equal(brokenBody.planes.coreServer.state, 'down', 'and it says which plane is down');
    assert.equal(brokenBody.planes.coreServer.configured, true, 'and it is still configured');
    assert.equal(brokenBody.planes.database.state, 'ok', 'and the database is still fine');

    // And the shallow health is still light — it does not wait for a
    // plane that is not answering, and it does not claim the workspace
    // is broken either.
    const shallow = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(shallow.statusCode, 200, 'the shallow health is still light');
    assert.equal(shallow.json().status, 'ok', 'and it answers about the database it knows');
  } finally {
    await app.close();
    if (previousUrl === undefined) {
      delete process.env.CRAFT_CORE_SERVER_URL;
    } else {
      process.env.CRAFT_CORE_SERVER_URL = previousUrl;
    }
  }
});

/**
 * A plane that is not there is not a fault.
 *
 * A workspace that runs on its own has no edge worker and no compute
 * sidecar — and that is not a degraded workspace, it is a workspace that
 * runs on its own.
 *
 * So a plane that is not configured is reported as not configured, and it
 * does not make the workspace degraded. Otherwise every solo workspace
 * would report itself broken — and an operator would learn to ignore the
 * answer, which is worse than having no answer at all.
 */
test('A plane that is not there is not a fault', async () => {
  const previous = {
    core: process.env.CRAFT_CORE_SERVER_URL,
    go: process.env.CRAFT_CONTROL_PLANE_GO_URL,
    edge: process.env.CRAFT_EDGE_URL,
    compute: process.env.CRAFT_RUST_ENGINE_URL,
  };
  delete process.env.CRAFT_CORE_SERVER_URL;
  delete process.env.CRAFT_CONTROL_PLANE_GO_URL;
  delete process.env.CRAFT_EDGE_URL;
  delete process.env.CRAFT_RUST_ENGINE_URL;

  const { createCraftFastifyApp } = await import('../../apps/api/src/index.ts');
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();

    const res = await app.inject({ method: 'GET', url: '/api/health/deep' });
    assert.equal(res.statusCode, 200, 'the deep health answers');
    const body = res.json();

    assert.equal(body.status, 'ok', 'the workspace is well — it is running on its own');
    assert.equal(body.planes.coreServer.state, 'not-configured', 'the core server is not asked for');
    assert.equal(body.planes.coreServer.configured, false, 'and it is said to be not configured');
    assert.equal(body.planes.controlPlane.state, 'not-configured', 'and the control plane is not');
    assert.equal(body.planes.edge.state, 'not-configured', 'and the edge is not asked for');
    assert.equal(body.planes.computeSidecar.state, 'not-configured', 'and the sidecar is not');
    assert.equal(body.planes.database.state, 'ok', 'and the database is fine');
  } finally {
    await app.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) continue;
      if (key === 'core') process.env.CRAFT_CORE_SERVER_URL = value;
      if (key === 'go') process.env.CRAFT_CONTROL_PLANE_GO_URL = value;
      if (key === 'edge') process.env.CRAFT_EDGE_URL = value;
      if (key === 'compute') process.env.CRAFT_RUST_ENGINE_URL = value;
    }
  }
});

/**
 * Every plane is asked, and every plane is reported.
 *
 * A health that leaves a plane out is a health that hides the fault of
 * that plane — so the gate checks that each of the five is there.
 */
test('Every plane is asked, and every plane is reported', async () => {
  const { createCraftFastifyApp } = await import('../../apps/api/src/index.ts');
  const { app } = await createCraftFastifyApp({ dbPath: ':memory:', serveWeb: false });

  try {
    await app.ready();
    const res = await app.inject({ method: 'GET', url: '/api/health/deep' });
    const body = res.json();

    for (const plane of ['database', 'computeSidecar', 'controlPlane', 'coreServer', 'edge']) {
      assert.ok(body.planes[plane], `the plane ${plane} is reported`);
      assert.ok(
        typeof body.planes[plane].state === 'string',
        `the plane ${plane} says what its state is`
      );
      assert.ok(
        typeof body.planes[plane].configured === 'boolean',
        `the plane ${plane} says whether it is configured`
      );
    }
  } finally {
    await app.close();
  }
});
