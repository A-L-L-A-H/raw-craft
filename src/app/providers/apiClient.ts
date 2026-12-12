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
};
