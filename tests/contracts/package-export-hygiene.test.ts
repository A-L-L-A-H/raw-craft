import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PACKAGES = path.join(ROOT, 'packages');
const APP_ROOTS = [
  path.join(ROOT, 'apps', 'web', 'src'),
  path.join(ROOT, 'apps', 'api', 'src'),
  path.join(ROOT, 'apps', 'coding-agent', 'ts-cli', 'src'),
  path.join(ROOT, 'apps', 'edge-cloudflare', 'src'),
  path.join(ROOT, 'apps', 'control-plane'),
  path.join(ROOT, 'apps', 'landing'),
  path.join(ROOT, 'apps', 'server'),
  path.join(ROOT, 'crates'),
  // A test reaches an export as well, because a test that reaches it
  // keeps it working.
  path.join(ROOT, 'tests'),
  path.join(ROOT, 'scripts'),
];

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

/**
 * The routes of the kernel are checked against both planes.
 *
 * The kernel holds a list of thirty routes, and the gate walks it and
 * checks each one against the Fastify router and against the Rust core
 * server. So the list is not a second copy of the contract that drifts —
 * it is the list the check is made from.
 */
test('The routes of the kernel are checked against both planes', () => {
  const kernelTypes = fs.readFileSync(
    path.join(PACKAGES, 'kernel', 'src', 'types.ts'),
    'utf8'
  );

  assert.match(
    kernelTypes,
    /export const KERNEL_API_ROUTES/,
    'the kernel holds the routes the check is made from'
  );

  // The check walks that list.
  const gate = fs.readFileSync(path.join(ROOT, 'scripts', 'validate-contracts.test.ts'), 'utf8');
  assert.match(
    gate,
    /for \(const route of KERNEL_API_ROUTES\)/,
    'the check walks the list of the kernel'
  );

  // Every route of the list is a route of the contract too, so the two
  // cannot drift apart without the check noticing.
  const list = kernelTypes.slice(
    kernelTypes.indexOf('export const KERNEL_API_ROUTES = ['),
    kernelTypes.indexOf('] as const;', kernelTypes.indexOf('export const KERNEL_API_ROUTES = ['))
  );
  const listed = [...list.matchAll(/method: '([A-Z]+)', path: '([^']+)'/g)].map(
    (m) => `${m[1]} ${m[2]}`
  );

  const apiRoutes = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contracts', 'api-routes.json'), 'utf8')
  ) as Record<string, Array<{ method: string; path: string }> | string>;

  const contracted = new Set<string>();
  for (const group of Object.values(apiRoutes)) {
    if (!Array.isArray(group)) continue;
    for (const route of group) contracted.add(`${route.method.toUpperCase()} ${route.path}`);
  }

  const drifted = listed.filter((r) => !contracted.has(r));
  assert.deepEqual(
    drifted,
    [],
    `every route of the kernel is named in the contract: ${drifted.join(', ')}`
  );
});

/**
 * Every export the shared packages offer is reached by something.
 *
 * A control that nobody uses is code that has to be kept working and
 * nobody has to look at.
 */
test('Every export of the shared packages is reached', () => {
  const pkgDirs = fs
    .readdirSync(PACKAGES)
    .filter((d) => fs.existsSync(path.join(PACKAGES, d, 'src')));

  const appFiles: string[] = [];
  for (const root of APP_ROOTS) walk(root, appFiles);
  const appText = appFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');

  const unreached: string[] = [];

  for (const pkg of pkgDirs) {
    const pkgFiles = walk(path.join(PACKAGES, pkg, 'src')).filter(
      (f) => !f.endsWith('.test.ts')
    );
    const ownText = pkgFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');

    const otherPkgText = pkgDirs
      .filter((p) => p !== pkg)
      .flatMap((p) => walk(path.join(PACKAGES, p, 'src')))
      .map((f) => fs.readFileSync(f, 'utf8'))
      .join('\n');

    for (const file of pkgFiles) {
      const source = fs.readFileSync(file, 'utf8');
      for (const match of source.matchAll(
        /^export (?:function|const|class) ([A-Za-z][A-Za-z0-9_]*)/gm
      )) {
        const name = match[1];

        // Used inside its own package.
        const inOwn = (ownText.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length;
        if (inOwn > 1) continue;

        // Used by an application or another package.
        const inApps = (appText.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length;
        const inOther = (otherPkgText.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length;

        if (inApps === 0 && inOther === 0) {
          unreached.push(`${pkg}/${path.basename(file)}: ${name}`);
        }
      }
    }
  }

  assert.deepEqual(
    unreached,
    [],
    `every export of the shared packages has to be reached: ${unreached.join(', ')}`
  );
});
