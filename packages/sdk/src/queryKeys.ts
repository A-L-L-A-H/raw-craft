export const craftQueryKeys = {
  all: ['craft'] as const,
  health: () => ['craft', 'health'] as const,
  meta: () => ['craft', 'meta'] as const,
  auth: {
    all: ['craft', 'auth'] as const,
    demoUsers: () => ['craft', 'auth', 'demo-users'] as const,
    me: (tokenPresent?: boolean) => ['craft', 'auth', 'me', Boolean(tokenPresent)] as const,
  },
  workspaces: {
    all: ['craft', 'workspaces'] as const,
    settings: (workspaceId: string) => ['craft', 'workspaces', workspaceId, 'settings'] as const,
    bellum: (workspaceId: string) => ['craft', 'workspaces', workspaceId, 'bellum'] as const,
  },
  addons: {
    list: (workspaceId: string) => ['craft', 'addons', workspaceId] as const,
  },
  orm: {
    models: () => ['craft', 'orm', 'models'] as const,
    search: (model: string, workspaceId: string, search?: string) =>
      ['craft', 'orm', model, workspaceId, search ?? ''] as const,
  },
  workItems: {
    all: ['craft', 'work-items'] as const,
    list: (workspaceId?: string, destinationSlug?: string) =>
      ['craft', 'work-items', workspaceId ?? 'all', destinationSlug ?? 'all'] as const,
  },
  nexus: {
    events: (workspaceId?: string, limit = 25) =>
      ['craft', 'nexus', workspaceId ?? 'all', limit] as const,
  },
  notifications: {
    list: (workspaceId?: string) => ['craft', 'notifications', workspaceId ?? 'all'] as const,
  },
  workflows: {
    runs: (workspaceId: string) => ['craft', 'workflows', 'runs', workspaceId] as const,
  },
  ai: {
    status: () => ['craft', 'ai', 'status'] as const,
    sessions: (workspaceId: string) => ['craft', 'ai', 'sessions', workspaceId] as const,
    proposals: (workspaceId: string) => ['craft', 'ai', 'proposals', workspaceId] as const,
  },
  controlPlane: {
    oidcDiscovery: () => ['craft', 'control-plane', 'oidc', 'discovery'] as const,
    oidcJwks: () => ['craft', 'control-plane', 'oidc', 'jwks'] as const,
    webhooks: (workspaceId?: string) =>
      ['craft', 'control-plane', 'webhooks', workspaceId ?? 'all'] as const,
    webhookDeliveries: () => ['craft', 'control-plane', 'webhooks', 'deliveries'] as const,
    dxSummary: () => ['craft', 'control-plane', 'dx', 'summary'] as const,
    brainStatus: () => ['craft', 'control-plane', 'brain', 'status'] as const,
    brainPull: () => ['craft', 'control-plane', 'brain', 'pull'] as const,
    brainDag: () => ['craft', 'control-plane', 'brain', 'dag'] as const,
    doctor: () => ['craft', 'control-plane', 'doctor'] as const,
    edgeStatus: () => ['craft', 'control-plane', 'edge', 'status'] as const,
  },
  forgeLoom: {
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
  },
  compute: {
    status: () => ['craft', 'compute', 'status'] as const,
    desktopHarness: () => ['craft', 'compute', 'desktop-harness'] as const,
    auditChain: () => ['craft', 'compute', 'audit-chain'] as const,
  },
} as const;
