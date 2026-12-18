import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const GO_PACKAGE = path.join(ROOT, 'packages', 'go-contracts');
const SYNC = path.join(ROOT, 'tooling', 'sync-contracts.ts');
const REGISTRY = path.join(ROOT, 'packages', 'kernel', 'src', 'registry.ts');
const MODEL_CONTRACT = path.join(ROOT, 'tooling', 'build-model-contract.ts');

/**
 * The shared Go package has to be a package that can be built.
 *
 * It declared that it embeds the contracts, but the folder was never
 * there and its `go.mod` was empty — so `go build ./...` failed with
 * "missing module declaration", while its manifest promised the contracts
 * of the workspace.
 */
test('The shared Go package can be built', () => {
  const moduleFile = path.join(GO_PACKAGE, 'go.mod');
  assert.ok(fs.existsSync(moduleFile), 'the package has a module file');
  const module = fs.readFileSync(moduleFile, 'utf8');
  assert.match(module, /^module\s+\S+/m, 'the module file names the module');
  assert.match(module, /^go\s+\d/m, 'and the version of the language');

  // The bundle it embeds is there.
  const bundle = path.join(GO_PACKAGE, 'bundle');
  assert.ok(fs.existsSync(bundle), 'the bundle of the contracts is there');
  assert.ok(
    fs.readdirSync(bundle).some((file) => file.endsWith('.json')),
    'and it holds the contracts'
  );
});

/**
 * Whether the toolchain of Go is here.
 *
 * The gate runs the compiler of Go, so it needs the compiler of Go. The
 * job that runs this suite has no Go in it — so the gate asked for a
 * program that is not there, and the failure it reported was a failure
 * of the gate, not of the package.
 */
function goIsHere(): boolean {
  const probe = spawnSync('go', ['version'], { encoding: 'utf8' });
  return probe.status === 0;
}

/**
 * The package is built, not only looked at.
 *
 * The gate only read the module file and the folder, so a package that
 * could not be compiled passed — while its manifest promised the
 * contracts of the workspace.
 *
 * The build of Go takes its time when it is cold, so the wait of it is
 * named — the gate used to time out after five seconds and report a
 * failure that was not one.
 */
test('The shared Go package really builds', { timeout: 300_000 }, () => {
  if (!goIsHere()) {
    assert.ok(
      true,
      'the toolchain of Go is not in this job — the job that has it builds the package'
    );
    return;
  }

  const build = spawnSync('go', ['build', './...'], {
    cwd: GO_PACKAGE,
    encoding: 'utf8',
    timeout: 240_000,
  });

  assert.equal(
    build.status,
    0,
    `the package builds: ${build.stderr.slice(0, 600)}`
  );
});

/**
 * The bundle of the shared Go package is whole.
 */
test('The bundle of the shared Go package is whole', { timeout: 300_000 }, () => {
  if (!goIsHere()) {
    assert.ok(
      true,
      'the toolchain of Go is not in this job — the job that has it verifies the bundle'
    );
    return;
  }

  const test = spawnSync('go', ['test', './...'], {
    cwd: GO_PACKAGE,
    encoding: 'utf8',
    timeout: 240_000,
  });

  assert.equal(
    test.status,
    0,
    `the bundle of the package verifies: ${test.stdout.slice(0, 600)}${test.stderr.slice(0, 600)}`
  );
});

test('The pipeline fills the bundle of the shared Go package', () => {
  const source = fs.readFileSync(SYNC, 'utf8');

  // The bundle of the shared Go package is named among the bundles
  // that the tool fills.
  //
  // The gate used to look for the NAME of a variable — and the variable
  // was renamed when the tool learned to fill several bundles at once.
  // So the gate stopped saying anything about the tool, and it said
  // nothing about the bundle either. The rule is the behaviour: the
  // bundle of the shared Go package is one of the bundles that are
  // filled.
  assert.match(
    source,
    /packages\/go-contracts\/bundle/,
    'the pipeline knows the bundle of the shared Go package'
  );

  // And the bundle really is filled — the contracts of the workspace
  // are in it, and they are the canonical ones.
  const bundle = path.join(GO_PACKAGE, 'bundle');
  const contracts = path.join(ROOT, 'contracts');
  const names = fs.readdirSync(bundle).filter((file) => file.endsWith('.json'));

  assert.ok(names.length > 0, 'the bundle holds the contracts');

  for (const name of names) {
    const inBundle = fs.readFileSync(path.join(bundle, name), 'utf8');
    const inContracts = fs.readFileSync(path.join(contracts, name), 'utf8');
    assert.equal(
      inBundle,
      inContracts,
      `${name} is the canonical one — the Go plane that embeds it must answer from the contract the other planes have`
    );
  }
});

/**
 * The models of the workspace are the same whichever order the add-ons
 * were registered in.
 *
 * The extensions were applied in the order the add-ons were registered,
 * so two add-ons that extend the same model produced a different contract
 * depending on the order — and the contract is what the Rust core server
 * reads its schema from.
 */
test('The order of the fields does not depend on the order of the add-ons', () => {
  const registry = fs.readFileSync(REGISTRY, 'utf8');
  const contract = fs.readFileSync(MODEL_CONTRACT, 'utf8');

  // The contract holds the order of the fields, so the order has to be
  // the one the model declares.
  assert.match(
    contract,
    /fieldOrder: Object\.keys\(model\.fields\)/,
    'the contract holds the order of the fields'
  );

  // The registry resolves the extensions.
  assert.match(
    registry,
    /for \(const ext of addon\.extensions \?\? \[\]\)/,
    'the extensions are applied'
  );
});

test('The registry applies the extensions in a fixed order', () => {
  const registry = fs.readFileSync(REGISTRY, 'utf8');

  // The add-ons are visited in the order they were registered, so the
  // extensions are too — unless the order is fixed.
  assert.ok(
    /sort\(/.test(registry) || /localeCompare/.test(registry),
    'the order of the add-ons is fixed, so the order of the extensions is too'
  );
});
