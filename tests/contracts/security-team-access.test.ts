import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { canRoleAccessWorld, getWorldAccessPolicy } from '../../packages/kernel/src/rbac.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CONTRACTS = path.join(ROOT, 'contracts', 'rbac-policies.json');
const TYPES = path.join(ROOT, 'packages', 'kernel', 'src', 'types.ts');

/**
 * The security operations team has to be able to watch the security.
 *
 * The role of the security operations team was in the contract of the
 * access rules, but it was in no list of any world — so the team could
 * read no world at all, not even the watchtower it is there to watch, and
 * not even the citadel that holds the access rules of the workspace.
 */
test('The security team may watch the security of the workspace', () => {
  for (const world of [
    'secops-watch',
    'guardian-citadel',
    'guardrail-gate',
    'risk-bastion',
  ]) {
    assert.equal(
      canRoleAccessWorld('SecOps', world, 'read').allowed,
      true,
      `the security team may read '${world}'`
    );
    assert.equal(
      canRoleAccessWorld('SecOps', world, 'write').allowed,
      true,
      `the security team may change '${world}'`
    );
  }
});

/**
 * The security team has no business in the money.
 */
test('The security team may not touch the money or the contracts', () => {
  for (const world of ['treasury', 'payroll-mint', 'boardroom', 'legal-hall']) {
    assert.equal(
      canRoleAccessWorld('SecOps', world, 'read').allowed,
      false,
      `the security team may not read '${world}'`
    );
    assert.equal(
      canRoleAccessWorld('SecOps', world, 'write').allowed,
      false,
      `the security team may not change '${world}'`
    );
  }
});

/**
 * Every role of the contract may read a world it is allowed to read.
 *
 * A role that is in the contract of the access rules but in no list of any
 * world can do nothing at all — and the routes that only that role may
 * call become unreachable.
 */
test('Every role of the contract can read a world it is allowed to read', () => {
  const contract = JSON.parse(fs.readFileSync(CONTRACTS, 'utf8')) as {
    roles: string[];
    policies: Array<{
      worldSlug: string;
      sensitivity: string;
      allowedReadRoles: string[];
      allowedWriteRoles: string[];
    }>;
  };

  const closed = contract.policies.filter(
    (policy) => policy.sensitivity !== 'standard'
  );
  assert.ok(closed.length > 0, 'the contract holds worlds that are closed');

  // The base role reads the open worlds and nothing else — that is what it
  // is for. Every other role is a role that was given a responsibility,
  // and a role that can do nothing at all is a role that was forgotten.
  for (const role of contract.roles.filter((name) => name !== 'Operator')) {
    const readable = closed.filter((policy) =>
      policy.allowedReadRoles.includes(role)
    );
    assert.ok(
      readable.length > 0,
      `the role '${role}' may read no world that is closed — it can do nothing at all`
    );
  }
});

/**
 * The types have to know the roles the runtime carries.
 *
 * The role of the security operations team comes from the identity
 * provider, so a caller whose role came from there was a caller the types
 * did not know.
 */
test('The types know every role the runtime carries', () => {
  const source = fs.readFileSync(TYPES, 'utf8');

  const contract = JSON.parse(fs.readFileSync(CONTRACTS, 'utf8')) as {
    roles: string[];
  };

  for (const role of contract.roles) {
    assert.match(
      source,
      new RegExp(`role:([^;]*'${role}'[^;]*);`),
      `the type of the role of an operator carries '${role}'`
    );
  }
});

/**
 * The policy of a world says who may read it.
 */
test('The policy of a world names the roles that may read it', () => {
  const policy = getWorldAccessPolicy('secops-watch');
  assert.ok(
    policy.allowedReadRoles.includes('SecOps'),
    'the watchtower may be read by the security team'
  );
  assert.ok(
    policy.allowedWriteRoles.includes('SecOps'),
    'the watchtower may be changed by the security team'
  );
});
