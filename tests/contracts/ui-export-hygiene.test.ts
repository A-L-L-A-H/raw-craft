import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const UI_SRC = path.join(ROOT, 'packages', 'ui', 'src');
const BLOCKS_SRC = path.join(ROOT, 'packages', 'blocks', 'src');
const WEB_SRC = path.join(ROOT, 'apps', 'web', 'src');

/**
 * The shared packages must not carry what nothing reaches.
 *
 * A control that nobody uses is code that has to be kept working and
 * nobody has to look at, and it hides the controls that are used: the
 * shared icon button sat unused beside the one the application had built
 * for itself.
 *
 * A control may be exported for the package that defines it, because it is
 * part of that package's surface. It may not be exported and reach nobody.
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** The names a barrel exports at runtime. */
function runtimeExports(indexPath: string): string[] {
  const source = fs.readFileSync(indexPath, 'utf8');
  const names: string[] = [];

  // A named export in a block.
  for (const match of source.matchAll(/export\s*\{([^}]*)\}\s*from/g)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name && !name.startsWith('type ')) names.push(name);
    }
  }

  // A declaration that is exported on its own.
  for (const match of source.matchAll(
    /export\s+(?:function|const|class)\s+([A-Z][A-Za-z0-9]*)/g
  )) {
    names.push(match[1]);
  }

  return [...new Set(names)];
}

/** How many times a name appears in a body of source. */
function occurrences(source: string, name: string): number {
  return (source.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length;
}

test('The panels read their records through the shared hooks', () => {
  // The panels wrote their own queries, so a record that was changed in one
  // place did not show up in the other. The shared hooks invalidate each
  // other the same way.
  const panels = [
    path.join(WEB_SRC, 'features', 'addons', 'DomainArchetypeViews.tsx'),
    path.join(WEB_SRC, 'features', 'bellum', 'ExpansionWorldWorkspace.tsx'),
  ];

  for (const panel of panels) {
    const source = fs.readFileSync(panel, 'utf8');
    assert.ok(
      source.includes('useModelRecords'),
      `${path.basename(panel)} reads its records through the shared hook`
    );
    assert.equal(
      /craftApi\.ormSearch\(/.test(source),
      false,
      `${path.basename(panel)} must not read the records on its own`
    );
  }
});

test('Every control of the shared packages is reached', () => {
  const uiExports = runtimeExports(path.join(UI_SRC, 'index.ts'));
  const blocksExports = runtimeExports(path.join(BLOCKS_SRC, 'index.ts'));

  assert.ok(uiExports.length >= 40, 'the shared package holds a wide surface');

  // Everything outside the package that defines it.
  const outsideUi = [
    ...walk(WEB_SRC),
    ...walk(path.join(ROOT, 'packages')).filter(
      (f) => !f.startsWith(UI_SRC) && !f.startsWith(BLOCKS_SRC)
    ),
    ...walk(path.join(ROOT, 'apps')),
  ]
    .filter((f) => !f.startsWith(UI_SRC) && !f.startsWith(BLOCKS_SRC))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');

  const insideUi = walk(UI_SRC)
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');
  const insideBlocks = walk(BLOCKS_SRC)
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');

  const unreachedUi = uiExports.filter((name) => {
    // The package that defines it does not count as a consumer, but the
    // package beside it does.
    if (occurrences(insideUi, name) > 1) return false;
    if (occurrences(insideBlocks, name) > 0) return false;
    return occurrences(outsideUi, name) === 0;
  });

  assert.deepEqual(
    unreachedUi,
    [],
    `every control of the shared package has to be reached: ${unreachedUi.join(', ')}`
  );

  const unreachedBlocks = blocksExports.filter((name) => {
    if (occurrences(insideBlocks, name) > 1) return false;
    return occurrences(outsideUi, name) === 0;
  });

  assert.deepEqual(
    unreachedBlocks,
    [],
    `every block of the shared package has to be reached: ${unreachedBlocks.join(', ')}`
  );
});

test('Every export of the application is reached', () => {
  // The barrel of a package is not the only place an export can be. A
  // function that is exported from a file of its own reaches nobody, and
  // the barrel check does not see it.
  const appFiles = walk(WEB_SRC).filter((f) => !f.endsWith('.test.ts'));

  // Everything the application holds. A test reaches an export as well,
  // because a test that reaches it keeps it working.
  const wholeApp = walk(WEB_SRC)
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');

  const unreached: string[] = [];

  for (const file of appFiles) {
    const source = fs.readFileSync(file, 'utf8');

    for (const match of source.matchAll(
      /export\s+(?:function|const|class)\s+([A-Za-z][A-Za-z0-9_]*)/g
    )) {
      const name = match[1];

      // The name has to be used somewhere other than where it is written.
      const usedElsewhere = walk(WEB_SRC).some((other) => {
        if (other === file) return false;
        return occurrences(fs.readFileSync(other, 'utf8'), name) > 0;
      });

      if (!usedElsewhere) {
        unreached.push(`${path.relative(ROOT, file)}: ${name}`);
      }
    }
  }

  assert.deepEqual(
    unreached,
    [],
    `every export of the application has to be reached: ${unreached.join(', ')}`
  );
});
