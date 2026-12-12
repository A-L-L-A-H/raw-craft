import assert from 'node:assert/strict';
import test from 'node:test';
import { UNIVERSE_WORLDS } from '../universeRegistry.ts';
import {
  WORLD_DIORAMA_BLUEPRINTS,
  getWorldDioramaBlueprint,
} from './worldDioramaRegistry.ts';

test('all 27 Worlds have bespoke L2 architectural diorama blueprints with unique archetypes', () => {
  assert.equal(Object.keys(WORLD_DIORAMA_BLUEPRINTS).length, 27);
  const archetypes = new Set<string>();
  for (const world of UNIVERSE_WORLDS) {
    const bp = getWorldDioramaBlueprint(world.slug);
    assert.ok(bp, `Missing L2 blueprint for ${world.slug}`);
    assert.equal(bp.slug, world.slug);
    assert.ok(bp.leftWingLabel.length >= 4);
    assert.ok(bp.rightWingLabel.length >= 4);
    assert.ok(bp.characterHref.startsWith('/assets/illustrations/characters/'));
    assert.ok(bp.props.length >= 2, `Expected at least 2 environmental props on ${world.slug}`);
    archetypes.add(bp.archetype);
  }
  assert.equal(archetypes.size, 27, 'Every one of the 27 Worlds must have its own distinct L2 archetype');
});
