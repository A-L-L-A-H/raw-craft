import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/**
 * The crest of the workspace is not under the header of the interface.
 *
 * The crest was drawn in the middle of the canvas of the panorama, at a
 * fixed coordinate — and the header of the interface is HTML that
 * floats over the canvas, and it grows towards the middle as the
 * search box appears.
 *
 * So the cluster of the right covered the right half of the wordmark,
 * and the name of the workspace was under it — at 1280 the "T" of
 * CRAFT was cut off by the panel of the header.
 *
 * So the crest is placed by the layout of the header now — between the
 * two clusters of it — and the layout of the header is what decides
 * where it goes.
 */

const CONTROLS = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'app',
  'world',
  'navigation',
  'FloatingWorldControls.tsx'
);
const UNIVERSE_SCENE = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'app',
  'world',
  'scenes',
  'UniverseScene.tsx'
);

test('The crest is in the header, and not in the canvas', () => {
  const controls = fs.readFileSync(CONTROLS, 'utf8');
  const scene = fs.readFileSync(UNIVERSE_SCENE, 'utf8');

  // The crest is in the header of the interface — between the two
  // clusters of it.
  assert.match(
    controls,
    /MAKE WORK MOVE · 99 BELLUM/,
    'the crest is written in the header of the interface'
  );

  // And it is not drawn in the canvas any more — because the canvas
  // does not know where the header is.
  assert.doesNotMatch(
    scene,
    /MAKE WORK MOVE · 99 BELLUM/,
    'the crest is not drawn in the canvas — the canvas does not know where the header is'
  );
});

test('The crest is between the two clusters of the header', () => {
  const source = fs.readFileSync(CONTROLS, 'utf8');

  // The crest sits in a box that takes the space that is left — so the
  // layout of the header decides where it goes, and it can never be
  // under one of the clusters.
  assert.match(
    source,
    /flex-1 justify-center/,
    'the crest takes the space that is left between the two clusters'
  );
  assert.match(
    source,
    /min-w-0/,
    'and it can shrink — so it never pushes a cluster off the edge'
  );
});

test('The line under the wordmark is never cut in the middle of a word', () => {
  const source = fs.readFileSync(CONTROLS, 'utf8');

  // The line was cut in the middle of a word — "99 BEL…" — because it
  // was one long string in a box that was too narrow for it.
  assert.match(
    source,
    /<span className="xl:hidden">99 BELLUM<\/span>/,
    'the line has a short form for the band where the long one does not fit'
  );
  assert.match(
    source,
    /tracking-\[0\.12em\]/,
    'and the letters are not spread so wide that the line does not fit'
  );
});
