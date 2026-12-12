import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { UNIVERSE_WORLDS } from '../src/app/world/universeRegistry.ts';
import { craftKernel } from '../src/kernel/addons/index.ts';
import { KERNEL_API_ROUTES } from '../src/kernel/types.ts';

const ROOT = process.cwd();

test('All 27 Worlds + craft.base register cleanly as Add-Ons with zero missing dependencies', () => {
  assert.equal(craftKernel.verifyDependencies().length, 0);
  assert.equal(craftKernel.listAddons().length, 28);

  for (const world of UNIVERSE_WORLDS) {
    const addon = craftKernel.getAddonByWorldSlug(world.slug);
    assert.ok(addon, `Missing Add-On manifest for World "${world.slug}"`);
  }
});

test('100% Route Contract Parity between Express adapter and Rust Loco.rs canonical controllers', () => {
  const expressRouterSrc = fs.readFileSync(
    path.join(ROOT, 'src/server/ormRouter.ts'),
    'utf8'
  );

  const rustControllerDir = path.join(ROOT, 'apps/server/src/controllers');
  const rustCombinedSrc = fs
    .readdirSync(rustControllerDir)
    .filter((f) => f.endsWith('.rs'))
    .map((f) => fs.readFileSync(path.join(rustControllerDir, f), 'utf8'))
    .join('\n');

  for (const route of KERNEL_API_ROUTES) {
    const expressMethod = route.method.toLowerCase();
    const expectedExpress = `router.${expressMethod}('${route.path}'`;
    assert.ok(
      expressRouterSrc.includes(expectedExpress),
      `Express adapter missing route: ${route.method} ${route.path}`
    );

    const rustSubPath = route.path.replace(/^\/api/, '');
    assert.ok(
      rustCombinedSrc.includes(`"${rustSubPath}"`),
      `Rust Loco.rs controller missing route: ${route.method} ${route.path} (expected "${rustSubPath}")`
    );
  }
});

test('Strict architectural boundary: ZERO frontend files import from src/server/', () => {
  const clientFiles: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'server') continue;
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
        clientFiles.push(full);
      }
    }
  }

  walk(path.join(ROOT, 'src'));

  const offenders: string[] = [];
  for (const file of clientFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (/from\s+['"][^'"]*server\//.test(content)) {
      offenders.push(path.relative(ROOT, file));
    }
  }

  assert.deepEqual(offenders, [], `Frontend must not import src/server/: ${offenders.join(', ')}`);
});
