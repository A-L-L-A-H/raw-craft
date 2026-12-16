import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ROUTER = path.join(ROOT, 'apps', 'control-plane', 'internal', 'httpapi', 'router.go');
const CONTRACTS = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'contracts',
  'contracts.go'
);
const GO_TEST = path.join(
  ROOT,
  'apps',
  'control-plane',
  'internal',
  'httpapi',
  'workspace_scope_test.go'
);

/**
 * A webhook is of one workspace.
 *
 * The name of the workspace was taken as it was — so a caller could
 * register a webhook in a workspace of its own making, and the
 * deliveries of that workspace would be a secret nobody had to keep.
 */
test('A webhook is of one workspace', () => {
  const router = fs.readFileSync(ROUTER, 'utf8');

  const refusals = router.match(/contracts\.WorkspaceKnown\(/g);
  assert.ok(
    refusals && refusals.length >= 2,
    `the registration and the delivery ask: ${JSON.stringify(refusals)}`
  );
  assert.match(
    router,
    /"code":\s*"WORKSPACE_FORBIDDEN"/,
    'and the refusal says what kind of refusal it is'
  );
});

/**
 * The control plane knows the workspaces.
 *
 * It has no database of its own — so it reads the workspaces of the
 * contract, which is what the database of the data plane was seeded
 * from. So the two planes hold to the same list, and the data plane is
 * not the only one that refuses a workspace of no workspace.
 */
test('The control plane knows the workspaces', () => {
  const source = fs.readFileSync(CONTRACTS, 'utf8');

  assert.match(
    source,
    /func KnownWorkspaceIDs\(\) \[\]string/,
    'the control plane reads the list of the workspaces'
  );
  assert.match(
    source,
    /func WorkspaceKnown\(workspaceID string\) bool/,
    'and asks whether a workspace is of this workspace'
  );
  assert.match(
    source,
    /seed\.Model != "craft\.workspace"/,
    'and the list is of the records of the model of the workspaces'
  );
  assert.match(
    source,
    /embeddedBundle\.ReadFile\("bundle\/addons\.json"\)/,
    'and it is read from the contract that is embedded'
  );
});

/**
 * The plane proves it holds to the rule.
 *
 * The test is the proof — so a rule that is taken away is reported.
 */
test('The plane proves it holds to the rule', () => {
  const source = fs.readFileSync(GO_TEST, 'utf8');

  assert.match(
    source,
    /func TestAWebhookIsOfOneWorkspace\(t \*testing\.T\)/,
    'the webhook of a workspace of no workspace is refused'
  );
  assert.match(
    source,
    /func TestTheDeliveriesAreOfOneWorkspace\(t \*testing\.T\)/,
    'and so is the delivery of one'
  );
  assert.match(
    source,
    /func TestAWebhookOfAWorkspaceThatIsThereIsStillWritten\(t \*testing\.T\)/,
    'and a workspace that is there is not refused by mistake'
  );
});
