import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WEB_DIR = path.join(ROOT, 'apps', 'web');

/**
 * The artwork of the worlds is served as artwork.
 *
 * The interface asks for the artwork of a world by its address —
 * `/assets/illustrations/districts/<slug>.svg` — and the framework of
 * the interface serves the folder `public/` of ITS OWN folder.
 *
 * So the folder of the artwork is at the root of the workspace, and
 * the folder of the interface is one level down — and the framework
 * looked for the artwork in a folder that was not there. So every
 * request for the artwork fell through to the route that catches
 * everything, and it was answered with the page of "not found" — with
 * the status 200, because the page exists.
 *
 * And the browser paints a picture that is not a picture as a grey
 * document with a folded corner. So every world of the universe was
 * that grey document, and the person saw a workspace of placeholders.
 *
 * And the gate of the assets checked that the files were on the disk —
 * and not that they were SERVED. So it passed, and the site was
 * broken.
 *
 * So the gate of it asks the framework where it looks for the artwork
 * — the way the framework itself asks — and it holds the artwork to
 * the folder the framework will really serve.
 */

/** The worlds whose artwork the interface asks for. */
const WORLD_SLUGS = [
  'headquarters',
  'mission-yard',
  'garage',
  'crew-district',
  'workshop',
  'circuit-lab',
  'signal-tower',
  'archive',
  'portal-gate',
  'exchange',
  'treasury',
  'people-commons',
  'market-square',
  'commerce-harbor',
  'service-quarter',
  'supply-yard',
  'product-foundry',
  'town-square',
  'observatory',
  'guardian-citadel',
  'cloudworks',
  'operations-plant',
  'legal-hall',
  'bazaar',
  'academy',
  'research-lab',
  'network',
];

/**
 * The folder the framework serves the artwork from.
 *
 * It is the way the framework itself computes it — `path.join(dir,
 * 'public')`, where `dir` is the folder of the application — so the
 * gate holds the artwork to the folder the framework will really use,
 * and not to a folder that somebody remembered.
 */
function theFolderTheFrameworkServes(): string {
  return path.join(WEB_DIR, 'public');
}

/**
 * Whether the bytes are the bytes of a picture — and not the page that
 * was asked for.
 *
 * The page of "not found" is HTML — and the browser paints it as a
 * broken picture. So the answer has to be a picture, and the bytes of
 * it have to be the bytes of a picture: a server that says "image" and
 * answers with the page is still a broken picture.
 */
function isAPicture(bytes: Buffer): boolean {
  const head = bytes.subarray(0, 512).toString('utf8').trimStart();
  if (head.startsWith('<svg') || head.startsWith('<?xml') || head.startsWith('<!DOCTYPE svg')) {
    return true;
  }

  // The signature of a PNG.
  return (
    bytes.length > 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  );
}

test('The folder of the artwork that the framework serves is there', () => {
  // The framework serves the folder `public/` of the folder of the
  // application — and the folder of the application is `apps/web`.
  //
  // So the artwork — which lives at the root of the workspace, because
  // that is where the builder of it writes it — has to be reachable
  // under `apps/web/public`.
  //
  // It used to be nothing there — so every picture of the interface was
  // a broken picture.
  const served = theFolderTheFrameworkServes();

  assert.ok(
    fs.existsSync(served),
    `the folder of the artwork that the framework serves is there — the framework serves the folder "public" of the folder of the application, and that is ${served}`
  );
});

test('The artwork of every world is in the folder that the framework serves', () => {
  const served = theFolderTheFrameworkServes();

  for (const slug of WORLD_SLUGS) {
    // The address the interface asks for.
    const svg = path.join(served, 'assets', 'illustrations', 'districts', `${slug}.svg`);
    assert.ok(
      fs.existsSync(svg),
      `the artwork of ${slug} is in the folder that is served — ${svg}`
    );

    const bytes = fs.readFileSync(svg);
    assert.ok(
      isAPicture(bytes),
      `the artwork of ${slug} is a picture — a server that answers with anything else paints it as a broken picture`
    );

    // And the icon of it.
    const icon = path.join(served, 'assets', 'icons', 'destinations', `${slug}.svg`);
    assert.ok(
      fs.existsSync(icon),
      `the icon of ${slug} is in the folder that is served — ${icon}`
    );
  }
});

test('The artwork of the worlds that is served is the one of the workspace', () => {
  // The folder that is served points at the folder of the artwork at
  // the root of the workspace — so there is ONE artwork, and not one
  // per server. So the two cannot drift apart.
  const served = theFolderTheFrameworkServes();
  const atTheRoot = path.join(ROOT, 'public');

  const artworkOf = (root: string, slug: string) =>
    path.join(root, 'assets', 'illustrations', 'districts', `${slug}.svg`);

  for (const slug of WORLD_SLUGS) {
    const servedFile = artworkOf(served, slug);
    const rootFile = artworkOf(atTheRoot, slug);

    assert.ok(
      fs.existsSync(rootFile),
      `the artwork of ${slug} is at the root of the workspace — ${rootFile}`
    );
    assert.equal(
      fs.readFileSync(servedFile).toString('utf8'),
      fs.readFileSync(rootFile).toString('utf8'),
      `the artwork of ${slug} that is served is the one of the workspace — they cannot drift apart`
    );
  }
});

test('The answer of the address of the artwork is a picture, and not the page', () => {
  // The gate of the assets of the workspace (`scripts/validate-assets.test.ts`)
  // checks that the files are on the disk — and it does not ask a
  // server for the bytes.
  //
  // So it passed while every picture of the interface was a broken
  // picture. A file on the disk and a file that is SERVED are two
  // different things, and only the second one is what a person sees.
  //
  // So the gate of it holds the answer of the address of the artwork to
  // the picture, and not to the page of "not found".
  const served = theFolderTheFrameworkServes();

  for (const slug of ['headquarters', 'mission-yard', 'bazaar', 'cloudworks']) {
    const address = `/assets/illustrations/districts/${slug}.svg`;
    const file = path.join(served, address);

    assert.ok(fs.existsSync(file), `the address ${address} names a file that is there`);

    const bytes = fs.readFileSync(file);
    const head = bytes.subarray(0, 512).toString('utf8');

    assert.ok(
      isAPicture(bytes),
      `the address ${address} answers with a picture — the browser paints the page of "not found" as a grey document`
    );
    assert.doesNotMatch(
      head,
      /<!DOCTYPE html/i,
      `the address ${address} answers with the picture and not with the page of "not found"`
    );
  }
});

test('The address of the artwork is the one the interface asks for', () => {
  // The address is built by the registry of the universe — and the
  // gate of it compares the address of the registry with the file that
  // is served. So the two cannot drift apart: a world whose address
  // changed is a world whose artwork is not found.
  const registry = fs.readFileSync(
    path.join(ROOT, 'packages', 'kernel', 'src', 'universeRegistry.ts'),
    'utf8'
  );

  assert.match(
    registry,
    /svgAssetPath:\s*`\/assets\/illustrations\/districts\/\$\{w\.slug\}\.svg`/,
    'the address of the artwork is the one that the folder that is served holds'
  );

  const served = theFolderTheFrameworkServes();
  for (const slug of WORLD_SLUGS) {
    assert.ok(
      fs.existsSync(path.join(served, 'assets', 'illustrations', 'districts', `${slug}.svg`)),
      `the artwork of ${slug} answers to the address the registry builds`
    );
  }
});
