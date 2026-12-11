import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_DESTINATIONS,
  buildCommandEntries,
  filterCommandEntries,
  getDestinationByShortcut,
  getDestinationBySlug,
  getNeighborDestination,
  searchDestinations,
} from './destinations';

test('CRAFT world defines exactly nine unique destinations with shortcuts 1-9', () => {
  assert.equal(WORLD_DESTINATIONS.length, 9);
  const slugs = new Set(WORLD_DESTINATIONS.map((d) => d.slug));
  const shortcuts = new Set(WORLD_DESTINATIONS.map((d) => d.shortcutKey));
  assert.equal(slugs.size, 9);
  assert.equal(shortcuts.size, 9);
  assert.equal(getDestinationByShortcut('1')?.slug, 'headquarters');
  assert.equal(getDestinationByShortcut('9')?.slug, 'portal-gate');
});

test('searchDestinations matches by name, OS category, and functions', () => {
  assert.equal(searchDestinations('').length, 9);
  assert.equal(searchDestinations('coding studio')[0]?.slug, 'workshop');
  assert.equal(searchDestinations('mcp')[0]?.slug, 'portal-gate');
  assert.equal(searchDestinations('fallback')[0]?.slug, 'signal-tower');
  assert.equal(searchDestinations('nonexistent-xyz').length, 0);
});

test('getNeighborDestination wraps cleanly forward and backward', () => {
  assert.equal(getNeighborDestination('portal-gate', 'next').slug, 'headquarters');
  assert.equal(getNeighborDestination('headquarters', 'prev').slug, 'portal-gate');
  assert.equal(getNeighborDestination(null, 'next').slug, 'headquarters');
});

test('command palette builder and filter find destinations and world actions', () => {
  const entries = buildCommandEntries();
  assert.ok(entries.length >= 14);
  const atlasHits = filterCommandEntries(entries, 'atlas');
  assert.equal(atlasHits[0]?.actionType, 'open-atlas');
  const crewHits = filterCommandEntries(entries, 'agent');
  assert.ok(crewHits.some((e) => e.destinationSlug === 'crew-district'));
  assert.equal(getDestinationBySlug('archive')?.osLabel, 'Knowledge OS');
});
