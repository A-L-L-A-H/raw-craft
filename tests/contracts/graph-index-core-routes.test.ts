import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildMonorepoKnowledgeGraph } from '../../tooling/graph-index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const API_ROUTES = path.join(ROOT, 'contracts', 'api-routes.json');

/**
 * The graph holds the routes of the core server.
 *
 * The contract of the routes names thirty routes of the Rust core server,
 * and the indexer read only seven of the groups of the contract — the
 * group of the core server was not one of them. So the core plane was in
 * the graph as a service with nothing under it, while it really answers
 * thirty routes.
 *
 * The Observatory draws the planes and the routes under them, so the core
 * plane looked empty — and the count of the routes of the workspace was
 * short by thirty.
 */
test('The graph holds every route of the core server', () => {
  const contract = JSON.parse(fs.readFileSync(API_ROUTES, 'utf8')) as {
    rustCoreServerRoutes: Array<{ method: string; path: string; ownerPlane?: string }>;
  };

  const coreRoutes = contract.rustCoreServerRoutes ?? [];
  assert.ok(coreRoutes.length > 0, 'the contract names the routes of the core server');

  const snapshot = buildMonorepoKnowledgeGraph(ROOT);

  const routeIds = new Set(
    snapshot.nodes.filter((n) => n.kind === 'route').map((n) => n.id)
  );

  const missing = coreRoutes
    .map((r) => `route:${r.method} ${r.path}`)
    .filter((id) => !routeIds.has(id));

  assert.deepEqual(
    missing,
    [],
    `the graph holds every route of the core server — it is missing ${missing.length}`
  );
});

/**
 * The routes of the core server belong to the core plane.
 *
 * The graph groups the routes by the plane that owns them, so the
 * Observatory can show the core plane on its own. A route of the core
 * server that is grouped with the data plane is a route that is shown in
 * the wrong place.
 */
test('The routes of the core server are grouped with the core plane', () => {
  const contract = JSON.parse(fs.readFileSync(API_ROUTES, 'utf8')) as {
    rustCoreServerRoutes: Array<{ method: string; path: string; ownerPlane?: string }>;
  };

  const snapshot = buildMonorepoKnowledgeGraph(ROOT);
  const nodesById = new Map(snapshot.nodes.map((n) => [n.id, n]));

  for (const route of contract.rustCoreServerRoutes ?? []) {
    const node = nodesById.get(`route:${route.method} ${route.path}`);
    assert.ok(node, `the graph holds the route ${route.method} ${route.path}`);
    assert.equal(
      node.group,
      route.ownerPlane ?? 'plane-data',
      `the route ${route.method} ${route.path} is grouped with the plane that owns it`
    );
  }
});

/**
 * The core server serves the routes of the core plane.
 *
 * The edge is what the Observatory draws: the service of the core plane,
 * and the routes under it. Without the edge the routes are there, but
 * nothing says that the core server is the one that answers them.
 */
test('The core server serves the routes of the core plane', () => {
  const contract = JSON.parse(fs.readFileSync(API_ROUTES, 'utf8')) as {
    rustCoreServerRoutes: Array<{ method: string; path: string; ownerPlane?: string }>;
  };

  const snapshot = buildMonorepoKnowledgeGraph(ROOT);

  const served = new Set(
    snapshot.edges
      .filter((e) => e.kind === 'serves_route' && e.from === 'service:@craft/server')
      .map((e) => e.to)
  );

  const missing = (contract.rustCoreServerRoutes ?? [])
    .map((r) => `route:${r.method} ${r.path}`)
    .filter((id) => !served.has(id));

  assert.deepEqual(
    missing,
    [],
    `the core server serves every route of the core plane — it is missing ${missing.length}`
  );
});

/**
 * The graph holds every route of the contract.
 *
 * The groups of the contract are read one by one, so a group that is
 * left out is a group of routes that never reaches the graph. The
 * contract is the list of everything the workspace answers, so the graph
 * holds all of it.
 */
test('The graph holds every route the contract names', () => {
  const contract = JSON.parse(fs.readFileSync(API_ROUTES, 'utf8')) as Record<
    string,
    unknown
  >;

  const contracted: string[] = [];
  for (const [group, entries] of Object.entries(contract)) {
    if (!Array.isArray(entries)) continue;
    for (const entry of entries as Array<{ method: string; path: string }>) {
      if (typeof entry?.method !== 'string' || typeof entry?.path !== 'string') continue;
      contracted.push(`${entry.method} ${entry.path}`);
    }
  }

  assert.ok(contracted.length > 0, 'the contract names routes');

  const snapshot = buildMonorepoKnowledgeGraph(ROOT);
  const routeIds = new Set(
    snapshot.nodes.filter((n) => n.kind === 'route').map((n) => n.id.replace(/^route:/, ''))
  );

  const missing = contracted.filter((r) => !routeIds.has(r));
  assert.deepEqual(
    missing,
    [],
    `the graph holds every route of the contract — it is missing ${missing.length}`
  );
});
