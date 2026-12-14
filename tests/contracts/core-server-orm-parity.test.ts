import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SERVER = path.join(ROOT, 'apps', 'server', 'src');
const ORM_CONTROLLER = path.join(SERVER, 'controllers', 'orm.rs');
const ORM_ENGINE = path.join(SERVER, 'db', 'orm.rs');

/**
 * The two planes have to answer the same question the same way.
 *
 * The core server took the filters of a request and threw them away, so a
 * request for the records of one world was answered with the records of
 * every world — while the answer looked exactly like a filtered one. It
 * also dropped a filter of a column the model does not declare, and it
 * bound the value of a filter as it was written, so a filter of "false"
 * never found a boolean that is stored as one.
 */
test('The core server reads the filters of a request', () => {
  const source = fs.readFileSync(ORM_CONTROLLER, 'utf8');

  // The filters are read out of the query, not left empty.
  assert.match(
    source,
    /filters:\s*query_filters\(&query\)/,
    'the filters of a request are read into the search'
  );

  // Every parameter that is not the workspace, the text or the limit is a
  // filter on a field of the model.
  assert.match(
    source,
    /"workspaceId"\s*\|\s*"search"\s*\|\s*"limit"/,
    'the workspace, the text and the limit are not filters'
  );
});

test('The core server refuses a filter of a column the model does not declare', () => {
  const source = fs.readFileSync(ORM_ENGINE, 'utf8');

  assert.match(
    source,
    /has no field \\"{column}\\", so it cannot be filtered by/,
    'the refusal says the column is not a field of the model'
  );

  // The filter is not dropped any more.
  assert.equal(
    /if !model\.fields\.contains_key\(column\) \{\s*continue;/.test(source),
    false,
    'a filter of a column the model does not declare is not dropped'
  );
});

test('The core server brings the value of a filter to the type of its field', () => {
  const source = fs.readFileSync(ORM_ENGINE, 'utf8');

  // The value goes through the coercion, the way the data plane does it.
  assert.match(
    source,
    /coerce_field_value\(column, field, value/,
    'the value of a filter is brought to the type the field declares'
  );
});

test('The core server refuses a boolean that is neither one nor zero', () => {
  const source = fs.readFileSync(ORM_ENGINE, 'utf8');

  // A number of two is not a boolean, so it is refused the way the data
  // plane refuses it.
  assert.equal(
    /JsonValue::Number\(n\) => Ok\(JsonValue::from\(n\.as_i64\(\)\.unwrap_or\(0\) != 0\)\)/.test(
      source
    ),
    false,
    'a number that is neither one nor zero is not read as a boolean'
  );
});
