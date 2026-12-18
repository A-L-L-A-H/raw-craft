import { getFastifyZodContract } from '@craft/contracts';
import { encodeWasmBase64 } from '@craft/kernel';
import type {
  AuthSessionSummary,
  AuthUserRecord,
  HealthStatus,
  InstalledPluginRecord,
  MetaInfo,
  ModelDefinition,
  NexusEventRecord,
  NotificationRecord,
  OrmRecord,
  WorkItemRecord,
  WorkspaceRecord,
  WorkspaceSettingsRecord,
} from '@craft/kernel';
import { CraftTransport } from './transport.ts';
import {
  AGENT_STREAM_EVENT_NAMES,
  STREAM_OPEN_EVENT_NAME,
  SYNC_STREAM_EVENT_NAMES,
  normalizeAgentStreamEvent,
} from './sseEvents.ts';
import { createMegaWaveDomains } from './domains/megaWaveDomains.ts';
import type {
  AddonSummary,
  DataPlaneHealthDto,
  DeepHealthDto,
  GraphAnalysisDto,
  LedgerEntryInputDto,
  LedgerReconciliationDto,
  ObservatorySummaryDto,
  PlanesTopologyDto,
  RbacEvaluationDto,
  WorkflowPlanDto,
  AgentProposalDto,
  AgentSkillDto,
  AiSessionDto,
  BrainDagCompiledDto,
  BrainTaskDto,
  CodingAgentSessionDto,
  CodingAgentStatusDto,
  ComputeParityBenchmarkDto,
  ComputeStatusDto,
  CraftDoctorReportDto,
  CraftSdkConfig,
  CraftStreamSubscription,
  DesktopHarnessManifestDto,
  DurablePipelineDto,
  DxTelemetrySummaryDto,
  EdgeBridgeStatusDto,
  EdgeSyncLogEntryDto,
  EvalArenaStateDto,
  EvalProviderScorecardDto,
  EvalReplayRecordDto,
  EvalRunRecordDto,
  IdentityStatusDto,
  KnowledgeGraphSnapshotDto,
  LiveAgentStreamEvent,
  MarketplacePluginCatalogItemDto,
  McpServerDto,
  OfflineWorkspaceSnapshotDto,
  OidcDiscoveryDto,
  OidcUserinfoDto,
  ObservabilityTracesDto,
  OtelSpanRecordDto,
  PatchBatchDto,
  PolicyEvaluationDto,
  PolicyGuardConfigDto,
  PortableCartridgePackDto,
  StagedPatchDto,
  StarterCartridgeCatalogItemDto,
  SyncedBrainTaskDto,
  WasmBundleDto,
  WasmInvokeResultDto,
  WebhookDeliveryDto,
  WebhookEndpointDto,
  WorkflowRunDto,
} from './types.ts';

export function createCraftSdk(config?: CraftSdkConfig) {
  const transport = new CraftTransport(config);

  const system = {
    getHealth: () => transport.requestJson<HealthStatus>('/api/health'),
    getDeepHealth: () => transport.requestJson<DeepHealthDto>('/api/health/deep'),
    getMeta: () => transport.requestJson<MetaInfo>('/api/meta'),
    getDataPlaneHealth: () =>
      transport.requestJson<DataPlaneHealthDto>('/api/data-plane/health'),
    getPlanesTopology: () => transport.requestJson<PlanesTopologyDto>('/api/planes/topology'),
    getApiDocs: () => transport.requestText('/api/docs'),
    getRouteContract: (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', routePath: string) =>
      getFastifyZodContract(method, routePath),
  };

  const auth = {
    setToken: (token: string | null) => transport.setToken(token),
    getToken: () => transport.getToken(),
    getStatus: () => transport.requestJson<IdentityStatusDto>('/api/auth/status'),
    claimAdmin: async (payload: {
      email: string;
      name: string;
      password: string;
      title?: string;
      homeWorldSlug?: string;
    }) => {
      const res = await transport.requestJson<{
        token: string;
        user: AuthUserRecord;
        identity: IdentityStatusDto;
      }>('/api/auth/claim-admin', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.token) {
        transport.setToken(res.token);
      }
      return res;
    },
    listDemoUsers: () => transport.requestJson<{ users: AuthUserRecord[] }>('/api/auth/demo-users'),
    demoLogin: (userId: string) =>
      transport.requestJson<{ token: string; user: AuthUserRecord }>('/api/auth/demo-login', {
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
      transport.requestJson<{ token: string; user: AuthUserRecord }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    login: (payload: { email: string; password: string }) =>
      transport.requestJson<{ token: string; user: AuthUserRecord }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    logout: () => transport.requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
    me: () =>
      transport.requestJson<{ user: AuthUserRecord; sessions: AuthSessionSummary[] }>('/api/auth/me'),
    updateProfile: (
      payload: Partial<{
        name: string;
        title: string;
        department: string;
        homeWorldSlug: string;
        bio: string;
        avatarUrl: string;
      }>
    ) =>
      transport.requestJson<{ user: AuthUserRecord }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  };

  const addons = {
    list: (workspaceId: string) =>
      transport.requestJson<{ addons: AddonSummary[] }>(
        `/api/addons?workspaceId=${encodeURIComponent(workspaceId)}`
      ),
    toggle: (slug: string, workspaceId: string) =>
      transport.requestJson<{ settings: WorkspaceSettingsRecord }>(
        `/api/addons/${encodeURIComponent(slug)}/toggle`,
        { method: 'POST', body: JSON.stringify({ workspaceId }) }
      ),
  };

  /**
   * The spans the server recorded.
   *
   * The collector lives in the server process, so these are the requests the
   * server really handled rather than a description of a boot that never
   * happened.
   */
  const observability = {
    getTraces: (options?: { limit?: number; plane?: string }) => {
      const query = new URLSearchParams();
      if (options?.limit !== undefined) query.set('limit', String(options.limit));
      if (options?.plane) query.set('plane', options.plane);
      const search = query.toString();
      return transport.requestJson<ObservabilityTracesDto>(
        `/api/observability/traces${search ? `?${search}` : ''}`
      );
    },
    ingestSpans: (spans: OtelSpanRecordDto[]) =>
      transport.requestJson<{ accepted: number }>('/api/observability/ingest', {
        method: 'POST',
        body: JSON.stringify({ spans }),
      }),
    /**
     * The knowledge graph the server indexed from the working tree.
     *
     * The panel used to describe a graph it built itself, so it showed the
     * planes it knew about rather than the ones that exist.
     */
    getInventoryGraph: (refresh?: boolean) =>
      transport.requestJson<KnowledgeGraphSnapshotDto>(
        `/api/inventory/graph${refresh ? '?refresh=1' : ''}`
      ),
    /**
     * The metrics of the server, in the format Prometheus reads.
     *
     * They are text and not JSON — so they are read as text.
     */
    getMetrics: () => transport.requestText('/api/metrics'),
  };

  const marketplace = {
    getCatalog: () =>
      transport.requestJson<{
        catalog: MarketplacePluginCatalogItemDto[];
        identity: IdentityStatusDto;
        installedPlugins: InstalledPluginRecord[];
      }>('/api/marketplace/catalog'),
    /**
     * The summary of the Observatory.
     *
     * The route is a route of the workspace — and it answers that the
     * capability is missing when the Observatory is not installed. So
     * the client can always ask, and it is told which of the two it is.
     */
    getObservatorySummary: (workspaceId = 'ws-studio-zero') =>
      transport.requestJson<ObservatorySummaryDto>(
        `/api/plugins/observatory/summary?workspaceId=${encodeURIComponent(workspaceId)}`
      ),
    install: (pluginId: string, workspaceId: string) =>
      transport.requestJson<{
        installed: InstalledPluginRecord | null;
        installedCount?: number;
        settings: WorkspaceSettingsRecord;
        identity: IdentityStatusDto;
        installedPlugins: InstalledPluginRecord[];
        catalog: MarketplacePluginCatalogItemDto[];
      }>('/api/marketplace/install', {
        method: 'POST',
        body: JSON.stringify({ pluginId, workspaceId }),
      }),
    toggle: (pluginId: string, workspaceId: string, enabled?: boolean) =>
      transport.requestJson<{
        plugin: InstalledPluginRecord;
        settings: WorkspaceSettingsRecord;
        identity: IdentityStatusDto;
        installedPlugins: InstalledPluginRecord[];
        catalog: MarketplacePluginCatalogItemDto[];
      }>(`/api/marketplace/${encodeURIComponent(pluginId)}/toggle`, {
        method: 'POST',
        body: JSON.stringify({ workspaceId, enabled }),
      }),
    uninstall: (pluginId: string, workspaceId: string, purgeData = false) =>
      transport.requestJson<{
        uninstalled: boolean;
        pluginId: string;
        purgeData: boolean;
        settings: WorkspaceSettingsRecord;
        identity: IdentityStatusDto;
        installedPlugins: InstalledPluginRecord[];
        catalog: MarketplacePluginCatalogItemDto[];
      }>(
        `/api/marketplace/${encodeURIComponent(pluginId)}?workspaceId=${encodeURIComponent(workspaceId)}&purgeData=${purgeData ? 'true' : 'false'}`,
        { method: 'DELETE' }
      ),
    getWasmBundle: (pluginId: string) =>
      transport.requestJson<WasmBundleDto>(
        `/api/plugins/${encodeURIComponent(pluginId)}/wasm/bundle`
      ),
    /**
     * Installs a module that was built outside the workspace.
     *
     * The Bazaar only knew the plugins that shipped with it, so a module
     * from elsewhere could not be installed at all. The bytes are offered
     * together with their digest, and the server checks the digest before it
     * loads anything.
     */
    uploadWasmModule: (payload: {
      pluginId: string;
      wasmBytes: Uint8Array;
      sha256: string;
      name?: string;
      version?: string;
      worldSlug?: string;
      workspaceId?: string;
    }) =>
      transport.requestJson<{
        installed: InstalledPluginRecord;
        plugin: {
          pluginId: string;
          sha256: string;
          sizeBytes: number;
          abiVersion: number;
          capabilities: number;
          descriptor: Record<string, unknown>;
        };
        settings: WorkspaceSettingsRecord;
        identity: IdentityStatusDto;
        installedPlugins: InstalledPluginRecord[];
        catalog: MarketplacePluginCatalogItemDto[];
      }>('/api/marketplace/upload', {
        method: 'POST',
        body: JSON.stringify({
          pluginId: payload.pluginId,
          wasmBase64: encodeWasmBase64(payload.wasmBytes),
          sha256: payload.sha256,
          ...(payload.name ? { name: payload.name } : {}),
          ...(payload.version ? { version: payload.version } : {}),
          ...(payload.worldSlug ? { worldSlug: payload.worldSlug } : {}),
          ...(payload.workspaceId ? { workspaceId: payload.workspaceId } : {}),
        }),
      }),
    invokeWasm: (pluginId: string, payload: { opcode: number; arg?: number; workspaceId?: string }) =>
      transport.requestJson<WasmInvokeResultDto>(
        `/api/plugins/${encodeURIComponent(pluginId)}/wasm/invoke`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
  };

  const orm = {
    listModels: () => transport.requestJson<{ models: ModelDefinition[] }>('/api/orm/models'),
    search: (
      model: string,
      params?: {
        workspaceId?: string;
        search?: string;
        /**
         * The filters of the search.
         *
         * A value of "false" or of "0" is a filter, so the values are not
         * only text.
         */
        filters?: Record<string, string | number | boolean>;
      }
    ) => {
      const query = new URLSearchParams();
      if (params?.workspaceId) query.set('workspaceId', params.workspaceId);
      if (params?.search) query.set('search', params.search);
      if (params?.filters) {
        for (const [k, v] of Object.entries(params.filters)) {
          // A filter of "false" or of "0" is a filter.
          //
          // It used to be dropped, because a value that is not true was
          // taken for no value — so a search for the records that are not
          // read returned every record of the model.
          if (v === undefined || v === null || v === '') continue;
          query.set(k, String(v));
        }
      }
      const qs = query.toString();
      // The answer says how many records there are, and how many of them
      // it carries.
      //
      // It used to carry only the records — so a caller that asked for a
      // thousand records was handed two hundred of them, and nothing said
      // that there were eight hundred more. And the panel showed the
      // number of the records it held and called it the number of the
      // workspace.
      return transport.requestJson<{
        records: OrmRecord[];
        total: number;
        limit: number;
        hasMore: boolean;
      }>(`/api/orm/${encodeURIComponent(model)}${qs ? `?${qs}` : ''}`);
    },
    create: (model: string, workspaceId: string, values: Record<string, unknown>) =>
      transport.requestJson<{ record: OrmRecord }>(`/api/orm/${encodeURIComponent(model)}`, {
        method: 'POST',
        body: JSON.stringify({ workspaceId, values }),
      }),
    write: (model: string, id: string, workspaceId: string, values: Record<string, unknown>) =>
      transport.requestJson<{ record: OrmRecord }>(
        `/api/orm/${encodeURIComponent(model)}/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify({ workspaceId, values }) }
      ),
    unlink: (model: string, id: string, workspaceId: string) =>
      transport.requestJson<{ ok: boolean }>(
        `/api/orm/${encodeURIComponent(model)}/${encodeURIComponent(id)}?workspaceId=${encodeURIComponent(workspaceId)}`,
        { method: 'DELETE' }
      ),
    /**
     * Runs a declarative action on a record.
     *
     * The workspace is named, because the server refuses a change that does
     * not say which workspace it changes — and it used to be left out, so
     * every action of a record of a workspace was refused.
     */
    action: (
      model: string,
      id: string,
      actionName: string,
      payload: Record<string, unknown> = {},
      workspaceId?: string
    ) =>
      transport.requestJson<{ record: OrmRecord; nexusEvent?: OrmRecord; notification?: OrmRecord }>(
        `/api/orm/${encodeURIComponent(model)}/${encodeURIComponent(id)}/action/${encodeURIComponent(actionName)}`,
        {
          method: 'POST',
          body: JSON.stringify(
            workspaceId ? { ...payload, workspaceId } : { ...payload }
          ),
        }
      ),
  };

  const workspaces = {
    list: () => transport.requestJson<{ workspaces: WorkspaceRecord[] }>('/api/workspaces'),
    getSettings: (workspaceId: string) =>
      transport.requestJson<{ settings: WorkspaceSettingsRecord }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/settings`
      ),
    updateSettings: (
      workspaceId: string,
      payload: {
        industryPackSlug?: string;
        enabledWorlds?: string[];
        enabledSubWorlds?: string[];
        focusMode?: boolean;
        progressiveMode?: 'focused' | 'full-99';
        locale?: 'en' | 'id';
      }
    ) =>
      transport.requestJson<{ settings: WorkspaceSettingsRecord }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/settings`,
        { method: 'PATCH', body: JSON.stringify(payload) }
      ),
    getBellumOverview: (workspaceId: string) =>
      transport.requestJson<{
        stats: { totalWorlds: number; primaryWorlds: number; expansionWorlds: number };
        totalWorlds: number;
        itemCounts: Record<string, number>;
        recordCounts: Record<string, number>;
        sensitiveWorlds: string[];
      }>(`/api/bellum?workspaceId=${encodeURIComponent(workspaceId)}`),
  };

  const nexus = {
    listEvents: (workspaceId?: string, limit = 25) => {
      const query = new URLSearchParams();
      if (workspaceId) query.set('workspaceId', workspaceId);
      query.set('limit', String(limit));
      return transport.requestJson<{ events: NexusEventRecord[] }>(
        `/api/nexus/events?${query.toString()}`
      );
    },
    recordEvent: (payload: {
      workspaceId: string;
      fromWorldSlug: string;
      toWorldSlug: string;
      workflowCode?: string;
      eventType: string;
      summary: string;
    }) =>
      transport.requestJson<{ event: NexusEventRecord }>('/api/nexus/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  };

  const workItems = {
    list: (params?: { workspaceId?: string; destinationSlug?: string }) => {
      const query = new URLSearchParams();
      if (params?.workspaceId) query.set('workspaceId', params.workspaceId);
      if (params?.destinationSlug) query.set('destinationSlug', params.destinationSlug);
      const qs = query.toString();
      return transport.requestJson<{ items: WorkItemRecord[] }>(
        `/api/work-items${qs ? `?${qs}` : ''}`
      );
    },
    create: (payload: {
      workspaceId: string;
      destinationSlug: string;
      title: string;
      kind: WorkItemRecord['kind'];
      priority: WorkItemRecord['priority'];
      assignee?: string;
    }) =>
      transport.requestJson<{ item: WorkItemRecord }>('/api/work-items', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    /**
     * Changes a work item.
     *
     * The workspace is named, because the server refuses a change that
     * does not say which workspace it changes — and it used to be left
     * out, so every change was refused.
     */
    update: (
      id: string,
      payload: Partial<{
        title: string;
        status: WorkItemRecord['status'];
        priority: WorkItemRecord['priority'];
        kind: WorkItemRecord['kind'];
        assignee: string;
        destinationSlug: string;
      }> & { workspaceId: string }
    ) =>
      transport.requestJson<{ item: WorkItemRecord }>(`/api/work-items/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    /**
     * Moves a work item to another stage.
     *
     * The workspace is named, because the server refuses a change that does
     * not say which workspace it changes — and it used to be left out, so
     * every move was refused.
     */
    updateStatus: (id: string, status: WorkItemRecord['status'], workspaceId: string) =>
      transport.requestJson<{ item: WorkItemRecord }>(`/api/work-items/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, workspaceId }),
      }),
    delete: (id: string, workspaceId: string) =>
      transport.requestJson<{ ok: boolean }>(
        `/api/work-items/${encodeURIComponent(id)}?workspaceId=${encodeURIComponent(workspaceId)}`,
        { method: 'DELETE' }
      ),
    handoff: (
      id: string,
      payload: { toWorldSlug: string; workspaceId: string; note?: string; workflowCode?: string }
    ) =>
      transport.requestJson<{
        item: WorkItemRecord;
        nexusEvent: NexusEventRecord;
        notification: NotificationRecord;
      }>(`/api/work-items/${encodeURIComponent(id)}/handoff`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  };

  const notifications = {
    list: (workspaceId?: string) => {
      const qs = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : '';
      return transport.requestJson<{ notifications: NotificationRecord[] }>(
        `/api/notifications${qs}`
      );
    },
    /**
     * Marks a notification as read.
     *
     * The workspace is named, because the server refuses a change that
     * does not say which workspace it changes — and it used to be left
     * out, so the notification was never marked as read.
     */
    markRead: (id: string, workspaceId: string) => {
      const encodedId = encodeURIComponent(id);
      const query = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : '';
      return transport.requestJson<{ ok: boolean }>(
        `/api/notifications/${encodedId}/read` + query,
        { method: 'PATCH' }
      );
    },
    markAllRead: (workspaceId?: string) =>
      transport.requestJson<{ updated: number }>('/api/notifications/read-all', {
        method: 'POST',
        body: JSON.stringify({ workspaceId }),
      }),
  };

  const workflows = {
    listRuns: (workspaceId: string) =>
      transport.requestJson<{ runs: WorkflowRunDto[] }>(
        `/api/workflows/runs?workspaceId=${encodeURIComponent(workspaceId)}`
      ),
    startRun: (payload: {
      workspaceId: string;
      workflowCode: string;
      mode: 'preview' | 'live';
    }) =>
      transport.requestJson<{ run: WorkflowRunDto }>('/api/workflows/runs', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    stepRun: (runId: string) =>
      transport.requestJson<{ run: WorkflowRunDto; committedEventSummary: string | null }>(
        `/api/workflows/runs/${encodeURIComponent(runId)}/step`,
        { method: 'POST' }
      ),
    resetRun: (runId: string) =>
      transport.requestJson<{ run: WorkflowRunDto }>(
        `/api/workflows/runs/${encodeURIComponent(runId)}/reset`,
        { method: 'POST' }
      ),
  };

  const streams = {
    streamSignalTower: async (
      payload: {
        workspaceId: string;
        worldSlug: string;
        prompt: string;
        sessionId?: string;
      },
      onChunk: (chunk: string) => void
    ): Promise<{ sessionId: string; model: string }> => {
      const done = await transport.streamPostSse<
        typeof payload,
        { sessionId?: string; model?: string }
      >('/api/ai/stream', payload, { onChunk });
      return {
        sessionId: done.sessionId ?? payload.sessionId ?? '',
        model: done.model ?? 'gemini-4-hydrogen',
      };
    },
    /**
     * The live events of the coding agent.
     *
     * Every frame the server names is heard, not only the forge one. The
     * names live in one place, so a frame the server writes is a frame the
     * client receives.
     */
    subscribeAgentEvents: (handlers: {
      onEvent: (event: LiveAgentStreamEvent) => void;
      onOpen?: () => void;
      onError?: () => void;
    }): CraftStreamSubscription =>
      transport.subscribeEventSource<LiveAgentStreamEvent>(
        transport.resolveControlPlaneStreamUrl('/agent/stream'),
        {
          // Every frame the server names is heard, and the frame is
          // normalised so the interface reads one shape whatever kind of
          // frame it is.
          onMessage: (payload, eventName) => {
            handlers.onEvent(
              eventName
                ? normalizeAgentStreamEvent(eventName, payload)
                : (payload as LiveAgentStreamEvent)
            );
          },
          onOpen: handlers.onOpen,
          onError: handlers.onError,
          eventNames: [...AGENT_STREAM_EVENT_NAMES],
          openEventNames: [STREAM_OPEN_EVENT_NAME],
        }
      ),
    subscribeSyncEvents: (
      workspaceId: string,
      handlers: {
        onEvent: (event: Record<string, unknown>) => void;
        onOpen?: () => void;
        onError?: () => void;
      },
      sinceSeq?: string
    ): CraftStreamSubscription =>
      transport.subscribeEventSource<Record<string, unknown>>(
        transport.resolveStreamUrl(
          `/api/sync/stream?workspaceId=${encodeURIComponent(workspaceId)}${
            sinceSeq ? `&sinceSeq=${encodeURIComponent(sinceSeq)}` : ''
          }`
        ),
        {
          onMessage: handlers.onEvent,
          onOpen: handlers.onOpen,
          onError: handlers.onError,
          // The server names the deltas it writes, so they have to be listened
          // for by name; without this the stream carries nothing at all.
          eventNames: [...SYNC_STREAM_EVENT_NAMES],
          openEventNames: [STREAM_OPEN_EVENT_NAME],
        }
      ),
  };

  const ai = {
    getStatus: () => transport.requestJson<{ configured: boolean; model: string }>('/api/ai/status'),
    listSessions: (workspaceId: string) =>
      transport.requestJson<{ sessions: AiSessionDto[] }>(
        `/api/ai/sessions?workspaceId=${encodeURIComponent(workspaceId)}`
      ),
    streamSignalTower: streams.streamSignalTower,
    listProposals: (workspaceId: string) =>
      transport.requestJson<{ proposals: AgentProposalDto[] }>(
        `/api/ai/proposals?workspaceId=${encodeURIComponent(workspaceId)}`
      ),
    planMission: (payload: {
      workspaceId: string;
      agentPersona: string;
      missionPrompt: string;
    }) =>
      transport.requestJson<{ proposals: AgentProposalDto[]; summary: string }>(
        '/api/ai/agent-plan',
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    approveProposal: (id: string, workspaceId: string) =>
      transport.requestJson<{ proposal: AgentProposalDto }>(
        `/api/ai/proposals/${encodeURIComponent(id)}/approve`,
        { method: 'POST', body: JSON.stringify({ workspaceId }) }
      ),
    rejectProposal: (id: string, workspaceId: string) =>
      transport.requestJson<{ proposal: AgentProposalDto }>(
        `/api/ai/proposals/${encodeURIComponent(id)}/reject`,
        { method: 'POST', body: JSON.stringify({ workspaceId }) }
      ),
  };

  const controlPlane = {
    getOidcDiscovery: () =>
      transport.requestControlPlaneJson<OidcDiscoveryDto>('/.well-known/openid-configuration'),
    getOidcJwks: () =>
      transport.requestControlPlaneJson<{ keys: Array<Record<string, unknown>> }>(
        '/.well-known/jwks.json'
      ),
    oidcAuthorize: (payload: {
      clientId: string;
      redirectUri: string;
      codeChallenge: string;
      codeChallengeMethod: 'S256';
      scope: string;
      demoUserId?: string;
    }) =>
      transport.requestControlPlaneJson<{ code: string; expiresAt: number }>('/oauth/authorize', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    oidcExchangeToken: (payload: {
      code: string;
      clientId: string;
      redirectUri: string;
      codeVerifier: string;
    }) =>
      transport.requestControlPlaneJson<{
        access_token: string;
        id_token: string;
        token_type: string;
        expires_in: number;
        scope: string;
      }>('/oauth/token', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    oidcUserinfo: (accessToken?: string) =>
      transport.requestControlPlaneJson<OidcUserinfoDto>('/oauth/userinfo', {
        bearerToken: accessToken,
      }),
    /**
     * Ends the session of an access token.
     *
     * The control plane had this route and the client had no way to reach
     * it, so a session could not be ended from the application.
     */
    oidcRevokeToken: (accessToken?: string) =>
      transport.requestControlPlaneJson<{ revoked: boolean; jti: string }>(
        '/oauth/revoke',
        {
          method: 'POST',
          body: JSON.stringify({}),
          bearerToken: accessToken,
        }
      ),
    /**
     * Asks whether a token is still good, and what it carries.
     *
     * The document of the discovery named the endpoint, and it was never
     * implemented, so a resource server had no way of asking.
     */
    oidcIntrospectToken: (token: string) =>
      transport.requestControlPlaneJson<{
        active: boolean;
        sub?: string;
        email?: string;
        name?: string;
        role?: string;
        scope?: string;
        aud?: string;
        iss?: string;
        jti?: string;
        exp?: number;
      }>('/oauth/introspect', {
        method: 'POST',
        body: JSON.stringify({ token }),
      }),
    listWebhookEndpoints: (workspaceId: string) =>
      transport.requestControlPlaneJson<{ endpoints: WebhookEndpointDto[] }>(
        `/webhooks/endpoints?workspaceId=${encodeURIComponent(workspaceId)}`
      ),
    registerWebhookEndpoint: (payload: { workspaceId: string; url: string; events: string[] }) =>
      transport.requestControlPlaneJson<{
        endpoint: WebhookEndpointDto;
        signingSecret: string;
      }>('/webhooks/endpoints', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    dispatchWebhookEvent: (payload: {
      workspaceId: string;
      eventType: string;
      payload: Record<string, unknown>;
    }) =>
      transport.requestControlPlaneJson<{ deliveries: WebhookDeliveryDto[] }>(
        '/webhooks/dispatch',
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    listWebhookDeliveries: (workspaceId: string) =>
      transport.requestControlPlaneJson<{ deliveries: WebhookDeliveryDto[] }>(
        `/webhooks/deliveries?workspaceId=${encodeURIComponent(workspaceId)}`
      ),
    receiveInboundWebhook: (
      source: string,
      payload: {
        eventType: string;
        timestamp: string;
        signature: string;
        rawBody: string;
      }
    ) =>
      transport.requestControlPlaneJson<{
        accepted: boolean;
        delivery: WebhookDeliveryDto;
      }>(`/webhooks/inbound/${encodeURIComponent(source)}`, {
        method: 'POST',
        headers: {
          'x-craft-event': payload.eventType,
          'x-craft-timestamp': payload.timestamp,
          'x-craft-signature-256': payload.signature,
        },
        body: payload.rawBody,
      }),
    getDxSummary: () => transport.requestControlPlaneJson<DxTelemetrySummaryDto>('/v1/dx/summary'),
    ingestTraces: (payload: Record<string, unknown>, bearerToken?: string) =>
      transport.requestControlPlaneJson<{ acceptedSpans: number }>('/v1/traces', {
        method: 'POST',
        body: JSON.stringify(payload),
        bearerToken,
      }),
    ingestMetrics: (
      payload: {
        metrics: Array<{
          serviceName: string;
          name: string;
          value: number;
          unit?: string;
        }>;
      },
      bearerToken?: string
    ) =>
      transport.requestControlPlaneJson<{ acceptedMetrics: number }>('/v1/metrics', {
        method: 'POST',
        body: JSON.stringify(payload),
        bearerToken,
      }),
    /**
     * Sends the logs of OTLP/JSON.
     *
     * The contract declared the endpoint of the logs, and it was never
     * implemented, so the signal was dropped wherever it came from.
     */
    ingestLogs: (payload: Record<string, unknown>, bearerToken?: string) =>
      transport.requestControlPlaneJson<{ acceptedLogs: number }>('/v1/logs', {
        method: 'POST',
        body: JSON.stringify(payload),
        bearerToken,
      }),
    listLogs: (bearerToken?: string) =>
      transport.requestControlPlaneJson<{ logs: Array<Record<string, unknown>> }>('/v1/logs', {
        bearerToken,
      }),
    pushBrainTasks: (payload: { tasks: SyncedBrainTaskDto[] }, bearerToken?: string) =>
      transport.requestControlPlaneJson<{ applied: number; ignoredStale?: number }>(
        '/v1/brain/sync/push',
        {
          method: 'POST',
          body: JSON.stringify(payload),
          bearerToken,
        }
      ),
    pullBrainTasks: () =>
      transport.requestControlPlaneJson<{ tasks: SyncedBrainTaskDto[]; count: number }>(
        '/v1/brain/sync/pull'
      ),
    getBrainStatus: () =>
      transport.requestControlPlaneJson<{
        syncedTasksCount: number;
        dx: DxTelemetrySummaryDto;
        contracts: {
          schemaVersion: string;
          masterChecksum: string;
          totalWorlds: number;
          workflowsCount: number;
        };
      }>('/v1/brain/status'),
    syncLocalBrain: () =>
      transport.requestControlPlaneJson<{
        synced: boolean;
        applied: number;
        ignoredStale: number;
        checksum: string;
        readyQueue: string[];
        cycles: string[][];
        tasks: SyncedBrainTaskDto[];
      }>('/v1/brain/sync/local', { method: 'POST' }),
    runDoctor: () => transport.requestControlPlaneJson<CraftDoctorReportDto>('/doctor'),
    getEdgeBridgeStatus: () =>
      transport.requestControlPlaneJson<EdgeBridgeStatusDto>('/edge/status'),
    probeEdgeBridge: (forceDryRun = false) =>
      transport.requestControlPlaneJson<{
        entry: EdgeSyncLogEntryDto;
        health: Record<string, unknown>;
        discoveryIssuer: string | null;
        status: EdgeBridgeStatusDto;
      }>('/edge/probe', {
        method: 'POST',
        body: JSON.stringify({ forceDryRun }),
      }),
    pushEdgeBridge: () =>
      transport.requestControlPlaneJson<{
        entry: EdgeSyncLogEntryDto;
        pushedTasks: number;
        pushedSpans: number;
        status: EdgeBridgeStatusDto;
      }>('/edge/push', { method: 'POST' }),
    pullEdgeBridge: (sinceHlc?: string) =>
      transport.requestControlPlaneJson<{
        entry: EdgeSyncLogEntryDto;
        applied: number;
        ignoredStale: number;
        tasksCount: number;
        status: EdgeBridgeStatusDto;
      }>('/edge/pull', {
        method: 'POST',
        body: JSON.stringify({ sinceHlc }),
      }),
  };

  const forgeLoom = {
    getStatus: () => transport.requestControlPlaneJson<CodingAgentStatusDto>('/agent/status'),
    runVerifier: (payload?: {
      checks?: string[];
      taskId?: string;
      inspectQuery?: string;
      pinnedFiles?: string[];
    }) =>
      transport.requestControlPlaneJson<{
        session: CodingAgentSessionDto;
        dx: DxTelemetrySummaryDto;
      }>('/agent/verify', { method: 'POST', body: JSON.stringify(payload ?? {}) }),
    runSession: (payload: {
      prompt: string;
      provider?: 'gemini' | 'openai-compatible';
      taskId?: string;
      pinnedFiles?: string[];
    }) =>
      transport.requestControlPlaneJson<{
        session: CodingAgentSessionDto;
        stagedPatches: StagedPatchDto[];
        dx: DxTelemetrySummaryDto;
      }>('/agent/sessions', { method: 'POST', body: JSON.stringify(payload) }),
    listPipelines: () =>
      transport.requestControlPlaneJson<{ pipelines: DurablePipelineDto[] }>('/agent/pipelines'),
    launchPipeline: (payload: {
      goal: string;
      taskId?: string | null;
      provider?: 'gemini' | 'openai-compatible';
      pinnedFiles?: string[];
      checks?: string[];
    }) =>
      transport.requestControlPlaneJson<{
        pipeline: DurablePipelineDto;
        stagedPatches: StagedPatchDto[];
        dx: DxTelemetrySummaryDto;
      }>('/agent/pipelines', { method: 'POST', body: JSON.stringify(payload) }),
    resumePipeline: (pipelineId: string, checks?: string[]) =>
      transport.requestControlPlaneJson<{
        pipeline: DurablePipelineDto;
        dx: DxTelemetrySummaryDto;
      }>(`/agent/pipelines/${encodeURIComponent(pipelineId)}/resume`, {
        method: 'POST',
        body: JSON.stringify({ checks }),
      }),
    abortPipeline: (pipelineId: string, reason?: string) =>
      transport.requestControlPlaneJson<{ pipeline: DurablePipelineDto }>(
        `/agent/pipelines/${encodeURIComponent(pipelineId)}/abort`,
        { method: 'POST', body: JSON.stringify({ reason }) }
      ),
    stagePatch: (payload: {
      filePath: string;
      oldSnippet: string;
      newSnippet: string;
      rationale: string;
      subAgent?: string;
    }) =>
      transport.requestControlPlaneJson<{ patch: StagedPatchDto }>('/agent/patches/stage', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    approvePatch: (patchId: string) =>
      transport.requestControlPlaneJson<{ patch: StagedPatchDto; autoRolledBack?: boolean }>(
        `/agent/patches/${encodeURIComponent(patchId)}/approve`,
        { method: 'POST' }
      ),
    rejectPatch: (patchId: string) =>
      transport.requestControlPlaneJson<{ patch: StagedPatchDto }>(
        `/agent/patches/${encodeURIComponent(patchId)}/reject`,
        { method: 'POST' }
      ),
    rollbackPatch: (patchId: string, reason?: string) =>
      transport.requestControlPlaneJson<{ patch: StagedPatchDto }>(
        `/agent/patches/${encodeURIComponent(patchId)}/rollback`,
        { method: 'POST', body: JSON.stringify({ reason }) }
      ),
    listPatchBatches: () =>
      transport.requestControlPlaneJson<{ batches: PatchBatchDto[] }>('/agent/batches'),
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
      transport.requestControlPlaneJson<{ batch: PatchBatchDto; patches: StagedPatchDto[] }>(
        '/agent/batches/stage',
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    approvePatchBatch: (batchId: string) =>
      transport.requestControlPlaneJson<{
        batch: PatchBatchDto;
        patches: StagedPatchDto[];
        autoRolledBack: boolean;
      }>(`/agent/batches/${encodeURIComponent(batchId)}/approve`, { method: 'POST' }),
    rejectPatchBatch: (batchId: string) =>
      transport.requestControlPlaneJson<{ batch: PatchBatchDto; patches: StagedPatchDto[] }>(
        `/agent/batches/${encodeURIComponent(batchId)}/reject`,
        { method: 'POST' }
      ),
    rollbackPatchBatch: (batchId: string, reason?: string) =>
      transport.requestControlPlaneJson<{ batch: PatchBatchDto; patches: StagedPatchDto[] }>(
        `/agent/batches/${encodeURIComponent(batchId)}/rollback`,
        { method: 'POST', body: JSON.stringify({ reason }) }
      ),
    explorerTree: (dir = '.') =>
      transport.requestControlPlaneJson<{
        directory: string;
        entries: Array<{ path: string; kind: 'file' | 'dir'; sizeBytes?: number }>;
      }>(`/explorer/tree?dir=${encodeURIComponent(dir)}`),
    explorerReadFile: (filePath: string, start = 1, end = 260) =>
      transport.requestControlPlaneJson<{
        filePath: string;
        totalLines: number;
        startLine: number;
        endLine: number;
        content: string;
      }>(`/explorer/file?path=${encodeURIComponent(filePath)}&start=${start}&end=${end}`),
    explorerGrep: (q: string, dir = '.') =>
      transport.requestControlPlaneJson<{
        query: string;
        matches: Array<{ filePath: string; line: number; preview: string }>;
      }>(`/explorer/grep?q=${encodeURIComponent(q)}&dir=${encodeURIComponent(dir)}`),
    listMcpServers: () =>
      transport.requestControlPlaneJson<{ servers: McpServerDto[] }>('/mcp/servers'),
    updateMcpServer: (
      id: string,
      payload: { enabled?: boolean; assignedSubAgents?: string[] }
    ) =>
      transport.requestControlPlaneJson<{ server: McpServerDto }>(
        `/mcp/servers/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(payload) }
      ),
    invokeMcpRpc: (payload: {
      method: 'tools/list' | 'tools/call';
      params?: { name?: string; arguments?: Record<string, unknown> };
    }) =>
      transport.requestControlPlaneJson<{
        jsonrpc: '2.0';
        id: string | number;
        result?: unknown;
        error?: { code: number; message: string };
      }>('/mcp/rpc', {
        method: 'POST',
        body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), ...payload }),
      }),
    listSkills: () => transport.requestControlPlaneJson<{ skills: AgentSkillDto[] }>('/skills'),
    createSkill: (payload: {
      name: string;
      slug?: string;
      category: AgentSkillDto['category'];
      description: string;
      instructionPrompt: string;
      mountedSubAgents: string[];
      safetyTier: AgentSkillDto['safetyTier'];
    }) =>
      transport.requestControlPlaneJson<{ skill: AgentSkillDto }>('/skills', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    updateSkill: (
      id: string,
      payload: Partial<
        Pick<
          AgentSkillDto,
          'name' | 'description' | 'instructionPrompt' | 'enabled' | 'mountedSubAgents'
        >
      >
    ) =>
      transport.requestControlPlaneJson<{ skill: AgentSkillDto }>(
        `/skills/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(payload) }
      ),
    deleteSkill: (id: string) =>
      transport.requestControlPlaneJson<{ deleted: boolean; id: string }>(
        `/skills/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
    listCartridgeCatalog: () =>
      transport.requestControlPlaneJson<{ catalog: StarterCartridgeCatalogItemDto[] }>(
        '/cartridges/catalog'
      ),
    installStarterCartridge: (packId: string) =>
      transport.requestControlPlaneJson<{
        packId: string;
        name: string;
        installedSkills: number;
        updatedMcpBindings: number;
      }>('/cartridges/install', { method: 'POST', body: JSON.stringify({ packId }) }),
    exportCartridgePack: (name?: string) =>
      transport.requestControlPlaneJson<PortableCartridgePackDto>(
        name ? `/cartridges/export?name=${encodeURIComponent(name)}` : '/cartridges/export'
      ),
    importCartridgePack: (pack: PortableCartridgePackDto) =>
      transport.requestControlPlaneJson<{
        packId: string;
        name: string;
        installedSkills: number;
        updatedMcpBindings: number;
      }>('/cartridges/import', { method: 'POST', body: JSON.stringify(pack) }),
    getPolicyGuard: () =>
      transport.requestControlPlaneJson<{ policy: PolicyGuardConfigDto }>('/policy'),
    updatePolicyGuard: (payload: Partial<PolicyGuardConfigDto>) =>
      transport.requestControlPlaneJson<{ policy: PolicyGuardConfigDto }>('/policy', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    evaluatePolicyPath: (payload: {
      filePath: string;
      unifiedDiff?: string;
      actorRole?: string;
    }) =>
      transport.requestControlPlaneJson<{ evaluation: PolicyEvaluationDto }>('/policy/evaluate', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    exportWorkspaceSnapshot: () =>
      transport.requestControlPlaneJson<OfflineWorkspaceSnapshotDto>('/snapshot/export'),
    importWorkspaceSnapshot: (snapshot: OfflineWorkspaceSnapshotDto) =>
      transport.requestControlPlaneJson<{
        verified: boolean;
        restored: {
          policy: boolean;
          mcpServers: number;
          skills: number;
          sessions: number;
          patches: number;
        };
      }>('/snapshot/import', { method: 'POST', body: JSON.stringify(snapshot) }),
    getBrainDag: () => transport.requestControlPlaneJson<BrainDagCompiledDto>('/brain/dag'),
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
      transport.requestControlPlaneJson<{
        task: BrainTaskDto;
        index: BrainDagCompiledDto['index'];
        graph: BrainDagCompiledDto['graph'];
      }>('/brain/tasks', { method: 'POST', body: JSON.stringify(payload) }),
    deleteBrainTask: (taskId: string) =>
      transport.requestControlPlaneJson<{
        deletedId: string;
        index: BrainDagCompiledDto['index'];
        graph: BrainDagCompiledDto['graph'];
      }>(`/brain/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' }),
    getEvals: () => transport.requestControlPlaneJson<EvalArenaStateDto>('/agent/evals'),
    runEval: (payload: {
      mode: 'deterministic' | 'live_hybrid';
      provider?: 'deterministic' | 'gemini' | 'openai-compatible';
      caseIds?: string[];
      label?: string;
    }) =>
      transport.requestControlPlaneJson<{
        run: EvalRunRecordDto;
        scorecard: EvalProviderScorecardDto[];
      }>('/agent/evals/run', { method: 'POST', body: JSON.stringify(payload) }),
    replaySession: (sessionId: string) =>
      transport.requestControlPlaneJson<{ replay: EvalReplayRecordDto }>('/agent/evals/replay', {
        method: 'POST',
        body: JSON.stringify({ sessionId }),
      }),
  };

  const compute = {
    getStatus: (workspaceId: string) =>
      transport.requestJson<ComputeStatusDto>(
        `/api/compute/status?workspaceId=${encodeURIComponent(workspaceId)}`
      ),
    runBenchmark: () =>
      transport.requestJson<ComputeParityBenchmarkDto>('/api/compute/benchmark', {
        method: 'POST',
      }),
    getDesktopHarness: () =>
      transport.requestJson<DesktopHarnessManifestDto>('/api/desktop/harness'),
    listAuditChain: (workspaceId: string) =>
      transport.requestJson<{
        entries: Array<{
          id: string;
          seq: number;
          workspaceId: string;
          actorId: string;
          action: string;
          target: string;
          payload: string;
          entryHash: string;
          prevHash: string;
          createdAt: string;
        }>;
      }>(`/api/audit/chain?workspaceId=${encodeURIComponent(workspaceId)}`),
    evaluateRbac: (payload: { role: string; worldSlug: string; mode: 'read' | 'write' }) =>
      transport.requestJson<RbacEvaluationDto>('/api/compute/rbac/evaluate', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    reconcileLedger: (entries: LedgerEntryInputDto[]) =>
      transport.requestJson<LedgerReconciliationDto>('/api/compute/reconcile', {
        method: 'POST',
        body: JSON.stringify({ entries }),
      }),
    buildWorkflowPlan: (code: string) =>
      transport.requestJson<WorkflowPlanDto>('/api/compute/workflow/plan', {
        method: 'POST',
        body: JSON.stringify({ code }),
      }),
    analyzeGraph: (payload: {
      edges: Array<{ from: string; to: string }>;
      queueDepths?: Record<string, number>;
    }) =>
      transport.requestJson<GraphAnalysisDto>('/api/compute/graph/analyze', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  };

  /** Flat convenience facade preserving 1-to-1 ergonomics for screens migrating from craftApi. */
  const megaWave = createMegaWaveDomains(transport);

  const api = {
    getHealth: system.getHealth,
    getMeta: system.getMeta,
    getAuthStatus: auth.getStatus,
    claimAdmin: auth.claimAdmin,
    listDemoUsers: auth.listDemoUsers,
    demoLogin: auth.demoLogin,
    register: auth.register,
    login: auth.login,
    logout: auth.logout,
    getAuthMe: auth.me,
    updateAuthProfile: auth.updateProfile,
    listAddons: addons.list,
    toggleAddon: addons.toggle,
    getMarketplaceCatalog: marketplace.getCatalog,
    getDataPlaneHealth: system.getDataPlaneHealth,
    getPlanesTopology: system.getPlanesTopology,
    getApiDocs: system.getApiDocs,
    evaluateRbac: compute.evaluateRbac,
    reconcileLedger: compute.reconcileLedger,
    buildWorkflowPlan: compute.buildWorkflowPlan,
    analyzeGraph: compute.analyzeGraph,
    receiveInboundWebhook: controlPlane.receiveInboundWebhook,
    getObservatorySummary: marketplace.getObservatorySummary,
    installMarketplacePlugin: marketplace.install,
    toggleMarketplacePlugin: marketplace.toggle,
    uninstallMarketplacePlugin: marketplace.uninstall,
    getPluginWasmBundle: marketplace.getWasmBundle,
    uploadMarketplaceWasmModule: marketplace.uploadWasmModule,
    invokePluginWasm: marketplace.invokeWasm,
    listOrmModels: orm.listModels,
    ormSearch: orm.search,
    ormCreate: orm.create,
    ormWrite: orm.write,
    ormUnlink: orm.unlink,
    ormAction: orm.action,
    listWorkspaces: workspaces.list,
    getWorkspaceSettings: workspaces.getSettings,
    updateWorkspaceSettings: workspaces.updateSettings,
    getBellumOverview: workspaces.getBellumOverview,
    listNexusEvents: nexus.listEvents,
    recordNexusEvent: nexus.recordEvent,
    listWorkItems: workItems.list,
    createWorkItem: workItems.create,
    updateWorkItem: workItems.update,
    updateWorkItemStatus: workItems.updateStatus,
    deleteWorkItem: workItems.delete,
    handoffWorkItem: workItems.handoff,
    listNotifications: notifications.list,
    markNotificationRead: notifications.markRead,
    markAllNotificationsRead: notifications.markAllRead,
    listWorkflowRuns: workflows.listRuns,
    startWorkflowRun: workflows.startRun,
    stepWorkflowRun: workflows.stepRun,
    resetWorkflowRun: workflows.resetRun,
    getAiStatus: ai.getStatus,
    listAiSessions: ai.listSessions,
    streamSignalTower: ai.streamSignalTower,
    listAgentProposals: ai.listProposals,
    planCrewAgentMission: ai.planMission,
    approveAgentProposal: ai.approveProposal,
    rejectAgentProposal: ai.rejectProposal,
    getOidcDiscovery: controlPlane.getOidcDiscovery,
    getOidcJwks: controlPlane.getOidcJwks,
    oidcAuthorize: controlPlane.oidcAuthorize,
    oidcExchangeToken: controlPlane.oidcExchangeToken,
    oidcUserinfo: controlPlane.oidcUserinfo,
    oidcRevokeToken: controlPlane.oidcRevokeToken,
    oidcIntrospectToken: controlPlane.oidcIntrospectToken,
    listWebhookEndpoints: controlPlane.listWebhookEndpoints,
    registerWebhookEndpoint: controlPlane.registerWebhookEndpoint,
    dispatchWebhookEvent: controlPlane.dispatchWebhookEvent,
    listWebhookDeliveries: controlPlane.listWebhookDeliveries,
    getDxSummary: controlPlane.getDxSummary,
    ingestLogs: controlPlane.ingestLogs,
    listLogs: controlPlane.listLogs,
    getBrainSyncPull: controlPlane.pullBrainTasks,
    getBrainControlPlaneStatus: controlPlane.getBrainStatus,
    syncLocalBrainToControlPlane: controlPlane.syncLocalBrain,
    runMonorepoDoctor: controlPlane.runDoctor,
    getEdgeBridgeStatus: controlPlane.getEdgeBridgeStatus,
    probeEdgeBridge: controlPlane.probeEdgeBridge,
    pushEdgeBridge: controlPlane.pushEdgeBridge,
    pullEdgeBridge: controlPlane.pullEdgeBridge,
    getCodingAgentStatus: forgeLoom.getStatus,
    runCodingAgentVerifier: forgeLoom.runVerifier,
    runCodingAgentSession: forgeLoom.runSession,
    listPipelines: forgeLoom.listPipelines,
    launchPipeline: forgeLoom.launchPipeline,
    resumePipeline: forgeLoom.resumePipeline,
    abortPipeline: forgeLoom.abortPipeline,
    stageCodingAgentPatch: forgeLoom.stagePatch,
    approveCodingAgentPatch: forgeLoom.approvePatch,
    rejectCodingAgentPatch: forgeLoom.rejectPatch,
    rollbackCodingAgentPatch: forgeLoom.rollbackPatch,
    listPatchBatches: forgeLoom.listPatchBatches,
    stagePatchBatch: forgeLoom.stagePatchBatch,
    approvePatchBatch: forgeLoom.approvePatchBatch,
    rejectPatchBatch: forgeLoom.rejectPatchBatch,
    rollbackPatchBatch: forgeLoom.rollbackPatchBatch,
    explorerTree: forgeLoom.explorerTree,
    explorerReadFile: forgeLoom.explorerReadFile,
    explorerGrep: forgeLoom.explorerGrep,
    listMcpServers: forgeLoom.listMcpServers,
    updateMcpServer: forgeLoom.updateMcpServer,
    invokeMcpRpc: forgeLoom.invokeMcpRpc,
    listSkills: forgeLoom.listSkills,
    createSkill: forgeLoom.createSkill,
    updateSkill: forgeLoom.updateSkill,
    deleteSkill: forgeLoom.deleteSkill,
    listCartridgeCatalog: forgeLoom.listCartridgeCatalog,
    installStarterCartridge: forgeLoom.installStarterCartridge,
    exportCartridgePack: forgeLoom.exportCartridgePack,
    importCartridgePack: forgeLoom.importCartridgePack,
    getPolicyGuard: forgeLoom.getPolicyGuard,
    updatePolicyGuard: forgeLoom.updatePolicyGuard,
    evaluatePolicyPath: forgeLoom.evaluatePolicyPath,
    exportWorkspaceSnapshot: forgeLoom.exportWorkspaceSnapshot,
    importWorkspaceSnapshot: forgeLoom.importWorkspaceSnapshot,
    getBrainDag: forgeLoom.getBrainDag,
    upsertBrainTask: forgeLoom.upsertBrainTask,
    deleteBrainTask: forgeLoom.deleteBrainTask,
    getAgentEvals: forgeLoom.getEvals,
    runAgentEval: forgeLoom.runEval,
    replayAgentSession: forgeLoom.replaySession,
    getComputeStatus: compute.getStatus,
    runComputeBenchmark: compute.runBenchmark,
    getDesktopHarness: compute.getDesktopHarness,
    listAuditChain: compute.listAuditChain,
    getBootstrap: megaWave.bootstrap.get,
    getOpenApiSpec: megaWave.bootstrap.getOpenApiSpec,
    syncPush: megaWave.sync.push,
    syncPull: megaWave.sync.pull,
    listSwarmRuns: megaWave.swarm.list,
    runSwarmDag: megaWave.swarm.run,
    getSwarmRun: megaWave.swarm.get,
    getObservabilityTraces: observability.getTraces,
    ingestObservabilitySpans: observability.ingestSpans,
    getInventoryGraph: observability.getInventoryGraph,
    getMetrics: observability.getMetrics,
  };

  return {
    transport,
    system,
    auth,
    addons,
    marketplace,
    observability,
    orm,
    workspaces,
    nexus,
    workItems,
    notifications,
    workflows,
    ai,
    controlPlane,
    forgeLoom,
    compute,
    streams,
    bootstrap: megaWave.bootstrap,
    sync: megaWave.sync,
    swarm: megaWave.swarm,
    realtime: megaWave.realtime,
    api,
  };
}

export type CraftSdkClient = ReturnType<typeof createCraftSdk>;

/** Default browser singleton communicating with same-origin Fastify 5 Data Plane. */
export const craftSdk: CraftSdkClient = createCraftSdk();

/** Flat browser singleton facade for ergonomic calls. */
export const craftApi = craftSdk.api;

export function setAuthToken(token: string | null): void {
  craftSdk.auth.setToken(token);
}

export function getAuthToken(): string | null {
  return craftSdk.auth.getToken();
}
