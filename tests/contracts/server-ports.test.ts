import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

/**
 * The core server and the compute sidecar listen on different ports.
 *
 * The server manifest, the workspace registry and the Loco.rs configuration
 * each named a port, and they did not agree: the sidecar took 4000 while the
 * server configuration asked for 5150, and the registry described the same
 * server twice under two ids with two different ports.
 */
test('The core server is described once, with the port it is configured to bind', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'apps', 'server', 'craft.manifest.json'), 'utf8')
  ) as { port: number };

  const registry = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'workspace-registry.json'), 'utf8')
  ) as {
    apps: Array<{ id: string; path: string; port: number | null }>;
    services: Array<{ id: string; path: string; port: number | null }>;
  };

  const entries = [...registry.apps, ...registry.services].filter(
    (entry) => entry.path === 'apps/server'
  );

  assert.equal(
    entries.length,
    1,
    `the core server must be registered once, found: ${entries.map((e) => e.id).join(', ')}`
  );

  const locoConfig = fs.readFileSync(
    path.join(ROOT, 'apps', 'server', 'config', 'development.yaml'),
    'utf8'
  );
  const configuredPort = Number(/^\s*port:\s*(\d+)\s*$/m.exec(locoConfig)?.[1] ?? Number.NaN);
  assert.ok(
    Number.isInteger(configuredPort),
    'the Loco.rs configuration must name a port'
  );

  assert.equal(
    manifest.port,
    configuredPort,
    'the server manifest must name the port the server binds'
  );
  assert.equal(
    entries[0].port,
    configuredPort,
    'the workspace registry must name the port the server binds'
  );
});

test('The compute sidecar keeps its own port, separate from the core server', () => {
  const sidecar = fs.readFileSync(
    path.join(ROOT, 'apps', 'server', 'compute-rust', 'src', 'main.rs'),
    'utf8'
  );
  const defaultPort = Number(/unwrap_or\((\d+)\)/.exec(sidecar)?.[1] ?? Number.NaN);
  assert.ok(Number.isInteger(defaultPort), 'the sidecar must have a default port');

  const locoConfig = fs.readFileSync(
    path.join(ROOT, 'apps', 'server', 'config', 'development.yaml'),
    'utf8'
  );
  const serverPort = Number(/^\s*port:\s*(\d+)\s*$/m.exec(locoConfig)?.[1] ?? Number.NaN);

  assert.notEqual(
    defaultPort,
    serverPort,
    'the sidecar and the core server must not claim the same port'
  );
});
