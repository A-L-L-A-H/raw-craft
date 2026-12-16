import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WORKSPACES = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'workspaces.rs');
const ORM = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'orm.rs');
const GATE = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'gate.rs');

/**
 * The state of the workspace is read by a caller that says who it is.
 *
 * The core server is a boundary of its own — its port is published, and
 * it can be reached without the data plane in front of it. So the routes
 * that read the state of the workspace asked nobody, and anybody who
 * could reach it read them: the title of every work item, the text of
 * every notification, and the records of every model.
 */
test('The state of the workspace is read by a caller that says who it is', () => {
  const workspaces = fs.readFileSync(WORKSPACES, 'utf8');
  const orm = fs.readFileSync(ORM, 'utf8');
  const gate = fs.readFileSync(GATE, 'utf8');

  // The gate of a read is its own thing.
  assert.match(
    gate,
    /pub async fn refuse_unauthenticated_read\(/,
    'the core server has a gate of its own for a read'
  );
  assert.match(
    gate,
    /Some\(_\) => None,\s*None => Some\(refuse_unidentified\(\)\),/,
    'and it refuses a caller that names no one'
  );

  // Every route that reads the state of the workspace holds to it.
  const asks = workspaces.match(/refuse_unauthenticated_read\(&ctx\.db, &headers\)/g);
  assert.ok(
    asks && asks.length >= 5,
    `the routes of the workspaces ask: ${JSON.stringify(asks)}`
  );
  assert.match(
    orm,
    /refuse_unauthenticated_read\(&ctx\.db, &headers\)/,
    'and so does the route of the ORM'
  );

  // The routes that read the state take the headers of the request, so
  // the gate can ask who the caller is.
  for (const route of [
    'workspaces_list',
    'settings_get',
    'nexus_list',
    'work_items_list',
    'notifications_list',
  ]) {
    const at = workspaces.indexOf(`pub async fn ${route}(`);
    assert.notEqual(at, -1, `the route ${route} is there`);
    const window = workspaces.slice(at, at + 320);
    assert.match(
      window,
      /headers: HeaderMap/,
      `the route ${route} takes the headers of the request`
    );
  }
});

/**
 * The routes that write ask the same way the routes that read ask.
 *
 * The gate of a read is its own thing — but the write gate is the one
 * that was already there, so the two hold to the same session.
 */
test('The routes that write ask the same way the routes that read ask', () => {
  const workspaces = fs.readFileSync(WORKSPACES, 'utf8');

  const writes = workspaces.match(/refuse_unauthenticated\(&ctx\.db, &headers\)/g);
  assert.ok(
    writes && writes.length >= 4,
    `the routes that write ask: ${JSON.stringify(writes)}`
  );
});
