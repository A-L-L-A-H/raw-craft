import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UNIVERSE_WORLDS, getWorldBySlug, getWorkflowByCode } from './universeRegistry';
import {
  ALL_99_WORLDS,
  BELLUM_EXPANSION_WORLDS,
  VALID_99_WORLD_SLUGS,
  getAnyBellumWorldBySlug,
  getBellumStats,
  getSubWorldsForParent,
  isValid99WorldSlug,
  searchAll99Worlds,
} from './bellumRegistry';

describe('99 BELLUM — 27 Primary + 72 Expansion = 99 Worlds Invariant', () => {
  it('enforces the exact 27 + 72 = 99 mathematical invariant and unique numbering 01–99', () => {
    assert.equal(UNIVERSE_WORLDS.length, 27);
    assert.equal(BELLUM_EXPANSION_WORLDS.length, 72);
    assert.equal(ALL_99_WORLDS.length, 99);
    assert.equal(VALID_99_WORLD_SLUGS.size, 99);

    const stats = getBellumStats();
    assert.equal(stats.primaryWorlds, 27);
    assert.equal(stats.expansionWorlds, 72);
    assert.equal(stats.totalWorlds, 99);
    assert.equal(
      stats.continentTotals.reduce((acc, c) => acc + c.total, 0),
      99
    );

    const numbers = ALL_99_WORLDS.map((w) => Number(w.number));
    for (let i = 1; i <= 99; i++) {
      assert.equal(numbers[i - 1], i, `Expected World #${i} in canonical order`);
    }
  });

  it('grounds every expansion world in a valid parent on the same continent with uneven domain distribution', () => {
    const childCounts: number[] = [];

    for (const primary of UNIVERSE_WORLDS) {
      const children = getSubWorldsForParent(primary.slug);
      assert.ok(children.length >= 1, `${primary.name} must host at least 1 expansion world`);
      childCounts.push(children.length);
      for (const child of children) {
        assert.equal(
          child.continent,
          primary.continent,
          `${child.name} must share continent with parent ${primary.name}`
        );
        assert.ok(child.primaryResponsibilities.length >= 3);
        assert.ok(child.ownedEntities.length >= 3);
        assert.ok(child.explicitExclusions.length >= 2);
        assert.ok(child.referenceEcosystems.length >= 2);
        for (const neighbor of child.neighborSlugs) {
          assert.ok(
            isValid99WorldSlug(neighbor),
            `Neighbor "${neighbor}" of ${child.slug} must be a valid 99-World slug`
          );
        }
        for (const wfCode of child.workflowCodes) {
          assert.ok(
            getWorkflowByCode(wfCode),
            `Workflow "${wfCode}" on ${child.slug} must exist in A–J`
          );
        }
      }
    }

    const distinctCounts = new Set(childCounts);
    assert.ok(
      distinctCounts.size >= 3,
      `Expected uneven domain-driven distribution across parents, got counts: ${[...distinctCounts].join(',')}`
    );
  });

  it('searches and resolves all 99 Worlds across enterprise disciplines and parent relationships', () => {
    assert.equal(getAnyBellumWorldBySlug('plm-forge')?.number, '76');
    assert.equal(getAnyBellumWorldBySlug('plm-forge')?.parentWorldSlug, 'product-foundry');
    assert.equal(getAnyBellumWorldBySlug('aiops-deck')?.number, '88');
    assert.equal(getAnyBellumWorldBySlug('partner-portal')?.number, '99');

    const glMatches = searchAll99Worlds('General Ledger');
    assert.ok(glMatches.some((w) => w.slug === 'general-ledger' && w.number === '55'));

    const aiopsMatches = searchAll99Worlds('AIOps', { tier: 'expansion', continent: 'the-frontier' });
    assert.ok(aiopsMatches.some((w) => w.slug === 'aiops-deck'));

    const treasuryFamily = searchAll99Worlds('', { parentSlug: 'treasury' });
    assert.equal(treasuryFamily.length, 5); // 11 Treasury + 55, 56, 57, 58
    assert.ok(getWorldBySlug('treasury'));
  });
});
