import fs from 'node:fs';
import path from 'node:path';
import {
  BELLUM_EXPANSION_WORLDS,
  type BellumExpansionWorldMeta,
} from '../packages/kernel/src/bellumRegistry.ts';
import { deriveExpansionWorldSchema } from '../packages/addons/src/bellumWorldSchemas.ts';
import { CONTINENTS } from '../packages/kernel/src/universeRegistry.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'docs', 'universe', 'world-specifications');

function slugToSafeToken(slug: string): string {
  return slug.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase();
}

function continentLabel(id: string): string {
  const cont = CONTINENTS.find((c) => c.id === id);
  return cont ? cont.roman + ' — ' + cont.name : id;
}

/** Wraps a value in backticks for the markdown output. */
function code(value: string): string {
  return '`' + value + '`';
}

function formatBullets(items: readonly string[]): string {
  if (items.length === 0) return '- _none declared_';
  return items.map((i) => '- ' + i).join('\n');
}

function formatBulletsRaw(items: readonly string[]): string {
  if (items.length === 0) return '- _none declared_';
  return items.map((i) => '- ' + i).join('\n');
}

/**
 * Renders the specification of one expansion world.
 *
 * The specification is derived from the same source the schema is, so the
 * document and the table cannot drift apart: the entities it lists are the
 * entities the world keeps, and the workflows it lists are the workflows its
 * stages come from.
 */
export function renderExpansionWorldSpecificationMd(
  w: BellumExpansionWorldMeta,
  bySlug: Map<string, BellumExpansionWorldMeta>
): string {
  const safeToken = slugToSafeToken(w.slug);
  const schema = deriveExpansionWorldSchema(w, safeToken);

  const neighborLines = w.neighborSlugs.map((slug) => {
    const n = bySlug.get(slug);
    return n
      ? '- **' + n.number + ' ' + n.name + '** (' + code(n.slug) + ', ' + continentLabel(n.continent) + ')'
      : '- ' + code(slug);
  });

  const entityBullets = schema.entities.map((e) => code(e));
  const stageBullets = schema.stages.map((s) => code(s.value) + ' — ' + s.label);
  const workflowBullets = schema.workflowCodes.map((c) => code(c));
  const referenceBullets = w.referenceEcosystems.map((e) => e);
  const interactiveBullets = schema.entities.map((e) => e + ' workspace');

  const viewBullets = [
    code(schema.ledgerViewId) + ' — ' + schema.primaryEntity + ' Ledger (list, grouped by stage)',
    ...schema.workflowCodes.map(
      (c) =>
        code('bellum-' + c.toLowerCase() + '-board') +
        ' — Workflow ' +
        c +
        ' Board (list, grouped by stage)'
    ),
  ];

  const slugsAsCodes = w.neighborSlugs.map((s) => code(s)).join(', ');
  const sharedAsText = w.sharedServices.join(', ') || 'none declared';

  const lines: string[] = [
    '# World ' + w.number + ' — ' + w.name,
    '',
    '> **World ID:** ' +
      code('world-' + w.number) +
      ' · **Slug:** ' +
      code(w.slug) +
      ' · **Continent:** ' +
      continentLabel(w.continent) +
      ' · **Functional Domain:** ' +
      w.category,
    '',
    '---',
    '',
    '## Core Specification',
    '',
    '- **World ID:** ' + code('world-' + w.number),
    '- **World Name:** ' + w.name,
    '- **Continent:** ' + continentLabel(w.continent),
    '- **Functional Domain:** ' + w.category,
    '- **Enterprise Discipline:** ' + w.enterpriseDiscipline,
    '- **Parent World:** ' + code(w.parentWorldSlug),
    '- **Planned Route:** ' + code('/world/' + w.slug),
    '- **Current Production Status:** ' + code('expansion-ready'),
    '- **Primary Purpose:** ' + w.description,
    '',
    '## Domain Responsibilities & Boundaries',
    '',
    '### Primary Responsibilities',
    formatBullets(w.primaryResponsibilities),
    '',
    '### Owned Business Entities',
    formatBullets(entityBullets),
    '',
    '### Core Operations',
    formatBullets(w.primaryResponsibilities),
    '',
    '### Supporting Capabilities',
    formatBullets(w.sharedServices),
    '',
    '### Data Dependencies & Relationships',
    '- **Data Dependencies:** ' + sharedAsText,
    '- **Inbound Relationships:** ' + (slugsAsCodes || 'none declared'),
    '- **Outbound Relationships:** ' + (slugsAsCodes || 'none declared'),
    '- **Shared Nexus Services:** ' + sharedAsText,
    '',
    '### Explicit Exclusions',
    formatBullets(w.explicitExclusions),
    '',
    '### Overlap Risk & Mitigation',
    'Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping ' +
      w.name +
      ' strictly to ' +
      schema.entities.join(', ') +
      ' and leaving ' +
      (w.explicitExclusions[0] ?? 'the excluded work') +
      ' to the world that owns it.',
    '',
    '---',
    '',
    '## Derived Record Schema',
    '',
    'The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.',
    '',
    '- **Model:** ' + code('bellum.' + safeToken),
    '- **Table:** ' + code('bellum_' + safeToken),
    '- **Primary Record:** ' + code(schema.primaryEntity),
    '- **Secondary Record:** ' + code(schema.secondaryEntity),
    '- **Reference Label:** ' + schema.codeLabel,
    '- **Accountable Owner Label:** ' + schema.ownerLabel,
    '- **Measure Label:** ' + schema.metricLabel + ' (' + schema.metricType + ')',
    '- **Advance Action:** ' + schema.advanceLabel,
    '- **Resolution Action:** ' + schema.resolveLabel,
    '',
    '### Record Stages',
    formatBullets(stageBullets),
    '',
    '### Workflow Codes',
    formatBullets(workflowBullets),
    '',
    '### Declared Views',
    formatBullets(viewBullets),
    '',
    '---',
    '',
    '## Spatial Geography & Connections',
    '',
    '### Neighboring Worlds',
    neighborLines.join('\n'),
    '',
    '### Reference Ecosystems',
    formatBullets(referenceBullets),
    '',
    '---',
    '',
    '## Assets, Interactivity & Production Handoff',
    '',
    '### Existing Repository Assets',
    '- ' + code('docs/universe/99-bellum-expansion.json') + ' — the domain source of this world',
    '',
    '### Potential Interactive Areas',
    formatBullets(interactiveBullets),
    '',
    '### Future Production Requirements',
    '- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.',
    '',
  ];

  return lines.join('\n');
}

/**
 * Writes the specification of every expansion world.
 *
 * The specifications are generated, so they cannot drift from the domain they
 * describe. A world that gains an entity gains a record and a specification
 * in the same run.
 */
export function buildExpansionWorldSpecifications(): number {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const bySlug = new Map(BELLUM_EXPANSION_WORLDS.map((w) => [w.slug, w]));

  let written = 0;
  for (const world of BELLUM_EXPANSION_WORLDS) {
    const filePath = path.join(OUT_DIR, world.number + '-' + world.slug + '.md');
    fs.writeFileSync(filePath, renderExpansionWorldSpecificationMd(world, bySlug), 'utf8');
    written += 1;
  }
  return written;
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const written = buildExpansionWorldSpecifications();
  console.log(
    '[craft:universe] Wrote ' +
      written +
      ' expansion world specifications to docs/universe/world-specifications/.'
  );
}
