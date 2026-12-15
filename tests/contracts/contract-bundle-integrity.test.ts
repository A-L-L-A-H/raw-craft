import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const RUST_CONTRACTS = path.join(ROOT, 'crates', 'craft-contracts', 'src', 'lib.rs');
const RUST_APP = path.join(ROOT, 'apps', 'server', 'src', 'app.rs');
const GO_CONTRACTS = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'contracts',
  'contracts.go'
);

/**
 * The core server checks that its contracts are whole.
 *
 * The Go control plane checks it, and the two planes read the same
 * contracts — so a contract that had drifted was noticed by one plane
 * and not by the other, and the core server went on answering from a
 * contract that was not the one of the workspace.
 */
test('The core server checks that its contracts are whole', () => {
  const contracts = fs.readFileSync(RUST_CONTRACTS, 'utf8');
  const app = fs.readFileSync(RUST_APP, 'utf8');

  assert.match(
    contracts,
    /pub fn verify_bundle_integrity\(\) -> Result<SchemaVersionContract, ContractError>/,
    'the contracts can be checked'
  );
  assert.match(
    contracts,
    /the digest of all the contracts together is not the one of the manifest/,
    'and the digest of all of them together is checked'
  );
  assert.match(
    app,
    /craft_contracts::verify_bundle_integrity\(\)/,
    'and the server checks it when it boots'
  );
});

/**
 * The core server holds every contract the manifest names.
 *
 * The digest of all the contracts together is computed over every file of
 * the manifest — so a contract the manifest names and the core server
 * does not hold is a contract the digest can never be right for.
 */
test('The core server holds every contract the manifest names', () => {
  const contracts = fs.readFileSync(RUST_CONTRACTS, 'utf8');

  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'schema-version.json'), 'utf8')
  ) as { files: Record<string, string> };

  const embedded = new Set(
    Array.from(contracts.matchAll(/include_str!\("\.\.\/\.\.\/\.\.\/contracts\/([^"]+)"\)/g)).map(
      (match) => match[1]
    )
  );

  const missing = Object.keys(manifest.files).filter((name) => !embedded.has(name));
  assert.deepEqual(
    missing,
    [],
    `every contract the manifest names is held by the core server: ${missing.join(', ')}`
  );
});

/**
 * The two planes check the same way.
 *
 * The Go control plane checks the digest of every contract of its bundle
 * and the digest of all of them together. The core server has to check
 * the same — or one of them answers from a contract the other refuses.
 */
test('The two planes check the same way', () => {
  const contracts = fs.readFileSync(RUST_CONTRACTS, 'utf8');
  const go = fs.readFileSync(GO_CONTRACTS, 'utf8');

  assert.match(go, /func VerifyBundleIntegrity\(\)/, 'the Go plane checks its bundle');
  assert.match(
    contracts,
    /pub fn verify_bundle_integrity\(\)/,
    'and so does the core server'
  );
  assert.match(go, /master checksum mismatch/, 'the Go plane says what is wrong');
  assert.match(
    contracts,
    /the digest of all the contracts together is not the one of the manifest/,
    'and so does the core server'
  );
});
