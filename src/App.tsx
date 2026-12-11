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
  getDestinationByShortcut,
  getDestinationBySlug,
  type DestinationSlug,
} from './app/world/destinations';
import { craftApi } from './app/providers/apiClient';
import { CraftWorldScene } from './app/world/scenes/CraftWorldScene';
import { FloatingWorldControls } from './app/world/navigation/FloatingWorldControls';
import { CommandPalette } from './app/world/overlays/CommandPalette';
import { WorldAtlasOverlay } from './app/world/overlays/WorldAtlasOverlay';
import {
  InboxDrawer,
  QuickCreateDialog,
  SystemProfileDrawer,
} from './app/world/overlays/UtilityOverlays';
import { CraftToast } from './components/primitives/CraftPrimitives';
import { DestinationFrame } from './features/shared/DestinationFrame';
import {
  CrewDistrictWorkspace,
  GarageWorkspace,
  HeadquartersWorkspace,
  MissionYardWorkspace,
  WorkshopWorkspace,
} from './features/destinations/PrimaryDestinations';
import {
  ArchiveWorkspace,
  CircuitLabWorkspace,
  PortalGateWorkspace,
  SignalTowerWorkspace,
} from './features/destinations/SecondaryDestinations';
import type { WorkItemRecord } from './server/db';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

interface ShellActionsContextValue {
  activeWorkspaceId: string;
  activeWorkspaceName: string;
  openCommand: () => void;
  openAtlas: () => void;
  openQuickCreate: (defaultSlug?: DestinationSlug) => void;
  navigateDestination: (slug: DestinationSlug) => void;
  returnToWorld: () => void;
  backendHealthy: boolean | null;
}

const ShellContext = React.createContext<ShellActionsContextValue | null>(null);

function useShell() {
  const ctx = React.useContext(ShellContext);
  if (!ctx) throw new Error('ShellContext missing');
  return ctx;
}

function CraftShellLayout() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const slugMatch = pathname.match(/^\/world\/([^/]+)/);
  const currentDestination = slugMatch ? getDestinationBySlug(slugMatch[1]) ?? null : null;

  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('ws-studio-zero');
  const [commandOpen, setCommandOpen] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickCreateDest, setQuickCreateDest] = useState<DestinationSlug>('mission-yard');
  const [inboxOpen, setInboxOpen] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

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

  const metaQuery = useQuery({
    queryKey: ['craft-meta'],
    queryFn: craftApi.getMeta,
  });

  const workspacesQuery = useQuery({
    queryKey: ['craft-workspaces'],
    queryFn: craftApi.listWorkspaces,
  });

  const notificationsQuery = useQuery({
    queryKey: ['craft-notifications', activeWorkspaceId],
    queryFn: () => craftApi.listNotifications(activeWorkspaceId),
  });

  const createWorkItemMutation = useMutation({
    mutationFn: craftApi.createWorkItem,
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['craft-work-items'] });
      qc.invalidateQueries({ queryKey: ['craft-meta'] });
      showToast(`Saved "${res.item.title}" to SQLite.`);
    },
  });

  const markReadMutation = useMutation({
    mutationFn: craftApi.markNotificationRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['craft-notifications'] });
      qc.invalidateQueries({ queryKey: ['craft-meta'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => craftApi.markAllNotificationsRead(activeWorkspaceId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['craft-notifications'] });
      qc.invalidateQueries({ queryKey: ['craft-meta'] });
      showToast('All workspace notifications marked read.');
    },
  });

  const navigateDestination = useCallback(
    (slug: DestinationSlug) => {
      navigate({ to: '/world/$slug', params: { slug } });
    },
    [navigate]
  );

  const returnToWorld = useCallback(() => {
    navigate({ to: '/' });
  }, [navigate]);

  const openQuickCreate = useCallback(
    (dest?: DestinationSlug) => {
      setQuickCreateDest(dest ?? currentDestination?.slug ?? 'mission-yard');
      setQuickCreateOpen(true);
    },
    [currentDestination]
  );

  // Global keyboard shortcuts (Cmd/Ctrl+K, M for Atlas, 1–9 district jump)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTyping || commandOpen || atlasOpen || quickCreateOpen || inboxOpen || systemOpen) {
        return;
      }

      if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setAtlasOpen(true);
        return;
      }

      const shortcutDest = getDestinationByShortcut(e.key);
      if (shortcutDest) {
        e.preventDefault();
        navigateDestination(shortcutDest.slug);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [atlasOpen, commandOpen, inboxOpen, navigateDestination, quickCreateOpen, systemOpen]);

  const workspaces = workspacesQuery.data?.workspaces ?? [
    {
      id: 'ws-studio-zero',
      slug: 'studio-zero',
      name: 'Studio Zero',
      motto: 'Riot in the visuals. Order in the system.',
      createdAt: '',
    },
  ];
  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const notifications = notificationsQuery.data?.notifications ?? [];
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
        openCommand: () => setCommandOpen(true),
        openAtlas: () => setAtlasOpen(true),
        openQuickCreate,
        navigateDestination,
        returnToWorld,
        backendHealthy,
      }}
    >
      <FloatingWorldControls
        currentDestination={currentDestination}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspace.id}
        unreadCount={unreadCount}
        backendHealthy={backendHealthy}
        onSelectWorkspace={(id) => {
          setActiveWorkspaceId(id);
          const next = workspaces.find((w) => w.id === id);
          if (next) showToast(`Switched workspace to ${next.name}.`);
        }}
        onReturnToWorld={returnToWorld}
        onOpenCommand={() => setCommandOpen(true)}
        onOpenQuickCreate={() => openQuickCreate()}
        onOpenInbox={() => setInboxOpen(true)}
        onOpenAtlas={() => setAtlasOpen(true)}
        onOpenSystem={() => setSystemOpen(true)}
      />

      <Outlet />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigateWorld={returnToWorld}
        onNavigateDestination={navigateDestination}
        onOpenAtlas={() => setAtlasOpen(true)}
        onOpenQuickCreate={() => openQuickCreate()}
        onOpenInbox={() => setInboxOpen(true)}
        onOpenSystem={() => setSystemOpen(true)}
      />

      <WorldAtlasOverlay
        open={atlasOpen}
        currentSlug={currentDestination?.slug ?? null}
        onClose={() => setAtlasOpen(false)}
        onSelectDestination={navigateDestination}
        onReturnToWorld={returnToWorld}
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
        onJumpToDestination={navigateDestination}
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
        onOpenPortalGate={() => navigateDestination('portal-gate')}
      />

      <CraftToast message={toastMessage} onDismiss={() => setToastMessage(null)} />
    </ShellContext.Provider>
  );
}

function WorldHomePage() {
  const {
    navigateDestination,
    openAtlas,
    openCommand,
    backendHealthy,
    activeWorkspaceName,
  } = useShell();

  return (
    <CraftWorldScene
      onEnterDestination={navigateDestination}
      onOpenAtlas={openAtlas}
      onOpenCommand={openCommand}
      backendHealthy={backendHealthy}
      activeWorkspaceName={activeWorkspaceName}
    />
  );
}

function DestinationPage() {
  const { slug } = useParams({ from: '/world/$slug' });
  const qc = useQueryClient();
  const {
    activeWorkspaceId,
    activeWorkspaceName,
    navigateDestination,
    returnToWorld,
    openQuickCreate,
  } = useShell();

  const destination = getDestinationBySlug(slug);

  const workItemsQuery = useQuery({
    queryKey: ['craft-work-items', activeWorkspaceId],
    queryFn: () => craftApi.listWorkItems({ workspaceId: activeWorkspaceId }),
    enabled: slug === 'mission-yard',
  });

  const healthQuery = useQuery({
    queryKey: ['craft-health'],
    queryFn: craftApi.getHealth,
    enabled: slug === 'portal-gate',
  });

  const metaQuery = useQuery({
    queryKey: ['craft-meta'],
    queryFn: craftApi.getMeta,
    enabled: slug === 'portal-gate',
  });

  const cycleStatusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: WorkItemRecord['status'] }) =>
      craftApi.updateWorkItemStatus(id, nextStatus),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['craft-work-items'] });
    },
  });

  if (!destination) {
    return (
      <main className="min-h-[100dvh] bg-[#17191E] text-[#FAF8F2] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="font-display text-3xl font-extrabold">District Not Found</h1>
        <p className="text-sm text-[#F1EEE6]/75">
          No CRAFT destination exists at &ldquo;/world/{slug}&rdquo;.
        </p>
        <button
          type="button"
          onClick={returnToWorld}
          className="px-4 py-2 bg-[#FF6A24] text-[#17191E] font-bold border border-[#17191E] cursor-pointer"
        >
          Return to CRAFT World
        </button>
      </main>
    );
  }

  const handleCycleStatus = (item: WorkItemRecord) => {
    const nextStatus: WorkItemRecord['status'] =
      item.status === 'open'
        ? 'in_progress'
        : item.status === 'in_progress'
        ? 'done'
        : 'open';
    cycleStatusMutation.mutate({ id: item.id, nextStatus });
  };

  const renderContent = () => {
    switch (destination.slug) {
      case 'headquarters':
        return <HeadquartersWorkspace />;
      case 'mission-yard':
        return (
          <MissionYardWorkspace
            items={workItemsQuery.data?.items ?? []}
            isLoading={workItemsQuery.isLoading}
            onCycleStatus={handleCycleStatus}
            onOpenQuickCreate={() => openQuickCreate('mission-yard')}
          />
        );
      case 'garage':
        return <GarageWorkspace />;
      case 'crew-district':
        return <CrewDistrictWorkspace />;
      case 'workshop':
        return <WorkshopWorkspace />;
      case 'circuit-lab':
        return <CircuitLabWorkspace />;
      case 'signal-tower':
        return <SignalTowerWorkspace />;
      case 'archive':
        return <ArchiveWorkspace />;
      case 'portal-gate':
        return (
          <PortalGateWorkspace
            health={healthQuery.data}
            meta={metaQuery.data}
            isError={healthQuery.isError}
            isFetching={healthQuery.isFetching || metaQuery.isFetching}
            onRefresh={() => {
              healthQuery.refetch();
              metaQuery.refetch();
            }}
          />
        );
    }
  };

  return (
    <DestinationFrame
      destination={destination}
      workspaceName={activeWorkspaceName}
      liveDataLabel={
        destination.slug === 'mission-yard'
          ? 'Live SQLite Work Items'
          : destination.slug === 'portal-gate'
          ? 'Live Backend Health'
          : 'Phase 01 Preview'
      }
      onReturnToWorld={returnToWorld}
      onNavigateDestination={navigateDestination}
      onQuickCreate={() => openQuickCreate(destination.slug)}
    >
      {renderContent()}
    </DestinationFrame>
  );
}

const rootRoute = createRootRoute({
  component: CraftShellLayout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: WorldHomePage,
});

const destinationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/world/$slug',
  component: DestinationPage,
});

const routeTree = rootRoute.addChildren([indexRoute, destinationRoute]);

const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
