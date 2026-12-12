import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface ManifestEntry {
  id: string;
  name: string;
  category: string;
  filePath: string;
  format: 'svg' | 'png' | 'ico';
  width: number;
  height: number;
  viewBox?: string;
  intendedUse: string;
  themeCompatibility: 'dark' | 'light' | 'both';
  provenance: string;
  license: string;
}

interface CraftManifest {
  brand: string;
  tagline: string;
  vision: string;
  version: string;
  counts: {
    total: number;
    svg: number;
    png: number;
    ico: number;
  };
  assets: ManifestEntry[];
}

const ROOT = process.cwd();
const SRC_MANIFEST = path.join(ROOT, 'apps/web/src/assets/manifest.json');
const PUB_MANIFEST = path.join(ROOT, 'public/assets/manifest.json');

function loadManifest(): CraftManifest {
  const raw = fs.readFileSync(SRC_MANIFEST, 'utf8');
  return JSON.parse(raw) as CraftManifest;
}

function readPngHeader(buf: Buffer): { width: number; height: number } {
  assert.ok(buf.length >= 24, 'PNG buffer shorter than 24 bytes');
  assert.equal(buf[0], 0x89);
  assert.equal(buf[1], 0x50);
  assert.equal(buf[2], 0x4e);
  assert.equal(buf[3], 0x47);
  assert.equal(buf[4], 0x0d);
  assert.equal(buf[5], 0x0a);
  assert.equal(buf[6], 0x1a);
  assert.equal(buf[7], 0x0a);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test('CRAFT manifests exist, match, and have unique IDs and paths', () => {
  assert.ok(fs.existsSync(SRC_MANIFEST), 'apps/web/src/assets/manifest.json must exist');
  assert.ok(fs.existsSync(PUB_MANIFEST), 'public/assets/manifest.json must exist');

  const srcText = fs.readFileSync(SRC_MANIFEST, 'utf8');
  const pubText = fs.readFileSync(PUB_MANIFEST, 'utf8');
  assert.equal(srcText, pubText, 'src and public manifests must stay synchronized');

  const manifest = loadManifest();
  assert.equal(manifest.brand, 'CRAFT');
  assert.equal(manifest.tagline, 'MAKE WORK MOVE.');
  assert.equal(manifest.assets.length, manifest.counts.total);

  const ids = new Set<string>();
  const paths = new Set<string>();
  for (const entry of manifest.assets) {
    assert.ok(!ids.has(entry.id), `Duplicate manifest id: ${entry.id}`);
    assert.ok(!paths.has(entry.filePath), `Duplicate manifest filePath: ${entry.filePath}`);
    ids.add(entry.id);
    paths.add(entry.filePath);

    const abs = path.join(ROOT, entry.filePath);
    assert.ok(fs.existsSync(abs), `Missing manifest asset on disk: ${entry.filePath}`);
    assert.ok(fs.statSync(abs).size > 0, `Empty asset file on disk: ${entry.filePath}`);
  }
});

test('all SVG masters are well-formed, have viewBox & title, and zero forbidden legacy branding', () => {
  const manifest = loadManifest();
  const svgs = manifest.assets.filter((a) => a.format === 'svg');
  assert.ok(svgs.length >= 230, `Expected at least 230 SVGs for 27 Worlds, got ${svgs.length}`);

  const districts = svgs.filter((a) => a.category === 'illustrations-districts');
  assert.equal(districts.length, 27, `Expected exactly 27 standalone World SVGs, got ${districts.length}`);

  const destIcons = svgs.filter((a) => a.category === 'icons-destinations');
  assert.equal(destIcons.length, 81, `Expected 81 destination icon SVGs (27 × 3 variants), got ${destIcons.length}`);

  const districtIds = new Set<string>();

  for (const entry of svgs) {
    const content = fs.readFileSync(path.join(ROOT, entry.filePath), 'utf8');
    assert.match(content, /^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, `${entry.filePath} must start with <svg xmlns=...>`);
    assert.match(content, /viewBox="[0-9.\-\s]+"/, `${entry.filePath} must define numeric viewBox`);
    assert.match(content, /<title>[^<]+<\/title>/, `${entry.filePath} must include <title>`);
    assert.ok(!/moonwitness/i.test(content), `${entry.filePath} must not contain forbidden MoonWitness branding`);

    if (entry.category === 'illustrations-districts') {
      const idMatches = [...content.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      for (const localId of idMatches) {
        assert.ok(!districtIds.has(localId), `Duplicate SVG internal id "${localId}" across districts (${entry.filePath})`);
        districtIds.add(localId);
      }
    }
  }
});

test('all PNG exports and preview sheets have valid headers and meet resolution minimums', () => {
  const manifest = loadManifest();
  const pngs = manifest.assets.filter((a) => a.format === 'png');
  assert.ok(pngs.length >= 125, `Expected at least 125 PNGs for 27 Worlds, got ${pngs.length}`);

  for (const entry of pngs) {
    const buf = fs.readFileSync(path.join(ROOT, entry.filePath));
    const dims = readPngHeader(buf);
    assert.equal(dims.width, entry.width, `PNG width mismatch for ${entry.filePath}`);
    assert.equal(dims.height, entry.height, `PNG height mismatch for ${entry.filePath}`);

    if (entry.category === 'previews') {
      assert.ok(dims.width >= 2048, `Preview sheet ${entry.filePath} must be >= 2048px wide`);
    } else if (entry.category === 'illustrations-districts') {
      assert.ok(dims.width >= 1600 && dims.height >= 1600, `District ${entry.filePath} must be >= 1600x1600`);
    } else if (entry.category.startsWith('textures-') || entry.category === 'patterns') {
      assert.ok(dims.width >= 1024 && dims.height >= 1024, `Texture/pattern ${entry.filePath} must be >= 1024x1024`);
    }
  }

  // Verify complete app icon ladder (16..1024)
  for (const size of [16, 32, 64, 128, 256, 512, 1024]) {
    const rel = `public/assets/branding/app-icon-${size}.png`;
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const dims = readPngHeader(buf);
    assert.equal(dims.width, size);
    assert.equal(dims.height, size);
  }

  // Verify all 7 required preview sheets exist (including Continent II Business & Continent III Frontier)
  for (const name of [
    'branding-preview.png',
    'icon-preview-sheet.png',
    'destination-asset-sheet.png',
    'business-worlds-sheet.png',
    'frontier-worlds-sheet.png',
    'texture-preview-sheet.png',
    'full-brand-overview.png',
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, 'public/assets/previews', name)), `Missing preview sheet ${name}`);
  }
});

test('multi-size favicon.ico bundles exist and have valid ICO signature', () => {
  for (const rel of ['public/favicon.ico', 'public/assets/branding/favicon.ico']) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing ${rel}`);
    const buf = fs.readFileSync(abs);
    assert.ok(buf.length > 512, `${rel} is unexpectedly small`);
    // Standard ICO header: reserved=0x0000, type=0x0001 (ICON)
    assert.equal(buf.readUInt16LE(0), 0);
    assert.equal(buf.readUInt16LE(2), 1);
    assert.ok(buf.readUInt16LE(4) >= 3, `${rel} should bundle at least 3 icon resolutions`);
  }
});
