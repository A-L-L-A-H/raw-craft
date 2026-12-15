import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SIDECAR = path.join(ROOT, 'apps', 'server', 'compute-rust', 'src', 'main.rs');
const COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.yml');
const ENV_SCHEMA = path.join(ROOT, 'contracts', 'env-schema.json');
const BRIDGE = path.join(ROOT, 'packages', 'compute-bridge', 'src', 'index.ts');

/**
 * The sidecar is a service of the workspace, so it has to know who talks
 * to it.
 *
 * Every route of it was open to anybody who could reach it — so anybody
 * could have it sign a payload of their own, and anybody could have it
 * read the access of a world.
 */
test('The sidecar asks for the token of the service', () => {
  const source = fs.readFileSync(SIDECAR, 'utf8');

  assert.match(
    source,
    /fn require_service_token\(/,
    'the sidecar asks for the token'
  );
  assert.match(
    source,
    /CRAFT_RUST_ENGINE_TOKEN/,
    'the token is the one the contract declares'
  );
  assert.match(
    source,
    /StatusCode::UNAUTHORIZED/,
    'a caller without the token is refused'
  );
  assert.match(
    source,
    /constant_time_eq/,
    'the token is compared without telling by the time'
  );
});

test('Every route but the health asks for the token', () => {
  const source = fs.readFileSync(SIDECAR, 'utf8');

  // The health is open — it says whether the sidecar is there.
  assert.match(
    source,
    /\.route\("\/compute\/health", get\(health\)\)/,
    'the health is a route of its own'
  );

  // Every route that signs, reads or decides is guarded. The guard is
  // written on the route, so the route and its guard are on one line.
  const guarded = source.match(/\.route\("\/compute\/[^"]+",[^\n]*layer\(guarded/g) ?? [];
  const all = source.match(/\.route\("\/compute\/[^"]+"/g) ?? [];

  assert.equal(
    guarded.length,
    all.length - 1,
    `every route but the health asks for the token: ${all.length} routes, ${guarded.length} guarded`
  );
});

test('The two sides of the sidecar share the token', () => {
  const compose = fs.readFileSync(COMPOSE, 'utf8');
  const bridge = fs.readFileSync(BRIDGE, 'utf8');

  // The sidecar is given the token.
  //
  // The token is required — a sidecar with an empty token is a sidecar
  // that asks nobody who it is.
  assert.match(
    compose,
    /CRAFT_RUST_ENGINE_TOKEN: \$\{CRAFT_RUST_ENGINE_TOKEN:\?/,
    'the sidecar is given the token of the service, and it has to be there'
  );
  assert.ok(
    (compose.match(/CRAFT_RUST_ENGINE_TOKEN/g) ?? []).length >= 2,
    'the sidecar and the plane that talks to it are given the same token'
  );

  // And the plane sends it.
  assert.match(
    bridge,
    /headers\.Authorization = `Bearer \$\{this\.serviceToken\}`/,
    'the plane proves who it is'
  );
});

test('The token of the service is declared in the contract of the environment', () => {
  const schema = JSON.parse(fs.readFileSync(ENV_SCHEMA, 'utf8')) as {
    variables: Array<{ key: string; requiredInProd?: boolean; purpose?: string }>;
  };

  const variable = schema.variables.find(
    (entry) => entry.key === 'CRAFT_RUST_ENGINE_TOKEN'
  );
  assert.ok(variable, 'the token is declared');
  assert.equal(
    variable?.requiredInProd,
    true,
    'the token is required in a deployment'
  );
});
