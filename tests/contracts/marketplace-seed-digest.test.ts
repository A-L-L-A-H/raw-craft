import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CraftDatabase } from '../../apps/api/src/db.ts';
import { getMarketplaceArtifact } from '../../apps/api/src/plugins/marketplaceCatalog.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const DB_SOURCE = path.join(ROOT, 'apps', 'api', 'src', 'db.ts');

/**
 * A digest has to be a digest.
 *
 * The seeded rows carried the word "core-builtin" in the digest column, and
 * the catalogue reported that word as if it were the digest of a module. A
 * caller that checked the digest of an installed plugin against the module
 * it was given would have been told it did not match, for a reason that had
 * nothing to do with the module.
 */
test('A seeded plugin carries the digest of its module', () => {
  const db = new CraftDatabase(':memory:');
  try {
    const installed = db.listInstalledPlugins();
    assert.ok(installed.length > 0, 'the database seeds the starter plugins');

    for (const plugin of installed) {
      const artifact = getMarketplaceArtifact(plugin.id);
      if (!artifact) continue;

      assert.equal(
        plugin.sha256,
        artifact.sha256,
        `the seeded digest of '${plugin.id}' is the digest of its module`
      );
      assert.equal(
        plugin.sizeBytes,
        artifact.sizeBytes,
        `the seeded size of '${plugin.id}' is the size of its module`
      );
      assert.match(
        plugin.sha256,
        /^[a-f0-9]{64}$/,
        `the digest of '${plugin.id}' is a digest and not a word`
      );
    }
  } finally {
    db.close();
  }
});

test('The database never writes a word where a digest belongs', () => {
  const source = fs.readFileSync(DB_SOURCE, 'utf8');

  // The word was written in place of a digest. It must not appear at all.
  assert.equal(
    source.includes("'core-builtin'"),
    false,
    'the database must not write a word where a digest belongs'
  );

  // A row that has no module carries no digest rather than a false one.
  assert.match(
    source,
    /return \{ sha256: '', sizeBytes: 0 \}/,
    'a plugin without a module carries no digest'
  );
});

test('An installed plugin reports the digest of the module it holds', () => {
  const db = new CraftDatabase(':memory:');
  try {
    const world = db.listInstalledPlugins().find((p) => p.id === 'addon.mission_yard');
    assert.ok(world, 'the starter world is seeded');

    const artifact = getMarketplaceArtifact('addon.mission_yard');
    assert.ok(artifact, 'the starter world has a module in the catalogue');

    // The catalogue and the database agree, so what the operator is told is
    // what is installed.
    assert.equal(world!.sha256, artifact.sha256);
    assert.match(world!.sha256, /^[a-f0-9]{64}$/);
  } finally {
    db.close();
  }
});
