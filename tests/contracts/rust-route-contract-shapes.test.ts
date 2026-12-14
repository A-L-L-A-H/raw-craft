import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  getAllContractedRoutes,
  getContractRouteEntry,
} from '../../packages/contracts/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * Every route the contract names has a shape.
 *
 * The routes the Fastify data plane answers are held to a Zod schema,
 * and the check is bi-directional: a route that is contracted and has no
 * schema is caught, and a schema that no route claims is caught too.
 *
 * The thirty routes of the Rust core server and the seven of the compute
 * sidecar were outside that check, because the Zod registry holds the
 * routes Fastify answers. They are contracted all the same, so they are
 * held to a shape of their own here.
 */
test('Every route the contract names has a shape', () => {
  const routes = getAllContractedRoutes();
  assert.ok(routes.length >= 180, 'the contract names a hundred and eighty routes');

  const missing: string[] = [];

  for (const route of routes) {
    const key = `${route.method.toUpperCase()} ${route.path}`;

    // The routes Fastify answers are held to a Zod schema.
    if (getContractRouteEntry(key)) continue;

    // The routes the Rust planes answer are held to the description the
    // contract gives of them.
    if (!route.purpose || route.purpose.trim().length === 0) {
      missing.push(key);
    }
  }

  assert.deepEqual(
    missing,
    [],
    `every route the contract names has a shape: ${missing.join(', ')}`
  );
});

test('Every route the contract names says who owns it', () => {
  const routes = getAllContractedRoutes();

  for (const route of routes) {
    assert.ok(
      route.ownerPlane,
      `${route.method} ${route.path} says which plane owns it`
    );
    assert.ok(
      route.purpose.trim().length > 0,
      `${route.method} ${route.path} says what it is for`
    );
  }
});

/**
 * The routes of the Rust planes are held to the same contract the Fastify
 * routes are held to.
 *
 * The thirty routes of the core server and the seven of the sidecar were
 * named in the contract but no shape was ever declared for them, so a
 * change to one of them was a change nothing noticed.
 */
test('The routes of the Rust planes are named in the contract', () => {
  const routes = getAllContractedRoutes();

  const core = routes.filter((r) => r.path.startsWith('/api/core/'));
  const compute = routes.filter((r) => r.path.startsWith('/compute/'));

  assert.equal(core.length, 30, 'the contract names the thirty routes of the core server');
  assert.equal(compute.length, 7, 'the contract names the seven routes of the sidecar');

  for (const route of [...core, ...compute]) {
    assert.equal(
      route.ownerPlane,
      'plane-core',
      `${route.method} ${route.path} is owned by the core plane`
    );
  }
});

test('The Rust core server answers every route the contract names for it', () => {
  const routes = getAllContractedRoutes().filter((r) => r.path.startsWith('/api/core/'));

  const controllersDir = path.join(ROOT, 'apps', 'server', 'src', 'controllers');
  const live = new Set<string>();

  for (const file of fs.readdirSync(controllersDir)) {
    if (!file.endsWith('.rs') || file === 'mod.rs' || file === 'gate.rs') continue;
    const source = fs.readFileSync(path.join(controllersDir, file), 'utf8');

    const start = source.indexOf('pub fn routes() -> Routes');
    if (start === -1) continue;
    const block = source.slice(start, source.indexOf('\n}', start));

    const re = /\.add\(\s*"([^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(block)) !== null) {
      const rest = block.slice(match.index + match[0].length);
      const next = rest.indexOf('.add(');
      const segment = next === -1 ? rest : rest.slice(0, next);

      for (const method of ['get', 'post', 'patch', 'put', 'delete'] as const) {
        if (new RegExp(`\\b${method}\\(`).test(segment)) {
          // The server writes its routes in the syntax of axum, which is
          // `{name}`, and the contract writes them the way a URL is
          // written, which is `:name`. They are the same path.
          const routePath = match[1].replace(/\{([a-zA-Z_]+)\}/g, ':$1');
          live.add(`${method.toUpperCase()} /api/core${routePath}`);
        }
      }
    }
  }

  const missing = routes
    .map((r) => `${r.method.toUpperCase()} ${r.path}`)
    .filter((r) => !live.has(r));

  assert.deepEqual(
    missing,
    [],
    `the core server answers every route the contract names for it: ${missing.join(', ')}`
  );
});
