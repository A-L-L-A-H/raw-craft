import type {
  AuthUserRecord,
  HealthStatus,
  InstalledPluginRecord,
  MetaInfo,
  NexusEventRecord,
  NotificationRecord,
  WorkItemRecord,
  WorkspaceRecord,
  WorkspaceSettingsRecord,
} from '@craft/kernel';
import type { SyncMutation } from '@craft/sync-client';
import type { CraftTransport } from '../transport.ts';
import type { CraftStreamSubscription, IdentityStatusDto } from '../types.ts';

export interface WorkspaceBootstrapDto {
  workspaceId: string;
  health: HealthStatus;
  meta: MetaInfo;
  identity?: IdentityStatusDto;
  installedPlugins?: InstalledPluginRecord[];
  workspaces: WorkspaceRecord[];
  settings: WorkspaceSettingsRecord;
  workItems: WorkItemRecord[];
  notifications: NotificationRecord[];
  nexusEvents: NexusEventRecord[];
  demoUsers: AuthUserRecord[];
  generatedAt: string;
}

export interface CraftRealtimeDeltaEventDto {
  eventId: string;
  type: string;
  workspaceId: string;
  entityId?: string;
  model?: string;
  summary?: string;
  payload?: Record<string, unknown>;
  timestamp: string;
}

export interface SyncPushResultDto {
  cursorHlc: string;
  results: Array<{
    mutationId: string;
    /**
     * What the server did with the mutation.
     *
     * The server refuses a mutation too — so the list holds it, and a
     * client that reads it can say what happened. It was left out of the
     * list — so a client that read the answer of the server could not
     * say what the server had done.
     */
    outcome: 'applied' | 'ignored_stale' | 'conflict_review' | 'rejected';
    /** The clock the server gave the record. */
    serverHlc?: string;
    /** The revision that won the conflict, which the client records. */
    winningHlc?: string;
    reason?: string;
  }>;
}

export interface SyncPullResultDto {
  cursorHlc: string;
  deltas: Array<Record<string, unknown>>;
}

/**
 * A change of a workspace that is waiting for a person.
 *
 * The server writes a change it wants looked at here — and it used to
 * write it nowhere anybody could reach, so a conflict was never seen.
 */
export interface SyncConflictDto {
  mutationId: string;
  workspaceId: string;
  model: string;
  recordId: string;
  op: string;
  values: Record<string, unknown>;
  hlc: string;
  rev: number;
  deviceId: string;
  outcome: 'applied' | 'ignored_stale' | 'conflict_review' | 'rejected';
  createdAt: string;
  seq: number;
}

export interface SyncConflictsResultDto {
  conflicts: SyncConflictDto[];
}

export interface SwarmDagNodeDto {
  id: string;
  phase: 1 | 2 | 3;
  role: 'architect' | 'coder' | 'reviewer' | 'verifier';
  title: string;
  dependsOn: string[];
  targetPaths: string[];
  status: 'pending' | 'running' | 'completed' | 'blocked' | 'failed';
  startedAt?: string;
  completedAt?: string;
  durationMs: number;
  summary: string;
  lockConflicts: string[];
}

export interface SwarmRunDto {
  id: string;
  objective: string;
  provider: string;
  brainTaskId?: string;
  status: 'running' | 'completed' | 'failed';
  parallelismFactor: number;
  lockConflictsCount: number;
  nodes: SwarmDagNodeDto[];
  summary: string;
  startedAt: string;
  completedAt?: string;
  durationMs: number;
}

export interface SwarmOverviewDto {
  runs: SwarmRunDto[];
  activeLocks: Array<{
    filePath: string;
    runId: string;
    workerId: string;
    status: string;
    acquiredAt: string;
  }>;
  blackboardCount: number;
}

export interface SwarmRunDetailsDto {
  run: SwarmRunDto;
  blackboard: Array<{
    id: string;
    runId: string;
    workerId: string;
    role: string;
    kind: string;
    topic: string;
    payload: Record<string, unknown>;
    createdAt: string;
  }>;
  fileLocks: Array<{
    filePath: string;
    runId: string;
    workerId: string;
    status: string;
    acquiredAt: string;
    releasedAt?: string;
  }>;
}

export function createMegaWaveDomains(transport: CraftTransport) {
  const bootstrap = {
    get: (workspaceId = 'ws-studio-zero') =>
      transport.requestJson<WorkspaceBootstrapDto>(
        `/api/bootstrap?workspaceId=${encodeURIComponent(workspaceId)}`
      ),
    getOpenApiSpec: () => transport.requestJson<Record<string, unknown>>('/api/openapi.json'),
  };

  const sync = {
    push: (mutations: SyncMutation[]) =>
      transport.requestJson<SyncPushResultDto>('/api/sync/push', {
        method: 'POST',
        body: JSON.stringify({ mutations }),
      }),
    /**
     * Reads the changes of a workspace that the client has not seen yet.
     *
     * The cursor is the number the server gave the last change, so a
     * change that arrives late — a device that was offline pushes it — is
     * still delivered.
     */
    pull: (workspaceId = 'ws-studio-zero', sinceSeq?: string, limit = 100) => {
      const qs = new URLSearchParams({ workspaceId, limit: String(limit) });
      if (sinceSeq) qs.set('sinceSeq', sinceSeq);
      return transport.requestJson<SyncPullResultDto>(`/api/sync/pull?${qs.toString()}`);
    },
    /**
     * The changes of a workspace that are waiting for a person.
     *
     * A change the server wants looked at is held here — and it used to
     * be held nowhere anybody could reach, so a conflict was never seen.
     */
    listConflicts: (workspaceId = 'ws-studio-zero', limit = 100) => {
      const qs = new URLSearchParams({ workspaceId, limit: String(limit) });
      return transport.requestJson<SyncConflictsResultDto>(
        `/api/sync/conflicts?${qs.toString()}`
      );
    },
  };

  const swarm = {
    list: () => transport.requestControlPlaneJson<SwarmOverviewDto>('/agent/swarm'),
    run: (payload: {
      objective: string;
      lanes?: Array<{
        id?: string;
        title: string;
        targetPaths?: string[];
        role?: 'architect' | 'coder' | 'reviewer' | 'verifier';
      }>;
      provider?: 'deterministic' | 'gemini' | 'openai-compatible';
      brainTaskId?: string;
    }) =>
      transport.requestControlPlaneJson<{ run: SwarmRunDto }>('/agent/swarm/run', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    get: (id: string) =>
      transport.requestControlPlaneJson<SwarmRunDetailsDto>(
        `/agent/swarm/${encodeURIComponent(id)}`
      ),
  };

  const realtime = {
    subscribeWorkspaceEvents: (
      workspaceId: string,
      handlers: {
        onEvent: (event: CraftRealtimeDeltaEventDto) => void;
        onConnected?: () => void;
        onError?: () => void;
      }
    ): CraftStreamSubscription => {
      const url = transport.resolveStreamUrl(
        `/api/events/stream?workspaceId=${encodeURIComponent(workspaceId)}`
      );
      return transport.subscribeEventSource<CraftRealtimeDeltaEventDto>(url, {
        onMessage: handlers.onEvent,
        onOpen: handlers.onConnected,
        onError: handlers.onError,
        openEventNames: ['connected'],
        eventNames: ['craft'],
      });
    },
  };

  return { bootstrap, sync, swarm, realtime };
}
