import assert from 'node:assert/strict';
import test from 'node:test';
import { RBAC_CONTRACT } from '../../packages/contracts/src/index.ts';
import { canRoleAccessWorld } from '../../packages/kernel/src/rbac.ts';

/**
 * Every world, every role and both ways are answered the way the contract
 * says.
 *
 * The shared vectors held a handful of cases — so a policy that the
 * contract declared closed could be answered open by the engine, and the
 * vectors would not have said so.
 */
test('Every world, every role and both ways are answered the way the contract says', () => {
  const roles = RBAC_CONTRACT.roles as string[];
  assert.ok(roles.length >= 5, 'the contract names the roles of the workspace');
  assert.ok(
    RBAC_CONTRACT.policies.length > 50,
    'the contract holds the policy of every world'
  );

  let checked = 0;
  for (const policy of RBAC_CONTRACT.policies) {
    for (const role of roles) {
      for (const mode of ['read', 'write'] as const) {
        const allowedList =
          mode === 'read' ? policy.allowedReadRoles : policy.allowedWriteRoles;
        const expected =
          policy.sensitivity.toLowerCase() === 'standard'
            ? true
            : allowedList.some((listed) => listed.toLowerCase() === role.toLowerCase());

        const decision = canRoleAccessWorld(role, policy.worldSlug, mode);
        assert.equal(
          decision.allowed,
          expected,
          `the role ${role} ${mode} of ${policy.worldSlug} is answered ${decision.allowed}`
        );
        checked += 1;
      }
    }
  }

  assert.ok(checked > 500, `every combination of the contract was checked: ${checked}`);
});

/**
 * A role that is written in another case is the same role.
 *
 * The Rust engine compares it without regard to its case, and so does
 * the compute bridge — so a role of "admin" is the role of "Admin", and
 * a role that was locked out of a world it belongs to is not locked out
 * any more.
 */
test('A role that is written in another case is the same role', () => {
  for (const policy of RBAC_CONTRACT.policies) {
    if (policy.sensitivity.toLowerCase() === 'standard') continue;
    for (const role of RBAC_CONTRACT.roles) {
      for (const mode of ['read', 'write'] as const) {
        const allowedList =
          mode === 'read' ? policy.allowedReadRoles : policy.allowedWriteRoles;
        const expected = allowedList.some(
          (listed) => listed.toLowerCase() === role.toLowerCase()
        );
        const decision = canRoleAccessWorld(role.toLowerCase(), policy.worldSlug, mode);
        assert.equal(
          decision.allowed,
          expected,
          `the role ${role} written in another case ${mode} of ${policy.worldSlug}`
        );
      }
    }
  }
});
