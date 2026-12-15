import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { allowlistedCheckNames } from '../../apps/coding-agent/ts-cli/src/toolSandbox.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const ROUTER = path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneRouter.ts');

/**
 * The names of the checks are named in one place.
 *
 * The list was written out again in the routes that take a check — so a
 * check of the allowlist was refused by the route, and a check of the
 * route was refused by the sandbox.
 */
test('The names of the checks are named in one place', () => {
  const source = fs.readFileSync(ROUTER, 'utf8');

  // The route that saves the policy.
  const policyRoute = source.slice(
    source.indexOf("fastify.put('/api/control-plane/policy'"),
    source.indexOf("fastify.put('/api/control-plane/policy'") + 2500
  );
  assert.match(
    policyRoute,
    /isAllowlistedCheckName\(String\(c\)\)/,
    'the policy takes the checks of the allowlist'
  );

  // The route that runs the verifier.
  const verifyRoute = source.slice(
    source.indexOf('agent/verify'),
    source.indexOf('agent/verify') + 2500
  );
  assert.match(
    verifyRoute,
    /allowlistedCheckNames\(\) as AllowlistedCheckName\[\]/,
    'and so does the verifier'
  );
});

/**
 * The list of the checks is not written out again.
 *
 * A list that is written out again is a list that drifts — and the two
 * of them drift apart the moment a check is added to one of them.
 */
test('The list of the checks is not written out again', () => {
  const source = fs.readFileSync(ROUTER, 'utf8');

  assert.doesNotMatch(
    source,
    /'lint',\s*\n\s*'boundaries',\s*\n\s*'brain_verify'/,
    'the list of the checks is not written out in the routes'
  );
  assert.doesNotMatch(
    source,
    /\['lint', 'boundaries', 'brain_verify', 'contracts_test'\]/,
    'and it is not written out on one line either'
  );
});

/**
 * The names of the allowlist are the names the sandbox knows.
 */
test('The names of the allowlist are the names the sandbox knows', () => {
  const names = allowlistedCheckNames();

  assert.ok(names.length > 0, 'the allowlist has names');
  assert.ok(names.includes('lint'), 'and it holds the checks of the workspace');
  assert.ok(names.includes('boundaries'), 'and the gates');
});
