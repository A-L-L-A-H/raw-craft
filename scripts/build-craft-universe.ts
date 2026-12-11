import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { optimize as svgoOptimize } from 'svgo';
import { CORE_WORLDS } from './universe/coreWorlds';
import { BUSINESS_WORLDS } from './universe/businessWorlds';
import { FRONTIER_WORLDS } from './universe/frontierWorlds';
import { CONTINENTS, INDUSTRY_PACKS, LANDMARKS, NEXUS_CAPABILITIES, WORKFLOWS } from './universe/universeMeta';
import { buildUniverseMaps } from './universe/maps';
import type { IndustryPackSpec, WorkflowSpec, WorldSpec } from './universe/types';

const ROOT = process.cwd();

const SYSTEM_FONTS = [
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-ExtraBold.ttf',
  '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf',
  '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Medium.ttf',
  '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Regular.ttf',
].filter((f) => fs.existsSync(f));

function writeFileEnsure(relPath: string, content: string): void {
  const abs = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
}

function renderSvgToPng(svg: string, width: number): Buffer {
  const resvg = new Resvg(svg, {
    background: '#17191E',
    fitTo: { mode: 'width', value: width },
    font: {
      fontFiles: SYSTEM_FONTS,
      loadSystemFonts: true,
      defaultFontFamily: 'DejaVu Sans',
    },
  });
  return Buffer.from(resvg.render().asPng());
}

function validateSvgStrict(svg: string, fileLabel: string): void {
  try {
    svgoOptimize(svg, {
      multipass: false,
      plugins: [{ name: 'preset-default', params: { overrides: { cleanupIds: false } } }],
    });
  } catch (err) {
    throw new Error(`Invalid SVG XML in ${fileLabel}: ${String(err)}`);
  }
}

function continentLabel(id: WorldSpec['continent']): string {
  const c = CONTINENTS.find((x) => x.id === id);
  return c ? `Continent ${c.roman} — ${c.name}` : id;
}

function formatBullets(items: string[]): string {
  return items.map((x) => `- ${x}`).join('\n');
}

function renderWorldSpecificationMd(w: WorldSpec, bySlug: Map<string, WorldSpec>): string {
  const neighborLines = w.neighboringWorlds.map((slug) => {
    const n = bySlug.get(slug);
    return n ? `- **${n.number} ${n.name}** (\`${n.slug}\`, ${continentLabel(n.continent)})` : `- \`${slug}\``;
  });

  return `# World ${w.number} — ${w.name}

> **World ID:** \`${w.id}\` · **Slug:** \`${w.slug}\` · **Continent:** ${continentLabel(w.continent)} · **Functional Domain:** ${w.category}

---

## Core Specification

- **World ID:** \`${w.id}\`
- **World Name:** ${w.name}
- **Continent:** ${continentLabel(w.continent)}
- **Functional Domain:** ${w.category}
- **Planned Route:** \`${w.route}\`
- **SVG Namespace Prefix:** \`${w.svgPrefix}-*\`
- **Current Production Status:** \`${w.productionStatus}\`
- **Primary Purpose:** ${w.primaryPurpose}

## Domain Responsibilities & Boundaries

### Primary Responsibilities
${formatBullets(w.primaryResponsibilities)}

### Owned Business Entities
${formatBullets(w.ownedEntities.map((e) => `\`${e}\``))}

### Core Operations
${formatBullets(w.coreOperations)}

### Supporting Capabilities
${formatBullets(w.supportingCapabilities)}

### Data Dependencies & Relationships
- **Data Dependencies:** ${w.dataDependencies.join('; ')}
- **Inbound Relationships:** ${w.inboundRelationships.join('; ')}
- **Outbound Relationships:** ${w.outboundRelationships.join('; ')}
- **Shared Nexus Services:** ${w.sharedNexusServices.join(', ')}

### Explicit Exclusions
${formatBullets(w.explicitExclusions)}

### Overlap Risk & Mitigation
${w.overlapRisksAndMitigation}

---

## Visual & Architectural Specification

- **Visual Identity:** ${w.visualIdentity}
- **Architectural Silhouette:** ${w.architecturalSilhouette}
- **Primary Building Type:** ${w.primaryBuildingType}
- **Architectural Language:** ${w.architecturalLanguage}
- **Structural Characteristics:** ${w.structuralCharacteristics}
- **Main Building:** ${w.mainBuilding}
- **Signature Landmark:** ${w.signatureLandmark}
- **Entrance Design:** ${w.entranceDesign}
- **Signage:** ${w.signageConcept}

### Supporting Buildings
${formatBullets(w.supportingBuildings)}

### Environmental Props
${formatBullets(w.environmentalProps)}

### Ambient Storytelling Details
${formatBullets(w.ambientDetails)}

---

## Scene Depth & Composition

- **Foreground (Layer 06):** ${w.foregroundLayer}
- **Midground (Layers 03–05):** ${w.midgroundLayer}
- **Background (Layers 01–02):** ${w.backgroundLayer}
- **Lighting Characteristics:** ${w.lightingCharacteristics}
- **Visual Focal Point:** ${w.visualFocalPoint}

---

## Spatial Geography & Connections

### Neighboring Worlds
${neighborLines.join('\n')}

### Infrastructure Connections
${formatBullets(w.infrastructureConnections)}

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
${w.existingAssets.length > 0 ? formatBullets(w.existingAssets.map((a) => `\`${a}\``)) : '- None yet (blueprint-only in Prompt 02.5; scheduled for Prompt 03 vector production).'}

### Important Visual Assets
${formatBullets(w.importantVisualAssets.map((a) => `\`${a}\``))}

### Potential Interactive Areas (Layer 07 Overlay)
${formatBullets(w.potentialInteractiveAreas)}

### Asset Dependencies
${formatBullets(w.assetDependencies)}

### Future Production Requirements
${formatBullets(w.futureProductionRequirements)}
`;
}

function renderWorkflowMd(wf: WorkflowSpec, bySlug: Map<string, WorldSpec>): string {
  const stepRows = wf.steps
    .map((s) => {
      const w = bySlug.get(s.worldSlug);
      return `| ${s.order} | **${w?.number ?? '??'} ${s.worldName}** (\`${s.worldSlug}\`) | ${s.action} | ${s.dataExchanged} |`;
    })
    .join('\n');

  return `# Workflow ${wf.code} — ${wf.name}

- **Workflow Code:** \`${wf.code}\`
- **Initiating Event:** ${wf.initiatingEvent}
- **Participating Worlds (${wf.participatingWorlds.length}):** ${wf.participatingWorlds.map((slug) => `\`${slug}\``).join(' → ')}
- **Shared Nexus Services:** ${wf.nexusServices.join(', ')}

## Step-by-Step Responsibility & Data Handoff

| Step | Responsible World | Action | Data Exchanged |
| ---: | --- | --- | --- |
${stepRows}

## Expected Outcome

${wf.expectedOutcome}

## Failure & Human Approval Checkpoints

${formatBullets(wf.failureAndApprovalPoints)}

## Architectural Ownership Review

${wf.ownershipReviewNote}
`;
}

function renderIndustryPackMd(pack: IndustryPackSpec, bySlug: Map<string, WorldSpec>): string {
  const fmtWorld = (slug: string) => {
    const w = bySlug.get(slug);
    return w ? `**${w.number} ${w.name}** (${w.category})` : `\`${slug}\``;
  };

  return `# Industry Pack — ${pack.name}

> ${pack.summary}

## Activated World Footprint

### Required Worlds (${pack.requiredWorlds.length})
${formatBullets(pack.requiredWorlds.map(fmtWorld))}

### Optional Worlds (${pack.optionalWorlds.length})
${formatBullets(pack.optionalWorlds.map(fmtWorld))}

## Industry-Specific Capabilities
${formatBullets(pack.industryCapabilities)}

## Additional Domain Entities (Extending Core Schemas)
${formatBullets(pack.additionalEntities.map((e) => `\`${e}\``))}

## Key External Integrations (via 09 The Portal Gate)
${formatBullets(pack.keyIntegrations)}

## Pre-Configured Cross-World Workflow Templates
${formatBullets(pack.workflowTemplates)}

## Justified Visual & Environmental Extensions
${formatBullets(pack.visualExtensions)}
`;
}

async function main(): Promise<void> {
  const allWorlds: WorldSpec[] = [...CORE_WORLDS, ...BUSINESS_WORLDS, ...FRONTIER_WORLDS];
  if (allWorlds.length !== 27) {
    throw new Error(`Expected exactly 27 worlds, got ${allWorlds.length}`);
  }
  const bySlug = new Map(allWorlds.map((w) => [w.slug, w]));

  const maps = buildUniverseMaps(CONTINENTS, allWorlds, NEXUS_CAPABILITIES, LANDMARKS, WORKFLOWS);

  // 1. Write docs/universe/world-registry.json
  const registryJson = {
    brand: 'CRAFT',
    tagline: 'MAKE WORK MOVE.',
    vision: 'ONE WORKSPACE. HUMANS & AGENTS. ONE DELIVERY SYSTEM.',
    principle: 'ONE UNIVERSE. THREE CONTINENTS. TWENTY-SEVEN WORLDS. ONE OPERATING SYSTEM.',
    version: '2.5.0',
    generatedBy: 'scripts/build-craft-universe.ts',
    counts: {
      continents: CONTINENTS.length,
      worlds: allWorlds.length,
      nexusCapabilities: NEXUS_CAPABILITIES.length,
      landmarks: LANDMARKS.length,
      workflows: WORKFLOWS.length,
      industryPacks: INDUSTRY_PACKS.length,
      maps: maps.length,
    },
    continents: CONTINENTS,
    nexus: {
      isWorld: false,
      name: 'The Nexus',
      role: 'Shared Operating Foundation connecting all 27 Worlds',
      capabilities: NEXUS_CAPABILITIES,
    },
    landmarks: LANDMARKS,
    workflows: WORKFLOWS,
    industryPacks: INDUSTRY_PACKS,
    maps: maps.map((m) => ({
      id: m.id,
      name: m.name,
      svgPath: m.svgRelPath,
      pngPath: m.pngRelPath ?? null,
      width: m.width,
      height: m.height,
    })),
    worlds: allWorlds.map((w) => ({
      id: w.id,
      number: w.number,
      name: w.name,
      slug: w.slug,
      route: w.route,
      continent: w.continent,
      category: w.category,
      description: w.description,
      primaryResponsibilities: w.primaryResponsibilities,
      ownedEntities: w.ownedEntities,
      explicitExclusions: w.explicitExclusions,
      visualIdentity: {
        summary: w.visualIdentity,
        silhouette: w.architecturalSilhouette,
        primaryBuildingType: w.primaryBuildingType,
        signatureLandmark: w.signatureLandmark,
        svgPrefix: w.svgPrefix,
      },
      neighborRelationships: w.neighboringWorlds,
      sharedServices: w.sharedNexusServices,
      coordinates: {
        continent: w.continentPos,
        universe: w.universePos,
      },
      existingAssets: w.existingAssets,
      productionStatus: w.productionStatus,
      specificationFile: `docs/universe/world-specifications/${w.number}-${w.slug}.md`,
    })),
  };
  writeFileEnsure('docs/universe/world-registry.json', JSON.stringify(registryJson, null, 2) + '\n');

  // 2. Write all 27 individual world specifications
  for (const w of allWorlds) {
    const filePath = `docs/universe/world-specifications/${w.number}-${w.slug}.md`;
    writeFileEnsure(filePath, renderWorldSpecificationMd(w, bySlug));
  }

  // 3. Write docs/universe/world-registry.md
  const registryTableRows = allWorlds
    .map(
      (w) =>
        `| ${w.number} | \`${w.id}\` | **${w.name}** | \`${w.slug}\` | ${continentLabel(w.continent)} | ${w.category} | \`${w.productionStatus}\` | [Spec](world-specifications/${w.number}-${w.slug}.md) |`,
    )
    .join('\n');

  writeFileEnsure(
    'docs/universe/world-registry.md',
    `# CRAFT — Complete 27-World Registry

> Authoritative index of all 27 functional Worlds across 3 Continents. Machine-readable source: \`docs/universe/world-registry.json\`.
> Note: **The Nexus** is modeled separately as the shared operating foundation (\`docs/universe/nexus-architecture.md\`), NOT as a 28th World.

| # | ID | World Name | Slug | Continent | Category | Production Status | Spec |
| --- | --- | --- | --- | --- | --- | --- | --- |
${registryTableRows}
`,
  );

  // 4. Write docs/universe/world-responsibility-matrix.md
  const matrixRows = allWorlds
    .map(
      (w) =>
        `| **${w.number} ${w.name}** | ${w.category} | ${w.ownedEntities.slice(0, 5).map((e) => `\`${e}\``).join(', ')} | ${w.coreOperations.slice(0, 3).join('; ')} | ${w.sharedNexusServices.slice(0, 3).join(', ')} | ${w.explicitExclusions[0]} |`,
    )
    .join('\n');

  const detailedOverlapSections = allWorlds
    .map(
      (w) => `### ${w.number} ${w.name} (${w.category})
- **Primary Responsibility:** ${w.primaryPurpose}
- **Owned Entities:** ${w.ownedEntities.map((e) => `\`${e}\``).join(', ')}
- **Inbound:** ${w.inboundRelationships.join(' · ')}
- **Outbound:** ${w.outboundRelationships.join(' · ')}
- **Explicit Exclusions:** ${w.explicitExclusions.join(' | ')}
- **Overlap Mitigation:** ${w.overlapRisksAndMitigation}
`,
    )
    .join('\n');

  writeFileEnsure(
    'docs/universe/world-responsibility-matrix.md',
    `# CRAFT — Domain Boundary & Responsibility Ownership Matrix

> Twenty-seven Worlds must never become twenty-seven overlapping feature collections. Every business entity in CRAFT has exactly **one authoritative owning World**; sibling Worlds reference that entity via canonical Nexus URNs (\`craft://<world>/<entity>/<id>\`).

## Summary Ownership Matrix (All 27 Worlds)

| World | Domain | Owned Entities | Core Operations | Key Nexus Services | Primary Exclusion |
| --- | --- | --- | --- | --- | --- |
${matrixRows}

## Critical Domain Disambiguation Rules

1. **01 Headquarters vs 12 People Commons vs 11 Treasury**: Headquarters owns org units, strategic goals, and spending ceilings; People Commons owns human employees, hiring, payroll calculations, and leave; Treasury owns the double-entry ledger, invoicing, bills, and cash payouts.
2. **02 Mission Yard vs 17 Product Foundry vs 26 Research Lab**: Research Lab validates unproven deep-tech prototypes; Product Foundry owns discovery, prioritization, and PRDs; Mission Yard owns execution roadmaps, sprint cycles, tasks, and issue delivery.
3. **03 Garage vs 05 Workshop vs 21 Cloudworks**: Workshop is the interactive code editor & terminal; Garage owns authoritative Git repos, PRs, CI/CD, and versioned releases; Cloudworks owns live hosting environments, servers, storage, and networks.
4. **04 Crew District vs 07 Signal Tower vs 06 Circuit Lab**: Crew District owns AI agent personas, crews, approvals, and runs; Signal Tower owns AI providers, models, routing, fallback, and token quotas; Circuit Lab owns visual business workflow definitions (running on Nexus Workflow Foundation).
5. **08 Archive vs 25 Academy vs 23 Legal Hall**: Archive owns reference wikis, SOPs, and reusable agent skills; Academy owns structured courses, cohorts, assessments, and certifications; Legal Hall owns legally binding executed contracts, e-signatures, and IP records.
6. **09 Portal Gate vs 24 Bazaar vs 27 Network**: Portal Gate owns technical integrations (APIs, MCP servers, webhooks, workspace admin); Bazaar owns the installable marketplace of plugins, themes, Agent Packs, and Workflow Packs; Network owns external human/organizational ecosystems (partner portals, developer portal, customer community forums).
7. **14 Commerce Harbor vs 16 Supply Yard vs 22 Operations Plant**: Commerce Harbor owns customer-facing storefronts, carts, POS, and orders; Supply Yard owns vendor purchasing, warehousing, inventory bins, and freight shipping; Operations Plant owns physical manufacturing floors, machinery maintenance, facilities, fleet, and IoT.

---

## Full Per-World Boundary Audit

${detailedOverlapSections}
`,
  );

  // 5. Write docs/universe/world-relationship-map.md + workflows/*
  const wfIndexRows = WORKFLOWS.map(
    (wf) =>
      `| **${wf.code}** | [${wf.name}](workflows/workflow-${wf.code.toLowerCase()}-${wf.slug}.md) | ${wf.participatingWorlds.length} Worlds | ${wf.steps.map((s) => s.worldName.replace(/^The\s+/, '')).join(' → ')} |`,
  ).join('\n');

  writeFileEnsure(
    'docs/universe/world-relationship-map.md',
    `# CRAFT — World Relationship & Cross-World Workflow Map

Visual Architecture Schematic: \`docs/design/universe/world-relationships.svg\` (PNG preview: \`docs/design/universe/world-relationships.png\`)

## End-to-End Business Workflows (A–J)

These 10 canonical end-to-end workflows prove that all 27 Worlds across Continents I, II, and III operate as one connected operating ecosystem powered by The Nexus.

| Code | Workflow | Footprint | Flow Chain |
| --- | --- | --- | --- |
${wfIndexRows}

## Detailed Workflow Documents

All 10 workflows have individual specifications in \`docs/universe/workflows/\` detailing initiating events, per-step responsible Worlds, exchanged data contracts, shared Nexus services, failure/approval checkpoints, and critical ownership refinements.
`,
  );

  writeFileEnsure(
    'docs/universe/workflows/README.md',
    `# CRAFT Cross-World Workflows (A–J)

${WORKFLOWS.map((wf) => `- [Workflow ${wf.code} — ${wf.name}](workflow-${wf.code.toLowerCase()}-${wf.slug}.md): ${wf.initiatingEvent}`).join('\n')}
`,
  );

  for (const wf of WORKFLOWS) {
    writeFileEnsure(`docs/universe/workflows/workflow-${wf.code.toLowerCase()}-${wf.slug}.md`, renderWorkflowMd(wf, bySlug));
  }

  // 6. Write docs/universe/industry-packs/*
  writeFileEnsure(
    'docs/universe/industry-packs/README.md',
    `# CRAFT Industry Pack Architecture

CRAFT does **not** invent extra primary Worlds for vertical industries. Instead, companies activate an **Industry Pack** that turns on the required subset of the 27 Worlds, applies vertical entity extensions, registers Portal Gate connectors, and pre-loads Circuit Lab workflow templates while preserving the exact same 3-Continent / 27-World navigation model.

| Industry Pack | Required Worlds | Optional Worlds | Specification |
| --- | ---: | ---: | --- |
${INDUSTRY_PACKS.map((p) => `| **${p.name}** | ${p.requiredWorlds.length} | ${p.optionalWorlds.length} | [View Pack](${p.slug}.md) |`).join('\n')}
`,
  );

  for (const pack of INDUSTRY_PACKS) {
    writeFileEnsure(`docs/universe/industry-packs/${pack.slug}.md`, renderIndustryPackMd(pack, bySlug));
  }

  // 7. Write all 7 editable SVG maps & PNG previews in docs/design/universe/
  for (const m of maps) {
    const cleanSvg = m.svg.trim() + '\n';
    validateSvgStrict(cleanSvg, m.svgRelPath);
    writeFileEnsure(m.svgRelPath, cleanSvg);
    if (m.pngRelPath) {
      const pngBuf = renderSvgToPng(cleanSvg, m.width);
      const absPng = path.join(ROOT, m.pngRelPath);
      fs.mkdirSync(path.dirname(absPng), { recursive: true });
      fs.writeFileSync(absPng, pngBuf);
      console.log(`  Rendered ${m.svgRelPath} + ${m.pngRelPath} (${m.width}x${m.height})`);
    }
  }

  console.log(
    `CRAFT Universe Build Complete: 27 world specs, 10 workflows, 10 industry packs, 7 SVG maps, 7 PNG previews, and world-registry.json.`,
  );
}

main().catch((err) => {
  console.error('CRAFT Universe Build failed:', err);
  process.exit(1);
});
