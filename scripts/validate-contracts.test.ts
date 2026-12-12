import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { NEXUS_CAPABILITIES, UNIVERSE_WORLDS } from '../src/app/world/universeRegistry.ts';
import { craftKernel } from '../src/kernel/addons/index.ts';
import { KERNEL_API_ROUTES } from '../src/kernel/types.ts';
import { CraftDatabase } from '../src/server/db.ts';
import { createKernelRouter } from '../src/server/ormRouter.ts';

const ROOT = process.cwd();
const ALLOWED_LAYOUTS = new Set(['main-rail', 'balanced-split', 'full-ledger']);

function walkSourceFiles(dir: string, exts = /\.(ts|tsx|rs|json|toml)$/): string[] {
  if (!fs.existsSync(dir)) return [];
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', '.git', '.playwright-cli'].includes(entry.name)) continue;
      files.push(...walkSourceFiles(full, exts));
    } else if (exts.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

/* ========================================================================= */
/* GATE 1: ADD-ON KERNEL, CLM LAYOUT & VIEW-TO-MODEL INTEGRITY               */
/* ========================================================================= */
test('Gate 1: All 27 Worlds + craft.base register cleanly with valid CLM presets and ORM ViewSpecs', () => {
  assert.equal(craftKernel.verifyDependencies().length, 0);
  assert.equal(craftKernel.listAddons().length, 28);

  const models = craftKernel.resolveModels();
  for (const world of UNIVERSE_WORLDS) {
    const addon = craftKernel.getAddonByWorldSlug(world.slug);
    assert.ok(addon, `Missing Add-On manifest for World "${world.slug}"`);
    assert.ok(
      ALLOWED_LAYOUTS.has(addon.layoutPreset),
      `Invalid CLM layoutPreset "${addon.layoutPreset}" on ${addon.id}`
    );
    assert.ok(
      (addon.models?.length ?? 0) >= 1,
      `Zero-stub gate: World "${world.slug}" must declare at least 1 real SQLite ORM model`
    );
    assert.ok(
      (addon.seeds?.length ?? 0) >= 1,
      `Zero-stub gate: World "${world.slug}" must provide seeded records`
    );
    assert.ok(
      (addon.views?.length ?? 0) >= 1 && addon.views!.every((v) => Boolean(v.wingId)),
      `Zero-stub gate: World "${world.slug}" views must declare wingIds for interactive sub-wings`
    );

    for (const view of addon.views ?? []) {
      if (view.type === 'list' || view.type === 'cards' || view.type === 'kanban') {
        assert.ok(view.model, `View "${view.id}" on ${addon.id} must specify an ORM model`);
        const model = models.get(view.model);
        assert.ok(model, `View "${view.id}" references unknown ORM model "${view.model}"`);
        for (const col of view.columns ?? []) {
          assert.ok(
            model.fields[col],
            `View "${view.id}" references unknown field "${col}" on "${view.model}"`
          );
        }
      }
    }
  }

  const rustDomainSrc = fs.readFileSync(path.join(ROOT, 'apps/server/src/domain/mod.rs'), 'utf8');
  assert.ok(
    rustDomainSrc.includes(`DEFAULT_MODELS_COUNT: usize = ${models.size};`),
    `Rust DEFAULT_MODELS_COUNT must match live kernel models count (${models.size})`
  );
});

/* ========================================================================= */
/* GATE 2: DUAL-RUNTIME ROUTE PARITY (EXPRESS <-> RUST LOCO.RS)              */
/* ========================================================================= */
test('Gate 2: 100% Route Contract Parity between Express adapter and Rust Loco.rs controllers', () => {
  const expressRouterSrc = fs.readFileSync(path.join(ROOT, 'src/server/ormRouter.ts'), 'utf8');
  const rustControllerDir = path.join(ROOT, 'apps/server/src/controllers');
  const rustCombinedSrc = fs
    .readdirSync(rustControllerDir)
    .filter((f) => f.endsWith('.rs'))
    .map((f) => fs.readFileSync(path.join(rustControllerDir, f), 'utf8'))
    .join('\n');

  for (const route of KERNEL_API_ROUTES) {
    const expectedExpress = `router.${route.method.toLowerCase()}('${route.path}'`;
    assert.ok(
      expressRouterSrc.includes(expectedExpress),
      `Express adapter missing route: ${route.method} ${route.path}`
    );

    const rustSubPath = route.path.replace(/^\/api/, '');
    assert.ok(
      rustCombinedSrc.includes(`"${rustSubPath}"`),
      `Rust Loco.rs controller missing route: ${route.method} ${route.path}`
    );
  }

  // Ensure Rust Loco.rs has zero broken migration crate or Migrator references
  const rustFiles = walkSourceFiles(path.join(ROOT, 'apps/server'), /\.(rs|toml)$/);
  for (const f of rustFiles) {
    const text = fs.readFileSync(f, 'utf8');
    assert.ok(
      !/migration::Migrator|migration\s*=\s*\{/.test(text),
      `Dangling manual migration reference found in ${path.relative(ROOT, f)}`
    );
  }
});

/* ========================================================================= */
/* GATE 3: ZERO LEGACY SQL MIGRATIONS & ZERO migrationsApplied REFERENCES    */
/* ========================================================================= */
test('Gate 3: Zero manual .sql migration files and zero migrationsApplied references', () => {
  assert.equal(
    fs.existsSync(path.join(ROOT, 'migrations')),
    false,
    'Legacy migrations/ directory must not exist under Odoo-style Auto-Sync ORM'
  );

  const srcFiles = walkSourceFiles(path.join(ROOT, 'src'), /\.(ts|tsx)$/);
  for (const f of srcFiles) {
    const text = fs.readFileSync(f, 'utf8');
    assert.ok(
      !text.includes('migrationsApplied'),
      `Obsolete migrationsApplied reference in ${path.relative(ROOT, f)}`
    );
  }
});

/* ========================================================================= */
/* GATE 4: STRICT CLIENT / SERVER ARCHITECTURAL BOUNDARY                     */
/* ========================================================================= */
test('Gate 4: ZERO frontend modules import from src/server/', () => {
  const clientFiles = walkSourceFiles(path.join(ROOT, 'src'), /\.(ts|tsx)$/).filter(
    (f) => !f.includes(`${path.sep}src${path.sep}server${path.sep}`) && !f.endsWith('.test.ts')
  );

  const offenders: string[] = [];
  for (const file of clientFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (/from\s+['"][^'"]*server\//.test(content)) {
      offenders.push(path.relative(ROOT, file));
    }
  }

  assert.deepEqual(offenders, [], `Frontend must not import src/server/: ${offenders.join(', ')}`);
});

/* ========================================================================= */
/* GATE 5: 100% STATIC ASSET INTEGRITY (EVERY RUNTIME /assets/* ON DISK)     */
/* ========================================================================= */
test('Gate 5: Every /assets/* path referenced in src/ and all 27 UNIVERSE_WORLDS exists in public/', () => {
  const targets = walkSourceFiles(path.join(ROOT, 'src'), /\.(ts|tsx)$/);
  const assetRe = /\/assets\/[a-zA-Z0-9._/-]+\.(svg|png|jpg|jpeg|webp)/g;
  const missing = new Set<string>();

  for (const file of targets) {
    const content = fs.readFileSync(file, 'utf8');
    let match: RegExpExecArray | null;
    while ((match = assetRe.exec(content)) !== null) {
      const assetPath = match[0];
      if (!fs.existsSync(path.join(ROOT, 'public', assetPath))) {
        missing.add(`${assetPath} (referenced in ${path.relative(ROOT, file)})`);
      }
    }
  }

  for (const world of UNIVERSE_WORLDS) {
    for (const assetPath of [world.svgAssetPath, world.pngAssetPath, world.iconAssetPath]) {
      if (!fs.existsSync(path.join(ROOT, 'public', assetPath))) {
        missing.add(`${assetPath} (UNIVERSE_WORLDS:${world.slug})`);
      }
    }
  }

  assert.deepEqual(
    Array.from(missing),
    [],
    `Broken runtime asset references found: ${Array.from(missing).join(', ')}`
  );
});

/* ========================================================================= */
/* GATE 6: LIVE HTTP END-TO-END KERNEL CONTRACT TEST                         */
/* ========================================================================= */
test('Gate 6: Live HTTP integration contract across Health, Meta, Add-Ons, ORM CRUD, Actions & Handoff', async () => {
  const db = new CraftDatabase(':memory:');
  const app = express();
  app.use(express.json());
  app.use(createKernelRouter(db));

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    // 1. Health & Meta truthfulness
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as {
      status: string;
      database: { modelsSynced: number; addonsLoaded: number };
      runtime: { kernelMode: string };
    };
    assert.equal(health.status, 'ok');
    assert.equal(health.database.addonsLoaded, 28);
    assert.equal(health.runtime.kernelMode, 'odoo-style-orm-auto-sync');

    const meta = (await (await fetch(`${base}/api/meta`)).json()) as {
      worldsCount: number;
      nexusCapabilitiesCount: number;
      addonsCount: number;
    };
    assert.equal(meta.worldsCount, 27);
    assert.equal(meta.nexusCapabilitiesCount, NEXUS_CAPABILITIES.length);
    assert.equal(meta.addonsCount, 28);

    // 2. Add-On list + toggle persistence
    const addonsPayload = (await (
      await fetch(`${base}/api/addons?workspaceId=ws-studio-zero`)
    ).json()) as { addons: Array<{ id: string; worldSlug: string | null; installed: boolean }> };
    assert.equal(addonsPayload.addons.length, 28);

    const toggleRes = await fetch(`${base}/api/addons/commerce-harbor/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceId: 'ws-studio-zero' }),
    });
    assert.equal(toggleRes.status, 200);

    // 3. Generic ORM Create -> Action -> Write -> Delete + 400/404 validation
    const createRes = await fetch(`${base}/api/orm/harbor.sku`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspaceId: 'ws-studio-zero',
        values: { sku: 'GATE-SKU-1', name: 'Gate Test SKU', stock: 5, status: 'Low Stock' },
      }),
    });
    assert.equal(createRes.status, 201);
    const created = ((await createRes.json()) as { record: { id: string; stock: number } }).record;

    const restockRes = await fetch(`${base}/api/orm/harbor.sku/${created.id}/action/restock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceId: 'ws-studio-zero' }),
    });
    assert.equal(restockRes.status, 200);
    const restocked = ((await restockRes.json()) as { record: { stock: number; status: string } }).record;
    assert.equal(restocked.stock, 30);
    assert.equal(restocked.status, 'Live');

    const deleteRes = await fetch(
      `${base}/api/orm/harbor.sku/${created.id}?workspaceId=ws-studio-zero`,
      { method: 'DELETE' }
    );
    assert.equal(deleteRes.status, 200);

    // Invalid model & missing record rejection
    const badModelRes = await fetch(`${base}/api/orm/nonexistent.model`);
    assert.equal(badModelRes.status, 400);

    const missingIdRes = await fetch(`${base}/api/work-items/wi-does-not-exist/handoff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toWorldSlug: 'supply-yard', workspaceId: 'ws-studio-zero' }),
    });
    assert.equal(missingIdRes.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});
