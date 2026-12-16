import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER_APP = path.join(ROOT, 'apps', 'server', 'src', 'app.rs');
const PROXY_PATH = path.join(ROOT, 'apps', 'api', 'src', 'routes', 'coreServerProxy.ts');
const API_INDEX = path.join(ROOT, 'apps', 'api', 'src', 'index.ts');
const COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.yml');
const ENV_SCHEMA = path.join(ROOT, 'contracts', 'env-schema.json');

/**
 * The Rust core server has to be reachable.
 *
 * The server was written and then nothing ever called it: there was no
 * address, no proxy, and no service that started it. It is reachable now,
 * under a prefix of its own so the data plane can tell its routes from its
 * own.
 */
test('The core server lives under a prefix of its own', () => {
  const source = fs.readFileSync(SERVER_APP, 'utf8');

  assert.match(
    source,
    /\.prefix\("\/api\/core"\)/,
    'the routes of the core server live under a prefix of their own'
  );
  assert.equal(
    /\.prefix\("\/api"\)/.test(source),
    false,
    'the core server must not share the prefix of the data plane'
  );
});

test('The data plane hands the routes of the core server to it', () => {
  const proxy = fs.readFileSync(PROXY_PATH, 'utf8');
  const index = fs.readFileSync(API_INDEX, 'utf8');

  assert.match(
    proxy,
    /CORE_SERVER_PREFIX = '\/api\/core'/,
    'the proxy knows the prefix of the core server'
  );
  assert.match(
    proxy,
    /export function registerCoreServerProxy/,
    'the proxy is registered'
  );
  assert.match(
    index,
    /registerCoreServerProxy\(app\)/,
    'the data plane hands the routes over'
  );

  // The guard follows the same rule the Go control plane follows.
  assert.match(
    proxy,
    /validateSafeCoreServerUrl/,
    'the address of the core server is checked before it is called'
  );
  // The rules of the address are in one place, so the core server is
  // held to the same ones as every other upstream.
  assert.match(
    proxy,
    /isPrivateOrMetadataHost\(/,
    'the rules of the address are the ones that are in one place'
  );
});

test('The address of the core server is declared', () => {
  const envSchema = JSON.parse(fs.readFileSync(ENV_SCHEMA, 'utf8')) as {
    variables: Array<{ key: string; purpose: string; inEnvExample: boolean }>;
  };
  const declared = envSchema.variables.find((v) => v.key === 'CRAFT_CORE_SERVER_URL');

  assert.ok(declared, 'the address of the core server is declared');
  assert.ok(declared!.inEnvExample, 'the address is written in the example');

  const example = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.match(
    example,
    /CRAFT_CORE_SERVER_URL=/,
    'the example carries the address of the core server'
  );
});

test('The core server is started beside the data plane', () => {
  const compose = fs.readFileSync(COMPOSE, 'utf8');

  assert.match(
    compose,
    /core-server-rust:/,
    'the core server is a service of its own'
  );
  assert.match(
    compose,
    /cargo run --release -p craft-server/,
    'the service starts the core server'
  );
  assert.match(
    compose,
    /CRAFT_CORE_SERVER_URL: http:\/\/core-server-rust:5150/,
    'the data plane is told where the core server is'
  );
});
