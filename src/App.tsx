import React, { useCallback, useEffect, useState } from 'react';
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
import {
  INDUSTRY_PACKS,
  getContinentById,
  getIndustryPackBySlug,
  getWorldBySlug,
  type ContinentId,
  type WorldSlug,
} from './app/world/universeRegistry';
import { craftApi } from './app/providers/apiClient';
import { ShellContext, useShell } from './app/shell/ShellContext';
import { useShellShortcuts } from './app/shell/useShellShortcuts';
import { UniverseScene } from './app/world/scenes/UniverseScene';
import { ContinentScene } from './app/world/scenes/ContinentScene';
import { FloatingWorldControls } from './app/world/navigation/FloatingWorldControls';
import { CommandPalette } from './app/world/overlays/CommandPalette';
import { WorldAtlasOverlay } from './app/world/overlays/WorldAtlasOverlay';
import { NexusInspectorDrawer } from './app/world/overlays/NexusInspectorDrawer';
import {
  InboxDrawer,
  QuickCreateDialog,
  SystemProfileDrawer,
} from './app/world/overlays/UtilityOverlays';
import { CraftToast } from './components/primitives/CraftPrimitives';
import { DestinationFrame } from './features/shared/DestinationFrame';
import { WorldAddonRenderer } from './features/addons/WorldAddonRenderer';
import { craftKernel } from './kernel/addons';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: 1 },
  },
});

const DEFAULT_ENABLED_WORLDS = INDUSTRY_PACKS[0].requiredWorlds;

function CraftShellLayout() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const worldMatch = pathname.match(/^\/world\/([^/]+)/);
  const continentMatch = pathname.match(/^\/universe\/([^/]+)/);

  const currentWorld = worldMatch ? getWorldBySlug(worldMatch[1]) ?? null : null;
  const currentContinentId: ContinentId | null = continentMatch
    ? (getContinentById(continentMatch[1])?.id ?? null)
    : null;

  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('ws-studio-zero');
  const [commandOpen, setCommandOpen] = useState(false);
  const [nexusOpen, setNexusOpen] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [atlasWorkflowCode, setAtlasWorkflowCode] = useState<string | null>(null);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickCreateDest, setQuickCreateDest] = useState<WorldSlug>('mission-yard');
  const [inboxOpen, setInboxOpen] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => setToastMessage(msg), []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const healthQuery = useQuery({
    queryKey: ['craft-health'],
    queryFn: craftApi.getHealth,
    refetchInterval: 30_000,
  });
  const metaQuery = useQuery({ queryKey: ['meta'], queryFn: craftApi.getMeta });
  const workspacesQuery = useQuery({ queryKey: ['workspaces'], queryFn: craftApi.listWorkspaces });
  const settingsQuery = useQuery({
    queryKey: ['settings', activeWorkspaceId],
    queryFn: () => craftApi.getWorkspaceSettings(activeWorkspaceId),
  });
  const nexusEventsQuery = useQuery({
    queryKey: ['nexus-events', activeWorkspaceId],
    queryFn: () => craftApi.listNexusEvents(activeWorkspaceId, 25),
  });
  const notificationsQuery = useQuery({
    queryKey: ['notifications', activeWorkspaceId],
    queryFn: () => craftApi.listNotifications(activeWorkspaceId),
  });
  const allWorkItemsQuery = useQuery({
    queryKey: ['work-items', activeWorkspaceId],
    queryFn: () => craftApi.listWorkItems({ workspaceId: activeWorkspaceId }),
  });

  const updateSettingsMutation = useMutation({
    mutationFn: (payload: {
      industryPackSlug?: string;
      enabledWorlds?: string[];
      focusMode?: boolean;
    }) => craftApi.updateWorkspaceSettings(activeWorkspaceId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['settings', activeWorkspaceId] });
      qc.invalidateQueries({ queryKey: ['addons', activeWorkspaceId] });
    },
  });

  const toggleAddonMutation = useMutation({
    mutationFn: (slug: WorldSlug) => craftApi.toggleAddon(slug, activeWorkspaceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['settings', activeWorkspaceId] });
      qc.invalidateQueries({ queryKey: ['addons', activeWorkspaceId] });
    },
  });

  const recordNexusMutation = useMutation({
    mutationFn: craftApi.recordNexusEvent,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['nexus-events', activeWorkspaceId] });
      showToast(`Nexus pulse emitted: ${res.event.summary}`);
    },
  });

  const createWorkItemMutation = useMutation({
    mutationFn: craftApi.createWorkItem,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['work-items'] });
      qc.invalidateQueries({ queryKey: ['orm', 'craft.work_item'] });
      qc.invalidateQueries({ queryKey: ['meta'] });
      showToast(`Saved "${res.item.title}" to SQLite.`);
    },
  });

  const markReadMutation = useMutation({
    mutationFn: craftApi.markNotificationRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['meta'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => craftApi.markAllNotificationsRead(activeWorkspaceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['meta'] });
      showToast('All workspace notifications marked read.');
    },
  });

  const navigateUniverse = useCallback(() => navigate({ to: '/' }), [navigate]);
  const navigateContinent = useCallback(
    (continentId: ContinentId) =>
      navigate({ to: '/universe/$continentId', params: { continentId } }),
    [navigate]
  );
  const navigateWorld = useCallback(
    (slug: WorldSlug) => navigate({ to: '/world/$slug', params: { slug } }),
    [navigate]
  );

  const openAtlas = useCallback((workflowCode?: string) => {
    setAtlasWorkflowCode(workflowCode ?? null);
    setAtlasOpen(true);
  }, []);

  const openQuickCreate = useCallback(
    (dest?: WorldSlug) => {
      setQuickCreateDest(dest ?? currentWorld?.slug ?? 'mission-yard');
      setQuickCreateOpen(true);
    },
    [currentWorld]
  );

  const settings = settingsQuery.data?.settings;
  const enabledWorlds = settings?.enabledWorlds ?? [...DEFAULT_ENABLED_WORLDS];
  const industryPackSlug = settings?.industryPackSlug ?? 'software-and-technology';
  const focusMode = settings?.focusMode ?? false;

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
    commandOpen || nexusOpen || atlasOpen || quickCreateOpen || inboxOpen || systemOpen;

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
    },
    onOpenAtlas: () => openAtlas(),
    onOpenNexus: () => setNexusOpen(true),
    onNavigateUniverse: navigateUniverse,
    onNavigateContinent: navigateContinent,
    onNavigateWorld: navigateWorld,
  });

  const workspaces = workspacesQuery.data?.workspaces ?? [
    {
      id: 'ws-studio-zero',
      slug: 'studio-zero',
      name: 'Studio Zero',
      motto: 'Riot in the visuals. Order in the system.',
      createdAt: '',
    },
  ];
  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const notifications = notificationsQuery.data?.notifications ?? [];
  const allWorkItems = allWorkItemsQuery.data?.items ?? [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const backendHealthy = healthQuery.isError
    ? false
    : healthQuery.data
      ? healthQuery.data.status === 'ok'
      : null;

  return (
    <ShellContext.Provider
      value={{
        activeWorkspaceId: activeWorkspace.id,
        activeWorkspaceName: activeWorkspace.name,
        enabledWorlds,
        industryPackSlug,
        focusMode,
        nexusEvents: nexusEventsQuery.data?.events ?? [],
        allWorkItems,
        showToast,
        openCommand: () => setCommandOpen(true),
        openNexus: () => setNexusOpen(true),
        openAtlas,
        openQuickCreate,
        navigateUniverse,
        navigateContinent,
        navigateWorld,
        selectIndustryPack,
        toggleWorldActive,
        toggleFocusMode,
        emitNexusEvent,
      }}
    >
      <FloatingWorldControls
        currentWorld={currentWorld}
        currentContinentId={currentContinentId}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspace.id}
        unreadCount={unreadCount}
        focusMode={focusMode}
        backendHealthy={backendHealthy}
        onSelectWorkspace={(id) => {
          setActiveWorkspaceId(id);
          const next = workspaces.find((w) => w.id === id);
          if (next) showToast(`Switched workspace to ${next.name}.`);
        }}
        onReturnToUniverse={navigateUniverse}
        onSelectContinent={navigateContinent}
        onToggleFocusMode={toggleFocusMode}
        onOpenCommand={() => setCommandOpen(true)}
        onOpenQuickCreate={() => openQuickCreate()}
        onOpenInbox={() => setInboxOpen(true)}
        onOpenAtlas={() => openAtlas()}
        onOpenSystem={() => setSystemOpen(true)}
      />

      <Outlet />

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

      <NexusInspectorDrawer
        open={nexusOpen}
        nexusEvents={nexusEventsQuery.data?.events ?? []}
        onClose={() => setNexusOpen(false)}
        onNavigateWorld={navigateWorld}
        onTraceWorkflow={(code) => openAtlas(code)}
      />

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

      <InboxDrawer
        open={inboxOpen}
        notifications={notifications}
        onClose={() => setInboxOpen(false)}
        onMarkRead={(id) => markReadMutation.mutate(id)}
        onMarkAllRead={() => markAllReadMutation.mutate()}
        onJumpToDestination={navigateWorld}
      />

      <SystemProfileDrawer
        open={systemOpen}
        health={healthQuery.data}
        meta={metaQuery.data}
        isError={healthQuery.isError}
        isFetching={healthQuery.isFetching || metaQuery.isFetching}
        onRefresh={() => {
          healthQuery.refetch();
          metaQuery.refetch();
        }}
        onClose={() => setSystemOpen(false)}
        onOpenPortalGate={() => navigateWorld('portal-gate')}
      />

      <CraftToast message={toastMessage} onDismiss={() => setToastMessage(null)} />
    </ShellContext.Provider>
  );
}

function UniverseHomePage() {
  const {
    enabledWorlds,
    industryPackSlug,
    focusMode,
    nexusEvents,
    allWorkItems,
    navigateContinent,
    navigateWorld,
    selectIndustryPack,
    toggleWorldActive,
    openAtlas,
    openNexus,
  } = useShell();

  return (
    <UniverseScene
      enabledWorlds={enabledWorlds}
      industryPackSlug={industryPackSlug}
      focusMode={focusMode}
      nexusEvents={nexusEvents}
      workItems={allWorkItems}
      onSelectContinent={navigateContinent}
      onSelectWorld={navigateWorld}
      onSelectIndustryPack={selectIndustryPack}
      onToggleWorldActive={toggleWorldActive}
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
    navigateWorld,
    navigateContinent,
    toggleWorldActive,
    navigateUniverse,
  } = useShell();

  const continent = getContinentById(continentId);
  if (!continent) {
    return (
      <main className="min-h-[100dvh] bg-[#17191E] text-[#FAF8F2] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="font-display text-3xl font-extrabold">Continent Not Found</h1>
        <button
          type="button"
          onClick={navigateUniverse}
          className="px-4 py-2 bg-[#FF6A24] text-[#17191E] font-bold border border-[#17191E] cursor-pointer"
        >
          Return to CRAFT Universe
        </button>
      </main>
    );
  }

  return (
    <ContinentScene
      continentId={continent.id}
      enabledWorlds={enabledWorlds}
      focusMode={focusMode}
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
          [22, 62],
          [78, 62],
        ]
      : [
          [21, 64],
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
    nexusEvents,
    allWorkItems,
    showToast,
    navigateWorld,
    navigateContinent,
    navigateUniverse,
    toggleWorldActive,
    openQuickCreate,
    openAtlas,
    emitNexusEvent,
  } = useShell();

  const world = getWorldBySlug(slug);
  const addon = world ? craftKernel.getAddonByWorldSlug(world.slug) : undefined;
  const firstWingId = addon?.views?.[0]?.wingId ?? addon?.views?.[0]?.id ?? 'queue';
  const [activeWing, setActiveWing] = useState<string>(firstWingId);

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
    return (
      <main className="min-h-[100dvh] bg-[#17191E] text-[#FAF8F2] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="font-display text-3xl font-extrabold">World Not Found</h1>
        <button
          type="button"
          onClick={navigateUniverse}
          className="px-4 py-2 bg-[#FF6A24] text-[#17191E] font-bold border border-[#17191E] cursor-pointer"
        >
          Return to CRAFT Universe
        </button>
      </main>
    );
  }

  const dynamicWings = buildDynamicHeroWings(world.slug);

  return (
    <DestinationFrame
      world={world}
      workspaceName={activeWorkspaceName}
      liveDataLabel="Odoo-Style SQLite ORM"
      isWorldActive={enabledWorlds.includes(world.slug)}
      enabledWorlds={enabledWorlds}
      focusMode={focusMode}
      activeWing={activeWing}
      dynamicWings={dynamicWings}
      onSelectWing={setActiveWing}
      onToggleWorldActive={toggleWorldActive}
      onReturnToContinent={navigateContinent}
      onReturnToUniverse={navigateUniverse}
      onNavigateDestination={navigateWorld}
      onQuickCreate={() => openQuickCreate(world.slug)}
    >
      <WorldAddonRenderer
        world={world}
        workspaceId={activeWorkspaceId}
        items={allWorkItems}
        nexusEvents={nexusEvents}
        activeWing={activeWing}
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

const rootRoute = createRootRoute({ component: CraftShellLayout });
const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: UniverseHomePage });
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

const router = createRouter({
  routeTree: rootRoute.addChildren([indexRoute, continentRoute, destinationRoute]),
  defaultPreload: 'intent',
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
