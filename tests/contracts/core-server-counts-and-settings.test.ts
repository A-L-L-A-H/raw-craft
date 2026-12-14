import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const META = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'meta.rs');
const WORKSPACES = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'workspaces.rs');
const ORM = path.join(ROOT, 'apps', 'server', 'src', 'db', 'orm.rs');

/**
 * The core server has to report what it really holds.
 *
 * The counts were taken by searching without a workspace, which the ORM
 * refuses for a model that belongs to one, so the error was swallowed and
 * the number that came back was always nothing. The workspace reported no
 * work items, no Nexus events and no unread notifications, while the data
 * plane reported seventeen, six and three.
 */
test('The core server counts the records of the workspace it names', () => {
  const source = fs.readFileSync(META, 'utf8');

  // The counts are taken for a workspace, not for every workspace.
  assert.match(
    source,
    /count_records\(&engine, "craft\.work_item", Some\(REPORTED_WORKSPACE\)\)/,
    'the work items are counted for the workspace that is reported'
  );
  assert.match(
    source,
    /count_records\(&engine, "craft\.nexus_event", Some\(REPORTED_WORKSPACE\)\)/,
    'the Nexus events are counted for the workspace that is reported'
  );

  // The unread notifications are counted for that workspace too.
  assert.match(
    source,
    /workspace_id: Some\(REPORTED_WORKSPACE\.to_string\(\)\)/,
    'the unread notifications are counted for the workspace that is reported'
  );

  // An error is not a count of nothing.
  assert.equal(
    /\.map_or\(0, \|records\| records\.len\(\)\)/.test(source),
    false,
    'a count that could not be taken is not reported as zero'
  );
  assert.match(
    source,
    /map_err\(\|err\| Error::Message\(err\.to_string\(\)\)\)/,
    'a count that could not be taken is reported as a failure'
  );
});

test('The core server counts the models that belong to no workspace as they are', () => {
  const source = fs.readFileSync(ORM, 'utf8');

  // The engine has a count of its own, which is scoped the way the search
  // is scoped.
  assert.match(
    source,
    /pub async fn count\(/,
    'the engine counts the records of a model'
  );
  assert.match(
    source,
    /SELECT COUNT\(\*\) AS c FROM \\\"\{table\}\\\" WHERE \\\"workspace_id\\\" = \?/,
    'the count of a model that belongs to a workspace is scoped'
  );
});

/**
 * The settings of a workspace are the ones the model declares.
 *
 * The core server invented them: a pack slug the contract never declares
 * and no world at all, while the data plane gave the two starter worlds. A
 * later write of that slug was refused by the selection rules, so the
 * workspace could never be moved.
 */
test('The core server gives a workspace the settings the model declares', () => {
  const source = fs.readFileSync(WORKSPACES, 'utf8');

  // Nothing is written down any more.
  assert.equal(
    /core-99-default/.test(source),
    false,
    'the pack slug is the one the model declares, not one that was written down'
  );

  // The settings are written on demand, so the settings that are read back
  // are the ones that are held.
  assert.match(
    source,
    /engine\s*\.create\(\s*"craft\.workspace_setting"/,
    'the settings of a workspace that has none are written'
  );

  // The defaults come from the model, so they cannot drift from it.
  assert.match(
    source,
    /"workspace_id": id/,
    'the settings are written for the workspace they are of'
  );
});

test('The core server keeps no default of its own for the settings', () => {
  const source = fs.readFileSync(WORKSPACES, 'utf8');

  assert.equal(
    /fn default_settings/.test(source),
    false,
    'the core server invents no settings of its own'
  );
});
