export const craftQueryKeys = {
  all: ['craft'] as const,
  health: () => ['craft', 'health'] as const,
  meta: () => ['craft', 'meta'] as const,
  /**
   * The one payload the interface reads at the start.
   */
  bootstrap: (workspaceId?: string) =>
    ['craft', 'bootstrap', workspaceId ?? 'all'] as const,
  auth: {
    all: ['craft', 'auth'] as const,
    demoUsers: () => ['craft', 'auth', 'demo-users'] as const,
    me: (tokenPresent?: boolean) => ['craft', 'auth', 'me', Boolean(tokenPresent)] as const,
    /**
     * The state of the identity of the workspace.
     *
     * It is asked of the route that answers it to everybody — so the
     * interface knows whether the workspace is claimed before anyone
     * has signed in.
     */
    status: () => ['craft', 'auth', 'status'] as const,
  },
  workspaces: {
    all: ['craft', 'workspaces'] as const,
    settings: (workspaceId: string) => ['craft', 'workspaces', workspaceId, 'settings'] as const,
    bellum: (workspaceId: string) => ['craft', 'workspaces', workspaceId, 'bellum'] as const,
  },
  addons: {
    list: (workspaceId: string) => ['craft', 'addons', workspaceId] as const,
  },
  bellum: {
    overview: (workspaceId: string) => ['craft', 'bellum-overview', workspaceId] as const,
  },
  orm: {
    all: ['craft', 'orm'] as const,
    models: () => ['craft', 'orm', 'models'] as const,
    model: (model: string) => ['craft', 'orm', model] as const,
    /**
     * The key of a search of the records of a model.
     *
     * The filters are part of the key, because they are part of the
     * question. They were left out, so two searches that asked for
     * different records shared one cache entry — and the filter of the
     * group changed nothing on screen.
     */
    search: (
      model: string,
      workspaceId: string,
      search?: string,
      filters?: Record<string, string | number | boolean>
    ) =>
      [
        'craft',
        'orm',
        model,
        workspaceId,
        search ?? '',
        filters ? stableFiltersKey(filters) : '',
      ] as const,
  },
  workItems: {
    all: ['craft', 'work-items'] as const,
    list: (workspaceId?: string, destinationSlug?: string) =>
      ['craft', 'work-items', workspaceId ?? 'all', destinationSlug ?? 'all'] as const,
  },
  nexus: {
    all: ['craft', 'nexus-events'] as const,
    events: (workspaceId?: string, limit = 25) =>
      ['craft', 'nexus-events', workspaceId ?? 'all', limit] as const,
  },
  notifications: {
    all: ['craft', 'notifications'] as const,
    list: (workspaceId?: string) => ['craft', 'notifications', workspaceId ?? 'all'] as const,
  },
  workflows: {
    runs: (workspaceId: string) => ['craft', 'workflows', 'runs', workspaceId] as const,
  },
  ai: {
    all: ['craft', 'ai'] as const,
    status: () => ['craft', 'ai', 'status'] as const,
    sessions: (workspaceId: string) => ['craft', 'ai', 'sessions', workspaceId] as const,
    proposals: (workspaceId: string) => ['craft', 'ai', 'proposals', workspaceId] as const,
  },
  marketplace: {
    catalog: () => ['craft', 'marketplace', 'catalog'] as const,
  },
  observatory: {
    graph: () => ['craft', 'observatory', 'graph'] as const,
    traces: (planeFilter?: string) =>
      planeFilter
        ? (['craft', 'observatory', 'traces', planeFilter] as const)
        : (['craft', 'observatory', 'traces'] as const),
  },
  swarm: {
    all: ['craft', 'swarm'] as const,
    list: () => ['craft', 'swarm', 'list'] as const,
    detail: (runId: string) => ['craft', 'swarm', 'detail', runId] as const,
  },
  controlPlane: {
    all: ['craft', 'control-plane'] as const,
    oidcDiscovery: () => ['craft', 'control-plane', 'oidc', 'discovery'] as const,
    oidcJwks: () => ['craft', 'control-plane', 'oidc', 'jwks'] as const,
    webhooks: (workspaceId?: string) =>
      ['craft', 'control-plane', 'webhooks', workspaceId ?? 'all'] as const,
    webhookDeliveries: (workspaceId: string) =>
      ['craft', 'control-plane', 'webhooks', workspaceId, 'deliveries'] as const,
    dxSummary: () => ['craft', 'control-plane', 'dx', 'summary'] as const,
    brainStatus: () => ['craft', 'control-plane', 'brain', 'status'] as const,
    brainPull: () => ['craft', 'control-plane', 'brain', 'pull'] as const,
    brainDag: () => ['craft', 'control-plane', 'brain', 'dag'] as const,
    doctor: () => ['craft', 'control-plane', 'doctor'] as const,
    edgeStatus: () => ['craft', 'control-plane', 'edge', 'status'] as const,
  },
  forgeLoom: {
    all: ['craft', 'forge-loom'] as const,
    status: () => ['craft', 'forge-loom', 'status'] as const,
    pipelines: () => ['craft', 'forge-loom', 'pipelines'] as const,
    batches: () => ['craft', 'forge-loom', 'batches'] as const,
    mcpServers: () => ['craft', 'forge-loom', 'mcp', 'servers'] as const,
    skills: () => ['craft', 'forge-loom', 'skills'] as const,
    cartridges: () => ['craft', 'forge-loom', 'cartridges'] as const,
    policy: () => ['craft', 'forge-loom', 'policy'] as const,
    evals: () => ['craft', 'forge-loom', 'evals'] as const,
    explorerTree: (dir: string) => ['craft', 'forge-loom', 'explorer', 'tree', dir] as const,
    explorerFile: (filePath: string) => ['craft', 'forge-loom', 'explorer', 'file', filePath] as const,
    explorerGrep: (pattern: string) => ['craft', 'forge-loom', 'explorer', 'grep', pattern] as const,
  },
  compute: {
    all: ['craft', 'compute'] as const,
    status: (workspaceId: string) => ['craft', 'compute', 'status', workspaceId] as const,
    desktopHarness: () => ['craft', 'compute', 'desktop-harness'] as const,
    auditChain: (workspaceId: string) => ['craft', 'compute', 'audit-chain', workspaceId] as const,
  },
} as const;

/**
 * The filters of a search, as one part of a key.
 *
 * The parts are sorted, so two searches that ask for the same records in
 * a different order share one cache entry.
 */
export function stableFiltersKey(
  filters: Record<string, string | number | boolean>
): string {
  return Object.keys(filters)
    .sort()
    .map((name) => `${name}=${String(filters[name])}`)
    .join('&');
}
