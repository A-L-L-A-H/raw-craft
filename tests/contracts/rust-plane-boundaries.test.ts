import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER_MANIFEST = path.join(ROOT, 'apps', 'server', 'craft.manifest.json');
const CORE_APP = path.join(ROOT, 'apps', 'server', 'src', 'app.rs');
const SIDECAR_MAIN = path.join(ROOT, 'apps', 'server', 'compute-rust', 'src', 'main.rs');
const ADR = path.join(ROOT, 'brain', 'decisions', 'ADR-003-two-rust-processes.md');
const COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.yml');
const ENV_SCHEMA = path.join(ROOT, 'contracts', 'env-schema.json');

/**
 * The two Rust processes have distinct domains, and neither is a shadow of
 * the other.
 *
 * The audit of 2026-12-13 asked whether `apps/server` was real or a
 * leftover, because a reader could not tell from the names and the
 * manifests whether the compute sidecar and the core server were two
 * halves of one design or one of them a duplicate.
 *
 * The decision is written down in ADR-003. The gate holds it in place.
 */
test('The two Rust processes are named and described', () => {
  const manifest = JSON.parse(fs.readFileSync(SERVER_MANIFEST, 'utf8')) as {
    processes: Array<{
      id: string;
      crate: string;
      prefix: string;
      port: number;
      addressVariable: string;
      ownsState: boolean;
      ownsDatabase: boolean;
      routes: string[];
      decision: string;
    }>;
  };

  const processes = manifest.processes;
  assert.equal(processes.length, 2, 'the server holds two processes');

  const core = processes.find((p) => p.id === 'core-server');
  const sidecar = processes.find((p) => p.id === 'compute-sidecar');

  assert.ok(core, 'the core server is described');
  assert.ok(sidecar, 'the compute sidecar is described');

  // The prefixes are different, so the data plane can tell them apart.
  assert.notEqual(core.prefix, sidecar.prefix, 'the two prefixes are different');
  assert.equal(core.prefix, '/api/core');
  assert.equal(sidecar.prefix, '/compute');

  // The addresses are different, so a caller reaches the right one.
  assert.notEqual(
    core.addressVariable,
    sidecar.addressVariable,
    'the two address variables are different'
  );
  assert.equal(core.addressVariable, 'CRAFT_CORE_SERVER_URL');
  assert.equal(sidecar.addressVariable, 'CRAFT_RUST_ENGINE_URL');

  // Only one of them holds state.
  assert.equal(core.ownsDatabase, true, 'the core server holds the database');
  assert.equal(sidecar.ownsDatabase, false, 'the sidecar holds no database');
  assert.equal(sidecar.ownsState, false, 'the sidecar holds no state');
});

test('The sidecar serves only the compute routes', () => {
  const sidecar = fs.readFileSync(SIDECAR_MAIN, 'utf8');

  // Every route of the sidecar is a compute route.
  const routes = [...sidecar.matchAll(/\.route\("([^"]+)"/g)].map((m) => m[1]);
  assert.ok(routes.length > 0, 'the sidecar serves routes');

  for (const route of routes) {
    assert.ok(
      route.startsWith('/compute/'),
      `the sidecar serves ${route}, which is not a compute route`
    );
  }

  // It serves none of the routes of the core server.
  assert.equal(
    sidecar.includes('/api/core'),
    false,
    'the sidecar serves none of the routes of the core server'
  );

  // And it holds no database.
  const cargoToml = fs.readFileSync(
    path.join(ROOT, 'apps', 'server', 'compute-rust', 'Cargo.toml'),
    'utf8'
  );
  for (const database of ['sea-orm', 'sqlx', 'loco-rs']) {
    assert.equal(
      cargoToml.includes(database),
      false,
      `the sidecar does not depend on ${database}`
    );
  }
});

test('The core server serves only the core routes', () => {
  const core = fs.readFileSync(CORE_APP, 'utf8');

  assert.match(
    core,
    /\.prefix\("\/api\/core"\)/,
    'the core server serves the core routes under its own prefix'
  );
  assert.equal(
    core.includes('/compute'),
    false,
    'the core server serves none of the compute routes'
  );

  // It is the one that holds the database.
  const cargoToml = fs.readFileSync(path.join(ROOT, 'apps', 'server', 'Cargo.toml'), 'utf8');
  assert.match(cargoToml, /sea-orm/, 'the core server holds the database');
});

test('Every route of the manifest is answered by the process that owns it', () => {
  const manifest = JSON.parse(fs.readFileSync(SERVER_MANIFEST, 'utf8')) as {
    processes: Array<{ id: string; routes: string[] }>;
  };

  const sidecar = fs.readFileSync(SIDECAR_MAIN, 'utf8');
  const controllersDir = path.join(ROOT, 'apps', 'server', 'src', 'controllers');

  const coreRoutes = new Set<string>();
  for (const file of fs.readdirSync(controllersDir)) {
    if (!file.endsWith('.rs') || file === 'mod.rs') continue;
    const source = fs.readFileSync(path.join(controllersDir, file), 'utf8');
    const start = source.indexOf('pub fn routes() -> Routes');
    if (start === -1) continue;
    const end = source.indexOf('\n}', start);
    const block = source.slice(start, end === -1 ? undefined : end);

    const addPattern = /\.add\(\s*"([^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = addPattern.exec(block)) !== null) {
      const rest = block.slice(match.index + match[0].length);
      const nextAdd = rest.indexOf('.add(');
      const segment = nextAdd === -1 ? rest : rest.slice(0, nextAdd);

      for (const method of ['get', 'post', 'patch', 'put', 'delete'] as const) {
        if (new RegExp(`\\b${method}\\(`).test(segment)) {
          // The server writes its routes in the syntax of axum, which is
          // `{name}`, and the contract writes them the way a URL is
          // written, which is `:name`. They are the same path.
          const routePath = match[1].replace(/\{([a-zA-Z_]+)\}/g, ':$1');
          coreRoutes.add(`${method.toUpperCase()} /api/core${routePath}`);
        }
      }
    }
  }

  const sidecarRoutes = new Set<string>();
  // The route may carry a layer on it, and the formatter may write it on
  // several lines — so every call of `.route(` is read, up to its closing
  // parenthesis.
  const routeCalls = sidecar.matchAll(/\.route\(/g);
  for (const call of routeCalls) {
    let depth = 0;
    let end = call.index;
    for (; end < sidecar.length; end += 1) {
      if (sidecar[end] === '(') depth += 1;
      else if (sidecar[end] === ')') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    const body = sidecar.slice(call.index, end + 1);
    const path = /"(\/compute\/[^"]+)"/.exec(body)?.[1];
    if (!path) continue;
    const method = /\bget\(/.test(body) ? 'get' : /\bpost\(/.test(body) ? 'post' : null;
    if (!method) continue;
    sidecarRoutes.add(`${method.toUpperCase()} ${path}`);
  }

  for (const process of manifest.processes) {
    const owned =
      process.id === 'core-server' ? coreRoutes : sidecarRoutes;

    for (const route of process.routes) {
      assert.ok(
        owned.has(route),
        `the manifest says ${process.id} serves ${route}, which it does not`
      );
    }
  }
});

test('The decision is written down', () => {
  const adr = fs.readFileSync(ADR, 'utf8');

  assert.match(adr, /id: ADR-003/, 'the decision has an identifier');
  assert.match(adr, /status: accepted/, 'the decision is accepted');
  assert.match(
    adr,
    /CRAFT_RUST_ENGINE_URL/,
    'the decision names the address of the sidecar'
  );
  assert.match(
    adr,
    /CRAFT_CORE_SERVER_URL/,
    'the decision names the address of the core server'
  );
  assert.match(
    adr,
    /stateless|stays stateless|pure/i,
    'the decision says the sidecar holds no state'
  );
});

test('The two addresses are declared and the compose file gives each one', () => {
  const envSchema = JSON.parse(fs.readFileSync(ENV_SCHEMA, 'utf8')) as {
    variables: Array<{ key: string; purpose: string }>;
  };

  for (const key of ['CRAFT_RUST_ENGINE_URL', 'CRAFT_CORE_SERVER_URL']) {
    const declared = envSchema.variables.find((v) => v.key === key);
    assert.ok(declared, `${key} is declared`);
  }

  const compose = fs.readFileSync(COMPOSE, 'utf8');
  assert.match(
    compose,
    /CRAFT_RUST_ENGINE_URL: http:\/\/server-rust:4000/,
    'the compose file gives the sidecar its own address'
  );
  assert.match(
    compose,
    /CRAFT_CORE_SERVER_URL: http:\/\/core-server-rust:5150/,
    'the compose file gives the core server its own address'
  );
});
