import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER = path.join(ROOT, 'apps', 'server', 'src');
const ORM = path.join(SERVER, 'db', 'orm.rs');
const ACTIONS = path.join(SERVER, 'db', 'actions.rs');
const CONTRACTS = path.join(ROOT, 'contracts', 'models.json');

/**
 * A record has to read the same whichever plane answered.
 *
 * The core server copied every column of the row, including the four
 * bookkeeping columns of the sync protocol, so a record that came back from
 * it held keys the data plane never sends — and a missing value came back
 * as nothing, while the data plane sends an empty text.
 */
test('A record of the core server holds only the fields the model declares', () => {
  const source = fs.readFileSync(ORM, 'utf8');

  // The record is projected, not copied.
  assert.match(
    source,
    /fn project_row\(/,
    'the row is projected into the record the workspace holds'
  );

  // The fields the model declares are the ones that are read.
  assert.match(
    source,
    /model\.ordered_fields\(\)/,
    'the fields are read as they are declared'
  );

  // The bookkeeping of the sync protocol is not part of the record.
  assert.equal(
    /"sync_hlc"\s*,\s*"sync_rev"/.test(source),
    false,
    'the bookkeeping of the sync protocol is not read into the record'
  );
});

/**
 * A record is advanced by the field it declares, not by the field that
 * comes first in the alphabet.
 *
 * The core server read the fields of a model in the alphabetical order, so
 * the stage of a record was a different field on the two planes: the
 * workspace setting advanced the language of the interface instead of the
 * stage of the expansion.
 */
test('The core server advances a record by the field it declares', () => {
  const source = fs.readFileSync(ACTIONS, 'utf8');

  assert.match(
    source,
    /model\s*\.ordered_fields\(\)/,
    'the fields are read in the order they are declared'
  );

  // A record is closed by the field that names its state, which is not
  // always the field it is advanced by.
  assert.match(
    source,
    /fn resolved_field\(/,
    'the field a record is closed by is one of its own'
  );
});

test('The contract holds the order the fields are declared in', () => {
  const contract = JSON.parse(fs.readFileSync(CONTRACTS, 'utf8')) as {
    models: Array<{
      name: string;
      fields: Record<string, unknown>;
      fieldOrder?: string[];
    }>;
  };

  const withOrder = contract.models.filter((model) => (model.fieldOrder?.length ?? 0) > 0);
  assert.ok(
    withOrder.length > 100,
    'the contract says in which order nearly every model declares its fields'
  );

  // The workspace setting declares the mode of the expansion before the
  // language of the interface, and the order says so.
  const setting = contract.models.find(
    (model) => model.name === 'craft.workspace_setting'
  );
  assert.ok(setting, 'the workspace setting model is in the contract');

  const order = setting.fieldOrder ?? [];
  const fields = Object.keys(setting.fields);
  assert.deepEqual(order, fields, 'the order holds every field of the model');

  assert.ok(
    order.indexOf('progressive_mode') < order.indexOf('locale'),
    'the mode of the expansion is declared before the language'
  );
});
