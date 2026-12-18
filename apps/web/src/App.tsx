import { useCallback, useEffect, useState, Suspense, lazy } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Outlet,
  RouterProvider,
  createRootRoute,
  createRoute,
  createRouter,
  useNavigate,
  useParams,
  useRouterState,
} from '@tanstack/react-router';
import { ThemeProvider } from '@craft/theme';
import { SfxProvider, useSfx } from '@craft/sfx';
import {
  getContinentById,
  getIndustryPackBySlug,
  getWorldBySlug,
  type AuthSessionSummary,
  type AuthUserRecord,
  type ContinentId,
  type InstalledPluginRecord,
  type WorldSlug,
} from '@craft/kernel';
import {
  getAnyBellumWorldBySlug,
  getExpansionWorldBySlug,
  getParentPrimaryWorld,
} from '@craft/kernel';
import { craftQueryKeys, CraftSdkProvider,
  craftApi,
  getAuthToken,
  setAuthToken,
  type IdentityStatusDto, } from '@craft/sdk';
import { ShellContext, useShell } from './app/shell/ShellContext';
import { useShellShortcuts } from './app/shell/useShellShortcuts';
import { UniverseScene } from './app/world/scenes/UniverseScene';
import { FloatingWorldControls } from './app/world/navigation/FloatingWorldControls';
import { CraftButton, CraftErrorBoundary, CraftToastProvider, useCraftToast } from '@craft/ui';
import { I18nProvider } from '@craft/ts-addon-i18n';
import type { CraftLocale } from '@craft/ts-types';
import { craftKernel, STARTER_WORLD_SLUGS } from '@craft/addons';
import { useCraftRealtime } from './app/hooks/useCraftRealtime';
import { useOfflineOutbox } from './app/hooks/useOfflineOutbox';

/* Route & Overlay Code Splitting for Fast First Paint */
const ContinentScene = lazy(() =>
  import('./app/world/scenes/ContinentScene').then((m) => ({ default: m.ContinentScene }))
);
const EcosystemGraphScene = lazy(() =>
  import('./app/world/scenes/EcosystemGraphScene').then((m) => ({ default: m.EcosystemGraphScene }))
);
const DestinationFrame = lazy(() =>
  import('./features/shared/DestinationFrame').then((m) => ({ default: m.DestinationFrame }))
);
const WorldAddonRenderer = lazy(() =>
  import('./features/addons/WorldAddonRenderer').then((m) => ({ default: m.WorldAddonRenderer }))
);
const ExpansionWorldWorkspace = lazy(() =>
  import('./features/bellum/ExpansionWorldWorkspace').then((m) => ({
    default: m.ExpansionWorldWorkspace,
  }))
);
const CommandPalette = lazy(() =>
  import('./app/world/overlays/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const WorldAtlasOverlay = lazy(() =>
  import('./app/world/overlays/WorldAtlasOverlay').then((m) => ({ default: m.WorldAtlasOverlay }))
);
const NexusInspectorDrawer = lazy(() =>
  import('./app/world/overlays/NexusInspectorDrawer').then((m) => ({
    default: m.NexusInspectorDrawer,
  }))
);
const InboxDrawer = lazy(() =>
  import('./app/world/overlays/UtilityOverlays').then((m) => ({ default: m.InboxDrawer }))
);
const QuickCreateDialog = lazy(() =>
  import('./app/world/overlays/UtilityOverlays').then((m) => ({ default: m.QuickCreateDialog }))
);
const SystemProfileDrawer = lazy(() =>
  import('./app/world/overlays/UtilityOverlays').then((m) => ({ default: m.SystemProfileDrawer }))
);
const SyncConflictDrawer = lazy(() =>
  import('./app/world/overlays/SyncConflictDrawer').then((m) => ({ default: m.SyncConflictDrawer }))
);
const OverviewDashboardBlock = lazy(() =>
  import('@craft/blocks').then((m) => ({ default: m.OverviewDashboardBlock }))
);
const AuthPluginPanel = lazy(() =>
  import('./features/marketplace/AuthPluginPanel').then((m) => ({ default: m.AuthPluginPanel }))
);
const UserProfileBlock = lazy(() =>
  import('@craft/blocks').then((m) => ({ default: m.UserProfileBlock }))
);
const EnterpriseSettingsBlock = lazy(() =>
  import('@craft/blocks').then((m) => ({ default: m.EnterpriseSettingsBlock }))
);

function RouteLoadingFallback({ label = 'Loading CRAFT World…' }: { label?: string }) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-[var(--craft-canvas)] text-[var(--craft-text)] font-mono text-xs uppercase tracking-widest">
      {label}
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: 1 },
  },
});

const DEFAULT_ENABLED_WORLDS = [...STARTER_WORLD_SLUGS];
const DEFAULT_IDENTITY_STATUS: IdentityStatusDto = {
  mode: 'solo-local',
  authPluginInstalled: false,
  activeAuthPluginId: null,
  claimed: false,
  providerLabel: 'Solo Local Mode',
};

function CraftShellLayout() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const sfx = useSfx();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const worldMatch = pathname.match(/^\/world\/([^/]+)/);
  const continentMatch = pathname.match(/^\/universe\/([^/]+)/);

  const currentBellumWorld = worldMatch ? (getAnyBellumWorldBySlug(worldMatch[1]) ?? null) : null;
  const currentWorld = worldMatch
    ? (getWorldBySlug(worldMatch[1]) ?? getParentPrimaryWorld(worldMatch[1]) ?? null)
    : null;
  const currentContinentId: ContinentId | null = continentMatch
    ? (getContinentById(continentMatch[1])?.id ?? null)
    : null;

  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('ws-studio-zero');
  const [commandOpen, setCommandOpen] = useState(false);
  const [nexusOpen, setNexusOpen] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [atlasWorkflowCode, setAtlasWorkflowCode] = useState<string | null>(null);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickCreateDest, setQuickCreateDest] = useState<string>('mission-yard');
  const [graphFocusSlug, setGraphFocusSlug] = useState<string | undefined>(undefined);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);
  const [syncDrawerOpen, setSyncDrawerOpen] = useState(false);

  // In-memory operator state (Solo Local boots without auto-login; Bearer token stays in memory)
  const [currentUser, setCurrentUser] = useState<AuthUserRecord | null>(null);
  const [authBootstrapping, setAuthBootstrapping] = useState<boolean>(false);
  const [authSessions, setAuthSessions] = useState<AuthSessionSummary[]>([]);

  // The toast of the workspace is the one the shared package keeps, so there
  // is one mechanism rather than two that could disagree about what the
  // operator was last told.
  const { showToast } = useCraftToast();

  // Unified single-roundtrip bootstrap payload (replaces 8 initial waterfall queries)
  const bootstrapQuery = useQuery({
    queryKey: craftQueryKeys.bootstrap(activeWorkspaceId),
    queryFn: () => craftApi.getBootstrap(activeWorkspaceId),
    staleTime: 15_000,
  });

  // The state of the identity of the workspace — and it is asked of the
  // route that answers it to everybody.
  //
  // It used to be read out of the bootstrap — and the bootstrap is
  // behind the gate of the sign-in. So a person who had not signed in
  // was told the workspace was in solo-local mode, and the page of the
  // sign-in showed "Solo Local Mode Active" with a button to install
  // the plugin of the sign-in — on a workspace where the plugin was
  // already installed and the operator was already there.
  //
  // So the form of the sign-in was never shown, and the operator could
  // not sign in from the browser at all.
  //
  // The route of the state of the identity is open — it says what the
  // workspace is, and not what the caller may see.
  const authStatusQuery = useQuery({
    queryKey: craftQueryKeys.auth.status(),
    queryFn: () => craftApi.getAuthStatus(),
    staleTime: 30_000,
    retry: 1,
  });

  // How many work items the workspace really holds.
  //
  // The list of the work items of the bootstrap is bounded — so it holds a
  // page of them and not the whole. The ORM counts them, and the panel
  // shows that count and says how many of them it holds — so the panel
  // never calls a page the whole.
  const workItemsTotalQuery = useQuery({
    queryKey: craftQueryKeys.orm.search('craft.work_item', activeWorkspaceId),
    queryFn: () => craftApi.ormSearch('craft.work_item', { workspaceId: activeWorkspaceId }),
    staleTime: 15_000,
  });

  // Live SSE EventBus subscription + IndexedDB local-first offline outbox
  const realtime = useCraftRealtime(activeWorkspaceId);
  const offlineOutbox = useOfflineOutbox(activeWorkspaceId);

  const refreshBootstrap = useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) }),
      qc.invalidateQueries({ queryKey: craftQueryKeys.marketplace.catalog() }),
      qc.invalidateQueries({ queryKey: craftQueryKeys.addons.list(activeWorkspaceId) }),
      qc.invalidateQueries({ queryKey: craftQueryKeys.orm.models() }),
      qc.invalidateQueries({ queryKey: craftQueryKeys.orm.all }),
    ]);
  }, [activeWorkspaceId, qc]);

  const refreshAuthMe = useCallback(async () => {
    if (!getAuthToken()) {
      setCurrentUser(null);
      setAuthSessions([]);
      setAuthBootstrapping(false);
      return;
    }
    // The identity of the operator is being looked for, so the interface
    // says so while it waits. It used to say it was ready before it had
    // even asked, and never said it was looking.
    setAuthBootstrapping(true);
    try {
      const me = await craftApi.getAuthMe();
      setCurrentUser(me.user);
      setAuthSessions(me.sessions);
    } catch {
      setAuthToken(null);
      setCurrentUser(null);
      setAuthSessions([]);
    } finally {
      setAuthBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    const idMode = bootstrapQuery.data?.identity?.mode;
    if (idMode === 'solo-local') {
      if (getAuthToken()) {
        setAuthToken(null);
      }
      setCurrentUser(null);
      setAuthSessions([]);
      setAuthBootstrapping(false);
    }
  }, [bootstrapQuery.data?.identity?.mode]);

  const updateSettingsMutation = useMutation({
    mutationFn: (payload: {
      industryPackSlug?: string;
      enabledWorlds?: string[];
      enabledSubWorlds?: string[];
      focusMode?: boolean;
      progressiveMode?: 'focused' | 'full-99';
      locale?: CraftLocale;
    }) => craftApi.updateWorkspaceSettings(activeWorkspaceId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
      qc.invalidateQueries({ queryKey: craftQueryKeys.addons.list(activeWorkspaceId) });
    },
    onError: (err) => {
      // The setting was not saved, so the interface says so and goes back
      // to what the server really holds.
      showToast(
        err instanceof Error ? err.message : 'The setting could not be saved.'
      );
      void qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
    },
  });

  const toggleAddonMutation = useMutation({
    mutationFn: (slug: WorldSlug) => craftApi.toggleAddon(slug, activeWorkspaceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
      qc.invalidateQueries({ queryKey: craftQueryKeys.addons.list(activeWorkspaceId) });
    },
    onError: (err) => {
      // The world was not switched, so the interface says so.
      showToast(
        err instanceof Error ? err.message : 'The World could not be switched.'
      );
      void qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
    },
  });

  const recordNexusMutation = useMutation({
    mutationFn: craftApi.recordNexusEvent,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
      sfx.play('pulse');
      showToast(`Nexus pulse emitted: ${res.event.summary}`);
    },
    // The pulse was not recorded, so the interface says so.
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'The pulse could not be emitted.');
    },
  });

  const createWorkItemMutation = useMutation({
    mutationFn: async (payload: Parameters<typeof craftApi.createWorkItem>[0]) => {
      if (!offlineOutbox.online) {
        await offlineOutbox.enqueueOfflineMutation({
          model: 'craft.work_item',
          recordId: `wi_offline_${Date.now().toString(36)}`,
          op: 'upsert',
          values: payload as unknown as Record<string, unknown>,
        });
        return {
          item: {
            id: `wi_offline_${Date.now().toString(36)}`,
            workspaceId: activeWorkspaceId,
            destinationSlug: payload.destinationSlug,
            title: payload.title,
          },
          queuedOffline: true,
        };
      }
      const res = await craftApi.createWorkItem(payload);
      return { ...res, queuedOffline: false };
    },
    onError: (err) => {
      // The item was not created, so the interface says so.
      showToast(err instanceof Error ? err.message : 'The work item could not be created.');
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
      qc.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
      qc.invalidateQueries({ queryKey: craftQueryKeys.orm.model('craft.work_item') });
      sfx.play('confirm');
      showToast(
        res.queuedOffline
          ? `Offline: queued "${res.item.title}" in IndexedDB HLC Outbox.`
          : `Saved "${res.item.title}" to SQLite.`
      );
    },
  });

  const markReadMutation = useMutation({
    // The notification belongs to a workspace, so the request names it.
    mutationFn: (id: string) => craftApi.markNotificationRead(id, activeWorkspaceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
    },
    onError: (err) => {
      // The notification was not marked, so the person is told.
      showToast(err instanceof Error ? err.message : 'The notification could not be marked read.');
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => craftApi.markAllNotificationsRead(activeWorkspaceId),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
      // The count is the one the server reported.
      showToast(`${res.updated} workspace notification(s) marked read.`);
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : 'The notifications could not be marked read.'
      );
    },
  });

  const navigateOverview = useCallback(() => navigate({ to: '/dashboard' }), [navigate]);
  const navigateUniverse = useCallback(() => navigate({ to: '/' }), [navigate]);
  const navigateGraph = useCallback(
    (focusSlug?: string) => {
      setGraphFocusSlug(focusSlug);
      navigate({ to: '/graph' });
    },
    [navigate]
  );
  const navigateContinent = useCallback(
    (continentId: ContinentId) =>
      navigate({ to: '/universe/$continentId', params: { continentId } }),
    [navigate]
  );
  const navigateWorld = useCallback(
    (slug: string) => navigate({ to: '/world/$slug', params: { slug } }),
    [navigate]
  );
  const navigateProfile = useCallback(() => navigate({ to: '/profile' }), [navigate]);
  const navigateSettings = useCallback(() => navigate({ to: '/settings' }), [navigate]);
  const navigateAuth = useCallback(() => navigate({ to: '/auth' }), [navigate]);

  const claimAdmin = useCallback(
    async (payload: {
      email: string;
      name: string;
      password: string;
      title?: string;
      homeWorldSlug?: WorldSlug;
    }) => {
      const res = await craftApi.claimAdmin(payload);
      setAuthToken(res.token);
      setCurrentUser(res.user);
      await Promise.all([refreshAuthMe(), refreshBootstrap()]);
      showToast(`Admin claimed by ${res.user.name}. Fail-closed RBAC is now active.`);
      navigate({ to: '/' });
    },
    [navigate, refreshAuthMe, refreshBootstrap, showToast]
  );

  const signInDemo = useCallback(
    async (userId: string) => {
      const res = await craftApi.demoLogin(userId);
      setAuthToken(res.token);
      setCurrentUser(res.user);
      await refreshAuthMe();
      showToast(`Signed in as ${res.user.name} (${res.user.role}).`);
      navigate({ to: '/' });
    },
    [navigate, refreshAuthMe, showToast]
  );

  const signInPassword = useCallback(
    async (email: string, password: string) => {
      const res = await craftApi.login({ email, password });
      setAuthToken(res.token);
      setCurrentUser(res.user);
      await refreshAuthMe();
      // The state of the workspace is asked again — because the payload
      // of the start was refused before the sign-in, and it holds the
      // list of the workspaces.
      //
      // It was not asked again — so the picker of the workspace kept
      // the one workspace of the fallback, and the other workspace of
      // the deployment could not be reached from the browser at all.
      await qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
      showToast(`Welcome back, ${res.user.name}.`);
      navigate({ to: '/' });
    },
    [activeWorkspaceId, navigate, qc, refreshAuthMe, showToast]
  );

  const registerAccount = useCallback(
    async (payload: {
      email: string;
      name: string;
      password: string;
      title?: string;
      department?: string;
      homeWorldSlug?: WorldSlug;
    }) => {
      const res = await craftApi.register(payload);
      setAuthToken(res.token);
      setCurrentUser(res.user);
      await refreshAuthMe();
      // And the state of the workspace is asked again — the payload of
      // the start was refused before the sign-in, and it holds the list
      // of the workspaces.
      await qc.invalidateQueries({ queryKey: craftQueryKeys.bootstrap(activeWorkspaceId) });
      showToast(`Account created for ${res.user.name}.`);
      navigate({ to: '/' });
    },
    [activeWorkspaceId, navigate, qc, refreshAuthMe, showToast]
  );

  const updateProfile = useCallback(
    async (patch: {
      name?: string;
      title?: string;
      department?: string;
      homeWorldSlug?: WorldSlug;
      bio?: string;
      avatarUrl?: string;
    }) => {
      const res = await craftApi.updateAuthProfile(patch);
      setCurrentUser(res.user);
      qc.invalidateQueries({ queryKey: craftQueryKeys.auth.demoUsers() });
      showToast('Operator profile saved to SQLite.');
    },
    [qc, showToast]
  );

  const signOut = useCallback(async () => {
    try {
      if (getAuthToken()) {
        await craftApi.logout();
      }
    } catch {
      // The session is ended on the server first. If that fails, the
      // session is still good there, so the interface has to say so
      // rather than claim the person is signed out.
      setAuthToken(null);
      setCurrentUser(null);
      setAuthSessions([]);
      showToast(
        'The session could not be ended on the server. Sign out again once it answers.'
      );
      navigate({ to: '/auth' });
      return;
    }
    setAuthToken(null);
    setCurrentUser(null);
    setAuthSessions([]);
    showToast('Signed out of CRAFT operator session.');
    navigate({ to: '/auth' });
  }, [navigate, showToast]);

  const openAtlas = useCallback((workflowCode?: string) => {
    setAtlasWorkflowCode(workflowCode ?? null);
    setAtlasOpen(true);
  }, []);

  const openQuickCreate = useCallback(
    (dest?: string) => {
      setQuickCreateDest(dest ?? currentBellumWorld?.slug ?? currentWorld?.slug ?? 'mission-yard');
      setQuickCreateOpen(true);
    },
    [currentBellumWorld, currentWorld]
  );

  const settings = bootstrapQuery.data?.settings;
  const enabledWorlds = settings?.enabledWorlds ?? [...DEFAULT_ENABLED_WORLDS];
  const industryPackSlug = settings?.industryPackSlug ?? 'minimal-starter';
  const focusMode = settings?.focusMode ?? false;
  const progressiveMode: 'focused' | 'full-99' = settings?.progressiveMode ?? 'focused';
  // The state of the identity of the workspace.
  //
  // The bootstrap is behind the gate of the sign-in — so it says the
  // state of the identity only to a caller that has signed in. And the
  // state of the identity is what the page of the sign-in needs to know
  // BEFORE anyone has signed in.
  //
  // So the route that answers it to everybody is asked too — and the
  // answer of the bootstrap is used only when there is one, because it
  // is the fresher of the two.
  const identityStatus: IdentityStatusDto =
    bootstrapQuery.data?.identity ??
    authStatusQuery.data ??
    DEFAULT_IDENTITY_STATUS;
  const installedPlugins: InstalledPluginRecord[] =
    bootstrapQuery.data?.installedPlugins ?? [];

  const installPlugin = useCallback(
    async (pluginId: string) => {
      const res = await craftApi.installMarketplacePlugin(pluginId, activeWorkspaceId);
      await refreshBootstrap();
      showToast(`Installed & verified WASM plugin: ${res.installed?.name ?? pluginId}.`);
    },
    [activeWorkspaceId, refreshBootstrap, showToast]
  );

  const selectIndustryPack = useCallback(
    (packSlug: string) => {
      const pack = getIndustryPackBySlug(packSlug);
      if (!pack) return;
      // The toast is in the answer of the change, not before it. It used to
      // be shown the moment the change was asked for, so the interface
      // announced the new pack and its worlds even when the server refused
      // the change — and then said the very opposite.
      updateSettingsMutation.mutate(
        {
          industryPackSlug: pack.slug,
          enabledWorlds: [...pack.requiredWorlds],
        },
        {
          onSuccess: () =>
            showToast(
              `Industry Pack → ${pack.name} (${pack.requiredWorlds.length} active Worlds).`
            ),
        }
      );
    },
    [showToast, updateSettingsMutation]
  );

  const toggleWorldActive = useCallback(
    (slug: WorldSlug) => {
      const world = getWorldBySlug(slug);
      const addon = craftKernel.getAddonByWorldSlug(slug);
      const isInstalledPlugin = addon
        ? installedPlugins.some((p) => p.id === addon.id && p.enabled)
        : false;
      const isEnabled = enabledWorlds.includes(slug);
      if (addon && !isInstalledPlugin) {
        void installPlugin(addon.id).catch((err) => {
          showToast(err instanceof Error ? err.message : 'Unable to install World plugin');
        });
        return;
      }
      // The message about the world is shown when the change really
      // happened, so it is never said about a change that failed.
      toggleAddonMutation.mutate(slug, {
        onSuccess: () => {
          if (world) {
            showToast(
              isEnabled
                ? `${world.name} switched to blueprint mode.`
                : `${world.name} Add-On activated in workspace.`
            );
          }
        },
      });
    },
    [enabledWorlds, installPlugin, installedPlugins, showToast, toggleAddonMutation]
  );

  const toggleFocusMode = useCallback(() => {
    const next = !focusMode;
    // The message is shown when the setting really changed, so it is never
    // said about a change that failed.
    updateSettingsMutation.mutate(
      { focusMode: next },
      {
        onSuccess: () => {
          showToast(
            next ? 'Focus & Stillness mode enabled.' : 'Ambient world motion resumed.'
          );
        },
      }
    );
  }, [focusMode, showToast, updateSettingsMutation]);

  const setProgressiveMode = useCallback(
    (mode: 'focused' | 'full-99') => {
      // The message is shown when the setting really changed.
      updateSettingsMutation.mutate(
        { progressiveMode: mode },
        {
          onSuccess: () => {
            showToast(
              mode === 'full-99'
                ? 'Full 99-Bellum Ecosystem unlocked across maps and graph.'
                : 'Focused Industry Pack mode enabled for streamlined navigation.'
            );
          },
        }
      );
    },
    [showToast, updateSettingsMutation]
  );

  const emitNexusEvent = useCallback(
    async (payload: {
      fromWorldSlug: WorldSlug;
      toWorldSlug: WorldSlug;
      workflowCode?: string;
      eventType: string;
      summary: string;
    }) => {
      await recordNexusMutation.mutateAsync({ workspaceId: activeWorkspaceId, ...payload });
    },
    [activeWorkspaceId, recordNexusMutation]
  );

  const anyOverlayOpen =
    commandOpen || nexusOpen || atlasOpen || quickCreateOpen || inboxOpen || systemOpen || syncDrawerOpen;

  useShellShortcuts({
    anyOverlayOpen,
    currentWorld,
    currentContinentId,
    onToggleCommand: () => setCommandOpen((v) => !v),
    onCloseAllOverlays: () => {
      setCommandOpen(false);
      setNexusOpen(false);
      setAtlasOpen(false);
      setQuickCreateOpen(false);
      setInboxOpen(false);
      setSystemOpen(false);
      setSyncDrawerOpen(false);
    },
    onOpenAtlas: () => openAtlas(),
    onOpenNexus: () => setNexusOpen(true),
    onNavigateUniverse: navigateUniverse,
    onNavigateContinent: navigateContinent,
    onNavigateWorld: navigateWorld,
  });

  const workspaces = bootstrapQuery.data?.workspaces ?? [
    {
      id: 'ws-studio-zero',
      slug: 'studio-zero',
      name: 'Studio Zero',
      motto: 'Riot in the visuals. Order in the system.',
      createdAt: '',
    },
  ];
  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const notifications = bootstrapQuery.data?.notifications ?? [];
  const allWorkItems = bootstrapQuery.data?.workItems ?? [];
  // The count of the work items is the count of the server — and not the
  // length of the bounded page the bootstrap holds.
  const workItemsTotal = workItemsTotalQuery.data?.total;
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const demoUsers = bootstrapQuery.data?.demoUsers ?? [];
  const nexusEvents = bootstrapQuery.data?.nexusEvents ?? [];

  return (
    <I18nProvider
      initialLocale={settings?.locale}
      onLocaleChange={(nextLocale) => {
        // The toast is in the answer of the change, not before it, so the
        // interface does not announce a language the server refused.
        updateSettingsMutation.mutate(
          { locale: nextLocale },
          {
            onSuccess: () =>
              showToast(
                `Language → ${nextLocale === 'id' ? 'Bahasa Indonesia' : 'English'}`
              ),
          }
        );
      }}
    >
      <ShellContext.Provider
      value={{
        activeWorkspaceId: activeWorkspace.id,
        activeWorkspaceName: activeWorkspace.name,
        enabledWorlds,
        industryPackSlug,
        focusMode,
        progressiveMode,
        graphFocusSlug,
        nexusEvents,
        allWorkItems,
        workItemsTotal,
        currentUser,
        demoUsers,
        authSessions,
        identityStatus,
        installedPlugins,
        showToast,
        openCommand: () => setCommandOpen(true),
        openNexus: () => setNexusOpen(true),
        openAtlas,
        openQuickCreate,
        navigateOverview,
        navigateUniverse,
        navigateGraph,
        navigateContinent,
        navigateWorld,
        navigateProfile,
        navigateSettings,
        navigateAuth,
        selectIndustryPack,
        toggleWorldActive,
        installPlugin,
        refreshBootstrap,
        toggleFocusMode,
        setProgressiveMode,
        claimAdmin,
        signInDemo,
        signInPassword,
        registerAccount,
        updateProfile,
        signOut,
        emitNexusEvent,
      }}
    >
      <FloatingWorldControls
        pathname={pathname}
        currentWorld={currentBellumWorld ?? currentWorld}
        workspaceName={activeWorkspace.name}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspace.id}
        currentUser={currentUser}
        identityStatus={identityStatus}
        authBootstrapping={authBootstrapping}
        unreadCount={unreadCount}
        focusMode={focusMode}
        onToggleFocusMode={toggleFocusMode}
        onSelectWorkspace={(id) => {
          setActiveWorkspaceId(id);
          const next = workspaces.find((w) => w.id === id);
          if (next) showToast(`Switched workspace to ${next.name}.`);
        }}
        onNavigateOverview={navigateOverview}
        onNavigateUniverse={navigateUniverse}
        onNavigateGraph={() => navigateGraph(currentBellumWorld?.slug ?? currentWorld?.slug)}
        onNavigateProfile={navigateProfile}
        onNavigateSettings={navigateSettings}
        onNavigateAuth={navigateAuth}
        onSignOut={() => void signOut()}
        onOpenCommand={() => setCommandOpen(true)}
        onOpenQuickCreate={() => openQuickCreate()}
        onOpenInbox={() => setInboxOpen(true)}
        onOpenAtlas={() => openAtlas()}
      />

      {/* The state of the connection to the data plane is SAID.
          It was only shown inside the drawer of the system — and that
          drawer has to be opened on purpose. So a data plane that was
          down left the interface looking whole and empty, and the
          person was told nothing. */}
      {bootstrapQuery.isError ? (
        <div
          role="status"
          className="fixed left-1/2 top-16 z-50 -translate-x-1/2 bg-signal text-ink border-2 border-ink px-4 py-2 font-mono text-xs font-bold shadow-[4px_4px_0_var(--craft-ink)]"
        >
          The data plane could not be reached — so the workspace shown is not the workspace that is there.
        </div>
      ) : null}

      {/* Unobstructed 100vw Spatial Viewport on Desktop + Mobile Bottom Dock spacing */}
      <div className="pb-14 md:pb-0 min-h-[100dvh]">
        <Suspense fallback={<RouteLoadingFallback />}>
          <Outlet />
        </Suspense>
      </div>

      <Suspense fallback={null}>
        {commandOpen && (
          <CommandPalette
            open={commandOpen}
            workItems={allWorkItems}
            onClose={() => setCommandOpen(false)}
            onNavigateUniverse={navigateUniverse}
            onNavigateContinent={navigateContinent}
            onNavigateWorld={navigateWorld}
            onTraceWorkflow={(code) => openAtlas(code)}
            onOpenNexus={() => setNexusOpen(true)}
            onOpenAtlas={() => openAtlas()}
            onOpenQuickCreate={() => openQuickCreate()}
            onOpenInbox={() => setInboxOpen(true)}
            onOpenSystem={() => setSystemOpen(true)}
            onToggleFocus={toggleFocusMode}
          />
        )}

        {nexusOpen && (
          <NexusInspectorDrawer
            open={nexusOpen}
            nexusEvents={nexusEvents}
            onClose={() => setNexusOpen(false)}
            onNavigateWorld={navigateWorld}
            onTraceWorkflow={(code) => openAtlas(code)}
          />
        )}

        {atlasOpen && (
          <WorldAtlasOverlay
            open={atlasOpen}
            currentSlug={currentWorld?.slug ?? null}
            activeContinentId={currentWorld?.continent ?? currentContinentId}
            enabledWorlds={enabledWorlds}
            industryPackSlug={industryPackSlug}
            initialWorkflowCode={atlasWorkflowCode}
            onClose={() => setAtlasOpen(false)}
            onSelectDestination={navigateWorld}
            onSelectContinent={navigateContinent}
            onSelectIndustryPack={selectIndustryPack}
            onReturnToUniverse={navigateUniverse}
          />
        )}

        {quickCreateOpen && (
          <QuickCreateDialog
            key={`${quickCreateDest}-${quickCreateOpen ? 'open' : 'closed'}`}
            open={quickCreateOpen}
            workspaceId={activeWorkspace.id}
            defaultDestination={quickCreateDest}
            onClose={() => setQuickCreateOpen(false)}
            onCreate={async (payload) => {
              await createWorkItemMutation.mutateAsync(payload);
            }}
          />
        )}

        {inboxOpen && (
          <InboxDrawer
            open={inboxOpen}
            notifications={notifications}
            onClose={() => setInboxOpen(false)}
            onMarkRead={(id) => markReadMutation.mutate(id)}
            onMarkAllRead={() => markAllReadMutation.mutate()}
            onJumpToDestination={navigateWorld}
          />
        )}

        {systemOpen && (
          <SystemProfileDrawer
            open={systemOpen}
            health={bootstrapQuery.data?.health}
            meta={bootstrapQuery.data?.meta}
            workItemsTotal={workItemsTotal}
            workItemsShown={allWorkItems.length}
            isError={bootstrapQuery.isError}
            isFetching={bootstrapQuery.isFetching}
            onRefresh={() => {
              void bootstrapQuery.refetch();
            }}
            onClose={() => setSystemOpen(false)}
            onOpenPortalGate={() => navigateWorld('portal-gate')}
          />
        )}

        {syncDrawerOpen && (
          <SyncConflictDrawer
            open={syncDrawerOpen}
            online={offlineOutbox.online}
            realtimeConnected={realtime.connected}
            pending={offlineOutbox.pending}
            conflicts={offlineOutbox.conflicts}
            flushing={offlineOutbox.flushing}
            lastFlushSummary={offlineOutbox.lastFlushSummary}
            onClose={() => setSyncDrawerOpen(false)}
            onFlushNow={() => void offlineOutbox.flushNow()}
            onDismissConflict={(id) => void offlineOutbox.dismissConflict(id)}
          />
        )}
      </Suspense>

      {(offlineOutbox.pending.length > 0 || offlineOutbox.conflicts.length > 0 || !offlineOutbox.online) && (
        <button
          type="button"
          onClick={() => setSyncDrawerOpen(true)}
          className="fixed bottom-4 right-4 z-40 px-3 py-2 text-xs font-mono font-semibold bg-ink text-acid border border-ink hover:bg-signal hover:text-warm cursor-pointer"
        >
          {!offlineOutbox.online ? 'Offline' : 'Sync'} · {offlineOutbox.pending.length} queued
          {offlineOutbox.conflicts.length > 0 ? ` · ${offlineOutbox.conflicts.length} conflict` : ''}
        </button>
      )}

    </ShellContext.Provider>
    </I18nProvider>
  );
}

function OverviewPage() {
  const {
    currentUser,
    activeWorkspaceName,
    enabledWorlds,
    allWorkItems,
    workItemsTotal,
    nexusEvents,
    navigateUniverse,
    navigateContinent,
    navigateWorld,
    navigateSettings,
    openQuickCreate,
  } = useShell();

  return (
    <OverviewDashboardBlock
      user={currentUser}
      workspaceName={activeWorkspaceName}
      enabledWorlds={enabledWorlds}
      workItems={allWorkItems}
      workItemsTotal={workItemsTotal}
      nexusEvents={nexusEvents}
      onNavigateUniverse={navigateUniverse}
      onNavigateContinent={navigateContinent}
      onNavigateWorld={navigateWorld}
      onOpenSettings={navigateSettings}
      onOpenQuickCreate={() => openQuickCreate()}
    />
  );
}

function AuthPage() {
  const { showToast, navigateUniverse, navigateWorld } = useShell();
  return (
    <main className="min-h-[calc(100dvh-50px)] bg-[var(--craft-canvas)] text-[var(--craft-text)] p-6 flex items-center justify-center">
      <div className="w-full max-w-xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-2xl font-extrabold">Identity &amp; Auth Plugin</h1>
          <div className="flex items-center gap-2">
            <CraftButton variant="paper" size="sm" onClick={() => navigateWorld('bazaar')}>
              Bazaar Store
            </CraftButton>
            <CraftButton variant="ghost" size="sm" onClick={navigateUniverse}>
              Universe
            </CraftButton>
          </div>
        </div>
        <AuthPluginPanel onNotify={showToast} />
      </div>
    </main>
  );
}

function ProfilePage() {
  const {
    currentUser,
    authSessions,
    demoUsers,
    allWorkItems,
    nexusEvents,
    showToast,
    updateProfile,
    signInDemo,
    signOut,
    navigateWorld,
    navigateUniverse,
  } = useShell();

  if (!currentUser) {
    return (
      <main className="min-h-[calc(100dvh-50px)] bg-[var(--craft-canvas)] text-[var(--craft-text)] p-6 flex items-center justify-center">
        <div className="w-full max-w-xl space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-2xl font-extrabold">Operator Profile</h1>
            <CraftButton variant="ghost" size="sm" onClick={navigateUniverse}>
              Universe
            </CraftButton>
          </div>
          <AuthPluginPanel onNotify={showToast} />
        </div>
      </main>
    );
  }

  return (
    <UserProfileBlock
      user={currentUser}
      sessions={authSessions}
      demoUsers={demoUsers}
      workItems={allWorkItems}
      nexusEvents={nexusEvents}
      onSaveProfile={updateProfile}
      onSwitchDemoUser={signInDemo}
      onSignOut={signOut}
      onNavigateWorld={navigateWorld}
    />
  );
}

function SettingsPage() {
  const {
    activeWorkspaceName,
    industryPackSlug,
    enabledWorlds,
    focusMode,
    selectIndustryPack,
    toggleWorldActive,
    toggleFocusMode,
    navigateWorld,
  } = useShell();

  const healthQuery = useQuery({ queryKey: craftQueryKeys.health(), queryFn: craftApi.getHealth });
  const metaQuery = useQuery({ queryKey: craftQueryKeys.meta(), queryFn: craftApi.getMeta });

  return (
    <EnterpriseSettingsBlock
      workspaceName={activeWorkspaceName}
      industryPackSlug={industryPackSlug}
      enabledWorlds={enabledWorlds}
      focusMode={focusMode}
      health={healthQuery.data}
      meta={metaQuery.data}
      onSelectIndustryPack={selectIndustryPack}
      onToggleWorldActive={toggleWorldActive}
      onToggleFocusMode={toggleFocusMode}
      onNavigateWorld={navigateWorld}
    />
  );
}

function UniverseHomePage() {
  const {
    activeWorkspaceId,
    activeWorkspaceName,
    enabledWorlds,
    industryPackSlug,
    focusMode,
    progressiveMode,
    nexusEvents,
    allWorkItems,
    navigateOverview,
    navigateContinent,
    navigateWorld,
    selectIndustryPack,
    toggleWorldActive,
    setProgressiveMode,
    openAtlas,
    openNexus,
  } = useShell();

  return (
    <UniverseScene
      workspaceId={activeWorkspaceId}
      enabledWorlds={enabledWorlds}
      industryPackSlug={industryPackSlug}
      focusMode={focusMode}
      progressiveMode={progressiveMode}
      nexusEvents={nexusEvents}
      workItems={allWorkItems}
      onOpenBroadsheet={navigateOverview}
      onSelectContinent={navigateContinent}
      onSelectWorld={navigateWorld}
      onSelectIndustryPack={selectIndustryPack}
      onToggleWorldActive={toggleWorldActive}
      onToggleProgressiveMode={setProgressiveMode}
      onOpenAtlas={openAtlas}
      onOpenNexus={openNexus}
    />
  );
}

function ContinentPage() {
  const { continentId } = useParams({ from: '/universe/$continentId' });
  const {
    enabledWorlds,
    focusMode,
    progressiveMode,
    navigateWorld,
    navigateContinent,
    toggleWorldActive,
    navigateUniverse,
  } = useShell();

  const continent = getContinentById(continentId);
  if (!continent) {
    return (
      <main className="min-h-[calc(100dvh-3.5rem)] bg-[var(--craft-canvas)] text-[var(--craft-text)] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="font-display text-3xl font-extrabold">Continent Not Found</h1>
        <CraftButton variant="primary" onClick={navigateUniverse}>
          Return to CRAFT Universe
        </CraftButton>
      </main>
    );
  }

  return (
    <ContinentScene
      continentId={continent.id}
      enabledWorlds={enabledWorlds}
      focusMode={focusMode}
      progressiveMode={progressiveMode}
      onSelectWorld={navigateWorld}
      onSelectContinent={navigateContinent}
      onToggleWorldActive={toggleWorldActive}
      onReturnUniverse={navigateUniverse}
    />
  );
}

function buildDynamicHeroWings(worldSlug: WorldSlug) {
  const addon = craftKernel.getAddonByWorldSlug(worldSlug);
  const views = addon?.views ?? [];
  const raw: Array<{ id: string; label: string; sublabel: string }> = views.slice(0, 2).map((v) => ({
    id: v.wingId ?? v.id,
    label: v.title,
    sublabel: v.type === 'cards' ? 'Live Cards' : v.type === 'widget' ? 'Interactive Panel' : 'SQLite Ledger',
  }));
  if (addon?.showWorldQueue) {
    raw.push({
      id: worldSlug === 'commerce-harbor' ? 'fulfillment' : 'queue',
      label: 'Live Queue',
      sublabel: 'Tasks · Handoffs',
    });
  }
  const coords: Array<[number, number]> =
    raw.length === 2
      ? [
          [21, 45],
          [79, 45],
        ]
      : [
          [21, 44],
          [79, 44],
          [79, 72],
        ];
  return raw.map((item, idx) => ({
    ...item,
    xPct: coords[idx]?.[0] ?? 22,
    yPct: coords[idx]?.[1] ?? 62,
  }));
}

function DestinationPage() {
  const { slug } = useParams({ from: '/world/$slug' });
  const {
    activeWorkspaceId,
    activeWorkspaceName,
    enabledWorlds,
    installedPlugins,
    focusMode,
    currentUser,
    nexusEvents,
    allWorkItems,
    workItemsTotal,
    showToast,
    navigateWorld,
    navigateGraph,
    navigateProfile,
    navigateContinent,
    navigateUniverse,
    toggleWorldActive,
    installPlugin,
    openQuickCreate,
    openAtlas,
    emitNexusEvent,
  } = useShell();

  const world = getWorldBySlug(slug);
  const addon = world ? craftKernel.getAddonByWorldSlug(world.slug) : undefined;
  const defaultPrimarySlotId = addon?.slots?.find(
    (s) => s.placement === 'primary-tab' && s.defaultActive
  )?.id;
  const firstWingId =
    defaultPrimarySlotId ??
    (world?.slug === 'crew-district'
      ? 'coding-agent-dx'
      : world?.slug === 'portal-gate'
        ? 'webhook-hub'
        : world?.slug === 'mission-yard'
          ? 'brain-sync'
          : (addon?.views?.[0]?.wingId ?? addon?.views?.[0]?.id ?? 'queue'));
  const [activeWing, setActiveWing] = useState<string>(firstWingId);
  const [companionOpen, setCompanionOpen] = useState<boolean>(false);

  const isWorldInstalled =
    installedPlugins.length === 0 || !addon
      ? true
      : installedPlugins.some((p) => p.id === addon.id && p.enabled);

  useEffect(() => {
    // The wing of the world is set when the world changes, so the first
    // wing of the world that was opened is the one that is shown.
    //
    // The slug was in the list of the dependencies without being read, so
    // the effect was run again for nothing.
    setActiveWing(firstWingId);
  }, [firstWingId]);

  const healthQuery = useQuery({
    queryKey: craftQueryKeys.health(),
    queryFn: craftApi.getHealth,
    enabled: slug === 'portal-gate',
  });
  const metaQuery = useQuery({
    queryKey: craftQueryKeys.meta(),
    queryFn: craftApi.getMeta,
    enabled: slug === 'portal-gate',
  });

  if (!world) {
    const expansionWorld = getExpansionWorldBySlug(slug);
    if (expansionWorld) {
      return (
        <Suspense fallback={<RouteLoadingFallback label={`Entering ${expansionWorld.number} ${expansionWorld.name}…`} />}>
          <ExpansionWorldWorkspace
            subWorld={expansionWorld}
            workspaceId={activeWorkspaceId}
            workspaceName={activeWorkspaceName}
            isParentActive={enabledWorlds.includes(expansionWorld.parentWorldSlug)}
            focusMode={focusMode}
            currentUser={currentUser}
            allWorkItems={allWorkItems}
            nexusEvents={nexusEvents}
            onNavigateAnyWorld={navigateWorld}
            onNavigateGraph={navigateGraph}
            onActivateParentWorld={toggleWorldActive}
            onOpenProfile={navigateProfile}
            onReturnToContinent={navigateContinent}
            onReturnToUniverse={navigateUniverse}
            onTraceWorkflow={(code) => openAtlas(code)}
            onNotify={showToast}
            onEmitNexusEvent={emitNexusEvent}
          />
        </Suspense>
      );
    }

    return (
      <main className="min-h-[calc(100dvh-3.5rem)] bg-[var(--craft-canvas)] text-[var(--craft-text)] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="font-display text-3xl font-extrabold">World Not Found</h1>
        <CraftButton variant="primary" onClick={navigateUniverse}>
          Return to CRAFT Universe
        </CraftButton>
      </main>
    );
  }

  const dynamicWings = buildDynamicHeroWings(world.slug);

  return (
    <DestinationFrame
      world={world}
      workspaceName={activeWorkspaceName}
      liveDataLabel="SQLite ORM"
      isWorldActive={enabledWorlds.includes(world.slug)}
      enabledWorlds={enabledWorlds}
      focusMode={focusMode}
      activeWing={activeWing}
      dynamicWings={dynamicWings}
      allWorkItems={allWorkItems}
      nexusEvents={nexusEvents}
      companionOpen={companionOpen}
      onToggleCompanion={setCompanionOpen}
      onSelectWing={setActiveWing}
      onToggleWorldActive={toggleWorldActive}
      onReturnToContinent={navigateContinent}
      onReturnToUniverse={navigateUniverse}
      onNavigateDestination={navigateWorld}
      onEmitNexusEvent={emitNexusEvent}
      onQuickCreate={() => openQuickCreate(world.slug)}
    >
      <WorldAddonRenderer
        world={world}
        workspaceId={activeWorkspaceId}
        items={allWorkItems}
        nexusEvents={nexusEvents}
        workItemsTotal={workItemsTotal}
        workItemsShown={allWorkItems.length}
        activeWing={activeWing}
        hideContextRail={companionOpen}
        isWorldInstalled={isWorldInstalled}
        onInstallWorldPlugin={installPlugin}
        onSelectWing={setActiveWing}
        health={healthQuery.data}
        meta={metaQuery.data}
        isHealthError={healthQuery.isError}
        isHealthFetching={healthQuery.isFetching || metaQuery.isFetching}
        onRefreshHealth={() => {
          healthQuery.refetch();
          metaQuery.refetch();
        }}
        onNotify={showToast}
        onNavigateWorld={navigateWorld}
        onTraceWorkflow={(code) => openAtlas(code)}
        onEmitNexusEvent={emitNexusEvent}
      />
    </DestinationFrame>
  );
}

function GraphPage() {
  const {
    activeWorkspaceId,
    activeWorkspaceName,
    enabledWorlds,
    progressiveMode,
    graphFocusSlug,
    nexusEvents,
    navigateWorld,
    navigateContinent,
    setProgressiveMode,
    openNexus,
    navigateUniverse,
  } = useShell();

  return (
    <EcosystemGraphScene
      workspaceId={activeWorkspaceId}
      workspaceName={activeWorkspaceName}
      enabledWorlds={enabledWorlds}
      progressiveMode={progressiveMode}
      nexusEvents={nexusEvents}
      initialFocusSlug={graphFocusSlug}
      onSelectWorld={navigateWorld}
      onSelectContinent={navigateContinent}
      onToggleProgressiveMode={setProgressiveMode}
      onOpenNexus={openNexus}
      onReturnUniverse={navigateUniverse}
    />
  );
}

const rootRoute = createRootRoute({ component: CraftShellLayout });
const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: UniverseHomePage });
const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  component: OverviewPage,
});
const universeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/universe',
  component: UniverseHomePage,
});
const graphRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/graph',
  component: GraphPage,
});
const continentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/universe/$continentId',
  component: ContinentPage,
});
const destinationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/world/$slug',
  component: DestinationPage,
});
const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth',
  component: AuthPage,
});
const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/profile',
  component: ProfilePage,
});
const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsPage,
});

const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute,
    dashboardRoute,
    universeRoute,
    graphRoute,
    continentRoute,
    destinationRoute,
    authRoute,
    profileRoute,
    settingsRoute,
  ]),
  defaultPreload: 'intent',
});

export default function App() {
  return (
    <ThemeProvider>
      <SfxProvider>
        <CraftSdkProvider>
          <CraftToastProvider>
            <CraftErrorBoundary>
              <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
              </QueryClientProvider>
            </CraftErrorBoundary>
          </CraftToastProvider>
        </CraftSdkProvider>
      </SfxProvider>
    </ThemeProvider>
  );
}
