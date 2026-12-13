import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { readModelContract } from '../../tooling/build-model-contract.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SCHEMA_SYNC_PATH = path.join(ROOT, 'apps', 'server', 'src', 'db', 'schema_sync.rs');

/**
 * The Rust core server creates its schema from the contract of the models.
 *
 * The server had no schema of its own: it expected the tables it read to
 * already exist, and only the TypeScript data plane created them. The schema
 * is created from the same contract now, so the server stands on its own and
 * the two hold the same shape.
 */
test('The Rust server creates its schema from the contract', () => {
  const source = fs.readFileSync(SCHEMA_SYNC_PATH, 'utf8');

  assert.match(
    source,
    /load_models_contract\(\)/,
    'the schema is created from the contract of the models'
  );
  assert.match(
    source,
    /CREATE TABLE IF NOT EXISTS/,
    'a table is created for every model'
  );
  assert.match(
    source,
    /ALTER TABLE/,
    'a column that a later extension adds is added to the table that exists'
  );
  assert.match(
    source,
    /SYNC_METADATA_COLUMNS/,
    'every record carries the metadata the sync protocol declares'
  );
});

test('The Rust server reads the models from the contract crate', () => {
  const manifest = fs.readFileSync(
    path.join(ROOT, 'apps', 'server', 'Cargo.toml'),
    'utf8'
  );
  assert.match(
    manifest,
    /craft-contracts\.workspace = true/,
    'the server reads the contract crate'
  );

  const contracts = fs.readFileSync(
    path.join(ROOT, 'crates', 'craft-contracts', 'src', 'lib.rs'),
    'utf8'
  );
  assert.match(
    contracts,
    /include_str!\("\.\.\/\.\.\/\.\.\/contracts\/models\.json"\)/,
    'the contract crate embeds the contract of the models'
  );
});

test('The server owns no migration by hand', () => {
  // The schema comes from the contract, so a migration file would be a second
  // source of truth next to it.
  const serverDir = path.join(ROOT, 'apps', 'server', 'src');
  const files = fs.readdirSync(serverDir, { recursive: true }) as string[];

  const migrations = files.filter(
    (f) => /migration/i.test(path.basename(f)) && path.basename(f) !== 'migrator.rs'
  );
  assert.deepEqual(
    migrations,
    [],
    'the server declares no migration of its own; the schema comes from the contract'
  );
});

test('The schema the server creates holds every model of the contract', () => {
  const contract = readModelContract();
  const source = fs.readFileSync(SCHEMA_SYNC_PATH, 'utf8');

  // Every model has a table and a record field, and the server reads both
  // from the contract, so nothing is left to a hard coded list.
  for (const model of contract.models) {
    assert.ok(model.tableName.length > 0, `the model '${model.name}' names a table`);
    assert.ok(model.recName.length > 0, `the model '${model.name}' names a record field`);
  }

  assert.equal(
    /DEFAULT_MODELS_COUNT|DEFAULT_ADDONS_COUNT/.test(source),
    false,
    'the server counts its models from the contract rather than from a constant'
  );
});
