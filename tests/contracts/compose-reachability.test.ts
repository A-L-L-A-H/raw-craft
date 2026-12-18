import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { validateSafeControlPlaneUrl } from '../../apps/api/src/routes/controlPlaneProxy.ts';
import { validateSafeCoreServerUrl } from '../../apps/api/src/routes/coreServerProxy.ts';
import { validateSafeRustEngineUrl } from '../../packages/compute-bridge/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const COMPOSE = path.join(ROOT, 'deploy', 'docker-compose.yml');

/**
 * The compose file has to be able to bring the workspace up.
 *
 * The command of the core server named the crate and not the binary, so
 * the service printed its usage and stopped, and the data plane answered
 * every route of the core plane itself. The hosts the compose file names
 * were refused by the guards of the workspace, so the services that
 * should have answered them never did.
 */
test('Every service of the compose file is reachable by the workspace', () => {
  const compose = fs.readFileSync(COMPOSE, 'utf8');

  // The addresses the compose file gives, with the guard of the plane
  // that uses each of them.
  const addresses = [
    {
      variable: 'CRAFT_RUST_ENGINE_URL',
      host: 'server-rust',
      port: '4000',
      guard: validateSafeRustEngineUrl,
    },
    {
      variable: 'CRAFT_CORE_SERVER_URL',
      host: 'core-server-rust',
      port: '5150',
      guard: validateSafeCoreServerUrl,
    },
    {
      variable: 'CRAFT_CONTROL_PLANE_GO_URL',
      host: 'control-plane-go',
      port: '8080',
      guard: validateSafeControlPlaneUrl,
    },
  ];

  for (const address of addresses) {
    // The compose file really gives that address.
    assert.ok(
      compose.includes(`${address.variable}: http://${address.host}:${address.port}`),
      `the compose file gives ${address.variable} the address of ${address.host}`
    );

    // And the guard of the plane that uses it accepts it.
    const url = `http://${address.host}:${address.port}`;
    const check = address.guard(url);
    assert.equal(
      check.ok,
      true,
      `${url} must be reachable: ${check.ok ? '' : check.reason}`
    );
  }
});

test('The command of the core server names the binary that starts it', () => {
  const compose = fs.readFileSync(COMPOSE, 'utf8');

  const coreBlock = compose.slice(
    compose.indexOf('core-server-rust:'),
    compose.indexOf('control-plane-go:')
  );

  // The crate holds a binary named `craft-cli`, and the command has to
  // ask it to start.
  assert.match(
    coreBlock,
    /--bin craft-cli/,
    'the command names the binary of the core server'
  );
  assert.match(coreBlock, /\bstart\b/, 'the command asks the binary to start');
});

test('The services wait for each other to be ready', () => {
  const compose = fs.readFileSync(COMPOSE, 'utf8');

  // The block of a service — from its name to the name of the next one.
  //
  // It used to be a fixed number of characters — so a service whose
  // block grew was cut short, and the healthcheck of it was not found.
  // The block of the service is what is read, and not a guess of how
  // long it is.
  const blockOf = (service: string): string => {
    const start = compose.indexOf(`\n  ${service}:`);
    assert.ok(start > 0, `the service ${service} is in the compose file`);
    const rest = compose.slice(start + 1);
    const next = rest.search(/\n  [a-z][a-z0-9-]*:/);
    return next > 0 ? rest.slice(0, next) : rest;
  };

  // Every service that answers something has a way of saying it is ready.
  for (const service of ['server-rust', 'core-server-rust']) {
    assert.match(blockOf(service), /healthcheck:/, `${service} says when it is ready`);
  }

  // And the data plane waits for them.
  assert.match(
    blockOf('api-fastify'),
    /condition:\s*service_healthy/,
    'the data plane waits for the services to be healthy'
  );
});
