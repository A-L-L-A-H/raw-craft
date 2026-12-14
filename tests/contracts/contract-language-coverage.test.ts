import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const MANIFEST = path.join(ROOT, 'contracts', 'schema-version.json');
const RUST_CONTRACTS = path.join(ROOT, 'crates', 'craft-contracts', 'src', 'lib.rs');
const GO_BUNDLE = path.join(ROOT, 'apps', 'control-plane', 'internal', 'contracts', 'bundle');

/**
 * Every contract has to reach the language that reads it.
 *
 * The manifest names seventeen contracts. The Go bundle holds all of them,
 * because the Go plane reads the whole bundle. The Rust crate embeds the
 * ones it parses, and the TypeScript side imports the ones it parses; the
 * rest are read by the tools that run on Node.
 *
 * A contract that reaches nobody is a contract that was never read, so
 * the list of who reads what is written down and checked.
 */
test('Every contract reaches the language that reads it', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as {
    files: Record<string, string>;
  };
  const names = Object.keys(manifest.files);

  // The Go plane holds the whole bundle.
  for (const name of names) {
    assert.ok(
      fs.existsSync(path.join(GO_BUNDLE, name)),
      `the Go bundle holds ${name}`
    );
  }

  // The Rust crate embeds the contracts it parses.
  const rust = fs.readFileSync(RUST_CONTRACTS, 'utf8');
  for (const name of [
    'universe-99.json',
    'rbac-policies.json',
    'workflows-a-j.json',
    'models.json',
    'addons.json',
    'sync-protocol.json',
    'control-plane.json',
    'api-routes.json',
    'forge-loom.schema.json',
    'workspace-registry.json',
    'env-schema.json',
    'design-tokens.json',
    'engine-parity-vectors.json',
  ]) {
    assert.ok(rust.includes(name), `the Rust crate embeds ${name}`);
  }
});

/**
 * A contract that reaches nobody is a contract that was never read.
 *
 * Four contracts are read by the tools that run on Node and by nothing
 * else: the schema of a brain task, the registry of the avatars, the
 * registry of the characters, and the golden vectors of the eval arena.
 * They are listed here so that a reader knows where they are read, and so
 * that a contract that reaches nobody at all is caught.
 */
test('Every contract is read by something', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as {
    files: Record<string, string>;
  };
  const names = Object.keys(manifest.files);

  // The Node tools that read the contracts the runtimes do not.
  const readers: Array<[string, string]> = [
    ['avatar-registry.json', 'tooling/graph-index.ts'],
    ['character-registry.json', 'tooling/graph-index.ts'],
    ['eval-vectors.json', 'apps/coding-agent/ts-cli/src/evalArena.ts'],
    ['brain-task.schema.json', 'tooling/sync-contracts.ts'],
  ];

  const readByTool = new Set(readers.map(([name]) => name));

  for (const [name, reader] of readers) {
    const source = fs.readFileSync(path.join(ROOT, reader), 'utf8');
    assert.ok(
      source.includes(name),
      `${reader} reads ${name}, so ${name} is a contract that is read`
    );
  }

  // Every contract is read by a runtime or by a tool.
  const runtimeReaders = [
    path.join(ROOT, 'crates', 'craft-contracts', 'src', 'lib.rs'),
    path.join(ROOT, 'packages', 'contracts', 'src', 'index.ts'),
    path.join(ROOT, 'packages', 'addons', 'src', 'index.ts'),
    path.join(ROOT, 'packages', 'kernel', 'src', 'rbac.ts'),
    path.join(ROOT, 'packages', 'sync-client', 'src', 'index.ts'),
    path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'controlPlaneCore.ts'),
    path.join(ROOT, 'tooling', 'sync-contracts.ts'),
  ]
    .map((f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''))
    .join('\n');

  for (const name of names) {
    const readByRuntime = runtimeReaders.includes(name);
    assert.ok(
      readByRuntime || readByTool.has(name),
      `${name} is read by nothing`
    );
  }
});
