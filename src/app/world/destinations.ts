import {
  UNIVERSE_WORLDS,
  getWorldBySlug,
  getWorldsByContinent,
  type WorldSlug,
} from './universeRegistry';

export type DestinationSlug =
  | 'headquarters'
  | 'mission-yard'
  | 'garage'
  | 'crew-district'
  | 'workshop'
  | 'circuit-lab'
  | 'signal-tower'
  | 'archive'
  | 'portal-gate';

export type AnyWorldSlug = WorldSlug;

export interface WorldDestination {
  number: string;
  shortcutKey: string;
  slug: DestinationSlug;
  route: `/world/${DestinationSlug}`;
  name: string;
  osLabel: string;
  concept: string;
  shortDescription: string;
  functions: string[];
  /** Percentage coordinates on the 1600x960 desktop world canvas */
  hotspot: {
    x: number;
    y: number;
    labelAlign: 'center' | 'left' | 'right';
    tiltDeg: number;
  };
  /** Connected neighboring districts along bridges, cables, or pathways */
  connections: DestinationSlug[];
}

const CORE_SLUGS = new Set<string>([
  'headquarters',
  'mission-yard',
  'garage',
  'crew-district',
  'workshop',
  'circuit-lab',
  'signal-tower',
  'archive',
  'portal-gate',
]);

const CORE_CONCEPTS: Record<DestinationSlug, { concept: string; functions: string[] }> = {
  headquarters: {
    concept: 'An underground domed creative citadel for company governance.',
    functions: ['Organization', 'Teams', 'Goals', 'Budgets', 'Policies'],
  },
  'mission-yard': {
    concept: 'A chaotic but organized mission control yard.',
    functions: ['Projects', 'Issues', 'Tasks', 'Cycles', 'Roadmap', 'Calendar'],
  },
  garage: {
    concept: 'An industrial engineering hangar for source control and CI/CD.',
    functions: ['Repositories', 'Branches', 'Pull Requests', 'Pipelines', 'Builds', 'Releases'],
  },
  'crew-district': {
    concept: 'A vibrant multi-tier quarter where AI workers live and operate.',
    functions: ['Agent Directory', 'Agent Organization', 'Assignments', 'Runs', 'Approvals', 'Budgets', 'Schedules'],
  },
  workshop: {
    concept: 'An underground technical coding studio.',
    functions: ['Coding Workspace', 'Editor', 'Terminal', 'Sessions', 'File Explorer', 'Diff Review'],
  },
  'circuit-lab': {
    concept: 'A strange experimental machinery laboratory for visual automation.',
    functions: ['Automations', 'Workflow Builder', 'Triggers', 'Actions', 'Execution History'],
  },
  'signal-tower': {
    concept: 'A broadcasting and AI model routing spire.',
    functions: ['Providers', 'Models', 'Routing', 'Fallback', 'Usage', 'Budgets', 'API Keys'],
  },
  archive: {
    concept: 'A golden glass-domed underground library and knowledge vault.',
    functions: ['Documents', 'Wiki', 'SOP', 'Skills', 'Memory', 'Knowledge Search'],
  },
  'portal-gate': {
    concept: 'A monumental keystone gateway connecting CRAFT to external technical systems.',
    functions: ['Git Providers', 'MCP', 'Webhooks', 'Integrations', 'Connectors', 'Settings'],
  },
};

/**
 * Continent I (The Core) 9 destinations — derived from the Single Source of Truth
 * universeRegistry.ts (backed by docs/universe/world-registry.json).
 */
export const WORLD_DESTINATIONS: readonly WorldDestination[] = getWorldsByContinent('the-core').map((w) => {
  const slug = w.slug as DestinationSlug;
  const meta = CORE_CONCEPTS[slug];
  return {
    number: w.number,
    shortcutKey: w.shortcutInContinent,
    slug,
    route: `/world/${slug}` as `/world/${DestinationSlug}`,
    name: w.name,
    osLabel: w.category,
    concept: meta.concept,
    shortDescription: w.description,
    functions: meta.functions,
    hotspot: {
      x: w.continentHotspot.x,
      y: w.continentHotspot.y,
      labelAlign: 'center',
      tiltDeg: w.continentHotspot.tiltDeg,
    },
    connections: w.neighborRelationships.filter((n): n is DestinationSlug => CORE_SLUGS.has(n)),
  };
});

export function getDestinationBySlug(slug: string): WorldDestination | undefined {
  return WORLD_DESTINATIONS.find((d) => d.slug === slug);
}

export function getDestinationByShortcut(key: string): WorldDestination | undefined {
  return WORLD_DESTINATIONS.find((d) => d.shortcutKey === key);
}

export function searchDestinations(query: string): WorldDestination[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [...WORLD_DESTINATIONS];
  }

  return WORLD_DESTINATIONS.filter((dest) => {
    const haystack = [
      dest.number,
      dest.name,
      dest.osLabel,
      dest.concept,
      dest.shortDescription,
      ...dest.functions,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export function getNeighborDestination(
  currentSlug: DestinationSlug | null,
  direction: 'next' | 'prev'
): WorldDestination {
  if (!currentSlug) {
    return WORLD_DESTINATIONS[0];
  }
  const index = WORLD_DESTINATIONS.findIndex((d) => d.slug === currentSlug);
  const safeIndex = index === -1 ? 0 : index;
  const delta = direction === 'next' ? 1 : -1;
  const nextIndex = (safeIndex + delta + WORLD_DESTINATIONS.length) % WORLD_DESTINATIONS.length;
  return WORLD_DESTINATIONS[nextIndex];
}

export interface CommandEntry {
  id: string;
  group: 'Destinations' | 'World & Actions';
  label: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  actionType:
    | 'navigate-destination'
    | 'navigate-world'
    | 'open-atlas'
    | 'open-quick-create'
    | 'open-inbox'
    | 'open-system';
  destinationSlug?: DestinationSlug;
}

export function buildCommandEntries(): CommandEntry[] {
  const destinationCommands: CommandEntry[] = WORLD_DESTINATIONS.map((d) => ({
    id: `dest-${d.slug}`,
    group: 'Destinations',
    label: `${d.number} ${d.name}`,
    subtitle: `${d.osLabel} · ${d.functions.slice(0, 3).join(' · ')}`,
    keywords: `${d.number} ${d.name} ${d.osLabel} ${d.functions.join(' ')} ${d.shortDescription}`.toLowerCase(),
    shortcut: d.shortcutKey,
    actionType: 'navigate-destination',
    destinationSlug: d.slug,
  }));

  const actionCommands: CommandEntry[] = [
    {
      id: 'act-world-home',
      group: 'World & Actions',
      label: 'Return to CRAFT Universe',
      subtitle: 'Step back out to the 3-Continent interactive universe overview',
      keywords: 'home world universe map city return overview'.toLowerCase(),
      shortcut: 'H',
      actionType: 'navigate-world',
    },
    {
      id: 'act-quick-create',
      group: 'World & Actions',
      label: 'Quick Create Work Item',
      subtitle: 'Dispatch a task, issue, agent run, or note to SQLite',
      keywords: 'new create task issue agent run note add'.toLowerCase(),
      shortcut: 'C',
      actionType: 'open-quick-create',
    },
    {
      id: 'act-world-atlas',
      group: 'World & Actions',
      label: 'Open 27-World Atlas & Workflow Tracer',
      subtitle: 'Quick-jump index across all 3 Continents & 27 Worlds plus Workflow Trace Mode',
      keywords: 'atlas map directory jump workflow trace'.toLowerCase(),
      shortcut: 'M',
      actionType: 'open-atlas',
    },
    {
      id: 'act-inbox',
      group: 'World & Actions',
      label: 'Open Inbox & Approvals',
      subtitle: 'Review live workspace notifications and agent requests',
      keywords: 'inbox notifications alerts approvals unread'.toLowerCase(),
      shortcut: 'I',
      actionType: 'open-inbox',
    },
    {
      id: 'act-system',
      group: 'World & Actions',
      label: 'System Health & Profile',
      subtitle: 'Inspect live backend /api/health, SQLite status, and preferences',
      keywords: 'health api sqlite backend profile settings meta'.toLowerCase(),
      shortcut: 'S',
      actionType: 'open-system',
    },
  ];

  return [...destinationCommands, ...actionCommands];
}

export function filterCommandEntries(entries: CommandEntry[], query: string): CommandEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q) ||
      item.keywords.includes(q)
  );
}

export { UNIVERSE_WORLDS, getWorldBySlug };
