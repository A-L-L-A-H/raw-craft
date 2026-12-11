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

export const WORLD_DESTINATIONS: readonly WorldDestination[] = [
  {
    number: '01',
    shortcutKey: '1',
    slug: 'headquarters',
    route: '/world/headquarters',
    name: 'The Headquarters',
    osLabel: 'Company OS',
    concept: 'An underground creative headquarters.',
    shortDescription: 'Organization structure, people, teams, company goals, and operating budgets.',
    functions: ['Organization', 'People', 'Teams', 'Goals', 'Budgets'],
    hotspot: { x: 50, y: 28.5, labelAlign: 'center', tiltDeg: -1.6 },
    connections: ['signal-tower', 'archive', 'mission-yard', 'circuit-lab'],
  },
  {
    number: '02',
    shortcutKey: '2',
    slug: 'mission-yard',
    route: '/world/mission-yard',
    name: 'The Mission Yard',
    osLabel: 'Work OS',
    concept: 'A chaotic but organized mission center.',
    shortDescription: 'Projects, issues, tasks, cycles, delivery roadmap, and team calendar.',
    functions: ['Projects', 'Issues', 'Tasks', 'Cycles', 'Roadmap', 'Calendar'],
    hotspot: { x: 67.5, y: 47, labelAlign: 'center', tiltDeg: 1.4 },
    connections: ['headquarters', 'archive', 'garage', 'portal-gate'],
  },
  {
    number: '03',
    shortcutKey: '3',
    slug: 'garage',
    route: '/world/garage',
    name: 'The Garage',
    osLabel: 'Build OS',
    concept: 'An industrial engineering garage.',
    shortDescription: 'Git repositories, branches, pull requests, CI/CD pipelines, builds, and releases.',
    functions: ['Repositories', 'Branches', 'Pull Requests', 'Pipelines', 'Builds', 'Releases'],
    hotspot: { x: 85.5, y: 63, labelAlign: 'center', tiltDeg: -1.8 },
    connections: ['mission-yard', 'archive', 'portal-gate'],
  },
  {
    number: '04',
    shortcutKey: '4',
    slug: 'crew-district',
    route: '/world/crew-district',
    name: 'The Crew District',
    osLabel: 'Agent OS',
    concept: 'A place where AI workers live and operate.',
    shortDescription: 'Agent directory, agent org chart, assignments, runs, approvals, budgets, and schedules.',
    functions: ['Agent Directory', 'Agent Organization', 'Assignments', 'Runs', 'Approvals', 'Budgets', 'Schedules'],
    hotspot: { x: 14.5, y: 74.5, labelAlign: 'center', tiltDeg: -2.0 },
    connections: ['workshop', 'portal-gate'],
  },
  {
    number: '05',
    shortcutKey: '5',
    slug: 'workshop',
    route: '/world/workshop',
    name: 'The Workshop',
    osLabel: 'Coding Studio',
    concept: 'An underground technical workshop.',
    shortDescription: 'Coding workspace, editor, integrated terminal, sessions, file explorer, and diff review.',
    functions: ['Coding Workspace', 'Editor', 'Terminal', 'Sessions', 'File Explorer', 'Diff Review'],
    hotspot: { x: 24.5, y: 61.5, labelAlign: 'center', tiltDeg: -1.2 },
    connections: ['circuit-lab', 'crew-district', 'portal-gate'],
  },
  {
    number: '06',
    shortcutKey: '6',
    slug: 'circuit-lab',
    route: '/world/circuit-lab',
    name: 'The Circuit Lab',
    osLabel: 'Automation OS',
    concept: 'A strange experimental machinery laboratory.',
    shortDescription: 'Automations, visual workflow builder, triggers, actions, and execution history.',
    functions: ['Automations', 'Workflow Builder', 'Triggers', 'Actions', 'Execution History'],
    hotspot: { x: 15, y: 44, labelAlign: 'center', tiltDeg: -1.4 },
    connections: ['signal-tower', 'headquarters', 'workshop'],
  },
  {
    number: '07',
    shortcutKey: '7',
    slug: 'signal-tower',
    route: '/world/signal-tower',
    name: 'The Signal Tower',
    osLabel: 'AI Hub',
    concept: 'A broadcasting and signal-routing tower.',
    shortDescription: 'AI providers, model registry, smart routing, fallbacks, usage, budgets, and API keys.',
    functions: ['Providers', 'Models', 'Routing', 'Fallback', 'Usage', 'Budgets', 'API Keys'],
    hotspot: { x: 14.5, y: 23.5, labelAlign: 'center', tiltDeg: -1.8 },
    connections: ['headquarters', 'circuit-lab'],
  },
  {
    number: '08',
    shortcutKey: '8',
    slug: 'archive',
    route: '/world/archive',
    name: 'The Archive',
    osLabel: 'Knowledge OS',
    concept: 'An underground library and archive.',
    shortDescription: 'Documents, internal wiki, SOPs, reusable skills, shared memory, and knowledge search.',
    functions: ['Documents', 'Wiki', 'SOP', 'Skills', 'Memory', 'Knowledge Search'],
    hotspot: { x: 84.5, y: 26, labelAlign: 'center', tiltDeg: 1.5 },
    connections: ['headquarters', 'mission-yard', 'garage'],
  },
  {
    number: '09',
    shortcutKey: '9',
    slug: 'portal-gate',
    route: '/world/portal-gate',
    name: 'The Portal Gate',
    osLabel: 'Integration OS',
    concept: 'A gateway connecting the CRAFT universe to external systems.',
    shortDescription: 'Git providers, MCP connectors, webhooks, integrations, members, permissions, and settings.',
    functions: ['Git Providers', 'MCP', 'Webhooks', 'Integrations', 'Members', 'Permissions', 'Settings'],
    hotspot: { x: 50, y: 76.5, labelAlign: 'center', tiltDeg: -1.1 },
    connections: ['crew-district', 'workshop', 'mission-yard', 'garage'],
  },
] as const;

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
  actionType: 'navigate-destination' | 'navigate-world' | 'open-atlas' | 'open-quick-create' | 'open-inbox' | 'open-system';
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
      label: 'Return to CRAFT World',
      subtitle: 'Step back out to the full interactive city map',
      keywords: 'home world map city return overview'.toLowerCase(),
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
      label: 'Open World Atlas & Poster',
      subtitle: 'Quick-jump index across all nine districts plus CRAFT art print',
      keywords: 'atlas map directory jump poster art'.toLowerCase(),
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
