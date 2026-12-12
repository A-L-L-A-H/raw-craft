import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CraftComputeBridge } from '@craft/compute-bridge';
import { createCraftKernel } from '@craft/addons';
import {
  ALL_99_WORLDS,
  canRoleAccessWorld,
  computeContinentCoverage,
  UNIVERSE_WORLDS,
} from '@craft/kernel';
import { runArchitectureBoundaryCheck } from '../../tooling/boundary-check.ts';
import { runCraftDoctor } from '../../tooling/craft-doctor.ts';

const ROOT = process.cwd();

test('zero reverse-imports into src/ across ALL registered shared packages in packages/*', () => {
  const packagesDir = path.join(ROOT, 'packages');
  const pkgDirs = fs
    .readdirSync(packagesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  // The expected count is derived from the workspace registry SSOT so adding a
  // shared package does not require editing this contract test.
  const registry = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'workspace-registry.json'), 'utf8')
  ) as { packages?: Array<{ path: string }> };
  const registeredCount = (registry.packages ?? []).filter((p) =>
    p.path.startsWith('packages/')
  ).length;

  assert.equal(
    pkgDirs.length,
    registeredCount,
    `Expected ${registeredCount} shared packages (per workspace registry), got ${pkgDirs.length}`
  );

  const boundary = runArchitectureBoundaryCheck(ROOT);
  const reverseViolations = boundary.errors.filter((e) =>
    e.includes('Reverse-dependency violation')
  );
  assert.deepEqual(reverseViolations, [], `Reverse imports found: ${reverseViolations.join('; ')}`);
});

test('@craft/kernel and @craft/addons load all 99 Worlds and every registered Add-On without src/ back-refs', () => {
  assert.equal(UNIVERSE_WORLDS.length, 27);
  assert.equal(ALL_99_WORLDS.length, 99);

  const kernel = createCraftKernel();
  // craft.base + craft.addon_i18n + the 99 World add-ons.
  assert.equal(kernel.listAddons().length, 101);
  assert.deepEqual(kernel.verifyDependencies(), []);

  const coverage = computeContinentCoverage(['headquarters', 'garage', 'exchange'], []);
  assert.equal(coverage.length, 3);
  assert.equal(coverage[0].activeCount, 2);

  const payrollCheck = canRoleAccessWorld('Operator', 'payroll-mint', 'write');
  assert.equal(payrollCheck.allowed, false);
});

test('CraftComputeBridge executes all 6 deterministic Rust-parity kernels cleanly', async () => {
  const bridge = new CraftComputeBridge({ rustEngineUrl: '' });
  assert.equal(bridge.getMode(), 'ts-parity-fallback');
  assert.equal(bridge.listSupportedEndpoints().length, 7);

  const health = await bridge.checkHealth();
  assert.equal(health.status, 'ok');
  assert.equal(health.activeEngine, 'ts-parity-fallback');
  assert.equal(health.endpoints.length, 7);

  const rbacDeny = await bridge.evaluateRbac({
    role: 'Operator',
    worldSlug: 'payroll-mint',
    mode: 'write',
  });
  assert.equal(rbacDeny.allowed, false);
  assert.equal(rbacDeny.sensitivity, 'privileged');

  const rbacAllow = await bridge.evaluateRbac({
    role: 'Admin',
    worldSlug: 'payroll-mint',
    mode: 'write',
  });
  assert.equal(rbacAllow.allowed, true);

  const wf = await bridge.buildWorkflowPlan('A');
  assert.ok(wf);
  assert.equal(wf.code, 'A');
  assert.equal(wf.acyclic, true);
  assert.ok(wf.steps.length >= 2);

  const graph = await bridge.analyzeConstellation(
    [
      { from: 'mission-yard', to: 'garage' },
      { from: 'garage', to: 'circuit-lab' },
    ],
    { garage: 3, 'circuit-lab': 1 }
  );
  assert.equal(graph.scores[0].worldSlug, 'garage');
  assert.equal(graph.scores[0].riskScore, 2 * 1.25 + 3 * 3.5);

  const suite = await bridge.runParitySelfTest();
  assert.equal(suite.allPassed, true);
  assert.equal(suite.kernels.length, 6);
  for (const kernel of suite.kernels) {
    assert.equal(kernel.passed, true, `Kernel ${kernel.id} failed: ${kernel.summary}`);
  }
});

test('Desktop Tauri v2 local harness is modularized with zero unsafe/unwrap and local CSP parity', () => {
  const desktopSrc = path.join(ROOT, 'apps', 'desktop', 'src-tauri', 'src');
  for (const mod of ['lib.rs', 'outbox.rs', 'agent_bridge.rs']) {
    const file = path.join(desktopSrc, mod);
    assert.equal(fs.existsSync(file), true, `Missing ${mod}`);
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes('unsafe '), false, `${mod} must not contain unsafe blocks`);
    assert.equal(content.includes('.unwrap()'), false, `${mod} must not call .unwrap()`);
  }

  const confPath = path.join(ROOT, 'apps', 'desktop', 'src-tauri', 'tauri.conf.json');
  const conf = JSON.parse(fs.readFileSync(confPath, 'utf8')) as {
    app?: { security?: { csp?: string } };
  };
  const csp = conf.app?.security?.csp ?? '';
  assert.ok(csp.includes('http://localhost:3000'), 'CSP must allow local gateway localhost:3000');
  assert.ok(csp.includes('http://localhost:4000'), 'CSP must allow local Rust Compute localhost:4000');
});

test('Polyglot Monorepo Doctor reports 8+ diagnostic pillars with 0 failures', () => {
  const report = runCraftDoctor({ rootDir: ROOT });
  assert.ok(report.checks.length >= 8, `Expected >= 8 Doctor pillars, got ${report.checks.length}`);
  assert.equal(
    report.failedCount,
    0,
    `Doctor failures: ${report.checks
      .filter((c) => c.status === 'fail')
      .map((c) => `${c.id}: ${c.summary}`)
      .join(' | ')}`
  );
  const parityPillar = report.checks.find((c) => c.id === 'compute-desktop-parity');
  assert.ok(parityPillar);
  assert.equal(parityPillar.status, 'pass');
});
