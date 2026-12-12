import rawRegistry from '../../../docs/universe/world-registry.json';

export type ContinentId = 'the-core' | 'the-business' | 'the-frontier';

export type WorldSlug =
  | 'headquarters'
  | 'mission-yard'
  | 'garage'
  | 'crew-district'
  | 'workshop'
  | 'circuit-lab'
  | 'signal-tower'
  | 'archive'
  | 'portal-gate'
  | 'exchange'
  | 'treasury'
  | 'people-commons'
  | 'market-square'
  | 'commerce-harbor'
  | 'service-quarter'
  | 'supply-yard'
  | 'product-foundry'
  | 'town-square'
  | 'observatory'
  | 'guardian-citadel'
  | 'cloudworks'
  | 'operations-plant'
  | 'legal-hall'
  | 'bazaar'
  | 'academy'
  | 'research-lab'
  | 'network';

export interface ContinentMeta {
  id: ContinentId;
  roman: 'I' | 'II' | 'III';
  name: string;
  subtitle: string;
  purpose: string;
  worldRange: string;
  terrainIdentity: string;
  elevationProfile: string;
  atmosphereAndLighting: string;
  focalCenterpiece: string;
  primaryTransitSpine: string;
  accentCue: string;
}

export interface NexusCapabilityMeta {
  number: string;
  id: string;
  name: string;
  summary: string;
  capabilities: string[];
  primaryConsumers: string[];
  antiDuplicationRule: string;
}

export interface UniverseLandmarkMeta {
  number: string;
  id: string;
  name: string;
  region: string;
  role: string;
  visualForm: string;
  connectedWorlds: WorldSlug[];
  universePos: { x: number; y: number };
}

export interface UniverseWorkflowStep {
  order: number;
  worldSlug: WorldSlug;
  worldName: string;
  action: string;
  dataExchanged: string;
}

export interface UniverseWorkflowMeta {
  code: string;
  slug: string;
  name: string;
  initiatingEvent: string;
  participatingWorlds: WorldSlug[];
  steps: UniverseWorkflowStep[];
  nexusServices: string[];
  expectedOutcome: string;
  failureAndApprovalPoints: string[];
  ownershipReviewNote: string;
}

export interface IndustryPackMeta {
  slug: string;
  name: string;
  summary: string;
  requiredWorlds: WorldSlug[];
  optionalWorlds: WorldSlug[];
  industryCapabilities: string[];
  additionalEntities: string[];
  keyIntegrations: string[];
  workflowTemplates: string[];
  visualExtensions: string[];
}

export interface UniverseWorldMeta {
  id: string;
  number: string;
  shortcutInContinent: string;
  name: string;
  slug: WorldSlug;
  route: `/world/${WorldSlug}`;
  continent: ContinentId;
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
  neighborRelationships: WorldSlug[];
  sharedServices: string[];
  coordinates: {
    continent: { x: number; y: number };
    universe: { x: number; y: number };
  };
  /** Percentage coordinates (0–100) for responsive Layer 07 hotspots inside a 1600x960 Continent canvas */
  continentHotspot: {
    x: number;
    y: number;
    tiltDeg: number;
  };
  svgAssetPath: string;
  pngAssetPath: string;
  iconAssetPath: string;
  isPilotHero: boolean;
}

const REGISTRY = rawRegistry as {
  brand: string;
  tagline: string;
  vision: string;
  principle: string;
  version: string;
  continents: ContinentMeta[];
  nexus: {
    isWorld: boolean;
    name: string;
    role: string;
    capabilities: NexusCapabilityMeta[];
  };
  landmarks: UniverseLandmarkMeta[];
  workflows: UniverseWorkflowMeta[];
  industryPacks: IndustryPackMeta[];
  worlds: Array<{
    id: string;
    number: string;
    name: string;
    slug: WorldSlug;
    route: `/world/${WorldSlug}`;
    continent: ContinentId;
    category: string;
    description: string;
    primaryResponsibilities: string[];
    ownedEntities: string[];
    explicitExclusions: string[];
    visualIdentity: UniverseWorldMeta['visualIdentity'];
    neighborRelationships: WorldSlug[];
    sharedServices: string[];
    coordinates: {
      continent: { x: number; y: number };
      universe: { x: number; y: number };
    };
  }>;
};

/** Hand-tuned 1600x960 percentage stage placements for all 27 Worlds (9 per Continent) */
const CONTINENT_HOTSPOTS: Record<WorldSlug, { x: number; y: number; tiltDeg: number }> = {
  // Continent I — The Core
  'signal-tower': { x: 14.5, y: 24, tiltDeg: -1.6 },
  headquarters: { x: 50, y: 26, tiltDeg: -1.0 },
  archive: { x: 84.5, y: 25, tiltDeg: 1.5 },
  'circuit-lab': { x: 15.5, y: 49, tiltDeg: -1.3 },
  'mission-yard': { x: 69, y: 48, tiltDeg: 1.3 },
  workshop: { x: 31, y: 63, tiltDeg: -1.1 },
  garage: { x: 84, y: 65, tiltDeg: -1.6 },
  'crew-district': { x: 16, y: 77, tiltDeg: -1.8 },
  'portal-gate': { x: 51, y: 78, tiltDeg: -0.9 },

  // Continent II — The Business
  exchange: { x: 25, y: 27, tiltDeg: -1.3 },
  treasury: { x: 51, y: 23, tiltDeg: 0.8 },
  'people-commons': { x: 78, y: 26, tiltDeg: 1.4 },
  'market-square': { x: 14.5, y: 49, tiltDeg: -1.7 },
  'product-foundry': { x: 37, y: 47, tiltDeg: -1.0 },
  'town-square': { x: 62, y: 46, tiltDeg: 1.1 },
  'commerce-harbor': { x: 22, y: 74, tiltDeg: -1.4 },
  'service-quarter': { x: 51, y: 75, tiltDeg: 0.9 },
  'supply-yard': { x: 80, y: 72, tiltDeg: -1.2 },

  // Continent III — The Frontier
  observatory: { x: 19, y: 24, tiltDeg: -1.4 },
  'guardian-citadel': { x: 45, y: 22, tiltDeg: 0.9 },
  'legal-hall': { x: 67, y: 24, tiltDeg: 1.1 },
  academy: { x: 86, y: 29, tiltDeg: 1.5 },
  cloudworks: { x: 17, y: 50, tiltDeg: -1.5 },
  bazaar: { x: 64, y: 52, tiltDeg: 1.2 },
  'operations-plant': { x: 24, y: 76, tiltDeg: -1.3 },
  'research-lab': { x: 50, y: 75, tiltDeg: -0.8 },
  network: { x: 82, y: 72, tiltDeg: 1.4 },
};

const PILOT_HERO_SLUGS = new Set<WorldSlug>(['headquarters', 'commerce-harbor']);

export const UNIVERSE_BRAND = {
  brand: REGISTRY.brand,
  tagline: REGISTRY.tagline,
  vision: REGISTRY.vision,
  principle: REGISTRY.principle,
  version: REGISTRY.version,
} as const;

export const CONTINENTS: readonly ContinentMeta[] = REGISTRY.continents;
export const NEXUS_CAPABILITIES: readonly NexusCapabilityMeta[] = REGISTRY.nexus.capabilities;
export const UNIVERSE_LANDMARKS: readonly UniverseLandmarkMeta[] = REGISTRY.landmarks;
export const UNIVERSE_WORKFLOWS: readonly UniverseWorkflowMeta[] = REGISTRY.workflows;
export const INDUSTRY_PACKS: readonly IndustryPackMeta[] = REGISTRY.industryPacks;

export const UNIVERSE_WORLDS: readonly UniverseWorldMeta[] = REGISTRY.worlds.map((w) => {
  const numericOrder = Number(w.number);
  const shortcutInContinent = String(((numericOrder - 1) % 9) + 1);
  return {
    ...w,
    shortcutInContinent,
    continentHotspot: CONTINENT_HOTSPOTS[w.slug],
    svgAssetPath: `/assets/illustrations/districts/${w.slug}.svg`,
    pngAssetPath: `/assets/illustrations/districts/${w.slug}.png`,
    iconAssetPath: `/assets/icons/destinations/${w.slug}.svg`,
    isPilotHero: PILOT_HERO_SLUGS.has(w.slug),
  };
});

export const VALID_WORLD_SLUGS: ReadonlySet<string> = new Set(UNIVERSE_WORLDS.map((w) => w.slug));

export function isValidWorldSlug(slug: string): slug is WorldSlug {
  return VALID_WORLD_SLUGS.has(slug);
}

export function getContinentById(id: string): ContinentMeta | undefined {
  return CONTINENTS.find((c) => c.id === id);
}

export function getWorldBySlug(slug: string): UniverseWorldMeta | undefined {
  return UNIVERSE_WORLDS.find((w) => w.slug === slug);
}

export function getWorldsByContinent(continentId: ContinentId): UniverseWorldMeta[] {
  return UNIVERSE_WORLDS.filter((w) => w.continent === continentId);
}

export function getWorldByContinentShortcut(continentId: ContinentId, key: string): UniverseWorldMeta | undefined {
  return UNIVERSE_WORLDS.find((w) => w.continent === continentId && w.shortcutInContinent === key);
}

export function getNeighborWorld(currentSlug: WorldSlug | null, direction: 'next' | 'prev'): UniverseWorldMeta {
  if (!currentSlug) {
    return UNIVERSE_WORLDS[0];
  }
  const idx = UNIVERSE_WORLDS.findIndex((w) => w.slug === currentSlug);
  const safeIdx = idx === -1 ? 0 : idx;
  const delta = direction === 'next' ? 1 : -1;
  return UNIVERSE_WORLDS[(safeIdx + delta + UNIVERSE_WORLDS.length) % UNIVERSE_WORLDS.length];
}

export function getWorkflowByCode(code: string): UniverseWorkflowMeta | undefined {
  return UNIVERSE_WORKFLOWS.find((wf) => wf.code.toUpperCase() === code.toUpperCase());
}

export function getIndustryPackBySlug(slug: string): IndustryPackMeta | undefined {
  return INDUSTRY_PACKS.find((p) => p.slug === slug);
}

export function searchUniverseWorlds(query: string): UniverseWorldMeta[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...UNIVERSE_WORLDS];
  return UNIVERSE_WORLDS.filter((w) => {
    const continent = getContinentById(w.continent);
    const haystack = [
      w.number,
      w.name,
      w.slug,
      w.category,
      w.description,
      continent?.name ?? '',
      continent?.roman ?? '',
      ...w.ownedEntities,
      ...w.primaryResponsibilities,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export interface UniverseCommandEntry {
  id: string;
  group:
    | 'Live Work Items (SQLite)'
    | 'Continents'
    | 'Worlds'
    | 'Workflows (A–J)'
    | 'Universe & Actions';
  label: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  actionType:
    | 'navigate-universe'
    | 'navigate-continent'
    | 'navigate-world'
    | 'trace-workflow'
    | 'open-nexus'
    | 'open-atlas'
    | 'open-quick-create'
    | 'open-inbox'
    | 'open-system'
    | 'toggle-focus';
  continentId?: ContinentId;
  worldSlug?: WorldSlug;
  workflowCode?: string;
}

export function buildUniverseCommandEntries(): UniverseCommandEntry[] {
  const continentEntries: UniverseCommandEntry[] = CONTINENTS.map((c, idx) => ({
    id: `continent-${c.id}`,
    group: 'Continents',
    label: `Continent ${c.roman} · ${c.name}`,
    subtitle: `${c.worldRange} · ${c.subtitle}`,
    keywords: `${c.roman} ${c.name} ${c.subtitle} ${c.worldRange} continent`.toLowerCase(),
    shortcut: `⇧${idx + 1}`,
    actionType: 'navigate-continent',
    continentId: c.id,
  }));

  const worldEntries: UniverseCommandEntry[] = UNIVERSE_WORLDS.map((w) => {
    const c = getContinentById(w.continent);
    return {
      id: `world-${w.slug}`,
      group: 'Worlds',
      label: `${w.number} ${w.name}`,
      subtitle: `${w.category} · ${c?.name ?? ''} · ${w.ownedEntities.slice(0, 3).join(' · ')}`,
      keywords: [
        w.number,
        w.name,
        w.slug,
        w.category,
        c?.name ?? '',
        ...w.ownedEntities,
        ...w.primaryResponsibilities,
      ]
        .join(' ')
        .toLowerCase(),
      shortcut: w.continent === 'the-core' ? w.shortcutInContinent : undefined,
      actionType: 'navigate-world',
      worldSlug: w.slug,
    };
  });

  const workflowEntries: UniverseCommandEntry[] = UNIVERSE_WORKFLOWS.map((wf) => ({
    id: `workflow-${wf.code}`,
    group: 'Workflows (A–J)',
    label: `Workflow ${wf.code} · ${wf.name}`,
    subtitle: `${wf.steps.length} steps across ${wf.participatingWorlds.length} Worlds`,
    keywords: `workflow trace ${wf.code} ${wf.name} ${wf.slug} ${wf.participatingWorlds.join(' ')}`.toLowerCase(),
    actionType: 'trace-workflow',
    workflowCode: wf.code,
  }));

  const actionEntries: UniverseCommandEntry[] = [
    {
      id: 'act-universe-home',
      group: 'Universe & Actions',
      label: 'Return to CRAFT Universe Panorama',
      subtitle: 'Zoom all the way out to the 3-Continent overview & Nexus hub',
      keywords: 'universe home overview panorama map 3 continents nexus'.toLowerCase(),
      shortcut: 'H',
      actionType: 'navigate-universe',
    },
    {
      id: 'act-nexus',
      group: 'Universe & Actions',
      label: 'Inspect The Nexus (10 Shared Services)',
      subtitle: 'View all 10 cross-cutting shared services and live SQLite transit pulses',
      keywords: 'nexus shared services events pulses transit platform foundation plaza'.toLowerCase(),
      shortcut: 'N',
      actionType: 'open-nexus',
    },
    {
      id: 'act-quick-create',
      group: 'Universe & Actions',
      label: 'Quick Create Work Item (Any World)',
      subtitle: 'Dispatch a task, issue, agent run, or note to any of the 27 Worlds in SQLite',
      keywords: 'new create task issue agent run note dispatch add'.toLowerCase(),
      shortcut: 'C',
      actionType: 'open-quick-create',
    },
    {
      id: 'act-atlas',
      group: 'Universe & Actions',
      label: 'Open 27-World Atlas & Workflow Tracer',
      subtitle: 'Browse all 3 Continents, trace Workflows A–J, and switch Industry Packs',
      keywords: 'atlas directory map 27 worlds workflow trace industry pack'.toLowerCase(),
      shortcut: 'M',
      actionType: 'open-atlas',
    },
    {
      id: 'act-focus-mode',
      group: 'Universe & Actions',
      label: 'Toggle Focus & Stillness Mode',
      subtitle: 'Pause ambient scene animations for high-focus operations',
      keywords: 'focus stillness pause motion calm reduce animations'.toLowerCase(),
      actionType: 'toggle-focus',
    },
    {
      id: 'act-inbox',
      group: 'Universe & Actions',
      label: 'Open Unified Nexus Inbox',
      subtitle: 'Review cross-world notifications and pending agent approvals',
      keywords: 'inbox notifications approvals alerts unread'.toLowerCase(),
      shortcut: 'I',
      actionType: 'open-inbox',
    },
    {
      id: 'act-system',
      group: 'Universe & Actions',
      label: 'System Health & Workspace Profile',
      subtitle: 'Inspect Odoo-style ORM auto-sync, /api/health, and Nexus status',
      keywords: 'health api sqlite backend profile settings'.toLowerCase(),
      shortcut: 'S',
      actionType: 'open-system',
    },
  ];

  return [...continentEntries, ...worldEntries, ...workflowEntries, ...actionEntries];
}

export function filterUniverseCommandEntries(
  entries: UniverseCommandEntry[],
  query: string
): UniverseCommandEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter(
    (entry) =>
      entry.label.toLowerCase().includes(q) ||
      entry.subtitle.toLowerCase().includes(q) ||
      entry.keywords.includes(q)
  );
}

export function getWorkflowsForWorld(slug: WorldSlug): UniverseWorkflowMeta[] {
  return UNIVERSE_WORKFLOWS.filter((wf) => wf.participatingWorlds.includes(slug));
}
