import { Suspense, lazy, type ReactNode } from 'react';
import type {
  HealthStatus,
  MetaInfo,
  NexusEventRecord,
  PluginSlotSpec,
  UniverseWorldMeta,
  WorkItemRecord,
  WorldSlug,
} from '@craft/kernel';
import { CraftAlert, CraftErrorBoundary } from '@craft/ui';

export interface PluginSlotRenderProps {
  world: UniverseWorldMeta;
  workspaceId: string;
  items: WorkItemRecord[];
  nexusEvents: NexusEventRecord[];
  health?: HealthStatus;
  meta?: MetaInfo;
  isHealthError?: boolean;
  isHealthFetching?: boolean;
  onRefreshHealth?: () => void;
  onNotify: (msg: string) => void;
  onNavigateWorld: (slug: WorldSlug) => void;
  onTraceWorkflow: (code: string) => void;
}

export interface PluginSlotRegistration {
  rendererKey: string;
  loadingLabel?: string;
  render: (props: PluginSlotRenderProps) => ReactNode;
}

const SignalTowerHub = lazy(() =>
  import('../ai/SignalTowerHub').then((m) => ({ default: m.SignalTowerHub }))
);
const CrewAgentConsole = lazy(() =>
  import('../ai/CrewAgentConsole').then((m) => ({ default: m.CrewAgentConsole }))
);
const WebhookHubPanel = lazy(() =>
  import('../control-plane/ControlPlanePanels').then((m) => ({ default: m.WebhookHubPanel }))
);
const CodingAgentDxPanel = lazy(() =>
  import('../control-plane/ControlPlanePanels').then((m) => ({ default: m.CodingAgentDxPanel }))
);
const BrainTaskSyncPanel = lazy(() =>
  import('../control-plane/ControlPlanePanels').then((m) => ({ default: m.BrainTaskSyncPanel }))
);
const ObservatoryTelemetryView = lazy(() =>
  import('../observatory/ObservatoryTelemetryView').then((m) => ({
    default: m.ObservatoryTelemetryView,
  }))
);
const BazaarMarketplaceView = lazy(() =>
  import('../marketplace/BazaarMarketplaceView').then((m) => ({
    default: m.BazaarMarketplaceView,
  }))
);
const AuthPluginPanel = lazy(() =>
  import('../marketplace/AuthPluginPanel').then((m) => ({
    default: m.AuthPluginPanel,
  }))
);

const slotRendererRegistry = new Map<string, PluginSlotRegistration>();

function registerPluginSlotRenderer(registration: PluginSlotRegistration): void {
  slotRendererRegistry.set(registration.rendererKey, registration);
}

function resolvePluginSlotRenderer(rendererKey: string): PluginSlotRegistration | undefined {
  return slotRendererRegistry.get(rendererKey);
}

/* ========================================================================= */
/* PILOT PLUGIN SLOT RENDERERS (SIGNAL TOWER & OBSERVATORY)                  */
/* ========================================================================= */

registerPluginSlotRenderer({
  rendererKey: 'signal-tower.ai-hub',
  loadingLabel: 'Loading Signal Tower Gemini Console…',
  render: ({ workspaceId, onNotify }) => (
    <SignalTowerHub workspaceId={workspaceId} onNotify={onNotify} />
  ),
});

registerPluginSlotRenderer({
  rendererKey: 'observatory.telemetry',
  loadingLabel: 'Loading Graphypie Knowledge Graph & OpenTelemetry Traces…',
  render: ({ onNotify, onNavigateWorld }) => (
    <ObservatoryTelemetryView
      onNotify={onNotify}
      onNavigateWorld={(slug) => onNavigateWorld(slug as WorldSlug)}
    />
  ),
});

registerPluginSlotRenderer({
  rendererKey: 'observatory.coding-agent-dx',
  loadingLabel: 'Loading Coding Agent Orchestrator & OTel DX Tracker…',
  render: ({ workspaceId, onNotify }) => (
    <CodingAgentDxPanel workspaceId={workspaceId} onNotify={onNotify} />
  ),
});

registerPluginSlotRenderer({
  rendererKey: 'bazaar.marketplace',
  loadingLabel: 'Loading Bazaar WASM Plugin Store…',
  render: ({ workspaceId, onNotify, onNavigateWorld }) => (
    <BazaarMarketplaceView
      workspaceId={workspaceId}
      onNotify={onNotify}
      onNavigateWorld={onNavigateWorld}
    />
  ),
});

registerPluginSlotRenderer({
  rendererKey: 'auth.plugin-panel',
  loadingLabel: 'Loading Local Auth & Admin Claim Panel…',
  render: ({ onNotify }) => <AuthPluginPanel onNotify={onNotify} />,
});

/* ========================================================================= */
/* COMPATIBILITY RENDERERS FOR UNMIGRATED LEGACY WORLDS                      */
/* ========================================================================= */

registerPluginSlotRenderer({
  rendererKey: 'compat.coding-agent-dx',
  loadingLabel: 'Loading Coding Agent Orchestrator & OTel DX Tracker…',
  render: ({ workspaceId, onNotify }) => (
    <CodingAgentDxPanel workspaceId={workspaceId} onNotify={onNotify} />
  ),
});

registerPluginSlotRenderer({
  rendererKey: 'compat.crew-agent-ops',
  loadingLabel: 'Loading Crew District Agent Console…',
  render: ({ workspaceId, onNotify }) => (
    <CrewAgentConsole workspaceId={workspaceId} onNotify={onNotify} />
  ),
});

registerPluginSlotRenderer({
  rendererKey: 'compat.webhook-hub',
  loadingLabel: 'Loading Centralized HMAC-SHA256 Webhook Hub…',
  render: ({ workspaceId, onNotify }) => (
    <WebhookHubPanel workspaceId={workspaceId} onNotify={onNotify} />
  ),
});

registerPluginSlotRenderer({
  rendererKey: 'compat.brain-sync',
  loadingLabel: 'Loading Synced Internal Brain Task DAG…',
  render: ({ onNotify }) => <BrainTaskSyncPanel onNotify={onNotify} />,
});

/**
 * Compatibility adapter strictly for the 3 unmigrated Worlds until their manifests
 * declare native `slots` in `@craft/addons`. Pilot Worlds (`signal-tower`, `observatory`)
 * resolve 100% from declarative `craftKernel.getSlotsForWorld()` with zero compat entries.
 */
const LEGACY_COMPAT_SLOTS: Readonly<Record<string, readonly PluginSlotSpec[]>> = {
  'crew-district': [
    {
      id: 'coding-agent-dx',
      worldSlug: 'crew-district',
      placement: 'primary-tab',
      label: 'Coding Agent & OTel DX',
      rendererKey: 'compat.coding-agent-dx',
      order: 10,
      defaultActive: true,
    },
    {
      id: 'crew-agent-ops',
      worldSlug: 'crew-district',
      placement: 'primary-tab',
      label: 'Agent Ops & Approvals',
      rendererKey: 'compat.crew-agent-ops',
      order: 20,
    },
  ],
  'portal-gate': [
    {
      id: 'webhook-hub',
      worldSlug: 'portal-gate',
      placement: 'primary-tab',
      label: 'Webhook Hub (HMAC)',
      rendererKey: 'compat.webhook-hub',
      order: 10,
      defaultActive: true,
    },
  ],
  'mission-yard': [
    {
      id: 'brain-sync',
      worldSlug: 'mission-yard',
      placement: 'primary-tab',
      label: 'Brain Task DAG & Sync',
      rendererKey: 'compat.brain-sync',
      order: 10,
      defaultActive: true,
    },
  ],
};

export function getLegacyCompatSlots(worldSlug: string): readonly PluginSlotSpec[] {
  return LEGACY_COMPAT_SLOTS[worldSlug] ?? [];
}

export function PluginSlotHost({
  slot,
  slotProps,
}: {
  slot: PluginSlotSpec;
  slotProps: PluginSlotRenderProps;
}) {
  const entry = resolvePluginSlotRenderer(slot.rendererKey);

  if (!entry) {
    return (
      <CraftAlert tone="warning" title={`Unregistered plugin slot: ${slot.rendererKey}`}>
        Slot &ldquo;{slot.label}&rdquo; ({slot.id}) is declared in the kernel manifest, but no UI
        renderer is registered for key <code>{slot.rendererKey}</code>.
      </CraftAlert>
    );
  }

  return (
    <CraftErrorBoundary key={slot.id} fallbackTitle={`${slot.label} slot unavailable`}>
      <Suspense
        fallback={
          <div className="p-6 font-mono text-xs text-[var(--craft-muted)]">
            {entry.loadingLabel ?? `Loading ${slot.label}…`}
          </div>
        }
      >
        {entry.render(slotProps)}
      </Suspense>
    </CraftErrorBoundary>
  );
}
