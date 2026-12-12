import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Radio, Send } from 'lucide-react';
import {
  getWorkflowsForWorld,
  getWorldBySlug,
  type UniverseWorldMeta,
  type WorldSlug,
} from '@craft/kernel';
import { craftKernel } from '@craft/addons';
import type {
  HealthStatus,
  MetaInfo,
  NexusEventRecord,
  ViewSpec,
  WorkItemRecord,
} from '@craft/kernel';
import {
  CraftButton,
  SegmentedTabs,
  SplitWorkspaceLayout,
  WorldKpiStrip,
  type SegmentedTabItem,
  type WorldKpiMetric,
} from '@craft/ui';
import { ModelCardGridView, ModelListView, WorldOperationsQueue } from '@craft/blocks';
import { WorldWidgetRenderer } from './WorldWidgets';
import {
  WorldAnalyticsMatrix,
  WorldKanbanBoard,
  WorldLedgerVisualizer,
} from './DomainArchetypeViews';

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

interface WorldAddonRendererProps {
  world: UniverseWorldMeta;
  workspaceId: string;
  items: WorkItemRecord[];
  nexusEvents?: NexusEventRecord[];
  activeWing?: string;
  hideContextRail?: boolean;
  onSelectWing?: (wingId: string) => void;
  health?: HealthStatus;
  meta?: MetaInfo;
  isHealthError?: boolean;
  isHealthFetching?: boolean;
  onRefreshHealth?: () => void;
  onNotify: (msg: string) => void;
  onNavigateWorld: (slug: WorldSlug) => void;
  onTraceWorkflow: (code: string) => void;
  onEmitNexusEvent?: (payload: {
    fromWorldSlug: WorldSlug;
    toWorldSlug: WorldSlug;
    workflowCode?: string;
    eventType: string;
    summary: string;
  }) => Promise<void>;
}

export function WorldAddonRenderer({
  world,
  workspaceId,
  items,
  nexusEvents = [],
  activeWing,
  hideContextRail = false,
  onSelectWing,
  health,
  meta,
  isHealthError,
  isHealthFetching,
  onRefreshHealth,
  onNotify,
  onNavigateWorld,
  onTraceWorkflow,
  onEmitNexusEvent,
}: WorldAddonRendererProps) {
  const addon = craftKernel.getAddonByWorldSlug(world.slug);
  const views = addon?.views ?? [];

  const hasNumericLedger = useMemo(
    () =>
      (addon?.models ?? []).some((model) =>
        Object.values(model.fields).some(
          (field) => field.type === 'currency' || field.type === 'integer'
        )
      ),
    [addon?.models]
  );

  const worldQueueItems = useMemo(
    () => items.filter((i) => i.destinationSlug === world.slug),
    [items, world.slug]
  );
  const openQueueCount = useMemo(
    () => worldQueueItems.filter((i) => i.status !== 'done').length,
    [worldQueueItems]
  );

  const worldPulses = useMemo(
    () =>
      nexusEvents.filter(
        (ev) => ev.fromWorldSlug === world.slug || ev.toWorldSlug === world.slug
      ),
    [nexusEvents, world.slug]
  );

  const queueTabId = world.slug === 'commerce-harbor' ? 'fulfillment' : 'queue';
  const defaultTabId =
    world.slug === 'signal-tower'
      ? 'signal-ai-hub'
      : world.slug === 'crew-district'
        ? 'coding-agent-dx'
        : world.slug === 'observatory'
          ? 'observatory-telemetry'
          : world.slug === 'portal-gate'
            ? 'webhook-hub'
            : world.slug === 'mission-yard'
              ? 'brain-sync'
              : (views[0]?.wingId ?? views[0]?.id ?? queueTabId);
  const [localTab, setLocalTab] = useState<string>(activeWing ?? defaultTabId);
  const [emittingPulse, setEmittingPulse] = useState(false);

  useEffect(() => {
    setLocalTab(activeWing ?? defaultTabId);
  }, [world.slug, activeWing, defaultTabId]);

  const handleTabChange = (tabId: string) => {
    setLocalTab(tabId);
    if (onSelectWing) {
      onSelectWing(tabId);
    }
  };

  const tabItems: SegmentedTabItem[] = useMemo(() => {
    const mapped: SegmentedTabItem[] = [];
    if (world.slug === 'signal-tower') {
      mapped.push({ id: 'signal-ai-hub', label: 'Gemini AI Hub' });
    }
    if (world.slug === 'crew-district') {
      mapped.push({ id: 'coding-agent-dx', label: 'Coding Agent & OTel DX' });
      mapped.push({ id: 'crew-agent-ops', label: 'Agent Ops & Approvals' });
    }
    if (world.slug === 'observatory') {
      mapped.push({ id: 'observatory-telemetry', label: 'Graphypie & OTel Traces' });
      mapped.push({ id: 'coding-agent-dx', label: 'OTel DX & Coding Agent' });
    }
    if (world.slug === 'portal-gate') {
      mapped.push({ id: 'webhook-hub', label: 'Webhook Hub (HMAC)' });
    }
    if (world.slug === 'mission-yard') {
      mapped.push({ id: 'brain-sync', label: 'Brain Task DAG & Sync' });
    }
    for (const v of views) {
      mapped.push({
        id: v.wingId ?? v.id,
        label: v.title,
      });
    }
    if (addon?.showWorldQueue) {
      mapped.push({
        id: queueTabId,
        label: world.slug === 'commerce-harbor' ? 'Fulfillment Queue' : 'Live Queue',
        count: worldQueueItems.length,
      });
    }
    mapped.push({
      id: 'stage-board',
      label: 'Stage Board',
      count: openQueueCount,
    });
    if (hasNumericLedger) {
      mapped.push({
        id: 'ledger',
        label: 'Ledger',
      });
    }
    mapped.push({
      id: 'analytics',
      label: 'Telemetry',
    });
    const alreadyHasCharter = views.some((v) => v.widgetKey === 'world-domain-atlas');
    if (!alreadyHasCharter) {
      mapped.push({ id: 'charter', label: 'Domain Charter' });
    }
    return mapped;
  }, [
    views,
    addon?.showWorldQueue,
    queueTabId,
    world.slug,
    worldQueueItems.length,
    openQueueCount,
    hasNumericLedger,
  ]);

  const workflows = getWorkflowsForWorld(world.slug);
  const primaryNeighborSlug = world.neighborRelationships[0] ?? 'headquarters';
  const primaryNeighbor = getWorldBySlug(primaryNeighborSlug);

  const kpiMetrics: WorldKpiMetric[] = useMemo(
    () => [
      {
        label: 'ORM Models',
        value: addon?.models?.length ?? 0,
        detail: `${views.length} interactive sub-wings`,
      },
      {
        label: 'Open Queue',
        value: openQueueCount,
        detail: `${worldQueueItems.length} total in SQLite`,
        accent: openQueueCount > 0,
      },
      {
        label: 'Nexus Pulses',
        value: worldPulses.length,
        detail: `${workflows.length} active workflow arcs`,
      },
      {
        label: 'World Bridges',
        value: world.neighborRelationships.length,
        detail: `Linked → ${primaryNeighbor?.name ?? primaryNeighborSlug}`,
      },
    ],
    [
      addon?.models?.length,
      views.length,
      openQueueCount,
      worldQueueItems.length,
      worldPulses.length,
      workflows.length,
      world.neighborRelationships.length,
      primaryNeighbor?.name,
      primaryNeighborSlug,
    ]
  );

  const renderSingleView = (view: ViewSpec) => {
    if (view.type === 'list') {
      return (
        <ModelListView
          key={view.id}
          view={view}
          workspaceId={workspaceId}
          onNotify={onNotify}
        />
      );
    }
    if (view.type === 'cards') {
      return (
        <ModelCardGridView
          key={view.id}
          view={view}
          workspaceId={workspaceId}
          onNotify={onNotify}
        />
      );
    }
    if (view.type === 'widget' && view.widgetKey) {
      return (
        <WorldWidgetRenderer
          key={view.id}
          widgetKey={view.widgetKey}
          world={world}
          workspaceId={workspaceId}
          health={health}
          meta={meta}
          isHealthError={isHealthError}
          isHealthFetching={isHealthFetching}
          onRefreshHealth={onRefreshHealth}
          onNotify={onNotify}
          onNavigateWorld={onNavigateWorld}
          onTraceWorkflow={onTraceWorkflow}
        />
      );
    }
    return null;
  };

  const primaryContent = (
    <div className="space-y-5">
      <SegmentedTabs
        items={tabItems}
        activeId={localTab}
        onChange={handleTabChange}
        ariaLabel={`${world.name} operating wings`}
      />
      {localTab === 'signal-ai-hub' ? (
        <Suspense
          fallback={
            <div className="p-6 font-mono text-xs text-[var(--craft-muted)]">
              Loading Signal Tower Gemini Console…
            </div>
          }
        >
          <SignalTowerHub workspaceId={workspaceId} onNotify={onNotify} />
        </Suspense>
      ) : localTab === 'crew-agent-ops' ? (
        <Suspense
          fallback={
            <div className="p-6 font-mono text-xs text-[var(--craft-muted)]">
              Loading Crew District Agent Console…
            </div>
          }
        >
          <CrewAgentConsole workspaceId={workspaceId} onNotify={onNotify} />
        </Suspense>
      ) : localTab === 'coding-agent-dx' ? (
        <Suspense
          fallback={
            <div className="p-6 font-mono text-xs text-[var(--craft-muted)]">
              Loading Coding Agent Orchestrator &amp; OTel DX Tracker…
            </div>
          }
        >
          <CodingAgentDxPanel onNotify={onNotify} />
        </Suspense>
      ) : localTab === 'webhook-hub' ? (
        <Suspense
          fallback={
            <div className="p-6 font-mono text-xs text-[var(--craft-muted)]">
              Loading Centralized HMAC-SHA256 Webhook Hub…
            </div>
          }
        >
          <WebhookHubPanel workspaceId={workspaceId} onNotify={onNotify} />
        </Suspense>
      ) : localTab === 'observatory-telemetry' ? (
        <Suspense
          fallback={
            <div className="p-6 font-mono text-xs text-[var(--craft-muted)]">
              Loading Graphypie Knowledge Graph &amp; OpenTelemetry Traces…
            </div>
          }
        >
          <ObservatoryTelemetryView
            onNotify={onNotify}
            onNavigateWorld={(slug) => onNavigateWorld(slug as WorldSlug)}
          />
        </Suspense>
      ) : localTab === 'brain-sync' ? (
        <Suspense
          fallback={
            <div className="p-6 font-mono text-xs text-[var(--craft-muted)]">
              Loading Synced Internal Brain Task DAG…
            </div>
          }
        >
          <BrainTaskSyncPanel onNotify={onNotify} />
        </Suspense>
      ) : localTab === 'fulfillment' || localTab === 'queue' ? (
        <WorldOperationsQueue
          world={world}
          workspaceId={workspaceId}
          items={items}
          onNotify={onNotify}
          onNavigateWorld={(slug) => onNavigateWorld(slug as WorldSlug)}
        />
      ) : localTab === 'stage-board' ? (
        <WorldKanbanBoard
          world={world}
          workspaceId={workspaceId}
          items={items}
          onNotify={onNotify}
          onNavigateWorld={onNavigateWorld}
        />
      ) : localTab === 'ledger' ? (
        <WorldLedgerVisualizer world={world} workspaceId={workspaceId} />
      ) : localTab === 'analytics' ? (
        <WorldAnalyticsMatrix
          world={world}
          items={items}
          nexusEvents={nexusEvents}
          onNavigateWorld={onNavigateWorld}
        />
      ) : localTab === 'charter' ? (
        <WorldWidgetRenderer
          widgetKey="world-domain-atlas"
          world={world}
          workspaceId={workspaceId}
          health={health}
          meta={meta}
          isHealthError={isHealthError}
          isHealthFetching={isHealthFetching}
          onRefreshHealth={onRefreshHealth}
          onNotify={onNotify}
          onNavigateWorld={onNavigateWorld}
          onTraceWorkflow={onTraceWorkflow}
        />
      ) : (
        views
          .filter((v) => (v.wingId ?? v.id) === localTab)
          .map((v) => renderSingleView(v))
      )}
    </div>
  );

  const handleEmitQuickPulse = async () => {
    if (!onEmitNexusEvent || emittingPulse) return;
    setEmittingPulse(true);
    try {
      await onEmitNexusEvent({
        fromWorldSlug: world.slug,
        toWorldSlug: primaryNeighborSlug,
        workflowCode: workflows[0]?.code ?? 'A',
        eventType: 'world.pulse_sync',
        summary: `${world.name} synced live state across bridge → ${primaryNeighbor?.name ?? primaryNeighborSlug}`,
      });
    } finally {
      setEmittingPulse(false);
    }
  };

  const contextRail = (
    <div className="space-y-5 xl:border-l-[1.5px] xl:border-[var(--craft-border)]/25 xl:pl-5">
      <section className="space-y-2.5 pb-4 border-b border-[var(--craft-border)]/20">
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text)] flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-signal" aria-hidden="true" />
            <span>Live World Pulses</span>
          </div>
          <span className="font-mono text-[10.5px] text-[var(--craft-muted)] tabular-nums">
            {worldPulses.length}
          </span>
        </div>

        {worldPulses.length === 0 ? (
          <p className="text-xs text-[var(--craft-muted)] leading-relaxed">
            No pulses logged yet for {world.name}. Run an action or emit a live bridge sync below.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--craft-border)]/15">
            {worldPulses.slice(0, 4).map((ev) => (
              <li key={ev.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                <div className="font-mono text-[10px] font-bold text-rust dark:text-acid">
                  WF-{ev.workflowCode} · {ev.eventType}
                </div>
                <p className="text-xs text-[var(--craft-text)] leading-snug">{ev.summary}</p>
              </li>
            ))}
          </ul>
        )}

        {onEmitNexusEvent ? (
          <CraftButton
            variant="acid"
            size="sm"
            disabled={emittingPulse}
            onClick={handleEmitQuickPulse}
            className="w-full"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="truncate">
              Pulse → {primaryNeighbor?.name ?? primaryNeighborSlug}
            </span>
          </CraftButton>
        ) : null}
      </section>

      <section className="space-y-2 pb-4 border-b border-[var(--craft-border)]/20">
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-rust dark:text-acid">
          Module Ledger
        </div>
        <dl className="grid grid-cols-2 gap-y-1.5 text-xs font-mono tabular-nums">
          <dt className="text-[var(--craft-muted)]">Add-On</dt>
          <dd className="text-right text-[var(--craft-text)] truncate">{addon?.id ?? 'core'}</dd>
          <dt className="text-[var(--craft-muted)]">ORM Models</dt>
          <dd className="text-right text-[var(--craft-text)]">{addon?.models?.length ?? 0}</dd>
          <dt className="text-[var(--craft-muted)]">Live Queue</dt>
          <dd className="text-right font-bold text-rust dark:text-signal">
            {worldQueueItems.length} items
          </dd>
        </dl>
      </section>

      {workflows.length > 0 ? (
        <section className="space-y-2">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text)]">
            Workflow Traces
          </div>
          <div className="space-y-1.5">
            {workflows.slice(0, 3).map((wf) => (
              <CraftButton
                key={wf.code}
                variant="paper"
                size="sm"
                className="w-full justify-between"
                onClick={() => onTraceWorkflow(wf.code)}
              >
                <span className="truncate">
                  WF-{wf.code} · {wf.name}
                </span>
              </CraftButton>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col">
      <WorldKpiStrip metrics={kpiMetrics} />
      <div className="p-4 sm:p-6">
        <SplitWorkspaceLayout
          preset={hideContextRail ? 'full-ledger' : (addon?.layoutPreset ?? 'main-rail')}
          primary={primaryContent}
          rail={
            hideContextRail || addon?.layoutPreset === 'full-ledger'
              ? undefined
              : contextRail
          }
        />
      </div>
    </div>
  );
}
