import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { getContractParitySummary } from '../../packages/contracts/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const RUST_META = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'meta.rs');

/**
 * The two planes have to count the workspace the same way.
 *
 * The data plane counted only the twenty seven primary worlds and the
 * Rust core server counted the twenty seven primary and the seventy two
 * expansion ones, so the same workspace reported two different sizes
 * depending on which server answered. The version was written down in one
 * plane and taken from the contract in the other.
 */
test('The two planes count the workspace the same way', async () => {
  const db = new CraftDatabase(':memory:');

  try {
    const meta = db.getMeta();
    const summary = getContractParitySummary();

    // The worlds are the primary ones and the expansion ones.
    assert.equal(
      meta.worldsCount,
      summary.totalWorlds,
      'the data plane counts every world of the universe'
    );
    assert.equal(
      meta.destinationsCount,
      summary.totalWorlds,
      'the destinations are every world of the universe'
    );

    // The version is the one the contract declares.
    assert.equal(
      meta.version,
      summary.schemaVersion,
      'the version is the one the contract declares'
    );

    // The models and the add-ons are the ones the kernel holds. The
    // kernel that boots by default is the minimal one, so the count is
    // what it holds and not a number that was written down.
    assert.ok(meta.modelsCount > 0, 'the kernel holds models');
    assert.ok(meta.addonsCount > 0, 'the kernel holds add-ons');
    assert.ok(
      meta.modelsCount <= 127,
      'the kernel holds no more models than the contract declares'
    );

    // The continents are the ones the universe declares.
    assert.equal(meta.continentsCount, 3, 'the universe has three continents');
  } finally {
    db.close();
  }
});

test('The full kernel holds every model of the contract', async () => {
  const { createCraftKernel } = await import('../../packages/addons/src/index.ts');
  const db = new CraftDatabase(':memory:', createCraftKernel());

  try {
    const meta = db.getMeta();
    const summary = getContractParitySummary();

    assert.equal(
      meta.modelsCount,
      127,
      'the full kernel holds a hundred and twenty seven models'
    );
    assert.ok(
      meta.addonsCount > 90,
      'the full kernel holds a hundred add-ons'
    );
  } finally {
    db.close();
  }
});

test('The Rust core server counts the workspace the same way', () => {
  const source = fs.readFileSync(RUST_META, 'utf8');

  // The counts come from the contract, not from a number that was written
  // down.
  assert.match(
    source,
    /load_universe_contract\(\)/,
    'the universe is read from the contract'
  );
  assert.match(
    source,
    /load_workspace_registry\(\)/,
    'the registry is read from the contract'
  );
  assert.match(
    source,
    /load_schema_version\(\)/,
    'the version is read from the contract'
  );

  // No number is written down where a count belongs. The Rust source
  // writes the field as `"worldsCount": <count>,` with the name in
  // quotes, so the check looks for a name and a number next to it.
  for (const field of [
    'worldsCount',
    'continentsCount',
    'nexusCapabilitiesCount',
    'destinationsCount',
    'modelsCount',
    'addonsCount',
  ]) {
    assert.equal(
      new RegExp(`"${field}"\\s*:\\s*\\d`).test(source),
      false,
      `the number of ${field} is counted, not written down`
    );
  }

  assert.equal(
    /"version"\s*:\s*"[0-9]/.test(source),
    false,
    'the version is not a number that was written down'
  );
});

test('The data plane counts the workspace the same way', () => {
  const source = fs.readFileSync(path.join(ROOT, 'apps', 'api', 'src', 'db.ts'), 'utf8');

  assert.match(
    source,
    /SCHEMA_VERSION_CONTRACT\.schemaVersion/,
    'the version is the one the contract declares'
  );
  assert.equal(
    /version:\s*'[0-9]/.test(source),
    false,
    'the version is not a number that was written down'
  );
  assert.match(
    source,
    /BELLUM_EXPANSION_WORLDS\.length/,
    'the expansion worlds are counted too'
  );

  // The counts are read from the world list, not written down.
  for (const field of ['worldsCount', 'continentsCount', 'nexusCapabilitiesCount']) {
    assert.equal(
      new RegExp(`${field}:\\s*\\d`).test(source),
      false,
      `the number of ${field} is counted, not written down`
    );
  }
});
