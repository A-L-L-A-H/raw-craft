import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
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
  INDUSTRY_PACKS,
  getContinentById,
  getIndustryPackBySlug,
  getWorldBySlug,
  type ContinentId,
  type WorldSlug,
} from '@craft/kernel';
import {
  getAnyBellumWorldBySlug,
  getExpansionWorldBySlug,
  getParentPrimaryWorld,
} from '@craft/kernel';
import { CraftSdkProvider, craftApi, getAuthToken, setAuthToken } from '@craft/sdk';
import { ShellContext, useShell } from './app/shell/ShellContext';
import { useShellShortcuts } from './app/shell/useShellShortcuts';
import { UniverseScene } from './app/world/scenes/UniverseScene';
import { FloatingWorldControls } from './app/world/navigation/FloatingWorldControls';
import { CraftButton, CraftErrorBoundary, CraftToast, CraftToastProvider } from '@craft/ui';
import { I18nProvider } from '@craft/ts-addon-i18n';
import type { CraftLocale } from '@craft/ts-types';
import { craftKernel } from '@craft/addons';
import type { AuthSessionSummary, AuthUserRecord } from '@craft/kernel';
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
const AuthBlock = lazy(() =>
  import('@craft/blocks').then((m) => ({ default: m.AuthBlock }))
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

const DEFAULT_ENABLED_WORLDS = INDUSTRY_PACKS[0].requiredWorlds;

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
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // In-memory semi-production demo operator state (Bearer token never stored in localStorage)
  const [currentUser, setCurrentUser] = useState<AuthUserRecord | null>(null);
  const [authBootstrapping, setAuthBootstrapping] = useState<boolean>(pathname !== '/auth');
  const [authSessions, setAuthSessions] = useState<AuthSessionSummary[]>([]);
  const bootAttemptedRef = useRef(false);

  const showToast = useCallback((msg: string) => setToastMessage(msg), []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Unified single-roundtrip bootstrap payload (replaces 8 initial waterfall queries)
  const bootstrapQuery = useQuery({
    queryKey: ['craft', 'bootstrap', activeWorkspaceId],
    queryFn: () => craftApi.getBootstrap(activeWorkspaceId),
    staleTime: 15_000,
  });

  // Live SSE EventBus subscription + IndexedDB local-first offline outbox
  const realtime = useCraftRealtime(activeWorkspaceId);
  const offlineOutbox = useOfflineOutbox(activeWorkspaceId);

  const refreshAuthMe = useCallback(async () => {
    if (!getAuthToken()) {
      setCurrentUser(null);
      setAuthSessions([]);
      return;
    }
    try {
      const me = await craftApi.getAuthMe();
      setCurrentUser(me.user);
      setAuthSessions(me.sessions);
    } catch {
      setAuthToken(null);
      setCurrentUser(null);
      setAuthSessions([]);
    }
  }, []);

  // Auto-bootstrap default Demo Operator (Mina Kobayashi) once on initial visit so testers can
  // explore immediately while Sign Out / /auth exposes the full login/register/persona switcher flow.
  useEffect(() => {
    if (bootAttemptedRef.current) return;
    bootAttemptedRef.current = true;
    if (pathname === '/auth') {
      setAuthBootstrapping(false);
      return;
    }
    void (async () => {
      try {
        const savedPersona =
          typeof window !== 'undefined'
            ? window.sessionStorage.getItem('craft.demo_persona') || 'usr-mina'
            : 'usr-mina';
        const res = await craftApi.demoLogin(savedPersona);
        setAuthToken(res.token);
        setCurrentUser(res.user);
        const me = await craftApi.getAuthMe();
        setAuthSessions(me.sessions);
      } catch {
        // Stay unauthenticated gracefully if server is restarting
      } finally {
        setAuthBootstrapping(false);
      }
    })();
  }, [pathname]);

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
      qc.invalidateQueries({ queryKey: ['craft', 'bootstrap', activeWorkspaceId] });
      qc.invalidateQueries({ queryKey: ['addons', activeWorkspaceId] });
    },
  });

  const toggleAddonMutation = useMutation({
    mutationFn: (slug: WorldSlug) => craftApi.toggleAddon(slug, activeWorkspaceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['craft', 'bootstrap', activeWorkspaceId] });
      qc.invalidateQueries({ queryKey: ['addons', activeWorkspaceId] });
    },
  });

  const recordNexusMutation = useMutation({
    mutationFn: craftApi.recordNexusEvent,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['craft', 'bootstrap', activeWorkspaceId] });
      sfx.play('pulse');
      showToast(`Nexus pulse emitted: ${res.event.summary}`);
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
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['craft', 'bootstrap'] });
      qc.invalidateQueries({ queryKey: ['work-items'] });
      qc.invalidateQueries({ queryKey: ['orm', 'craft.work_item'] });
      sfx.play('confirm');
      showToast(
        res.queuedOffline
          ? `Offline: queued "${res.item.title}" in IndexedDB HLC Outbox.`
          : `Saved "${res.item.title}" to SQLite.`
      );
    },
  });

  const markReadMutation = useMutation({
    mutationFn: craftApi.markNotificationRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['craft', 'bootstrap', activeWorkspaceId] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => craftApi.markAllNotificationsRead(activeWorkspaceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['craft', 'bootstrap', activeWorkspaceId] });
      showToast('All workspace notifications marked read.');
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

  const signInDemo = useCallback(
    async (userId: string) => {
      const res = await craftApi.demoLogin(userId);
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('craft.demo_persona', userId);
      }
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
      showToast(`Welcome back, ${res.user.name}.`);
      navigate({ to: '/' });
    },
    [navigate, refreshAuthMe, showToast]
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
      showToast(`Account created for ${res.user.name}.`);
      navigate({ to: '/' });
    },
    [navigate, refreshAuthMe, showToast]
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
      qc.invalidateQueries({ queryKey: ['auth-demo-users'] });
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
      // ignore if token already expired
    }
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('craft.demo_persona');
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
  const industryPackSlug = settings?.industryPackSlug ?? 'software-and-technology';
  const focusMode = settings?.focusMode ?? false;
  const progressiveMode: 'focused' | 'full-99' = settings?.progressiveMode ?? 'focused';

  const selectIndustryPack = useCallback(
    (packSlug: string) => {
      const pack = getIndustryPackBySlug(packSlug);
      if (!pack) return;
      updateSettingsMutation.mutate({
        industryPackSlug: pack.slug,
        enabledWorlds: [...pack.requiredWorlds],
      });
      showToast(`Industry Pack → ${pack.name} (${pack.requiredWorlds.length} active Worlds).`);
    },
    [showToast, updateSettingsMutation]
  );

  const toggleWorldActive = useCallback(
    (slug: WorldSlug) => {
      const world = getWorldBySlug(slug);
      const isEnabled = enabledWorlds.includes(slug);
      toggleAddonMutation.mutate(slug);
      if (world) {
        showToast(
          isEnabled
            ? `${world.name} switched to blueprint mode.`
            : `${world.name} Add-On activated in workspace.`
        );
      }
    },
    [enabledWorlds, showToast, toggleAddonMutation]
  );

  const toggleFocusMode = useCallback(() => {
    const next = !focusMode;
    updateSettingsMutation.mutate({ focusMode: next });
    showToast(next ? 'Focus & Stillness mode enabled.' : 'Ambient world motion resumed.');
  }, [focusMode, showToast, updateSettingsMutation]);

  const setProgressiveMode = useCallback(
    (mode: 'focused' | 'full-99') => {
      updateSettingsMutation.mutate({ progressiveMode: mode });
      showToast(
        mode === 'full-99'
          ? 'Full 99-Bellum Ecosystem unlocked across maps and graph.'
          : 'Focused Industry Pack mode enabled for streamlined navigation.'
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
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const demoUsers = bootstrapQuery.data?.demoUsers ?? [];
  const nexusEvents = bootstrapQuery.data?.nexusEvents ?? [];

  return (
    <I18nProvider
      initialLocale={settings?.locale}
      onLocaleChange={(nextLocale) => {
        updateSettingsMutation.mutate({ locale: nextLocale });
        showToast(`Language → ${nextLocale === 'id' ? 'Bahasa Indonesia' : 'English'}`);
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
        currentUser,
        demoUsers,
        authSessions,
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
        toggleFocusMode,
        setProgressiveMode,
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
        currentContinentId={currentContinentId}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspace.id}
        currentUser={currentUser}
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

      <CraftToast message={toastMessage} onDismiss={() => setToastMessage(null)} />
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
  const { demoUsers, signInDemo, signInPassword, registerAccount, navigateOverview } = useShell();
  return (
    <AuthBlock
      demoUsers={demoUsers}
      onDemoLogin={signInDemo}
      onLogin={signInPassword}
      onRegister={registerAccount}
      onCancelToApp={navigateOverview}
    />
  );
}

function ProfilePage() {
  const {
    currentUser,
    authSessions,
    demoUsers,
    allWorkItems,
    nexusEvents,
    updateProfile,
    signInDemo,
    signInPassword,
    registerAccount,
    signOut,
    navigateWorld,
    navigateOverview,
  } = useShell();

  if (!currentUser) {
    return (
      <AuthBlock
        demoUsers={demoUsers}
        onDemoLogin={signInDemo}
        onLogin={signInPassword}
        onRegister={registerAccount}
        onCancelToApp={navigateOverview}
      />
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

  const healthQuery = useQuery({ queryKey: ['craft-health'], queryFn: craftApi.getHealth });
  const metaQuery = useQuery({ queryKey: ['meta'], queryFn: craftApi.getMeta });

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
      workspaceName={activeWorkspaceName}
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
    focusMode,
    currentUser,
    nexusEvents,
    allWorkItems,
    showToast,
    navigateWorld,
    navigateGraph,
    navigateProfile,
    navigateContinent,
    navigateUniverse,
    toggleWorldActive,
    openQuickCreate,
    openAtlas,
    emitNexusEvent,
  } = useShell();

  const world = getWorldBySlug(slug);
  const addon = world ? craftKernel.getAddonByWorldSlug(world.slug) : undefined;
  const firstWingId =
    world?.slug === 'signal-tower'
      ? 'signal-ai-hub'
      : world?.slug === 'crew-district'
        ? 'coding-agent-dx'
        : world?.slug === 'observatory'
          ? 'observatory-telemetry'
          : world?.slug === 'portal-gate'
            ? 'webhook-hub'
            : world?.slug === 'mission-yard'
              ? 'brain-sync'
              : (addon?.views?.[0]?.wingId ?? addon?.views?.[0]?.id ?? 'queue');
  const [activeWing, setActiveWing] = useState<string>(firstWingId);
  const [companionOpen, setCompanionOpen] = useState<boolean>(false);

  useEffect(() => {
    setActiveWing(firstWingId);
  }, [slug, firstWingId]);

  const healthQuery = useQuery({
    queryKey: ['craft-health'],
    queryFn: craftApi.getHealth,
    enabled: slug === 'portal-gate',
  });
  const metaQuery = useQuery({
    queryKey: ['meta'],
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
        activeWing={activeWing}
        hideContextRail={companionOpen}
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
