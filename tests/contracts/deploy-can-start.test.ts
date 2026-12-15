import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.yml');
const CI = path.join(ROOT, '.github', 'workflows', 'ci.yml');
const DOCTOR = path.join(ROOT, 'tooling', 'craft-doctor.ts');

/**
 * The healthcheck has to run in the image it runs in.
 *
 * It called curl, which is not in the image of the Rust services — so
 * both of them were never healthy, and everything that waited for them
 * never started. The whole stack stayed down, and the gate that claims
 * to check the deploy only checked that a healthcheck block was there.
 */
test('The healthcheck of the deploy runs in its image', () => {
  const source = fs.readFileSync(COMPOSE, 'utf8');

  // The shell of the image of the Rust services is dash, which has no
  // socket of its own — so the healthcheck asks the shell of bash.
  assert.equal(
    /curl\s+-fsS/.test(source),
    false,
    'the healthcheck does not call a program the image does not have'
  );
  assert.equal(
    /wget\s+-q/.test(source),
    false,
    'nor one it does not have either'
  );
  assert.match(
    source,
    /\/bin\/bash/,
    'the healthcheck asks the shell that can open a socket'
  );
});

/**
 * The secrets the contract calls required are required.
 *
 * They were passed as empty when they were not set, so the stack started
 * with an empty shared token — and the sidecar, which asks nobody who it
 * is when the token is empty, was open to whoever could reach it.
 */
test('The secrets of the deploy have to be there', () => {
  const source = fs.readFileSync(COMPOSE, 'utf8');

  for (const secret of [
    'CRAFT_RUST_ENGINE_TOKEN',
    'CRAFT_INGEST_TOKEN',
    'OIDC_SIGNING_KEY',
    'WEBHOOK_SIGNING_SECRET',
  ]) {
    assert.ok(
      source.includes(`${secret}: \${${secret}:?`),
      `${secret} has to be set — a stack that starts without it is not a stack`
    );
  }
});

/**
 * Every bundle of the contracts is checked for drift.
 *
 * The bundle of the shared Go package embeds the contracts too, and a
 * copy of it that had drifted was not reported by the pipeline.
 */
test('Every bundle of the contracts is checked for drift', () => {
  const source = fs.readFileSync(CI, 'utf8');

  assert.match(
    source,
    /git diff --exit-code -- contracts\/ apps\/control-plane\/internal\/contracts\/bundle\/ packages\/go-contracts\/bundle\//,
    'the bundle of the shared Go package is checked too'
  );
});

/**
 * Every Go package of the workspace is built.
 *
 * The shared packages were never built, so one of them had no module
 * declaration at all — and nothing said so.
 */
test('Every Go package of the workspace is built', () => {
  const source = fs.readFileSync(CI, 'utf8');

  assert.match(
    source,
    /working-directory: packages\/go-contracts/,
    'the shared contracts package is built'
  );
  assert.match(
    source,
    /working-directory: packages\/go-otel/,
    'and the shared telemetry package'
  );
});

/**
 * The doctor has to hear about a drift.
 *
 * It filtered the errors of the boundary check by a handful of words, and
 * the words the check writes were not among them — so a core server that
 * answered a route the contract does not name was reported as aligned.
 */
test('The doctor hears about a drift of the contracts', () => {
  const source = fs.readFileSync(DOCTOR, 'utf8');

  assert.match(
    source,
    /e\.includes\('The core server answers'\)/,
    'the route that the contract does not name is heard about'
  );
  assert.match(
    source,
    /e\.includes\('checksum drift'\)/,
    'and the drift of the digests too'
  );
});
