import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WORKSPACES = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'workspaces.rs');
const ORM = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'orm.rs');
const GATE = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'gate.rs');

/**
 * The body of a request names the workspace it is about.
 *
 * The core server read the workspace of the query alone — so the
 * workspace of a body was thrown away, and the record was written in the
 * workspace of the machine. So a caller that named a workspace in the
 * body had its record written in another workspace, and it read that
 * other workspace when it came back for it.
 */
test('The body of a request names the workspace it is about', () => {
  const source = fs.readFileSync(WORKSPACES, 'utf8');

  assert.match(
    source,
    /fn workspace_of\(query: &HashMap<String, String>, body: Option<&Value>\) -> String/,
    'the workspace is read from the body as well as from the query'
  );
  assert.match(
    source,
    /body\.get\("workspaceId"\)\.and_then\(Value::as_str\)/,
    'and the body is read first'
  );

  // And the routes that take a body pass it on.
  const withBody = source.match(/workspace_of\(&query, Some\(&[a-z_]+\)\)/g);
  assert.ok(
    withBody && withBody.length >= 4,
    `the routes that take a body pass the body on: ${JSON.stringify(withBody)}`
  );
});

/**
 * A workspace that is of no workspace is refused.
 *
 * The core server did not ask — so a caller could put a record into a
 * workspace of its own making, and read the settings of one. And
 * reading the settings of a workspace that is of no workspace *makes*
 * them — so a caller could bring a workspace of its own making into
 * being by asking for its settings.
 */
test('A workspace that is of no workspace is refused', () => {
  const source = fs.readFileSync(WORKSPACES, 'utf8');
  const gate = fs.readFileSync(GATE, 'utf8');

  assert.match(
    gate,
    /pub fn refuse_unknown_workspace\(workspace_id: &str\) -> Response/,
    'and refuses one that is of no workspace'
  );
  assert.match(
    gate,
    /"code": "WORKSPACE_FORBIDDEN"/,
    'and the refusal says what kind of refusal it is'
  );

  // Every route that names a workspace asks.
  const asks = source.match(/workspace_exists\(&ctx, &/g);
  assert.ok(
    asks && asks.length >= 8,
    `every route that names a workspace asks: ${JSON.stringify(asks)}`
  );
});

/**
 * The workspace is read by its own key.
 *
 * It was searched for by a filter of "id" — but "id" is not a field the
 * model declares, so the search was refused and every workspace was of
 * no workspace. So the guard refused the workspaces that are there as
 * well — and a workspace that is there was no longer reachable.
 */
test('The workspace is read by its own key', () => {
  const gate = fs.readFileSync(GATE, 'utf8');

  assert.match(
    gate,
    /engine\.read\("craft\.workspace", workspace_id, None\)/,
    'the workspace is read by its own key'
  );
  assert.doesNotMatch(
    gate,
    /filters: vec!\[\("id"\.to_string\(\), json!\(workspace_id\)\)\]/,
    'and not by a filter of a field the model does not declare'
  );
});

/**
 * The rule is the one rule.
 *
 * It was written out again in the routes of the workspaces and in the
 * routes of the ORM — so the copies could drift, and one of them did:
 * the copy of the ORM read the workspace by a filter of a field the
 * model does not declare, and refused every workspace there.
 */
test('The rule is the one rule', () => {
  const gate = fs.readFileSync(GATE, 'utf8');
  const workspaces = fs.readFileSync(WORKSPACES, 'utf8');
  const orm = fs.readFileSync(ORM, 'utf8');

  assert.match(
    gate,
    /pub async fn workspace_exists\(ctx: &AppContext, workspace_id: &str\) -> bool/,
    'the rule lives in the gate'
  );
  assert.match(
    gate,
    /pub fn refuse_unknown_workspace\(workspace_id: &str\) -> Response/,
    'and so does the refusal'
  );

  // The routes hold to it rather than to a copy of it.
  assert.match(
    workspaces,
    /use crate::controllers::gate::\{[\s\S]*?workspace_exists,/,
    'the routes of the workspaces hold to the rule'
  );
  assert.match(
    orm,
    /use crate::controllers::gate::\{[\s\S]*?workspace_exists,/,
    'and so do the routes of the ORM'
  );
  assert.doesNotMatch(
    workspaces,
    /async fn workspace_exists\(/,
    'and the routes of the workspaces hold no copy of it'
  );
  assert.doesNotMatch(
    orm,
    /pub async fn workspace_exists\(/,
    'and the routes of the ORM hold no copy of it'
  );
});

/**
 * The ORM of the core server asks too.
 *
 * The routes of the ORM did not ask — so a caller could read the
 * records of a workspace of its own making, and write into it.
 */
test('The ORM of the core server asks too', () => {
  const orm = fs.readFileSync(ORM, 'utf8');

  const asks = orm.match(/workspace_exists\(&ctx, /g);
  assert.ok(
    asks && asks.length >= 5,
    `every route of the ORM asks: ${JSON.stringify(asks)}`
  );
});
