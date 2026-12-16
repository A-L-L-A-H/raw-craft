import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WORKSPACES = path.join(ROOT, 'apps', 'server', 'src', 'controllers', 'workspaces.rs');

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
  const withBody = source.match(
    /workspace_of\(&query, Some\(&[a-z_]+\)\)/g
  );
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

  assert.match(
    source,
    /async fn workspace_exists\(ctx: &AppContext, workspace_id: &str\) -> bool/,
    'the core server asks whether the workspace is there'
  );
  assert.match(
    source,
    /fn refuse_unknown_workspace\(workspace_id: &str\) -> Response/,
    'and refuses one that is of no workspace'
  );
  assert.match(
    source,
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
  const source = fs.readFileSync(WORKSPACES, 'utf8');

  assert.match(
    source,
    /engine\.read\("craft\.workspace", workspace_id, None\)/,
    'the workspace is read by its own key'
  );
  assert.doesNotMatch(
    source,
    /filters: vec!\[\("id"\.to_string\(\), json!\(workspace_id\)\)\]/,
    'and not by a filter of a field the model does not declare'
  );
});
