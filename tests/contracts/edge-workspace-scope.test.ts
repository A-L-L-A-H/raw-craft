import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { isKnownWorkspaceId, knownWorkspaceIds } from '../../packages/contracts/src/index.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WORKER = path.join(ROOT, 'apps', 'edge-cloudflare', 'src', 'worker.ts');
const CONTRACTS = path.join(ROOT, 'packages', 'contracts', 'src', 'index.ts');

/**
 * A webhook is of one workspace.
 *
 * The name of the workspace was taken as it was — so a caller could
 * register a webhook in a workspace of its own making, and the
 * deliveries of that workspace would be a secret nobody had to keep.
 */
test('A webhook is of one workspace', () => {
  const worker = fs.readFileSync(WORKER, 'utf8');

  const refusals = worker.match(/isKnownWorkspaceId\(/g);
  assert.ok(
    refusals && refusals.length >= 2,
    `the registration and the delivery ask: ${JSON.stringify(refusals)}`
  );
  assert.match(
    worker,
    /code: 'WORKSPACE_FORBIDDEN'/,
    'and the refusal says what kind of refusal it is'
  );
});

/**
 * The planes read the same list of the workspaces.
 *
 * The edge worker and the control plane have no database of their own —
 * so they read the workspaces of the contract, which is what the
 * database of the data plane was seeded from. So a workspace of no
 * workspace is refused the same way in every plane.
 */
test('The planes read the same list of the workspaces', () => {
  const source = fs.readFileSync(CONTRACTS, 'utf8');

  assert.match(
    source,
    /export function knownWorkspaceIds\(\): string\[\]/,
    'the list is read from the contract'
  );
  assert.match(
    source,
    /seed\.model !== 'craft\.workspace'/,
    'and it is of the records of the model of the workspaces'
  );

  // And the list holds the workspaces the workspace holds.
  const ids = knownWorkspaceIds();
  assert.ok(ids.length > 0, 'the contract holds the workspaces');
  for (const id of ids) {
    assert.ok(isKnownWorkspaceId(id), `the workspace ${id} is of this workspace`);
  }
  assert.equal(
    isKnownWorkspaceId('ws-not-this-one'),
    false,
    'a workspace of no workspace is not of this workspace'
  );
  assert.equal(isKnownWorkspaceId(''), false, 'no name is not the name of a workspace');
});
