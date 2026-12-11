import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

interface RegistryWorld {
  id: string;
  number: string;
  name: string;
  slug: string;
  route: string;
  continent: string;
  category: string;
  description: string;
  primaryResponsibilities: string[];
  ownedEntities: string[];
  explicitExclusions: string[];
  visualIdentity: {
    summary: string;
    silhouette: string;
    primaryBuildingType: string;
    signatureLandmark: string;
    svgPrefix: string;
  };
  neighborRelationships: string[];
  sharedServices: string[];
  productionStatus: string;
  specificationFile: string;
}

interface UniverseRegistry {
  brand: string;
  tagline: string;
  version: string;
  counts: {
    continents: number;
    worlds: number;
    nexusCapabilities: number;
    landmarks: number;
    workflows: number;
    industryPacks: number;
    maps: number;
  };
  continents: Array<{ id: string; roman: string; name: string; worldRange: string }>;
  nexus: {
    name: string;
    isWorld: boolean;
    capabilities: Array<{ number: string; id: string; name: string }>;
  };
  worlds: RegistryWorld[];
  landmarks: Array<{ id: string; number: string; name: string }>;
  workflows: Array<{ code: string; slug: string; name: string; steps: Array<{ worldSlug: string }> }>;
  industryPacks: Array<{ slug: string; name: string; requiredWorlds: string[] }>;
  maps: Array<{ id: string; svgPath: string; pngPath: string | null; width: number; height: number }>;
}

const REGISTRY_PATH = path.join(ROOT, 'docs/universe/world-registry.json');
const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8')) as UniverseRegistry;

test('world-registry.json defines 3 continents, 27 worlds, and a separate Nexus foundation', () => {
  assert.equal(registry.brand, 'CRAFT');
  assert.equal(registry.tagline, 'MAKE WORK MOVE.');
  assert.equal(registry.counts.continents, 3);
  assert.equal(registry.counts.worlds, 27);
  assert.equal(registry.counts.nexusCapabilities, 10);
  assert.equal(registry.counts.landmarks, 12);
  assert.equal(registry.counts.workflows, 10);
  assert.equal(registry.counts.industryPacks, 10);
  assert.equal(registry.counts.maps, 7);

  assert.equal(registry.continents.length, 3);
  assert.equal(registry.worlds.length, 27);
  assert.equal(registry.nexus.isWorld, false, 'The Nexus must explicitly NOT be modeled as a 28th World');
  assert.equal(registry.nexus.capabilities.length, 10);
  assert.ok(
    !registry.worlds.some((w) => w.slug === 'nexus' || w.name.toLowerCase().includes('nexus')),
    'The Nexus must not appear inside the 27 worlds array',
  );
});

test('all 27 worlds have unique numbers (01..27), slugs, IDs, SVG prefixes, distinct silhouettes, and valid neighbor links', () => {
  const numbers = new Set<string>();
  const slugs = new Set<string>();
  const ids = new Set<string>();
  const prefixes = new Set<string>();
  const silhouettes = new Set<string>();
  const visualSummaries = new Set<string>();

  for (let i = 0; i < 27; i++) {
    const w = registry.worlds[i];
    const expectedNum = String(i + 1).padStart(2, '0');
    assert.equal(w.number, expectedNum, `World index ${i} must have number ${expectedNum}`);
    assert.equal(w.id, `world-${expectedNum}`);
    assert.equal(w.route, `/world/${w.slug}`);

    assert.ok(!numbers.has(w.number), `Duplicate world number: ${w.number}`);
    assert.ok(!slugs.has(w.slug), `Duplicate world slug: ${w.slug}`);
    assert.ok(!ids.has(w.id), `Duplicate world id: ${w.id}`);
    assert.ok(!prefixes.has(w.visualIdentity.svgPrefix), `Duplicate svgPrefix: ${w.visualIdentity.svgPrefix}`);

    numbers.add(w.number);
    slugs.add(w.slug);
    ids.add(w.id);
    prefixes.add(w.visualIdentity.svgPrefix);
    silhouettes.add(w.visualIdentity.silhouette.trim().toLowerCase());
    visualSummaries.add(w.visualIdentity.summary.trim().toLowerCase());

    assert.ok(w.explicitExclusions.length >= 2, `${w.name} must define explicit non-overlap exclusions`);
    assert.ok(w.sharedServices.length >= 2, `${w.name} must reference shared Nexus capabilities`);
    assert.ok(w.ownedEntities.length >= 4, `${w.name} must declare owned entities`);
  }

  // Anti-generic uniqueness guarantee
  assert.equal(silhouettes.size, 27, 'All 27 Worlds must have distinct architectural silhouettes');
  assert.equal(visualSummaries.size, 27, 'All 27 Worlds must have distinct visual identities');

  // Verify 9 worlds per continent
  assert.equal(registry.worlds.filter((w) => w.continent === 'the-core').length, 9);
  assert.equal(registry.worlds.filter((w) => w.continent === 'the-business').length, 9);
  assert.equal(registry.worlds.filter((w) => w.continent === 'the-frontier').length, 9);

  // Verify every neighbor slug resolves to one of the 27 worlds
  for (const w of registry.worlds) {
    assert.ok(w.neighborRelationships.length >= 2, `${w.name} must connect to at least 2 neighboring worlds`);
    for (const n of w.neighborRelationships) {
      assert.ok(slugs.has(n), `${w.name} references unknown neighboring world slug: ${n}`);
      assert.notEqual(n, w.slug, `${w.name} cannot list itself as a neighbor`);
    }
  }
});

test('all 27 World Specification files exist with required architectural & visual sections', () => {
  const requiredHeadings = [
    '## Core Specification',
    '## Domain Responsibilities & Boundaries',
    '## Visual & Architectural Specification',
    '## Scene Depth & Composition',
    '## Spatial Geography & Connections',
    '## Assets, Interactivity & Prompt 03 Production Handoff',
  ];

  for (const w of registry.worlds) {
    const specFile = path.join(ROOT, w.specificationFile);
    assert.ok(fs.existsSync(specFile), `Missing World Specification: ${specFile}`);
    const content = fs.readFileSync(specFile, 'utf8');
    assert.ok(content.length > 1500, `World Specification too thin: ${specFile}`);
    for (const heading of requiredHeadings) {
      assert.ok(content.includes(heading), `${specFile} missing heading ${heading}`);
    }
    assert.ok(!/moonwitness|\bmw[-_]/i.test(content), `Forbidden MoonWitness branding found in ${specFile}`);
  }
});

test('all core universe docs, workflow docs, industry packs, and saved prompt exist', () => {
  const requiredFiles = [
    'docs/prompts/prompt-02.5-universe-architecture.md',
    'docs/universe/universe-vision.md',
    'docs/universe/universe-architecture.md',
    'docs/universe/universe-map.md',
    'docs/universe/world-registry.json',
    'docs/universe/world-registry.md',
    'docs/universe/world-responsibility-matrix.md',
    'docs/universe/world-relationship-map.md',
    'docs/universe/continent-the-core.md',
    'docs/universe/continent-the-business.md',
    'docs/universe/continent-the-frontier.md',
    'docs/universe/nexus-architecture.md',
    'docs/universe/world-navigation-architecture.md',
    'docs/universe/worldbuilding-art-direction.md',
    'docs/universe/environment-design-system.md',
    'docs/universe/prompt-03-production-contract.md',
    'docs/universe/workflows/README.md',
    'docs/universe/industry-packs/README.md',
  ];

  for (const rel of requiredFiles) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Missing required document: ${rel}`);
    const body = fs.readFileSync(full, 'utf8');
    assert.ok(body.trim().length > 400, `Document unexpectedly short: ${rel}`);
  }

  for (const wf of registry.workflows) {
    const wfPath = path.join(ROOT, 'docs/universe/workflows', `workflow-${wf.code.toLowerCase()}-${wf.slug}.md`);
    assert.ok(fs.existsSync(wfPath), `Missing workflow document: ${wfPath}`);
    for (const st of wf.steps) {
      assert.ok(
        registry.worlds.some((w) => w.slug === st.worldSlug),
        `Workflow ${wf.code} references invalid worldSlug: ${st.worldSlug}`,
      );
    }
  }

  for (const pack of registry.industryPacks) {
    const packPath = path.join(ROOT, 'docs/universe/industry-packs', `${pack.slug}.md`);
    assert.ok(fs.existsSync(packPath), `Missing industry pack doc: ${packPath}`);
    for (const slug of pack.requiredWorlds) {
      assert.ok(
        registry.worlds.some((w) => w.slug === slug),
        `Industry pack ${pack.slug} references invalid required world: ${slug}`,
      );
    }
  }
});

test('all 7 SVG schematic maps and rendered PNG previews are valid and well-formed', () => {
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(registry.maps.length, 7);

  for (const m of registry.maps) {
    const svgFile = path.join(ROOT, m.svgPath);
    assert.ok(fs.existsSync(svgFile), `Missing SVG map: ${m.svgPath}`);
    const svg = fs.readFileSync(svgFile, 'utf8').trim();
    assert.ok(svg.startsWith('<svg '), `${m.svgPath} must start with <svg`);
    assert.ok(svg.endsWith('</svg>'), `${m.svgPath} must end with </svg>`);
    assert.match(svg, /viewBox="\d+\s+\d+\s+\d+\s+\d+"/, `${m.svgPath} must declare a numeric viewBox`);
    assert.ok(svg.includes('<title>'), `${m.svgPath} must include accessible <title>`);
    assert.ok(!/moonwitness/i.test(svg), `${m.svgPath} contains forbidden branding`);

    if (m.pngPath) {
      const pngFile = path.join(ROOT, m.pngPath);
      assert.ok(fs.existsSync(pngFile), `Missing PNG preview: ${m.pngPath}`);
      const buf = fs.readFileSync(pngFile);
      assert.ok(buf.subarray(0, 8).equals(pngMagic), `${m.pngPath} is not a valid PNG`);
      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      assert.equal(width, m.width, `${m.pngPath} width mismatch`);
      assert.equal(height, m.height, `${m.pngPath} height mismatch`);
    }
  }
});
