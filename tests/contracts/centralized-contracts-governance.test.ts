import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  DESIGN_TOKENS_CONTRACT,
  ENV_SCHEMA_CONTRACT,
  SCHEMA_VERSION_CONTRACT,
  WORKSPACE_REGISTRY_CONTRACT,
  getContractParitySummary,
} from '../../packages/contracts/src/index.ts';
import { CRAFT_COLORS, CRAFT_IDENTITY } from '../../packages/theme/src/index.ts';
import {
  checkControlPlaneRouteParity,
  checkDataPlaneRouteParity,
  runArchitectureBoundaryCheck,
} from '../../tooling/boundary-check.ts';
import { scaffoldWorkspace } from '../../tooling/scaffold-workspace.ts';

const ROOT = process.cwd();

test('Pure Rust Core Server: apps/server has zero TypeScript files and local bridge lives in apps/api/src/bridge', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'apps', 'server', 'gateway-ts')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneRouter.ts')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneStore.ts')), true);
  assert.equal(fs.existsSync(path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'edgeSyncBridge.ts')), true);
});

test('3-Language SSOT Contract Parity (TS <-> Rust <-> Go) and Full API Route coverage', () => {
  const boundary = runArchitectureBoundaryCheck(ROOT);
  assert.deepEqual(boundary.errors, []);
  assert.equal(boundary.ok, true);

  const summary = getContractParitySummary();
  assert.equal(summary.registeredAppsCount, 9);
  // The registry SSOT now carries 16 shared packages (14 TypeScript + 2 Go).
  assert.equal(summary.registeredPackagesCount, 16);
  assert.equal(summary.registeredCratesCount, 8);
  assert.ok(summary.contractedEnvVarsCount >= 21);

  // Full API Route parity: Data Plane (44) + Control Plane Bridge (75)
  const dpParity = checkDataPlaneRouteParity(ROOT);
  assert.deepEqual(dpParity.missingFromContract, []);
  assert.deepEqual(dpParity.missingFromRouter, []);
  assert.ok(dpParity.mountedCount >= 44, `Expected >=44 data plane routes, got ${dpParity.mountedCount}`);

  const cpParity = checkControlPlaneRouteParity(ROOT);
  assert.deepEqual(cpParity.missingFromContract, []);
  assert.deepEqual(cpParity.missingFromRouter, []);
  assert.ok(cpParity.mountedCount >= 75, `Expected >=75 bridge routes, got ${cpParity.mountedCount}`);

  // Go embedded bundle matches root contracts byte-for-byte
  const goBundleDir = path.join(ROOT, 'apps', 'control-plane', 'internal', 'contracts', 'bundle');
  for (const [name, expectedHash] of Object.entries(SCHEMA_VERSION_CONTRACT.files)) {
    const goFile = path.join(goBundleDir, name);
    assert.ok(fs.existsSync(goFile), `Missing Go embedded contract: ${name}`);
    const actualHash = crypto.createHash('sha256').update(fs.readFileSync(goFile, 'utf8')).digest('hex');
    assert.equal(actualHash, expectedHash, `Go bundle checksum mismatch for ${name}`);
  }

  // Rust craft-contracts uses structured WorkflowStep (fixed schema bug) and craft-workflow projects world_slug
  const rustLib = fs.readFileSync(path.join(ROOT, 'crates', 'craft-contracts', 'src', 'lib.rs'), 'utf8');
  assert.ok(rustLib.includes('pub struct WorkflowStep'));
  assert.ok(rustLib.includes('pub steps: Vec<WorkflowStep>'));
  assert.equal(rustLib.includes('pub steps: Vec<String>'), false);

  const rustWf = fs.readFileSync(path.join(ROOT, 'crates', 'craft-workflow', 'src', 'lib.rs'), 'utf8');
  assert.ok(rustWf.includes('s.world_slug'));

  // Design Tokens SSOT drives @craft/theme directly
  assert.equal(CRAFT_COLORS.signalOrange, DESIGN_TOKENS_CONTRACT.colors.signalOrange);
  assert.equal(CRAFT_IDENTITY.tagline, DESIGN_TOKENS_CONTRACT.identity.tagline);

  // Env Schema contains zero secret client-prefixed variables
  for (const v of ENV_SCHEMA_CONTRACT.variables) {
    if (v.sensitivity === 'secret') {
      assert.equal(v.key.startsWith('VITE_'), false);
      assert.equal(v.key.startsWith('NEXT_PUBLIC_'), false);
    }
  }
});

test('Centralized Workspace Scaffolder creates compliant web, Go service, and tiered package with manifest & registry sync', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-scaffold-test-'));
  try {
    // Seed minimal contracts/workspace-registry.json into temp sandbox
    fs.mkdirSync(path.join(tmpRoot, 'contracts'), { recursive: true });
    fs.copyFileSync(
      path.join(ROOT, 'contracts', 'workspace-registry.json'),
      path.join(tmpRoot, 'contracts', 'workspace-registry.json')
    );

    // 1. Scaffold a new Next.js Web App (surface-web with strict UI governance)
    const webRes = scaffoldWorkspace({
      rootDir: tmpRoot,
      kind: 'web',
      name: 'admin-portal',
      owner: 'team-admin',
      port: 3020,
    });
    assert.equal(webRes.id, '@craft/admin-portal');
    assert.equal(webRes.workspacePath, 'apps/admin-portal');
    assert.equal(webRes.registeredInRegistry, true);
    const webPage = fs.readFileSync(path.join(tmpRoot, 'apps/admin-portal/app/page.tsx'), 'utf8');
    assert.ok(webPage.includes("from '@craft/ui'"));
    assert.ok(webPage.includes("from '@craft/theme'"));
    const webManifest = JSON.parse(
      fs.readFileSync(path.join(tmpRoot, 'apps/admin-portal/craft.manifest.json'), 'utf8')
    ) as { category: string; strictUiGovernance: boolean; owner: string };
    assert.equal(webManifest.category, 'surface-web');
    assert.equal(webManifest.strictUiGovernance, true);
    assert.equal(webManifest.owner, 'team-admin');

    // 2. Scaffold a new Go Control Service
    const goRes = scaffoldWorkspace({
      rootDir: tmpRoot,
      kind: 'service-go',
      name: 'billing-cp',
      owner: 'team-billing',
      port: 8095,
    });
    assert.equal(goRes.id, '@craft/billing-cp');
    assert.ok(fs.existsSync(path.join(tmpRoot, 'apps/billing-cp/go.mod')));
    assert.ok(fs.existsSync(path.join(tmpRoot, 'apps/billing-cp/craft.manifest.json')));

    // 3. Scaffold a new Tier-2 Shared Package
    const pkgRes = scaffoldWorkspace({
      rootDir: tmpRoot,
      kind: 'package',
      name: 'analytics-sdk',
      owner: 'team-data',
      tier: 2,
    });
    assert.equal(pkgRes.id, '@craft/analytics-sdk');
    assert.equal(pkgRes.workspacePath, 'packages/analytics-sdk');
    const pkgManifest = JSON.parse(
      fs.readFileSync(path.join(tmpRoot, 'packages/analytics-sdk/craft.manifest.json'), 'utf8')
    ) as { tier: number; kind: string };
    assert.equal(pkgManifest.kind, 'package');
    assert.equal(pkgManifest.tier, 2);

    // 4. Verify registry grew accurately and rejects duplicate / invalid names
    const updatedReg = JSON.parse(
      fs.readFileSync(path.join(tmpRoot, 'contracts', 'workspace-registry.json'), 'utf8')
    ) as typeof WORKSPACE_REGISTRY_CONTRACT;
    assert.equal(updatedReg.apps.length, WORKSPACE_REGISTRY_CONTRACT.apps.length + 2);
    assert.equal(updatedReg.packages.length, WORKSPACE_REGISTRY_CONTRACT.packages.length + 1);

    assert.throws(
      () => scaffoldWorkspace({ rootDir: tmpRoot, kind: 'web', name: 'admin-portal', owner: 'team-admin' }),
      /already exists/
    );
    assert.throws(
      () => scaffoldWorkspace({ rootDir: tmpRoot, kind: 'web', name: 'Bad_Name!', owner: 'team-admin' }),
      /Invalid workspace name/
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
