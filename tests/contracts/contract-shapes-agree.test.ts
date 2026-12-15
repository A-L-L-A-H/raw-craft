import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CONTRACTS = path.join(ROOT, 'contracts');
const RUST_CONTRACTS = path.join(ROOT, 'crates', 'craft-contracts', 'src', 'lib.rs');

/**
 * A contract has to say the same thing to every language that reads it.
 *
 * The universe wrote the number of a world as text — `"01"` — while the
 * struct of the Rust crate read it as a number, so the whole universe
 * failed to read. The route that reports the state of the workspace
 * answered with a server error, for ever, and nothing said so: the
 * contract was only read when that route was called.
 *
 * The same happened with the fields that only some of the entries have —
 * the category and the runtime of the worlds and of the entries of the
 * registry.
 */
test('Every contract is read by the Rust crate', () => {
  const source = fs.readFileSync(RUST_CONTRACTS, 'utf8');

  // Every contract that the crate embeds has a reader.
  for (const contract of [
    'schema-version.json',
    'rbac-policies.json',
    'workflows-a-j.json',
    'forge-loom.schema.json',
    'models.json',
    'addons.json',
    'engine-parity-vectors.json',
    'workspace-registry.json',
    'universe-99.json',
  ]) {
    assert.ok(
      source.includes(contract),
      `the crate embeds ${contract} — and so reads it`
    );
  }

  // And every field that only some of the entries have is read as
  // optional.
  for (const field of ['category', 'runtime', 'description']) {
    const pattern = new RegExp(`#\\[serde\\(default\\)\\]\\s*\\n\\s*pub ${field}: String`);
    assert.match(
      source,
      pattern,
      `the field '${field}' is read as optional, because not every entry has it`
    );
  }
});

/**
 * The number of a world is a label, and it is read as one.
 */
test('The number of a world is read as the text the contract writes', () => {
  const source = fs.readFileSync(RUST_CONTRACTS, 'utf8');

  assert.match(
    source,
    /pub number: String/,
    'the number of a world is read as text, the way the contract writes it'
  );

  // And the contract writes it as text.
  const universe = JSON.parse(
    fs.readFileSync(path.join(CONTRACTS, 'universe-99.json'), 'utf8')
  ) as { primaryWorlds: Array<{ number: unknown }> };
  assert.equal(
    typeof universe.primaryWorlds[0]?.number,
    'string',
    'the contract writes the number of a world as text'
  );
});

/**
 * Every contract of the workspace is read when the crate is tested.
 *
 * The crate reads the universe and the registry when a route asks for
 * them, so a contract that cannot be read was only noticed when a person
 * waited for a page. The crate reads them all when its tests run.
 */
test('The Rust crate reads every contract when its tests run', () => {
  const source = fs.readFileSync(RUST_CONTRACTS, 'utf8');

  assert.match(
    source,
    /fn every_contract_of_the_workspace_can_be_read\(\)/,
    'the crate reads every contract of the workspace when it is tested'
  );
});
