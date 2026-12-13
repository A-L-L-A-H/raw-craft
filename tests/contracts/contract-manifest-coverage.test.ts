import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CONTRACTS_DIR = path.join(ROOT, 'contracts');
const MANIFEST = path.join(CONTRACTS_DIR, 'schema-version.json');
const GO_BUNDLE_DIR = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'contracts',
  'bundle'
);

/**
 * Every contract has to be in the manifest.
 *
 * The manifest names the contracts that have a checksum of their own, and
 * the master checksum is made of those checksums. A contract that sat
 * outside the manifest had no checksum, was not a part of the master
 * checksum, and never reached the Go bundle. Four of them were like that:
 * the registry of the avatars, the registry of the characters, the golden
 * vectors of the engines and the golden vectors of the eval arena.
 */
test('Every contract that sits in the directory is in the manifest', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as {
    files: Record<string, string>;
    masterChecksum: string;
  };

  const onDisk = fs
    .readdirSync(CONTRACTS_DIR)
    .filter((f) => f.endsWith('.json') && f !== 'schema-version.json')
    .sort();

  for (const file of onDisk) {
    assert.ok(
      manifest.files[file],
      `contracts/${file} is not in the manifest, so it has no checksum and never reaches the Go bundle`
    );
  }

  // The manifest names nothing that is not there.
  for (const name of Object.keys(manifest.files)) {
    assert.ok(
      fs.existsSync(path.join(CONTRACTS_DIR, name)),
      `the manifest names contracts/${name}, which is not there`
    );
  }
});

test('The checksum of every contract is the one the manifest holds', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as {
    files: Record<string, string>;
  };

  for (const [name, expected] of Object.entries(manifest.files)) {
    const raw = fs.readFileSync(path.join(CONTRACTS_DIR, name), 'utf8');
    const actual = crypto.createHash('sha256').update(raw).digest('hex');
    assert.equal(actual, expected, `the checksum of contracts/${name} drifted`);
  }
});

test('The master checksum is made of the checksums of the contracts', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as {
    files: Record<string, string>;
    masterChecksum: string;
  };

  const expected = crypto
    .createHash('sha256')
    .update(
      Object.entries(manifest.files)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v}`)
        .join('\n')
    )
    .digest('hex');

  assert.equal(manifest.masterChecksum, expected, 'the master checksum drifted');
});

test('Every contract of the manifest reaches the Go bundle', () => {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as {
    files: Record<string, string>;
  };

  for (const name of Object.keys(manifest.files)) {
    const bundled = path.join(GO_BUNDLE_DIR, name);
    assert.ok(fs.existsSync(bundled), `the Go bundle has no ${name}`);

    const raw = fs.readFileSync(path.join(CONTRACTS_DIR, name), 'utf8');
    const expected = crypto.createHash('sha256').update(raw).digest('hex');
    const actual = crypto.createHash('sha256').update(fs.readFileSync(bundled, 'utf8')).digest('hex');
    assert.equal(actual, expected, `the Go bundle drifted from contracts/${name}`);
  }
});

/**
 * The contracts that used to sit outside the manifest are read by real
 * code, so they are contracts and not notes.
 */
test('The contracts that sat outside the manifest are read by real code', () => {
  const readers: Array<[string, string]> = [
    ['avatar-registry.json', 'tooling/graph-index.ts'],
    ['character-registry.json', 'tooling/graph-index.ts'],
    ['engine-parity-vectors.json', 'crates/craft-contracts/src/lib.rs'],
    ['eval-vectors.json', 'apps/coding-agent/ts-cli/src/evalArena.ts'],
  ];

  for (const [contract, reader] of readers) {
    const source = fs.readFileSync(path.join(ROOT, reader), 'utf8');
    assert.ok(
      source.includes(contract),
      `${reader} reads ${contract}, so ${contract} has to be in the manifest`
    );
  }
});
