import assert from 'node:assert/strict';
import Fastify from 'fastify';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { NEXUS_CAPABILITIES, UNIVERSE_WORLDS } from '@craft/kernel';
import { craftKernel } from '@craft/addons';
import { KERNEL_API_ROUTES } from '@craft/kernel';
import { CraftDatabase } from '../apps/api/src/db.ts';
import { registerKernelRoutes } from '../apps/api/src/ormRouter.ts';
import { createFullKernelDatabase } from '../tests/contracts/helpers/pluginHarness.ts';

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
test('Gate 1: All 99 Bellum Worlds (27 Primary + 72 Expansion) + craft.base register cleanly with valid CLM presets and ORM ViewSpecs', () => {
  assert.equal(craftKernel.verifyDependencies().length, 0);
  // craft.base + craft.addon_i18n + the 99 World add-ons.
  assert.equal(craftKernel.listAddons().length, 101);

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

  // The Rust core server reads its schema from the contract of the models,
  // not from the TypeScript registry, so the contract is compared against
  // the registry here.
  const modelsContract = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'models.json'), 'utf8')
  ) as { models: Array<{ name: string }> };

  assert.equal(
    modelsContract.models.length,
    models.size,
    `The contract of the models must hold as many models as the registry resolves (${models.size})`
  );

  // The add-ons are a contract as well, so the server and the data plane
  // describe the same catalogue.
  const addonsContract = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'addons.json'), 'utf8')
  ) as { addons: Array<{ id: string }> };

  assert.equal(
    addonsContract.addons.length,
    craftKernel.listAddons().length,
    `The contract of the add-ons must hold as many add-ons as the registry holds (${craftKernel.listAddons().length})`
  );

  // The server counts its models and its add-ons from the contract, so it
  // does not keep a number of its own that could go stale.
  const rustDomainSrc = fs.readFileSync(path.join(ROOT, 'apps/server/src/domain/mod.rs'), 'utf8');
  assert.equal(
    /DEFAULT_MODELS_COUNT|DEFAULT_ADDONS_COUNT/.test(rustDomainSrc),
    false,
    'the server counts its models and its add-ons from the contract rather than from a constant'
  );
});

/* ========================================================================= */
/* GATE 2: DUAL-RUNTIME ROUTE PARITY (FASTIFY 5 <-> RUST LOCO.RS)            */
/* ========================================================================= */
test('Gate 2: 100% Route Contract Parity between Data Plane ORM adapter and Rust Loco.rs controllers', () => {
  const fastifyRouterSrc = fs.readFileSync(path.join(ROOT, 'apps/api/src/ormRouter.ts'), 'utf8');
  const rustControllerDir = path.join(ROOT, 'apps/server/src/controllers');
  const rustCombinedSrc = fs
    .readdirSync(rustControllerDir)
    .filter((f) => f.endsWith('.rs'))
    .map((f) => fs.readFileSync(path.join(rustControllerDir, f), 'utf8'))
    .join('\n');

  for (const route of KERNEL_API_ROUTES) {
    const expectedFastify = `fastify.${route.method.toLowerCase()}('${route.path}'`;
    assert.ok(
      fastifyRouterSrc.includes(expectedFastify),
      `Fastify adapter missing route: ${route.method} ${route.path}`
    );

    // The server writes its routes in the syntax of axum, which is
    // `{name}`, and the contract writes them the way a URL is written,
    // which is `:name`. They are the same path.
    const rustSubPath = route.path.replace(/^\/api/, '');
    const rustAxumPath = rustSubPath.replace(/:([a-zA-Z_]+)/g, '{$1}');
    assert.ok(
      rustCombinedSrc.includes(`"${rustSubPath}"`) ||
        rustCombinedSrc.includes(`"${rustAxumPath}"`),
      `Rust Loco.rs controller missing route: ${route.method} ${route.path}`
    );
  }

  // Ensure the Rust core server declares no migration of its own.
  //
  // The Loco.rs boot sequence needs a migrator type, so the migration crate
  // and the module that implements it are expected. What must not exist is a
  // migration the server owns by hand: the schema is created by the contract
  // sync, so a migration file would be a second source of truth.
  const migrationFiles = walkSourceFiles(
    path.join(ROOT, 'apps/server'),
    /\.(sql|rs)$/
  ).filter((f) => /migration/i.test(path.basename(f)));
  for (const f of migrationFiles) {
    if (path.basename(f) === 'migrator.rs') continue;
    assert.fail(
      `apps/server declares a migration file (${path.relative(ROOT, f)}); the schema comes from the contract sync`
    );
  }

  // The migrator itself must not carry a migration of its own.
  const migratorPath = path.join(ROOT, 'apps/server', 'src', 'db', 'migrator.rs');
  if (fs.existsSync(migratorPath)) {
    const migratorSrc = fs.readFileSync(migratorPath, 'utf8');
    assert.ok(
      !/fn\s+migrations\s*\(\)\s*->\s*Vec<Box<dyn\s+MigrationTrait>>\s*\{\s*[^}]*\S/.test(
        migratorSrc.replace(/\/\/.*$/gm, '')
      ),
      'apps/server must not declare migrations; the schema is created by the contract sync'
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

  const srcFiles = [
    ...walkSourceFiles(path.join(ROOT, 'apps/web/src'), /\.(ts|tsx)$/),
    ...walkSourceFiles(path.join(ROOT, 'apps/api/src'), /\.(ts|tsx)$/),
  ];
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
test('Gate 4: ZERO root src/ directory and ZERO frontend modules import from backend planes', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'src')), false, 'Root src/ directory must be removed');
  const clientFiles = [
    ...walkSourceFiles(path.join(ROOT, 'apps/web/src'), /\.(ts|tsx)$/),
    ...walkSourceFiles(path.join(ROOT, 'apps/web/app'), /\.(ts|tsx)$/),
  ].filter((f) => !f.endsWith('.test.ts'));

  const offenders: string[] = [];
  for (const file of clientFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (/from\s+['"][^'"]*(?:apps\/api|apps\/server|apps\/control-plane|src\/server)/.test(content)) {
      offenders.push(path.relative(ROOT, file));
    }
  }

  assert.deepEqual(offenders, [], `Frontend must not import backend planes: ${offenders.join(', ')}`);
});

/* ========================================================================= */
/* GATE 5: 100% STATIC ASSET INTEGRITY (EVERY RUNTIME /assets/* ON DISK)     */
/* ========================================================================= */
test('Gate 5: Every /assets/* path referenced in apps/web/src/ and all 27 UNIVERSE_WORLDS exists in public/', () => {
  const targets = walkSourceFiles(path.join(ROOT, 'apps/web/src'), /\.(ts|tsx)$/);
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
  // The default cold start mounts only the starter bundle; this gate asserts the
  // full 99-world catalogue, so it runs against the complete add-on kernel.
  const db = createFullKernelDatabase(':memory:');
  const app = Fastify({ logger: false });
  registerKernelRoutes(app, db);
  await app.listen({ port: 0, host: '127.0.0.1' });

  try {
    const { port } = app.server.address() as AddressInfo;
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
    assert.equal(health.database.addonsLoaded, 102);
    assert.equal(health.database.modelsSynced, 127);
    assert.equal(health.runtime.kernelMode, 'odoo-style-orm-auto-sync');

    const meta = (await (await fetch(`${base}/api/meta`)).json()) as {
      worldsCount: number;
      nexusCapabilitiesCount: number;
      addonsCount: number;
    };
    // The universe holds the twenty seven primary worlds and the seventy
    // two expansion ones. It used to count only the primary ones, so the
    // two planes reported different sizes for the same workspace.
    assert.equal(meta.worldsCount, 99);
    assert.equal(meta.nexusCapabilitiesCount, NEXUS_CAPABILITIES.length);
    assert.equal(meta.addonsCount, 102);

    // 2. Add-On list + toggle persistence
    const addonsPayload = (await (
      await fetch(`${base}/api/addons?workspaceId=ws-studio-zero`)
    ).json()) as { addons: Array<{ id: string; worldSlug: string | null; installed: boolean }> };
    assert.equal(addonsPayload.addons.length, 102);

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

    // 4. Live Auth HTTP Contract: Demo Users, Demo Login, Bearer /me, Profile Update, Register, Login, Logout
    const demoUsersRes = await fetch(`${base}/api/auth/demo-users`);
    assert.equal(demoUsersRes.status, 200);
    const demoUsersJson = (await demoUsersRes.json()) as { users: Array<{ id: string }> };
    assert.ok(demoUsersJson.users.length >= 3);

    const unauthMe = await fetch(`${base}/api/auth/me`);
    assert.equal(unauthMe.status, 401);

    const demoLoginRes = await fetch(`${base}/api/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'usr-mina' }),
    });
    assert.equal(demoLoginRes.status, 200);
    const demoSession = (await demoLoginRes.json()) as { token: string; user: { id: string; name: string } };
    assert.ok(demoSession.token.length >= 32);

    const authMeRes = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: `Bearer ${demoSession.token}` },
    });
    assert.equal(authMeRes.status, 200);

    const patchProfileRes = await fetch(`${base}/api/auth/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${demoSession.token}`,
      },
      body: JSON.stringify({ bio: 'Updated via Gate 6 HTTP verification' }),
    });
    assert.equal(patchProfileRes.status, 200);
    const patched = (await patchProfileRes.json()) as { user: { bio: string } };
    assert.equal(patched.user.bio, 'Updated via Gate 6 HTTP verification');

    const regRes = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'gate-test@craft.studio',
        name: 'Gate Operator',
        password: 'super-safe-demo-password',
      }),
    });
    assert.equal(regRes.status, 201);

    const badLoginRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'gate-test@craft.studio', password: 'wrong-password' }),
    });
    assert.equal(badLoginRes.status, 401);

    const goodLoginRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'gate-test@craft.studio', password: 'super-safe-demo-password' }),
    });
    assert.equal(goodLoginRes.status, 200);
    const goodSession = (await goodLoginRes.json()) as { token: string };

    const logoutRes = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${goodSession.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: `Bearer ${goodSession.token}` },
    });
    assert.equal(afterLogoutMe.status, 401);

    // 5. Server-side RBAC HTTP enforcement for 99 Bellum sensitive worlds
    const kadeLoginRes = await fetch(`${base}/api/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'usr-kade' }),
    });
    assert.equal(kadeLoginRes.status, 200);
    const kadeSession = (await kadeLoginRes.json()) as { token: string };

    // Engineer cannot read privileged Payroll Mint ledger (403)
    const payrollBlocked = await fetch(`${base}/api/orm/bellum.payroll_mint?workspaceId=ws-studio-zero`, {
      headers: { Authorization: `Bearer ${kadeSession.token}` },
    });
    assert.equal(payrollBlocked.status, 403);

    // Engineer can read restricted Billing Mint ledger (200) but cannot write (403)
    const billingRead = await fetch(`${base}/api/orm/bellum.billing_mint?workspaceId=ws-studio-zero`, {
      headers: { Authorization: `Bearer ${kadeSession.token}` },
    });
    assert.equal(billingRead.status, 200);
    const billingWriteBlocked = await fetch(`${base}/api/orm/bellum.billing_mint`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${kadeSession.token}`,
      },
      body: JSON.stringify({
        workspaceId: 'ws-studio-zero',
        values: { ref_code: 'INV-RBAC', title: 'Unauthorized Invoice', stage: 'Draft' },
      }),
    });
    assert.equal(billingWriteBlocked.status, 403);
  } finally {
    await app.close();
    db.close();
  }
});

/* ========================================================================= */
/* GATE 7: POLYGLOT MONOREPO PACKAGE BOUNDARY & WORKSPACE INTEGRITY          */
/* ========================================================================= */
test('Gate 7: Polyglot monorepo packages (@craft/*) and Rust Loco.rs workspace exist and are aliased', () => {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
    workspaces?: string[];
  };
  assert.ok(
    Array.isArray(rootPkg.workspaces) && rootPkg.workspaces.includes('packages/*'),
    'Root package.json must declare npm workspaces for packages/*'
  );

  const expectedPackages = [
    { dir: 'contracts', name: '@craft/contracts' },
    { dir: 'kernel', name: '@craft/kernel' },
    { dir: 'addons', name: '@craft/addons' },
    { dir: 'sync-client', name: '@craft/sync-client' },
    { dir: 'compute-bridge', name: '@craft/compute-bridge' },
    { dir: 'brain-engine', name: '@craft/brain-engine' },
    { dir: 'ui', name: '@craft/ui' },
    { dir: 'sfx', name: '@craft/sfx' },
    { dir: 'theme', name: '@craft/theme' },
    { dir: 'blocks', name: '@craft/blocks' },
  ];

  const tsconfigText =
    fs.readFileSync(path.join(ROOT, 'tsconfig.json'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(ROOT, 'tsconfig.base.json'), 'utf8');
  const viteConfigText = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');

  for (const pkg of expectedPackages) {
    const pkgJsonPath = path.join(ROOT, 'packages', pkg.dir, 'package.json');
    const entryPath = path.join(ROOT, 'packages', pkg.dir, 'src', 'index.ts');
    assert.ok(fs.existsSync(pkgJsonPath), `Missing ${pkgJsonPath}`);
    assert.ok(fs.existsSync(entryPath), `Missing ${entryPath}`);

    const parsed = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8')) as { name: string };
    assert.equal(parsed.name, pkg.name);
    assert.ok(tsconfigText.includes(`"${pkg.name}"`), `tsconfig.base.json missing path alias for ${pkg.name}`);
    assert.ok(viteConfigText.includes(`'${pkg.name}'`), `vite.config.ts missing resolve alias for ${pkg.name}`);
  }

  assert.ok(
    fs.existsSync(path.join(ROOT, 'apps/server/Cargo.toml')),
    'Polyglot Rust Loco.rs server crate must exist at apps/server/Cargo.toml'
  );
  assert.ok(
    fs.existsSync(path.join(ROOT, 'apps/server/src/controllers/auth.rs')),
    'Rust Loco.rs server must expose matching auth.rs controller'
  );
});

