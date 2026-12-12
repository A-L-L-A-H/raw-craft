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
import {
  CONTINENTS,
  INDUSTRY_PACKS,
  NEXUS_CAPABILITIES,
  UNIVERSE_WORKFLOWS,
  UNIVERSE_WORLDS,
  buildUniverseCommandEntries,
  filterUniverseCommandEntries,
  getContinentById,
  getWorldByContinentShortcut,
  getWorldBySlug,
  getWorldsByContinent,
  searchUniverseWorlds,
} from './universeRegistry';

test('CRAFT Core defines nine unique destinations synced with SSOT registry', () => {
  assert.equal(WORLD_DESTINATIONS.length, 9);
  const slugs = new Set(WORLD_DESTINATIONS.map((d) => d.slug));
  const shortcuts = new Set(WORLD_DESTINATIONS.map((d) => d.shortcutKey));
  assert.equal(slugs.size, 9);
  assert.equal(shortcuts.size, 9);
  assert.equal(getDestinationByShortcut('1')?.slug, 'headquarters');
  assert.equal(getDestinationByShortcut('9')?.slug, 'portal-gate');
  assert.equal(getDestinationBySlug('garage')?.osLabel, 'Engineering OS');
  assert.ok(!getDestinationBySlug('headquarters')?.functions.includes('People'));
});

test('CRAFT Universe SSOT exposes 3 Continents, 27 Worlds, 10 Nexus capabilities, 10 Workflows, and 10 Industry Packs', () => {
  assert.equal(CONTINENTS.length, 3);
  assert.equal(UNIVERSE_WORLDS.length, 27);
  assert.equal(NEXUS_CAPABILITIES.length, 10);
  assert.equal(UNIVERSE_WORKFLOWS.length, 10);
  assert.equal(INDUSTRY_PACKS.length, 10);

  assert.equal(getWorldsByContinent('the-core').length, 9);
  assert.equal(getWorldsByContinent('the-business').length, 9);
  assert.equal(getWorldsByContinent('the-frontier').length, 9);

  assert.equal(getContinentById('the-business')?.roman, 'II');
  assert.equal(getWorldByContinentShortcut('the-business', '5')?.slug, 'commerce-harbor');
  assert.equal(getWorldBySlug('commerce-harbor')?.isPilotHero, true);
  assert.equal(getWorldBySlug('headquarters')?.isPilotHero, true);
});

test('searchDestinations and searchUniverseWorlds match across all 27 Worlds', () => {
  assert.equal(searchDestinations('').length, 9);
  assert.equal(searchDestinations('coding studio')[0]?.slug, 'workshop');
  assert.equal(searchDestinations('mcp')[0]?.slug, 'portal-gate');
  assert.equal(searchDestinations('fallback')[0]?.slug, 'signal-tower');
  assert.equal(searchDestinations('nonexistent-xyz').length, 0);

  assert.equal(searchUniverseWorlds('').length, 27);
  assert.equal(searchUniverseWorlds('commerce harbor')[0]?.slug, 'commerce-harbor');
  assert.equal(searchUniverseWorlds('observatory')[0]?.slug, 'observatory');
  assert.equal(searchUniverseWorlds('frontier').length, 9);
});

test('getNeighborDestination wraps cleanly forward and backward', () => {
  assert.equal(getNeighborDestination('portal-gate', 'next').slug, 'headquarters');
  assert.equal(getNeighborDestination('headquarters', 'prev').slug, 'portal-gate');
  assert.equal(getNeighborDestination(null, 'next').slug, 'headquarters');
});

test('command palette builders find all 27 Worlds, Continents, Workflows, and Actions', () => {
  const entries = buildCommandEntries();
  assert.ok(entries.length >= 14);
  const atlasHits = filterCommandEntries(entries, 'atlas');
  assert.equal(atlasHits[0]?.actionType, 'open-atlas');

  const uEntries = buildUniverseCommandEntries();
  assert.ok(uEntries.length >= 46); // 3 continents + 27 worlds + 10 workflows + 6 actions
  const wfHits = filterUniverseCommandEntries(uEntries, 'lead to revenue');
  assert.equal(wfHits[0]?.actionType, 'trace-workflow');
  assert.equal(wfHits[0]?.workflowCode, 'B');
  const harborHits = filterUniverseCommandEntries(uEntries, 'harbor');
  assert.ok(harborHits.some((e) => e.worldSlug === 'commerce-harbor'));
});
