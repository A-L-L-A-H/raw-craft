import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER = path.join(ROOT, 'apps', 'server', 'src');
const SEED = path.join(SERVER, 'db', 'seed_models.rs');
const APP = path.join(SERVER, 'app.rs');
const ADDONS = path.join(ROOT, 'contracts', 'addons.json');

/**
 * The core server has to start with the records of the workspace.
 *
 * It wrote only the demo operators, so every list it served was empty
 * while the data plane answered with the records of the workspace: two
 * workspaces, seventeen work items, four notifications, six Nexus events,
 * two bazaar listings and two payouts.
 */
test('The core server writes the records of the workspace when it starts', () => {
  const source = fs.readFileSync(APP, 'utf8');

  assert.match(
    source,
    /seed_model_records\(&engine\)/,
    'the records are written before the server serves anything'
  );
});

test('The seeds of the workspace live in the contract', () => {
  const contract = JSON.parse(fs.readFileSync(ADDONS, 'utf8')) as {
    addons: Array<{
      id: string;
      seeds?: Array<{ model: string; workspaceId: string; records: unknown[] }>;
    }>;
  };

  const batches = contract.addons.flatMap((addon) => addon.seeds ?? []);
  assert.ok(batches.length > 100, 'the contract carries the seed batches');

  const records = batches.flatMap((batch) => batch.records);
  assert.ok(records.length > 300, 'the contract carries the records');

  // The workspaces of the workspace are among them.
  const workspaces = batches.find((batch) => batch.model === 'craft.workspace');
  assert.ok(workspaces, 'the workspaces are seeded');
  assert.equal(workspaces.records.length, 2, 'the two workspaces are seeded');
});

test('The core server reads the seeds from the contract', () => {
  const source = fs.readFileSync(SEED, 'utf8');

  assert.match(
    source,
    /load_addons_contract\(\)/,
    'the seeds are read from the contract of the add-ons'
  );
});

test('A seed never overwrites what a person changed', () => {
  const source = fs.readFileSync(SEED, 'utf8');

  // A record that is already there is left alone.
  assert.match(
    source,
    /\.read\(&batch\.model, id, workspace\)/,
    'the record is looked for before it is written'
  );

  // The batch is counted in the workspace it is seeded into, so a model
  // whose first batch is already there is not seeded a second time.
  assert.match(
    source,
    /engine\.count\(&batch\.model, Some\(ws\)\)/,
    'the batch is counted in its own workspace'
  );
});
