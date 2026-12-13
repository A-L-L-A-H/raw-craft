import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_ROUTER = path.join(ROOT, 'apps', 'control-plane', 'internal', 'httpapi', 'router.go');
const EDGE_WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');
const DATA_BRIDGE = path.join(
  ROOT,
  'apps',
  'api',
  'src',
  'bridge',
  'routes',
  'oidcWebhooksEdgeRoutes.ts'
);

/**
 * The endpoints the contract names have to be answered.
 *
 * The contract declared the introspection of a token and the endpoint of
 * the logs, and neither was implemented in any of the planes, so a caller
 * that read the contract had no way of reaching them.
 */
test('Every endpoint the contract names is answered by the planes', () => {
  const contract = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'control-plane.json'), 'utf8')
  ) as {
    oidc: { endpoints: Record<string, string> };
    otelDxTracker: { endpoints: Record<string, string> };
    webhooks: { endpoints: Record<string, string> };
  };

  const go = fs.readFileSync(GO_ROUTER, 'utf8');
  const edge = fs.readFileSync(EDGE_WORKER, 'utf8');
  const data = fs.readFileSync(DATA_BRIDGE, 'utf8');

  // The endpoints the contract names, with the plane that has to answer
  // them.
  const declared: Array<[string, string, RegExp[], RegExp[], RegExp[]]> = [
    [
      'introspection of a token',
      contract.oidc.endpoints.introspect,
      [/HandleFunc\("POST \/api\/control-plane\/oauth\/introspect"/],
      [/url\.pathname === '\/oauth\/introspect'/],
      [/fastify\.post\('\/api\/control-plane\/oauth\/introspect'/],
    ],
    [
      'the logs',
      contract.otelDxTracker.endpoints.logs,
      [/HandleFunc\("POST \/api\/control-plane\/v1\/logs"/],
      [/url\.pathname === '\/v1\/logs'/],
      [/fastify\.post\('\/api\/control-plane\/v1\/logs'/],
    ],
  ];

  for (const [name, path, goPatterns, edgePatterns, dataPatterns] of declared) {
    assert.ok(path, `the contract names the ${name}`);

    assert.ok(
      goPatterns.some((p) => p.test(go)),
      `the Go plane does not answer ${path} (${name})`
    );
    assert.ok(
      edgePatterns.some((p) => p.test(edge)),
      `the edge worker does not answer ${path} (${name})`
    );
    assert.ok(
      dataPatterns.some((p) => p.test(data)),
      `the data plane does not answer ${path} (${name})`
    );
  }
});

/**
 * The contract of the routes has to name the same endpoints the contract
 * of the control plane names.
 *
 * The endpoint of the logs was in the contract of the control plane and
 * nowhere else, so nothing said that a caller may reach it.
 */
test('The endpoints of the control plane are in the contract of the routes', () => {
  const apiRoutes = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'api-routes.json'), 'utf8')
  ) as Record<string, Array<{ method: string; path: string }>>;

  const contracted = new Set<string>();
  for (const group of Object.values(apiRoutes)) {
    if (!Array.isArray(group)) continue;
    for (const route of group) {
      contracted.add(`${route.method.toUpperCase()} ${route.path}`);
    }
  }

  // The endpoints the contract of the control plane names, with the method
  // they are reached by.
  const named: Array<[string, string]> = [
    ['POST', '/api/control-plane/oauth/introspect'],
    ['POST', '/api/control-plane/v1/logs'],
    ['GET', '/api/control-plane/v1/logs'],
  ];

  for (const [method, path] of named) {
    assert.ok(
      contracted.has(`${method} ${path}`),
      `the contract of the routes does not name ${method} ${path}`
    );
  }
});

/**
 * The client has to be able to reach the endpoints.
 *
 * The introspection was named by the document of the discovery, and the
 * client had no way of reaching it.
 */
test('The client can reach the endpoints the contract names', () => {
  const sdk = fs.readFileSync(path.join(ROOT, 'packages', 'sdk', 'src', 'client.ts'), 'utf8');

  assert.match(
    sdk,
    /oidcIntrospectToken:/,
    'the client can ask whether a token is still good'
  );
  assert.match(sdk, /'\/oauth\/introspect'/, 'the client reaches the introspection');
  assert.match(sdk, /ingestLogs:/, 'the client can send the logs');
  assert.match(sdk, /'\/v1\/logs'/, 'the client reaches the logs');
});

/**
 * The logs have to be kept somewhere.
 *
 * The endpoint was declared, and the signal was dropped, so there was
 * nowhere for a log to be.
 */
test('The logs are kept, and the tables that hold them exist', () => {
  const d1Migration = fs.readFileSync(
    path.join(ROOT, 'apps', 'edge-cloudflare', 'migrations', '0001_control_plane.sql'),
    'utf8'
  );
  assert.match(
    d1Migration,
    /CREATE TABLE IF NOT EXISTS otel_logs/,
    'the database of the edge worker holds the logs'
  );

  const localStore = fs.readFileSync(
    path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts'),
    'utf8'
  );
  assert.match(
    localStore,
    /CREATE TABLE IF NOT EXISTS cp_otel_logs/,
    'the local database holds the logs'
  );
});
