import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const API_SRC = path.join(ROOT, 'apps', 'api', 'src');

/**
 * Every path that writes asks which workspace it writes to.
 *
 * A route that writes was checked — every route that names a workspace
 * refuses a workspace that does not exist.
 *
 * But a route is not the only way in. The path of the sync writes the
 * records too — and it read the workspace of the body, and that name
 * never went through the guard. So one push could rename the workspace
 * of another tenant, delete it, or make a new one — and every gate that
 * existed was about the routes.
 *
 * So the gate holds the paths that write, and not only the routes.
 */

/**
 * The places that write a record, and the workspace each of them names.
 *
 * The pattern is the call of the ORM — and the workspace that goes with
 * it. A call that does not name a workspace writes a record that belongs
 * to no workspace, or to one that was never asked about.
 */
const WRITE_CALLS: Array<{
  /** Where the call is. */
  file: string;
  /** The call, and the workspace that goes with it. */
  pattern: RegExp;
  /** What the call has to name. */
  mustName: RegExp;
  /** What the call has to have been asked about. */
  mustBeAsked: RegExp;
}> = [
  {
    file: 'bridge/controlPlaneStore.ts',
    // The record of a mutation is written with the workspace of the
    // mutation — and the mutation names it.
    pattern: /this\.orm\?\.(write|create|unlink)\(([^;]*?)\);/g,
    mustName: /workspaceId|mut\.workspaceId/,
    mustBeAsked: /isWorkspaceScoped|workspace_exists|refuseUnknownWorkspace/,
  },
  {
    file: 'plugins/marketplaceRoutes.ts',
    pattern: /db\.orm\.(write|create|unlink)\(([^;]*?)\);/g,
    mustName: /workspaceId/,
    mustBeAsked: /isKnownWorkspace|refuseUnknownWorkspace|scopeWorkspace/,
  },
];

/**
 * The path of the sync asks about the workspace before it writes.
 *
 * The sync path is the one that was missed — because it is not a route,
 * and every gate was about routes.
 */
test('The path of the sync asks about the workspace before it writes', () => {
  const source = fs.readFileSync(
    path.join(API_SRC, 'bridge', 'controlPlaneStore.ts'),
    'utf8'
  );

  // The model that is not of a workspace is refused — so a device
  // cannot change the workspace of another tenant.
  assert.match(
    source,
    /isWorkspaceScoped\(model\)/,
    'the sync path asks whether the model is of a workspace'
  );
  assert.match(
    source,
    /a device may not change it/,
    'and refuses the model that is not'
  );

  // And the workspace of the record is the one the caller named — and
  // not one the body carried.
  const applyStart = source.indexOf('applyMutationToRecords');
  assert.ok(applyStart > 0, 'the path of the mutations is there');
  const apply = source.slice(applyStart);
  const beforeTheOperation = apply.slice(0, apply.indexOf('const op ='));
  assert.ok(
    !/payload\s*\.\s*get\s*\(\s*["']workspace_id["']\s*\)/.test(beforeTheOperation),
    'and the body is not read for a workspace — the caller names it'
  );
});

/**
 * The calls that write a record name the workspace they write to.
 *
 * So a record cannot be written into a workspace that was never asked
 * about — by any path, and not only by a route.
 */
test('The calls that write a record name the workspace they write to', () => {
  const problems: string[] = [];

  for (const probe of WRITE_CALLS) {
    const file = path.join(API_SRC, probe.file);
    assert.ok(fs.existsSync(file), `${probe.file} exists`);
    const source = fs.readFileSync(file, 'utf8');
    const lines = source.split('\n');

    let match: RegExpExecArray | null;
    probe.pattern.lastIndex = 0;
    while ((match = probe.pattern.exec(source)) !== null) {
      const startLine = source.slice(0, match.index).split('\n').length;
      const call = match[0];

      if (!probe.mustName.test(call)) {
        problems.push(
          `${probe.file}:${startLine} ${call.slice(0, 90).replace(/\s+/g, ' ')} — it does not name the workspace`
        );
      }
    }
  }

  assert.deepEqual(
    problems,
    [],
    `every call that writes names the workspace: ${problems.join(' | ')}`
  );
});

/**
 * The path of the sync refuses a model that is not of a workspace.
 *
 * The workspace itself is such a model — and it belongs to the server,
 * and not to any device of it. So a mutation of a device cannot change
 * it, and the guard is in the path that writes.
 */
test('The path of the sync refuses a model that is not of a workspace', () => {
  const source = fs.readFileSync(
    path.join(API_SRC, 'bridge', 'controlPlaneStore.ts'),
    'utf8'
  );

  // The guard is before the write — so the record is not written and
  // then refused.
  const applyStart = source.indexOf('applyMutationToRecords');
  const apply = source.slice(applyStart);
  const guardAt = apply.indexOf('isWorkspaceScoped(model)');
  const writeAt = apply.indexOf('this.orm?.write(');

  assert.ok(guardAt > 0, 'the guard is there');
  assert.ok(writeAt > 0, 'the write is there');
  assert.ok(
    guardAt < writeAt,
    'and the guard comes before the write — so nothing is written and then refused'
  );
});
