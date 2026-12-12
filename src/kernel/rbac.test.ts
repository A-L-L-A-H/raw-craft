import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canRoleAccessWorld,
  getWorldAccessPolicy,
  listSensitiveWorldSlugs,
  resolveBlueprintArchetype,
} from './rbac.ts';
import { ALL_99_WORLDS } from '../app/world/bellumRegistry.ts';

test('RBAC blocks Engineers and Operators from privileged finance/payroll/IAM worlds while allowing Admin & Director', () => {
  for (const slug of ['payroll-mint', 'tax-bureau', 'identity-keep', 'capital-desk', 'boardroom']) {
    const policy = getWorldAccessPolicy(slug);
    assert.equal(policy.sensitivity, 'privileged');
    assert.equal(canRoleAccessWorld('Admin', slug, 'read').allowed, true);
    assert.equal(canRoleAccessWorld('Admin', slug, 'write').allowed, true);
    assert.equal(canRoleAccessWorld('Director', slug, 'write').allowed, true);
    assert.equal(canRoleAccessWorld('Engineer', slug, 'read').allowed, false);
    assert.equal(canRoleAccessWorld('Engineer', slug, 'write').allowed, false);
    assert.equal(canRoleAccessWorld('Operator', slug, 'read').allowed, false);
  }
});

test('RBAC allows Engineers read access on restricted financial ledgers but blocks writes, while permitting SecOps writes', () => {
  assert.equal(canRoleAccessWorld('Engineer', 'billing-mint', 'read').allowed, true);
  assert.equal(canRoleAccessWorld('Engineer', 'billing-mint', 'write').allowed, false);
  assert.equal(canRoleAccessWorld('Director', 'billing-mint', 'write').allowed, true);
  assert.equal(canRoleAccessWorld('Engineer', 'secops-watch', 'write').allowed, true);
  assert.equal(canRoleAccessWorld('Operator', 'secops-watch', 'write').allowed, false);
});

test('Every single one of the 99 Worlds resolves to a valid blueprint archetype and consistent access policy', () => {
  const archetypes = new Set<string>();
  for (const w of ALL_99_WORLDS) {
    const arch = resolveBlueprintArchetype(w.slug);
    archetypes.add(arch);
    const pol = getWorldAccessPolicy(w.slug);
    assert.ok(['standard', 'restricted', 'privileged'].includes(pol.sensitivity));
  }
  assert.equal(archetypes.size, 9);
  assert.ok(listSensitiveWorldSlugs().length >= 15);
});
