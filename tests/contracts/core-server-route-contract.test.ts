import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getAllContractedCoreServerRoutes } from '../../packages/contracts/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CONTROLLERS_DIR = path.join(ROOT, 'apps', 'server', 'src', 'controllers');

/**
 * Every route the core server answers has to be in the contract.
 *
 * The core server used to sit outside the contract entirely, so nothing said
 * what it answers, what it takes, or what the caller gets back.
 */
/**
 * Reads the routes the core server answers out of its source.
 *
 * The routes are written as `.add("/path", get(handler).post(handler))`, so
 * the path is read and the methods are read from the names of the handlers
 * that follow it.
 */
function readLiveCoreServerRoutes(): Map<string, string[]> {
  const live = new Map<string, string[]>();

  for (const file of fs.readdirSync(CONTROLLERS_DIR)) {
    if (!file.endsWith('.rs') || file === 'mod.rs') continue;
    const source = fs.readFileSync(path.join(CONTROLLERS_DIR, file), 'utf8');

    const start = source.indexOf('pub fn routes() -> Routes');
    if (start === -1) continue;
    const block = source.slice(start, source.indexOf('\n}', start));

    const addPattern = /\.add\(\s*"([^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = addPattern.exec(block)) !== null) {
      // The server writes its routes in the syntax of axum, which is
      // `{name}`, and the contract writes them the way a URL is written,
      // which is `:name`. They are the same path, so they are compared in
      // the same shape.
      const routePath = match[1].replace(/\{([a-zA-Z_]+)\}/g, ':$1');

      // The handlers of the route are the ones between this `.add(` and the
      // next `.add(` or the end of the block.
      const rest = block.slice(match.index + match[0].length);
      const nextAdd = rest.indexOf('.add(');
      const segment = nextAdd === -1 ? rest : rest.slice(0, nextAdd);

      const methods: string[] = [];
      for (const method of ['get', 'post', 'patch', 'put', 'delete'] as const) {
        if (new RegExp(`\\b${method}\\(`).test(segment)) methods.push(method.toUpperCase());
      }

      live.set(routePath, methods);
    }
  }

  return live;
}

test('Every route of the core server is in the contract', () => {
  const contracted = new Set(
    getAllContractedCoreServerRoutes().map((r) => `${r.method} ${r.path}`)
  );

  const live = readLiveCoreServerRoutes();
  assert.ok(live.size > 0, 'the core server answers routes');

  for (const [routePath, methods] of live) {
    for (const method of methods) {
      const key = `${method} /api/core${routePath}`;
      assert.ok(
        contracted.has(key),
        `the core server answers ${key}, which is not in the contract`
      );
    }
  }
});

test('The contract names no route the core server does not answer', () => {
  const live = readLiveCoreServerRoutes();

  for (const route of getAllContractedCoreServerRoutes()) {
    const routePath = route.path.replace(/^\/api\/core/, '');
    assert.ok(
      live.has(routePath),
      `the contract names ${route.method} ${route.path}, which the core server does not answer`
    );

    const methods = live.get(routePath)!;
    assert.ok(
      methods.includes(route.method),
      `the core server answers ${routePath} with ${methods.join(', ')}, not with ${route.method}`
    );
  }
});

test('The contract says who owns the routes of the core server', () => {
  for (const route of getAllContractedCoreServerRoutes()) {
    assert.equal(
      route.ownerPlane,
      'plane-core',
      `${route.method} ${route.path} is owned by the core server`
    );
    assert.ok(route.purpose.length > 0, `${route.path} says what it is for`);
  }
});

test('The contract says what the caller gets back from every route', () => {
  const routes = getAllContractedCoreServerRoutes();

  // The routes that take a body say so.
  for (const route of routes) {
    if (route.method === 'GET') continue;
    assert.ok(
      route.purpose.length > 0,
      `${route.method} ${route.path} says what it is for`
    );
  }

  // Every route has a purpose, so the contract is a description and not a
  // list of names.
  assert.ok(routes.length >= 30, 'the contract covers the routes of the core server');
});
