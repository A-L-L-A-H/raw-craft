import type {
  AuthSessionSummary,
  AuthUserRecord,
  HealthStatus,
  MetaInfo,
  ModelDefinition,
  NexusEventRecord,
  NotificationRecord,
  OrmRecord,
  WorkItemRecord,
  WorkspaceRecord,
  WorkspaceSettingsRecord,
} from '../../kernel/types';

export interface AddonSummary {
  id: string;
  name: string;
  version: string;
  worldSlug: string | null;
  continent: string | null;
  depends: string[];
  layoutPreset: string;
  modelsCount: number;
  viewsCount: number;
  installed: boolean;
}

/** In-memory Bearer session token (intentionally never stored in localStorage) */
let activeBearerToken: string | null = null;

export function setAuthToken(token: string | null): void {
  activeBearerToken = token;
}

export function getAuthToken(): string | null {
  return activeBearerToken;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const authHeaders: Record<string, string> = activeBearerToken
    ? { Authorization: `Bearer ${activeBearerToken}` }
    : {};
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const craftApi = {
  getHealth: () => fetchJson<HealthStatus>('/api/health'),
  getMeta: () => fetchJson<MetaInfo>('/api/meta'),

  /* === DEMO & SESSION AUTH === */
  listDemoUsers: () => fetchJson<{ users: AuthUserRecord[] }>('/api/auth/demo-users'),
  demoLogin: (userId: string) =>
    fetchJson<{ token: string; user: AuthUserRecord }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),
  register: (payload: {
    email: string;
    name: string;
    password: string;
    title?: string;
    department?: string;
    homeWorldSlug?: string;
  }) =>
    fetchJson<{ token: string; user: AuthUserRecord }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    fetchJson<{ token: string; user: AuthUserRecord }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => fetchJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getAuthMe: () =>
    fetchJson<{ user: AuthUserRecord; sessions: AuthSessionSummary[] }>('/api/auth/me'),
  updateAuthProfile: (payload: Partial<{
    name: string;
    title: string;
    department: string;
    homeWorldSlug: string;
    bio: string;
    avatarUrl: string;
  }>) =>
    fetchJson<{ user: AuthUserRecord }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  /* === ADD-ON KERNEL & ODOO-STYLE ORM === */
  listAddons: (workspaceId: string) =>
    fetchJson<{ addons: AddonSummary[] }>(
      `/api/addons?workspaceId=${encodeURIComponent(workspaceId)}`
    ),
  toggleAddon: (slug: string, workspaceId: string) =>
    fetchJson<{ settings: WorkspaceSettingsRecord }>(
      `/api/addons/${encodeURIComponent(slug)}/toggle`,
      { method: 'POST', body: JSON.stringify({ workspaceId }) }
    ),
  listOrmModels: () => fetchJson<{ models: ModelDefinition[] }>('/api/orm/models'),
  ormSearch: (
    model: string,
    params?: { workspaceId?: string; search?: string; filters?: Record<string, string> }
  ) => {
    const query = new URLSearchParams();
    if (params?.workspaceId) query.set('workspaceId', params.workspaceId);
    if (params?.search) query.set('search', params.search);
    if (params?.filters) {
      for (const [k, v] of Object.entries(params.filters)) {
        if (v) query.set(k, v);
      }
    }
    const qs = query.toString();
    return fetchJson<{ records: OrmRecord[] }>(
      `/api/orm/${encodeURIComponent(model)}${qs ? `?${qs}` : ''}`
    );
  },
  ormCreate: (model: string, workspaceId: string, values: Record<string, unknown>) =>
    fetchJson<{ record: OrmRecord }>(`/api/orm/${encodeURIComponent(model)}`, {
      method: 'POST',
      body: JSON.stringify({ workspaceId, values }),
    }),
  ormWrite: (model: string, id: string, workspaceId: string, values: Record<string, unknown>) =>
    fetchJson<{ record: OrmRecord }>(
      `/api/orm/${encodeURIComponent(model)}/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ workspaceId, values }) }
    ),
  ormUnlink: (model: string, id: string, workspaceId: string) =>
    fetchJson<{ ok: boolean }>(
      `/api/orm/${encodeURIComponent(model)}/${encodeURIComponent(id)}?workspaceId=${encodeURIComponent(workspaceId)}`,
      { method: 'DELETE' }
    ),
  ormAction: (
    model: string,
    id: string,
    action: string,
    payload: Record<string, unknown> = {}
  ) =>
    fetchJson<{ record: OrmRecord; nexusEvent?: OrmRecord; notification?: OrmRecord }>(
      `/api/orm/${encodeURIComponent(model)}/${encodeURIComponent(id)}/action/${encodeURIComponent(action)}`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  /* === WORKSPACES, WORK ITEMS, NEXUS & NOTIFICATIONS === */
  listWorkspaces: () => fetchJson<{ workspaces: WorkspaceRecord[] }>('/api/workspaces'),
  getWorkspaceSettings: (workspaceId: string) =>
    fetchJson<{ settings: WorkspaceSettingsRecord }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/settings`
    ),
  updateWorkspaceSettings: (
    workspaceId: string,
    payload: {
      industryPackSlug?: string;
      enabledWorlds?: string[];
      enabledSubWorlds?: string[];
      focusMode?: boolean;
      progressiveMode?: 'focused' | 'full-99';
    }
  ) =>
    fetchJson<{ settings: WorkspaceSettingsRecord }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/settings`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  getBellumOverview: (workspaceId: string) =>
    fetchJson<{
      stats: { totalWorlds: number; primaryWorlds: number; expansionWorlds: number };
      totalWorlds: number;
      itemCounts: Record<string, number>;
      recordCounts: Record<string, number>;
      sensitiveWorlds: string[];
    }>(`/api/bellum?workspaceId=${encodeURIComponent(workspaceId)}`),
  listNexusEvents: (workspaceId?: string, limit = 25) => {
    const query = new URLSearchParams();
    if (workspaceId) query.set('workspaceId', workspaceId);
    query.set('limit', String(limit));
    return fetchJson<{ events: NexusEventRecord[] }>(`/api/nexus/events?${query.toString()}`);
  },
  recordNexusEvent: (payload: {
    workspaceId: string;
    fromWorldSlug: string;
    toWorldSlug: string;
    workflowCode?: string;
    eventType: string;
    summary: string;
  }) =>
    fetchJson<{ event: NexusEventRecord }>('/api/nexus/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listWorkItems: (params?: { workspaceId?: string; destinationSlug?: string }) => {
    const query = new URLSearchParams();
    if (params?.workspaceId) query.set('workspaceId', params.workspaceId);
    if (params?.destinationSlug) query.set('destinationSlug', params.destinationSlug);
    const qs = query.toString();
    return fetchJson<{ items: WorkItemRecord[] }>(`/api/work-items${qs ? `?${qs}` : ''}`);
  },
  createWorkItem: (payload: {
    workspaceId: string;
    destinationSlug: string;
    title: string;
    kind: WorkItemRecord['kind'];
    priority: WorkItemRecord['priority'];
    assignee?: string;
  }) =>
    fetchJson<{ item: WorkItemRecord }>('/api/work-items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWorkItem: (
    id: string,
    payload: Partial<{
      title: string;
      status: WorkItemRecord['status'];
      priority: WorkItemRecord['priority'];
      kind: WorkItemRecord['kind'];
      assignee: string;
      destinationSlug: string;
      workspaceId: string;
    }>
  ) =>
    fetchJson<{ item: WorkItemRecord }>(`/api/work-items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateWorkItemStatus: (id: string, status: WorkItemRecord['status']) =>
    fetchJson<{ item: WorkItemRecord }>(`/api/work-items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteWorkItem: (id: string, workspaceId: string) =>
    fetchJson<{ ok: boolean }>(
      `/api/work-items/${encodeURIComponent(id)}?workspaceId=${encodeURIComponent(workspaceId)}`,
      { method: 'DELETE' }
    ),
  handoffWorkItem: (
    id: string,
    payload: { toWorldSlug: string; workspaceId: string; note?: string; workflowCode?: string }
  ) =>
    fetchJson<{
      item: WorkItemRecord;
      nexusEvent: NexusEventRecord;
      notification: NotificationRecord;
    }>(`/api/work-items/${encodeURIComponent(id)}/handoff`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listNotifications: (workspaceId?: string) => {
    const qs = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : '';
    return fetchJson<{ notifications: NotificationRecord[] }>(`/api/notifications${qs}`);
  },
  markNotificationRead: (id: string) =>
    fetchJson<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),
  markAllNotificationsRead: (workspaceId?: string) =>
    fetchJson<{ updated: number }>('/api/notifications/read-all', {
      method: 'POST',
      body: JSON.stringify({ workspaceId }),
    }),

  /* === LIVE WORKFLOW A–J SIMULATOR === */
  listWorkflowRuns: (workspaceId: string) =>
    fetchJson<{ runs: WorkflowRunDto[] }>(
      `/api/workflows/runs?workspaceId=${encodeURIComponent(workspaceId)}`
    ),
  startWorkflowRun: (payload: {
    workspaceId: string;
    workflowCode: string;
    mode: 'preview' | 'live';
  }) =>
    fetchJson<{ run: WorkflowRunDto }>('/api/workflows/runs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  stepWorkflowRun: (runId: string) =>
    fetchJson<{ run: WorkflowRunDto; committedEventSummary: string | null }>(
      `/api/workflows/runs/${encodeURIComponent(runId)}/step`,
      { method: 'POST' }
    ),
  resetWorkflowRun: (runId: string) =>
    fetchJson<{ run: WorkflowRunDto }>(
      `/api/workflows/runs/${encodeURIComponent(runId)}/reset`,
      { method: 'POST' }
    ),

  /* === SIGNAL TOWER AI HUB & CREW DISTRICT AGENT OPS === */
  getAiStatus: () =>
    fetchJson<{ configured: boolean; model: string }>('/api/ai/status'),
  listAiSessions: (workspaceId: string) =>
    fetchJson<{ sessions: AiSessionDto[] }>(
      `/api/ai/sessions?workspaceId=${encodeURIComponent(workspaceId)}`
    ),
  streamSignalTower: async (
    payload: {
      workspaceId: string;
      worldSlug: string;
      prompt: string;
      sessionId?: string;
    },
    onChunk: (chunk: string) => void
  ): Promise<{ sessionId: string; model: string }> => {
    const authHeaders: Record<string, string> = activeBearerToken
      ? { Authorization: `Bearer ${activeBearerToken}` }
      : {};
    const res = await fetch('/api/ai/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      let msg = `AI stream failed (${res.status})`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) msg = body.error;
      } catch {
        // ignore parse failure
      }
      throw new Error(msg);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new Error('Streaming response body unavailable.');
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let sessionId = payload.sessionId ?? '';
    let model = 'gemini-4-hydrogen';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const lines = block.split('\n');
        let eventName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          if (line.startsWith('data:')) dataStr += line.slice(5).trim();
        }
        if (!dataStr) continue;
        const parsed = JSON.parse(dataStr) as {
          text?: string;
          sessionId?: string;
          model?: string;
          error?: string;
        };
        if (eventName === 'error') {
          throw new Error(parsed.error || 'Gemini upstream error.');
        }
        if (eventName === 'chunk' && parsed.text) {
          onChunk(parsed.text);
        }
        if (eventName === 'done') {
          if (parsed.sessionId) sessionId = parsed.sessionId;
          if (parsed.model) model = parsed.model;
        }
      }
    }

    return { sessionId, model };
  },
  listAgentProposals: (workspaceId: string) =>
    fetchJson<{ proposals: AgentProposalDto[] }>(
      `/api/ai/proposals?workspaceId=${encodeURIComponent(workspaceId)}`
    ),
  planCrewAgentMission: (payload: {
    workspaceId: string;
    agentPersona: string;
    missionPrompt: string;
  }) =>
    fetchJson<{ proposals: AgentProposalDto[]; summary: string }>('/api/ai/agent-plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  approveAgentProposal: (id: string) =>
    fetchJson<{ proposal: AgentProposalDto }>(
      `/api/ai/proposals/${encodeURIComponent(id)}/approve`,
      { method: 'POST' }
    ),
  rejectAgentProposal: (id: string) =>
    fetchJson<{ proposal: AgentProposalDto }>(
      `/api/ai/proposals/${encodeURIComponent(id)}/reject`,
      { method: 'POST' }
    ),

  /* === CLOUDFLARE EDGE CONTROL PLANE (OIDC, WEBHOOKS, OTel DX, BRAIN SYNC, CODING AGENT) === */
  getOidcDiscovery: () =>
    fetchJson<OidcDiscoveryDto>('/api/control-plane/.well-known/openid-configuration'),
  getOidcJwks: () => fetchJson<{ keys: Array<Record<string, unknown>> }>('/api/control-plane/.well-known/jwks.json'),
  oidcAuthorize: (payload: {
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    codeChallengeMethod: 'S256';
    scope: string;
  }) =>
    fetchJson<{ code: string; expiresAt: number }>('/api/control-plane/oauth/authorize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  oidcExchangeToken: (payload: {
    code: string;
    clientId: string;
    redirectUri: string;
    codeVerifier: string;
  }) =>
    fetchJson<{ access_token: string; id_token: string; token_type: string; expires_in: number; scope: string }>(
      '/api/control-plane/oauth/token',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  oidcUserinfo: (accessToken: string) =>
    fetchJson<OidcUserinfoDto>('/api/control-plane/oauth/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),

  listWebhookEndpoints: (workspaceId?: string) =>
    fetchJson<{ endpoints: WebhookEndpointDto[] }>(
      `/api/control-plane/webhooks/endpoints${workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : ''}`
    ),
  registerWebhookEndpoint: (payload: { workspaceId: string; url: string; events: string[] }) =>
    fetchJson<{ endpoint: WebhookEndpointDto; signingSecretPreview: string }>(
      '/api/control-plane/webhooks/endpoints',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  dispatchWebhookEvent: (payload: {
    workspaceId: string;
    eventType: string;
    payload: Record<string, unknown>;
  }) =>
    fetchJson<{ deliveries: WebhookDeliveryDto[] }>('/api/control-plane/webhooks/dispatch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listWebhookDeliveries: () =>
    fetchJson<{ deliveries: WebhookDeliveryDto[] }>('/api/control-plane/webhooks/deliveries'),

  getDxSummary: () => fetchJson<DxTelemetrySummaryDto>('/api/control-plane/v1/dx/summary'),
  getBrainSyncPull: () =>
    fetchJson<{ tasks: SyncedBrainTaskDto[]; count: number }>('/api/control-plane/v1/brain/sync/pull'),
  getBrainControlPlaneStatus: () =>
    fetchJson<{
      syncedTasksCount: number;
      dx: DxTelemetrySummaryDto;
      contracts: {
        schemaVersion: string;
        masterChecksum: string;
        totalWorlds: number;
        workflowsCount: number;
      };
    }>('/api/control-plane/v1/brain/status'),
  syncLocalBrainToControlPlane: () =>
    fetchJson<{
      synced: boolean;
      applied: number;
      ignoredStale: number;
      checksum: string;
      readyQueue: string[];
      cycles: string[][];
      tasks: SyncedBrainTaskDto[];
    }>('/api/control-plane/v1/brain/sync/local', { method: 'POST' }),

  getCodingAgentStatus: () =>
    fetchJson<CodingAgentStatusDto>('/api/control-plane/agent/status'),
  runCodingAgentVerifier: (payload?: {
    checks?: string[];
    taskId?: string;
    inspectQuery?: string;
    pinnedFiles?: string[];
  }) =>
    fetchJson<{ session: CodingAgentSessionDto; dx: DxTelemetrySummaryDto }>(
      '/api/control-plane/agent/verify',
      { method: 'POST', body: JSON.stringify(payload ?? {}) }
    ),
  runCodingAgentSession: (payload: {
    prompt: string;
    provider?: 'gemini' | 'openai-compatible';
    taskId?: string;
    pinnedFiles?: string[];
  }) =>
    fetchJson<{
      session: CodingAgentSessionDto;
      stagedPatches: StagedPatchDto[];
      dx: DxTelemetrySummaryDto;
    }>('/api/control-plane/agent/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listPipelines: () =>
    fetchJson<{ pipelines: DurablePipelineDto[] }>('/api/control-plane/agent/pipelines'),
  launchPipeline: (payload: {
    goal: string;
    taskId?: string | null;
    provider?: 'gemini' | 'openai-compatible';
    pinnedFiles?: string[];
    checks?: string[];
  }) =>
    fetchJson<{
      pipeline: DurablePipelineDto;
      stagedPatches: StagedPatchDto[];
      dx: DxTelemetrySummaryDto;
    }>('/api/control-plane/agent/pipelines', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resumePipeline: (pipelineId: string, checks?: string[]) =>
    fetchJson<{ pipeline: DurablePipelineDto; dx: DxTelemetrySummaryDto }>(
      `/api/control-plane/agent/pipelines/${encodeURIComponent(pipelineId)}/resume`,
      { method: 'POST', body: JSON.stringify({ checks }) }
    ),
  abortPipeline: (pipelineId: string, reason?: string) =>
    fetchJson<{ pipeline: DurablePipelineDto }>(
      `/api/control-plane/agent/pipelines/${encodeURIComponent(pipelineId)}/abort`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  runMonorepoDoctor: () =>
    fetchJson<CraftDoctorReportDto>('/api/control-plane/doctor'),
  stageCodingAgentPatch: (payload: {
    filePath: string;
    oldSnippet: string;
    newSnippet: string;
    rationale: string;
    subAgent?: string;
  }) =>
    fetchJson<{ patch: StagedPatchDto }>('/api/control-plane/agent/patches/stage', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  approveCodingAgentPatch: (patchId: string) =>
    fetchJson<{ patch: StagedPatchDto; autoRolledBack?: boolean }>(
      `/api/control-plane/agent/patches/${encodeURIComponent(patchId)}/approve`,
      { method: 'POST' }
    ),
  rejectCodingAgentPatch: (patchId: string) =>
    fetchJson<{ patch: StagedPatchDto }>(
      `/api/control-plane/agent/patches/${encodeURIComponent(patchId)}/reject`,
      { method: 'POST' }
    ),
  rollbackCodingAgentPatch: (patchId: string, reason?: string) =>
    fetchJson<{ patch: StagedPatchDto }>(
      `/api/control-plane/agent/patches/${encodeURIComponent(patchId)}/rollback`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),

  /* === ATOMIC MULTI-FILE PATCH BATCHES === */
  listPatchBatches: () =>
    fetchJson<{ batches: PatchBatchDto[] }>('/api/control-plane/agent/batches'),
  stagePatchBatch: (payload: {
    title: string;
    subAgent?: string;
    edits: Array<{
      filePath: string;
      oldSnippet: string;
      newSnippet: string;
      rationale?: string;
    }>;
  }) =>
    fetchJson<{ batch: PatchBatchDto; patches: StagedPatchDto[] }>(
      '/api/control-plane/agent/batches/stage',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  approvePatchBatch: (batchId: string) =>
    fetchJson<{ batch: PatchBatchDto; patches: StagedPatchDto[]; autoRolledBack: boolean }>(
      `/api/control-plane/agent/batches/${encodeURIComponent(batchId)}/approve`,
      { method: 'POST' }
    ),
  rejectPatchBatch: (batchId: string) =>
    fetchJson<{ batch: PatchBatchDto; patches: StagedPatchDto[] }>(
      `/api/control-plane/agent/batches/${encodeURIComponent(batchId)}/reject`,
      { method: 'POST' }
    ),
  rollbackPatchBatch: (batchId: string, reason?: string) =>
    fetchJson<{ batch: PatchBatchDto; patches: StagedPatchDto[] }>(
      `/api/control-plane/agent/batches/${encodeURIComponent(batchId)}/rollback`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),

  /* === SANDBOXED LOCAL CODE EXPLORER === */
  explorerTree: (dir = '.') =>
    fetchJson<{ directory: string; entries: Array<{ path: string; kind: 'file' | 'dir'; sizeBytes?: number }> }>(
      `/api/control-plane/explorer/tree?dir=${encodeURIComponent(dir)}`
    ),
  explorerReadFile: (filePath: string, start = 1, end = 260) =>
    fetchJson<{ filePath: string; totalLines: number; startLine: number; endLine: number; content: string }>(
      `/api/control-plane/explorer/file?path=${encodeURIComponent(filePath)}&start=${start}&end=${end}`
    ),
  explorerGrep: (q: string, dir = '.') =>
    fetchJson<{ query: string; matches: Array<{ filePath: string; line: number; preview: string }> }>(
      `/api/control-plane/explorer/grep?q=${encodeURIComponent(q)}&dir=${encodeURIComponent(dir)}`
    ),

  /* === BUILT-IN STARTER MCP BROKER & LOCAL SKILL MARKETPLACE === */
  listMcpServers: () => fetchJson<{ servers: McpServerDto[] }>('/api/control-plane/mcp/servers'),
  updateMcpServer: (id: string, payload: { enabled?: boolean; assignedSubAgents?: string[] }) =>
    fetchJson<{ server: McpServerDto }>(`/api/control-plane/mcp/servers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  invokeMcpRpc: (payload: {
    method: 'tools/list' | 'tools/call';
    params?: { name?: string; arguments?: Record<string, unknown> };
  }) =>
    fetchJson<{
      jsonrpc: '2.0';
      id: string | number;
      result?: unknown;
      error?: { code: number; message: string };
    }>('/api/control-plane/mcp/rpc', {
      method: 'POST',
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), ...payload }),
    }),

  listSkills: () => fetchJson<{ skills: AgentSkillDto[] }>('/api/control-plane/skills'),
  createSkill: (payload: {
    name: string;
    slug?: string;
    category: AgentSkillDto['category'];
    description: string;
    instructionPrompt: string;
    mountedSubAgents: string[];
    safetyTier: AgentSkillDto['safetyTier'];
  }) =>
    fetchJson<{ skill: AgentSkillDto }>('/api/control-plane/skills', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSkill: (
    id: string,
    payload: Partial<Pick<AgentSkillDto, 'name' | 'description' | 'instructionPrompt' | 'enabled' | 'mountedSubAgents'>>
  ) =>
    fetchJson<{ skill: AgentSkillDto }>(`/api/control-plane/skills/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteSkill: (id: string) =>
    fetchJson<{ deleted: boolean; id: string }>(`/api/control-plane/skills/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  /* === OFFLINE CARTRIDGE MARKETPLACE & PORTABLE SHA-256 BUNDLES === */
  listCartridgeCatalog: () =>
    fetchJson<{ catalog: StarterCartridgeCatalogItemDto[] }>('/api/control-plane/cartridges/catalog'),
  installStarterCartridge: (packId: string) =>
    fetchJson<{
      packId: string;
      name: string;
      installedSkills: number;
      updatedMcpBindings: number;
    }>('/api/control-plane/cartridges/install', {
      method: 'POST',
      body: JSON.stringify({ packId }),
    }),
  exportCartridgePack: (name?: string) =>
    fetchJson<PortableCartridgePackDto>(
      name
        ? `/api/control-plane/cartridges/export?name=${encodeURIComponent(name)}`
        : '/api/control-plane/cartridges/export'
    ),
  importCartridgePack: (pack: PortableCartridgePackDto) =>
    fetchJson<{
      packId: string;
      name: string;
      installedSkills: number;
      updatedMcpBindings: number;
    }>('/api/control-plane/cartridges/import', {
      method: 'POST',
      body: JSON.stringify(pack),
    }),

  /* === POLICY GUARD & OFFLINE SHA-256 WORKSPACE SNAPSHOTS === */
  getPolicyGuard: () => fetchJson<{ policy: PolicyGuardConfigDto }>('/api/control-plane/policy'),
  updatePolicyGuard: (payload: Partial<PolicyGuardConfigDto>) =>
    fetchJson<{ policy: PolicyGuardConfigDto }>('/api/control-plane/policy', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  evaluatePolicyPath: (payload: { filePath: string; unifiedDiff?: string; actorRole?: string }) =>
    fetchJson<{ evaluation: PolicyEvaluationDto }>('/api/control-plane/policy/evaluate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  exportWorkspaceSnapshot: () =>
    fetchJson<OfflineWorkspaceSnapshotDto>('/api/control-plane/snapshot/export'),
  importWorkspaceSnapshot: (snapshot: OfflineWorkspaceSnapshotDto) =>
    fetchJson<{
      verified: boolean;
      restored: { policy: boolean; mcpServers: number; skills: number; sessions: number; patches: number };
    }>('/api/control-plane/snapshot/import', {
      method: 'POST',
      body: JSON.stringify(snapshot),
    }),
  listAuditChain: () =>
    fetchJson<{
      entries: Array<{
        id: string;
        actorId: string;
        action: string;
        target: string;
        entryHash: string;
        prevHash: string;
        createdAt: string;
      }>;
    }>('/api/audit/chain'),

  /* === VISUAL BRAIN TASK DAG DIRECT MARKDOWN CRUD === */
  getBrainDag: () => fetchJson<BrainDagCompiledDto>('/api/control-plane/brain/dag'),
  upsertBrainTask: (payload: {
    id: string;
    title: string;
    status: 'backlog' | 'ready' | 'in_progress' | 'review' | 'blocked' | 'done';
    priority: 'P0' | 'P1' | 'P2' | 'P3';
    domain: string;
    worldSlug: string;
    owner: string;
    dependsOn: string[];
    tags: string[];
    bodyMarkdown?: string;
  }) =>
    fetchJson<{ task: BrainTaskDto; index: BrainDagCompiledDto['index']; graph: BrainDagCompiledDto['graph'] }>(
      '/api/control-plane/brain/tasks',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  deleteBrainTask: (taskId: string) =>
    fetchJson<{ deletedId: string; index: BrainDagCompiledDto['index']; graph: BrainDagCompiledDto['graph'] }>(
      `/api/control-plane/brain/tasks/${encodeURIComponent(taskId)}`,
      { method: 'DELETE' }
    ),

  getComputeStatus: () => fetchJson<ComputeStatusDto>('/api/compute/status'),
  runComputeBenchmark: () =>
    fetchJson<ComputeParityBenchmarkDto>('/api/compute/benchmark', {
      method: 'POST',
    }),
  getDesktopHarness: () => fetchJson<DesktopHarnessManifestDto>('/api/desktop/harness'),
};

export interface WorkflowRunStepDto {
  id: string;
  runId: string;
  stepOrder: number;
  worldSlug: string;
  worldName: string;
  action: string;
  status: 'pending' | 'active' | 'completed';
  executedAt: string | null;
}

export interface WorkflowRunDto {
  id: string;
  workspaceId: string;
  workflowCode: string;
  workflowName: string;
  mode: 'preview' | 'live';
  status: 'running' | 'completed';
  currentStepIndex: number;
  workItemId: string | null;
  createdAt: string;
  updatedAt: string;
  steps: WorkflowRunStepDto[];
}

export interface AiMessageDto {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface AiSessionDto {
  id: string;
  workspaceId: string;
  worldSlug: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
  messages: AiMessageDto[];
}

export interface AgentProposalDto {
  id: string;
  workspaceId: string;
  agentPersona: string;
  missionPrompt: string;
  toolName: 'create_work_item' | 'handoff_work_item' | 'emit_nexus_pulse' | 'activate_world_addon';
  toolArgs: Record<string, unknown>;
  rationale: string;
  status: 'pending' | 'executed' | 'rejected';
  executionResult: string | null;
  createdAt: string;
  decidedAt: string | null;
}

export interface OidcDiscoveryDto {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  jwks_uri: string;
  code_challenge_methods_supported: string[];
  scopes_supported: string[];
}

export interface OidcUserinfoDto {
  sub: string;
  email: string;
  name: string;
  role: string;
  scope: string;
  iss: string;
}

export interface WebhookEndpointDto {
  id: string;
  workspaceId: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
}

export interface WebhookDeliveryDto {
  id: string;
  endpointId: string | null;
  direction: 'outbound' | 'inbound';
  source: string;
  eventType: string;
  signatureValid: boolean;
  statusCode: number;
  payloadJson: string;
  createdAt: string;
}

export interface DxTelemetrySummaryDto {
  edgeUpstreamConfigured?: boolean;
  totalSpans: number;
  errorSpans: number;
  errorRatePct: number;
  avgLatencyMs: number;
  agentTurns: number;
  toolInvocations: number;
  totalTokens: number;
  servicesActive: string[];
  recentSpans: Array<{
    spanId: string;
    traceId: string;
    serviceName: string;
    operationName: string;
    statusCode: 'OK' | 'ERROR';
    durationMs: number;
    recordedAt: string;
  }>;
}

export interface SyncedBrainTaskDto {
  taskId: string;
  title: string;
  status: string;
  priority: string;
  domain: string;
  worldSlug: string;
  owner: string;
  dependsOn: string[];
  tags: string[];
  contentHash: string;
  hlc: string;
  deviceId: string;
  updatedAt: string;
}

export interface PolicyEvaluationDto {
  allowed: boolean;
  requiresAdmin: boolean;
  diffLineCount: number;
  violations: string[];
  warnings: string[];
  sealHash: string;
  evaluatedAt: string;
}

export interface PolicyGuardConfigDto {
  protectedReadOnlyGlobs: string[];
  adminOnlyWriteGlobs: string[];
  maxDiffLinesPerPatch: number;
  allowedApprovalRoles: string[];
  autoVerifyOnApprove: boolean;
  autoRollbackOnFail: boolean;
  autoVerifyChecks: string[];
  updatedAt: string;
}

export interface DualProviderStatusDto {
  id: 'gemini' | 'openai-compatible';
  label: string;
  model: string;
  configured: boolean;
  endpointHint: string;
}

export interface McpServerDto {
  id: string;
  uri: string;
  name: string;
  category: 'filesystem' | 'brain' | 'verification' | 'database' | 'governance';
  description: string;
  enabled: boolean;
  builtIn: boolean;
  tools: Array<{
    name: string;
    description: string;
    readOnly: boolean;
    sampleArgs: Record<string, unknown>;
  }>;
  assignedSubAgents: string[];
}

export interface AgentSkillDto {
  id: string;
  slug: string;
  name: string;
  category: 'architecture' | 'security' | 'verification' | 'planning' | 'ui-craft';
  version: string;
  description: string;
  instructionPrompt: string;
  requiredMcpUris: string[];
  mountedSubAgents: string[];
  safetyTier: 'read-only' | 'staged-diff' | 'governance';
  enabled: boolean;
  builtIn: boolean;
  updatedAt: string;
}

export interface OfflineWorkspaceSnapshotDto {
  formatVersion: 'craft-forge-snapshot-v1';
  exportedAt: string;
  checksumSha256: string;
  payload: {
    policy: PolicyGuardConfigDto;
    mcpServers: McpServerDto[];
    skills: AgentSkillDto[];
    sessions: CodingAgentSessionDto[];
    patches: StagedPatchDto[];
    brainChecksum: string;
    brainTasksCount: number;
  };
}

export interface BrainTaskDto {
  id: string;
  title: string;
  status: 'backlog' | 'ready' | 'in_progress' | 'review' | 'blocked' | 'done';
  priority: 'P0' | 'P1' | 'P2' | 'P3';
  domain: string;
  worldSlug: string;
  owner: string;
  dependsOn: string[];
  tags: string[];
  updatedAt: string;
  filePath: string;
  bodySummary: string;
  contentHash: string;
}

export interface BrainDagCompiledDto {
  index: {
    version: string;
    checksum: string;
    stats: {
      totalTasks: number;
      byStatus: Record<string, number>;
      byDomain: Record<string, number>;
      decisionsCount: number;
      contextPacksCount: number;
    };
    tasks: BrainTaskDto[];
  };
  graph: {
    version: string;
    nodes: Array<{ id: string; title: string; status: string; priority: string; domain: string }>;
    edges: Array<{ from: string; to: string; kind: 'depends_on' }>;
    cycles: string[][];
    readyQueue: string[];
  };
}

export interface StagedPatchDto {
  id: string;
  batchId?: string | null;
  sessionId: string;
  subAgent: string;
  filePath: string;
  rationale: string;
  unifiedDiff: string;
  beforeContent?: string;
  afterContent?: string;
  beforeHash?: string;
  policyEval?: PolicyEvaluationDto | null;
  verifyResults?: Array<{
    check: string;
    label: string;
    ok: boolean;
    exitCode: number;
    durationMs: number;
    stdout: string;
    stderr: string;
  }>;
  rollbackReason?: string | null;
  status: 'pending_approval' | 'applied' | 'rejected' | 'rolled_back' | 'rolled_back_auto';
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface PatchBatchDto {
  id: string;
  title: string;
  sessionId: string;
  subAgent: string;
  patchIds: string[];
  filePaths: string[];
  status: 'pending_approval' | 'applied' | 'rejected' | 'rolled_back' | 'rolled_back_auto';
  verifyResults: Array<{
    check: string;
    label: string;
    ok: boolean;
    exitCode: number;
    durationMs: number;
    stdout: string;
    stderr: string;
  }>;
  rollbackReason: string | null;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface PortableCartridgePackDto {
  formatVersion: 'craft-cartridge-pack-v1';
  packId: string;
  name: string;
  version: string;
  description: string;
  author: string;
  exportedAt: string;
  checksumSha256: string;
  payload: {
    skills: Array<Omit<AgentSkillDto, 'updatedAt' | 'builtIn'>>;
    mcpBindings: Array<{
      serverId: string;
      enabled: boolean;
      assignedSubAgents: string[];
    }>;
  };
}

export interface StarterCartridgeCatalogItemDto {
  packId: string;
  name: string;
  version: string;
  category: 'rust-systems' | 'refactoring' | 'secops' | 'local-first';
  description: string;
  skillsCount: number;
  recommendedSubAgents: string[];
  installed: boolean;
  installedSkillsCount: number;
  sealedPack: PortableCartridgePackDto;
}

export interface CodingAgentSessionDto {
  id: string;
  traceId: string;
  taskId: string | null;
  provider?: 'gemini' | 'openai-compatible' | 'deterministic';
  prompt: string;
  pinnedFiles?: string[];
  mountedSkills?: string[];
  mode: string;
  model: string;
  status: 'running' | 'completed' | 'needs_approval' | 'failed';
  summary: string;
  error: string | null;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  tokenEstimate: number;
  toolCalls: Array<{
    id: string;
    subAgent: string;
    toolName: string;
    ok: boolean;
    durationMs: number;
    summary: string;
    timestamp: string;
  }>;
  subAgentRuns: Array<{
    id: string;
    role: string;
    objective: string;
    status: string;
    durationMs: number;
    summary: string;
    toolCallsCount: number;
    stagedPatchIds: string[];
  }>;
  stagedPatchIds: string[];
}

export interface CodingAgentStatusDto {
  model: string;
  geminiConfigured: boolean;
  providers: DualProviderStatusDto[];
  workspaceRoot: string;
  tools: string[];
  allowlistedChecks: Array<{ name: string; label: string }>;
  subAgents: Array<{
    role: string;
    title: string;
    mission: string;
    readOnly: boolean;
    allowedTools: string[];
    mountedSkills?: string[];
    mountedMcpServers?: string[];
  }>;
  policy: PolicyGuardConfigDto;
  mcpServers: McpServerDto[];
  skills: AgentSkillDto[];
  recentSessions: CodingAgentSessionDto[];
  recentPipelines?: DurablePipelineDto[];
  stagedPatches: StagedPatchDto[];
  patchBatches?: PatchBatchDto[];
}

export interface PipelineStageArtifactDto {
  role: 'architect' | 'coder' | 'reviewer' | 'verifier';
  title: string;
  status: 'pending' | 'running' | 'completed' | 'awaiting_hitl' | 'skipped' | 'failed';
  sessionId: string | null;
  batonSummary: string;
  stagedPatchIds: string[];
  checkResults: Array<{
    check: string;
    label: string;
    ok: boolean;
    exitCode: number;
    durationMs: number;
  }>;
  durationMs: number;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface DurablePipelineDto {
  id: string;
  goal: string;
  taskId: string | null;
  provider: 'gemini' | 'openai-compatible' | 'deterministic';
  mode: 'autonomous_llm' | 'deterministic_chain';
  status: 'running' | 'awaiting_hitl' | 'completed' | 'failed' | 'aborted';
  currentStageIndex: number;
  stages: PipelineStageArtifactDto[];
  pendingPatchIds: string[];
  pinnedFiles: string[];
  error: string | null;
  createdAt: string;
  updatedAt: string;
  totalDurationMs: number;
}

export interface CraftDoctorCheckDto {
  id: string;
  pillar: string;
  status: 'pass' | 'warn' | 'fail';
  summary: string;
  remediation: string;
  durationMs: number;
}

export interface CraftDoctorReportDto {
  overallStatus: 'pass' | 'warn' | 'fail';
  checkedAt: string;
  durationMs: number;
  passedCount: number;
  warnCount: number;
  failedCount: number;
  checks: CraftDoctorCheckDto[];
}

export interface ComputeStatusDto {
  mode: 'rust-remote' | 'ts-parity-fallback';
  activeEngine: 'rust-compute' | 'ts-parity-fallback';
  rustReachable: boolean;
  rustUrl: string | null;
  contractChecksum: string;
  checksumAligned: boolean;
  latencyMs: number;
  endpoints: Array<{ method: string; path: string; purpose: string }>;
  contracts: {
    schemaVersion: string;
    masterChecksum: string;
    totalWorlds: number;
    workflowsCount: number;
  };
  auditChainHead: { id: string; action: string; entryHash: string; createdAt: string } | null;
}

export interface ComputeKernelBenchmarkDto {
  id: string;
  endpoint: string;
  label: string;
  engine: 'rust-compute' | 'ts-parity-fallback';
  passed: boolean;
  durationMs: number;
  summary: string;
}

export interface ComputeParityBenchmarkDto {
  checkedAt: string;
  mode: 'rust-remote' | 'ts-parity-fallback';
  contractChecksum: string;
  allPassed: boolean;
  totalDurationMs: number;
  kernels: ComputeKernelBenchmarkDto[];
}

export interface DesktopHarnessSurfaceDto {
  id: string;
  name: string;
  transport: string;
  status: 'active' | 'parity-ready' | 'partial';
  capabilities: string;
}

export interface DesktopHarnessManifestDto {
  contractChecksum: string;
  gatewayUrl: string;
  rustComputeUrl: string;
  computeMode: 'rust-compute' | 'ts-parity-fallback';
  rustReachable: boolean;
  desktop: {
    runtime: string;
    productName: string;
    modules: string[];
    localComputeAllowedInCsp: boolean;
    localGatewayAllowedInCsp: boolean;
    commands: string[];
  };
  surfaces: DesktopHarnessSurfaceDto[];
  isolatedPackages: string[];
}
