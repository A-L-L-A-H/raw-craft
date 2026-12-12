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
    payload: { industryPackSlug?: string; enabledWorlds?: string[]; focusMode?: boolean }
  ) =>
    fetchJson<{ settings: WorkspaceSettingsRecord }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/settings`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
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
