import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { runArchitectureBoundaryCheck } from '../../tooling/boundary-check.ts';
import { runCraftDoctor } from '../../tooling/craft-doctor.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function walkTsx(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', '.git'].includes(entry.name)) continue;
      out.push(...walkTsx(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out;
}

test('100% @craft/ui consumer parity: zero legacy local UI shim imports remain in apps/web/src/', () => {
  const srcFiles = walkTsx(path.join(ROOT, 'apps', 'web', 'src'));
  const legacyRe =
    /from\s+['"][^'"]*(?:components\/primitives\/CraftPrimitives|components\/clm\/(?:SegmentedTabs|SectionHeader|SplitWorkspaceLayout|WorldKpiStrip)|design\/illustration\/CraftBrandMarks|\.\.\/primitives\/CraftPrimitives|\.\.\/clm\/(?:SegmentedTabs|SectionHeader|SplitWorkspaceLayout|WorldKpiStrip))['"]/;
  const offenders: string[] = [];

  for (const file of srcFiles) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    if (legacyRe.test(content)) {
      offenders.push(rel);
    }
  }

  assert.deepEqual(offenders, [], `Found legacy UI shim imports: ${offenders.join(', ')}`);

  const boundary = runArchitectureBoundaryCheck(ROOT);
  assert.equal(boundary.ok, true, boundary.errors.join('\n'));
});

test('Rust Ratatui TUI v2 has full Atomic Batch, Cartridge Marketplace, and Pipeline Resume parity with zero unsafe/unwrap', () => {
  const tuiDir = path.join(ROOT, 'apps', 'coding-agent', 'rust-tui', 'src');
  const mainRs = fs.readFileSync(path.join(tuiDir, 'main.rs'), 'utf8');
  const appRs = fs.readFileSync(path.join(tuiDir, 'app.rs'), 'utf8');
  const uiRs = fs.readFileSync(path.join(tuiDir, 'ui.rs'), 'utf8');
  const sseRs = fs.readFileSync(path.join(tuiDir, 'sse.rs'), 'utf8');

  // Verify zero unsafe and zero .unwrap() across all 4 TUI modules
  for (const [name, src] of [
    ['main.rs', mainRs],
    ['app.rs', appRs],
    ['ui.rs', uiRs],
    ['sse.rs', sseRs],
  ] as const) {
    assert.equal(/\bunsafe\s*\{/.test(src), false, `Found unsafe block in rust-tui/${name}`);
    assert.equal(/\.unwrap\(\)/.test(src), false, `Found .unwrap() in rust-tui/${name}`);
  }

  // Verify Atomic Batch, Cartridge Marketplace, and Pipeline Resume parity
  for (const symbol of [
    'patch_batches',
    'cartridge_catalog',
    'decide_selected_batch',
    'rollback_selected_batch',
    'install_selected_cartridge',
    'export_cartridge_seal',
    'resume_latest_pipeline',
    '/agent/batches/',
    '/cartridges/catalog',
    '/cartridges/install',
    '/cartridges/export',
    'summary.contains("batch.")',
  ]) {
    assert.ok(appRs.includes(symbol), `Missing Ratatui TUI parity symbol in app.rs: ${symbol}`);
  }

  for (const keyBinding of [
    "KeyCode::Char('A')",
    "KeyCode::Char('X')",
    "KeyCode::Char('R')",
    "KeyCode::Char('i')",
    "KeyCode::Char('e')",
    "KeyCode::Char('u')",
  ]) {
    assert.ok(mainRs.includes(keyBinding), `Missing Ratatui TUI keybinding in main.rs: ${keyBinding}`);
  }

  assert.ok(uiRs.includes('Atomic Multi-File Patch Batches'));
  assert.ok(uiRs.includes('Offline Cartridge Marketplace'));
});

test('Desktop Tauri v2 harness implements all 18 parity commands aligned 1-for-1 with Gateway /api/desktop/harness', () => {
  const desktopDir = path.join(ROOT, 'apps', 'desktop', 'src-tauri', 'src');
  const libRs = fs.readFileSync(path.join(desktopDir, 'lib.rs'), 'utf8');
  const bridgeRs = fs.readFileSync(path.join(desktopDir, 'agent_bridge.rs'), 'utf8');
  const outboxRs = fs.readFileSync(path.join(desktopDir, 'outbox.rs'), 'utf8');

  for (const [name, src] of [
    ['lib.rs', libRs],
    ['agent_bridge.rs', bridgeRs],
    ['outbox.rs', outboxRs],
  ] as const) {
    assert.equal(/\bunsafe\s*\{/.test(src), false, `Found unsafe block in desktop/${name}`);
    assert.equal(/\.unwrap\(\)/.test(src), false, `Found .unwrap() in desktop/${name}`);
  }

  // Extract commands array from Rust lib.rs
  const rustCmdBlock = /DESKTOP_HARNESS_COMMANDS:\s*&\[&str\]\s*=\s*&\[([\s\S]*?)\];/.exec(libRs);
  assert.ok(rustCmdBlock, 'Missing DESKTOP_HARNESS_COMMANDS in lib.rs');
  const rustCommands = Array.from(rustCmdBlock[1].matchAll(/"([^"]+)"/g)).map((m) => m[1]);
  assert.equal(rustCommands.length, 18, `Expected 18 Desktop commands, got ${rustCommands.length}`);

  // Extract commands array from Gateway controlPlaneRouter.ts /api/desktop/harness
  const routerSrc = fs.readFileSync(
    path.join(ROOT, 'apps', 'api', 'src', 'bridge', 'controlPlaneRouter.ts'),
    'utf8'
  );
  const harnessSection = /(?:fastify|router)\.get\('\/api\/desktop\/harness'[\s\S]*?commands:\s*\[([\s\S]*?)\]/.exec(
    routerSrc
  );
  assert.ok(harnessSection, 'Missing commands list in /api/desktop/harness');
  const gatewayCommands = Array.from(harnessSection[1].matchAll(/'([^']+)'/g)).map((m) => m[1]);

  assert.deepEqual(
    gatewayCommands,
    rustCommands,
    'Desktop Tauri v2 lib.rs commands and Gateway /api/desktop/harness commands must match 1-for-1'
  );

  for (const method of [
    'list_patch_batches',
    'stage_patch_batch',
    'approve_patch_batch',
    'reject_patch_batch',
    'rollback_patch_batch',
    'list_cartridge_catalog',
    'install_starter_cartridge',
    'export_cartridge_pack',
    'import_cartridge_pack',
    'resume_pipeline',
  ]) {
    assert.ok(
      bridgeRs.includes(`pub async fn ${method}`),
      `Missing DesktopAgentBridge parity method: ${method}`
    );
  }
});

test('11-pillar Polyglot Monorepo Doctor validates Sprint 5 3-surface, Zero Shims, Client SDK/UI, and Phase 2 Edge parity with 0 failures', () => {
  const report = runCraftDoctor({ rootDir: ROOT });
  assert.equal(report.failedCount, 0, JSON.stringify(report.checks, null, 2));
  assert.equal(report.checks.length, 11);
  const layerCheck = report.checks.find((c) => c.id === 'layer-boundaries');
  assert.equal(layerCheck?.status, 'pass');
  assert.ok(layerCheck?.summary.includes('100% @craft/ui consumer parity'));
  const rustCheck = report.checks.find((c) => c.id === 'rust-workspace');
  assert.equal(rustCheck?.status, 'pass');
  const desktopCheck = report.checks.find((c) => c.id === 'compute-desktop-parity');
  assert.equal(desktopCheck?.status, 'pass');
  const zeroShimsCheck = report.checks.find((c) => c.id === 'zero-legacy-shims');
  assert.equal(zeroShimsCheck?.status, 'pass');
  const sdkUiCheck = report.checks.find((c) => c.id === 'client-sdk-ui-parity');
  assert.equal(sdkUiCheck?.status, 'pass');
});
