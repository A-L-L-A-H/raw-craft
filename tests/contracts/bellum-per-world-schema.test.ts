import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { BELLUM_EXPANSION_WORLDS } from '@craft/kernel';
import {
  BELLUM_EXPANSION_ADDONS,
  deriveExpansionWorldSchema,
} from '@craft/addons';

const ROOT = process.cwd();
const SPEC_DIR = path.join(ROOT, 'docs', 'universe', 'world-specifications');
const WORKSPACE_PATH = path.join(
  ROOT,
  'apps',
  'web',
  'src',
  'features',
  'bellum',
  'ExpansionWorldWorkspace.tsx'
);

function safeToken(slug: string): string {
  return slug.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase();
}

/**
 * The expansion worlds have to differ from one another.
 *
 * All seventy two worlds were given the schema of their archetype, so a
 * strategy world, a payroll world and a freight world kept the same records
 * under the same names and showed the same screen. The schema of a world is
 * derived from what the world owns, follows and leaves out, so a world that
 * is different has a schema that is different.
 */
test('Two expansion worlds that own different records have different schemas', () => {
  const bySlug = new Map(BELLUM_EXPANSION_WORLDS.map((w) => [w.slug, w]));

  const strategy = bySlug.get('strategy-hall');
  const payroll = bySlug.get('payroll-mint');
  assert.ok(strategy, 'the strategy world exists');
  assert.ok(payroll, 'the payroll world exists');

  const strategySchema = deriveExpansionWorldSchema(strategy, safeToken(strategy.slug));
  const payrollSchema = deriveExpansionWorldSchema(payroll, safeToken(payroll.slug));

  // The record is named after the entity the world owns.
  assert.equal(strategySchema.primaryEntity, strategy.ownedEntities[0]);
  assert.equal(payrollSchema.primaryEntity, payroll.ownedEntities[0]);
  assert.notEqual(strategySchema.primaryEntity, payrollSchema.primaryEntity);

  // The vocabulary follows the domain, not the archetype.
  assert.notEqual(
    strategySchema.codeLabel,
    payrollSchema.codeLabel,
    'a strategy world and a payroll world do not name their records the same way'
  );

  // The measure follows the domain: a payroll run is an amount, a strategic
  // pillar is a score.
  assert.equal(payrollSchema.metricType, 'currency');
  assert.equal(strategySchema.metricType, 'integer');
});

test('The stages of a record follow the workflows the world follows', () => {
  for (const world of BELLUM_EXPANSION_WORLDS) {
    const schema = deriveExpansionWorldSchema(world, safeToken(world.slug));

    // Every workflow of the world has a stage of its own, apart from the
    // first, which carries the whole cycle.
    const workflowStages = schema.stages.filter((s) => s.value.startsWith('WF-'));
    assert.equal(
      workflowStages.length,
      Math.max(0, world.workflowCodes.length - 1),
      `the world '${world.slug}' has a stage for each workflow it follows beyond the first`
    );

    // The boundaries the world declares travel with the schema.
    assert.deepEqual(
      [...schema.explicitExclusions],
      [...world.explicitExclusions],
      `the world '${world.slug}' declares the boundaries it works under`
    );
  }
});

test('Every expansion world declares its own views', () => {
  const addonsBySlug = new Map(
    BELLUM_EXPANSION_ADDONS.map((addon) => [addon.worldSlug!, addon])
  );

  for (const world of BELLUM_EXPANSION_WORLDS) {
    const addon = addonsBySlug.get(world.slug);
    assert.ok(addon, `the world '${world.slug}' has an add-on`);
    assert.ok(addon.views && addon.views.length > 0, `the world '${world.slug}' declares a view`);

    // The view names the record the world keeps.
    const ledger = addon.views!.find((v) => v.type === 'list');
    assert.ok(ledger, `the world '${world.slug}' has a list view`);
    assert.equal(ledger!.model, `bellum.${safeToken(world.slug)}`);

    // The record the world keeps is named after an entity it owns.
    const model = addon.models!.find((m) => m.name === `bellum.${safeToken(world.slug)}`);
    assert.ok(model, `the world '${world.slug}' has a model`);
    assert.equal(model!.label, world.ownedEntities[0]);
  }

  // A world that follows two workflows has a board for each of them, so the
  // screens differ when the domains differ.
  const strategy = addonsBySlug.get('strategy-hall');
  const views = strategy?.views ?? [];
  assert.ok(
    views.some((v) => v.id === 'bellum-a-board'),
    'a world that follows workflow A has a board for it'
  );
  assert.ok(
    views.some((v) => v.id === 'bellum-h-board'),
    'a world that follows workflow H has a board for it'
  );
});

test('Every expansion world has a specification', () => {
  for (const world of BELLUM_EXPANSION_WORLDS) {
    const specPath = path.join(SPEC_DIR, `${world.number}-${world.slug}.md`);
    assert.ok(
      fs.existsSync(specPath),
      `the world '${world.slug}' has a specification at ${specPath}`
    );

    const spec = fs.readFileSync(specPath, 'utf8');
    assert.match(spec, /## Derived Record Schema/, 'the specification names the derived schema');
    assert.ok(
      spec.includes(world.ownedEntities[0]),
      'the specification names the record the world keeps'
    );
  }
});

test('The workspace renders the views the world declares', () => {
  const source = fs.readFileSync(WORKSPACE_PATH, 'utf8');

  // The workspace used to build a table of its own, so the schema of a world
  // and the screen that showed it were two separate things.
  assert.match(
    source,
    /getAddonByWorldSlug\(subWorld\.slug\)\?\.views/,
    'the workspace reads the views the world declares'
  );
  assert.match(
    source,
    /AddonViewRenderer/,
    'the workspace renders the declared views'
  );

  // The bespoke table is gone.
  assert.equal(
    /<table className="w-full text-left border-collapse">/.test(source),
    false,
    'the workspace must not build a table of its own'
  );
});
