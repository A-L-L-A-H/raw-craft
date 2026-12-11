import type {
  HealthStatus,
  MetaInfo,
  NotificationRecord,
  WorkItemRecord,
  WorkspaceRecord,
} from '../../server/db';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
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
  listWorkspaces: () => fetchJson<{ workspaces: WorkspaceRecord[] }>('/api/workspaces'),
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
  updateWorkItemStatus: (id: string, status: WorkItemRecord['status']) =>
    fetchJson<{ item: WorkItemRecord }>(`/api/work-items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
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
