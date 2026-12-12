import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_ZOOM,
  DEFAULT_CAMERA,
  SEVEN_LAYER_ORDER,
  buildCameraTransform,
  clampCamera,
  clampZoom,
  focusCameraOn,
  formatZoomPercent,
  maxPanPctForZoom,
  panCameraBy,
  resolveDetailTier,
  zoomCameraBy,
} from './cameraEngine';
import {
  CONTINENTS,
  INDUSTRY_PACKS,
  NEXUS_CAPABILITIES,
  UNIVERSE_WORKFLOWS,
  UNIVERSE_WORLDS,
  getWorldsByContinent,
} from '../universeRegistry';

test('camera zoom clamps cleanly to valid min/max bounds', () => {
  assert.equal(clampZoom(0.4), CAMERA_MIN_ZOOM);
  assert.equal(clampZoom(1.5), 1.5);
  assert.equal(clampZoom(5.2), CAMERA_MAX_ZOOM);
  assert.equal(clampZoom(Number.NaN), CAMERA_MIN_ZOOM);
});

test('camera pan bounds stay zero at 1x zoom and scale safely when zoomed in', () => {
  assert.equal(maxPanPctForZoom(1), 0);
  assert.equal(maxPanPctForZoom(2), 25);

  const atDefault = panCameraBy(DEFAULT_CAMERA, 40, -30);
  assert.deepEqual(atDefault, DEFAULT_CAMERA);

  const zoomed = clampCamera({ zoom: 2, panX: 99, panY: -99 });
  assert.deepEqual(zoomed, { zoom: 2, panX: 25, panY: -25 });
});

test('focusCameraOn centers target coordinates inside bounded viewport', () => {
  const coreFocus = focusCameraOn({ xPct: 24, yPct: 35, zoom: 1.6 });
  assert.equal(coreFocus.zoom, 1.6);
  assert.ok(coreFocus.panX > 0, 'NW continent requires positive X translation');
  assert.ok(coreFocus.panY > 0, 'Upper continent requires positive Y translation');
  assert.ok(Math.abs(coreFocus.panX) <= maxPanPctForZoom(1.6));
  assert.ok(Math.abs(coreFocus.panY) <= maxPanPctForZoom(1.6));

  const reset = zoomCameraBy(coreFocus, -5);
  assert.deepEqual(reset, DEFAULT_CAMERA);
  assert.equal(buildCameraTransform(DEFAULT_CAMERA), 'none');
  assert.equal(formatZoomPercent(1.55), '155%');
});

test('progressive detail tier distinguishes dormant blueprints, active worlds, and zoomed heroes', () => {
  assert.equal(resolveDetailTier(1, false, false), 'silhouette');
  assert.equal(resolveDetailTier(1, true, false), 'standard');
  assert.equal(resolveDetailTier(1, true, true), 'hero');
  assert.equal(resolveDetailTier(1.5, true, false), 'hero');
});

test('7-layer order, 3 Continents, 27 Worlds, separate 10-service Nexus, and 10 Workflows stay consistent', () => {
  assert.equal(SEVEN_LAYER_ORDER.length, 7);
  assert.equal(SEVEN_LAYER_ORDER[0], '01-sky');
  assert.equal(SEVEN_LAYER_ORDER[6], '07-hotspots');

  assert.equal(CONTINENTS.length, 3);
  assert.equal(UNIVERSE_WORLDS.length, 27);
  assert.equal(NEXUS_CAPABILITIES.length, 10);
  assert.equal(UNIVERSE_WORKFLOWS.length, 10);
  assert.equal(INDUSTRY_PACKS.length, 10);

  for (const continent of CONTINENTS) {
    assert.equal(getWorldsByContinent(continent.id).length, 9);
  }

  // Verify every workflow step points to a valid World slug and SVG prefixes are unique
  const slugSet = new Set(UNIVERSE_WORLDS.map((w) => w.slug));
  const prefixSet = new Set(UNIVERSE_WORLDS.map((w) => w.visualIdentity.svgPrefix));
  assert.equal(prefixSet.size, 27);

  for (const wf of UNIVERSE_WORKFLOWS) {
    assert.ok(wf.steps.length >= 3, `Workflow ${wf.code} must span multiple worlds`);
    for (const step of wf.steps) {
      assert.ok(slugSet.has(step.worldSlug), `Workflow ${wf.code} references unknown world ${step.worldSlug}`);
    }
  }
});
