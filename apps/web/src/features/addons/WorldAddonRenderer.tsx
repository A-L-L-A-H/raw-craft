import { useEffect, useMemo, useState } from 'react';
import { Radio, Send } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { craftQueryKeys, useCraftSdk } from '@craft/sdk';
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
  PluginSlotSpec,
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
import { WorldOperationsQueue } from '@craft/blocks';
import { WorldWidgetRenderer } from './WorldWidgets';
import { AddonViewRenderer } from './AddonViewRenderer';
import {
  WorldAnalyticsMatrix,
  WorldKanbanBoard,
  WorldLedgerVisualizer,
} from './DomainArchetypeViews';
import {
  PluginSlotHost,
  getLegacyCompatSlots,
  type PluginSlotRenderProps,
} from './pluginSlotRegistry';

interface WorldAddonRendererProps {
  world: UniverseWorldMeta;
  workspaceId: string;
  items: WorkItemRecord[];
  nexusEvents?: NexusEventRecord[];
  /**
   * How many work items the workspace really holds.
   *
   * The list of the work items is bounded — so the panel that shows it
   * was holding a page and calling it the whole. The server counts the
   * whole, and this is that count.
   */
  workItemsTotal?: number;
  /**
   * How many work items the reader is holding — said beside the total,
   * so a person knows the panel is not showing all of them.
   */
  workItemsShown?: number;
  activeWing?: string;
  hideContextRail?: boolean;
  isWorldInstalled?: boolean;
  onInstallWorldPlugin?: (addonId: string) => Promise<void>;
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
  workItemsTotal,
  workItemsShown,
  activeWing,
  hideContextRail = false,
  isWorldInstalled = true,
  onInstallWorldPlugin,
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
  const sdk = useCraftSdk();
  // The views are kept as they are, so the memo that reads them is not
  // rebuilt on every render.
  const views = useMemo(() => addon?.views ?? [], [addon?.views]);
  const [installingPlugin, setInstallingPlugin] = useState(false);

  const primarySlots = useMemo<readonly PluginSlotSpec[]>(() => {
    const declared = craftKernel.getSlotsForWorld(world.slug, 'primary-tab');
    const declaredIds = new Set(declared.map((s) => s.id));
    const compat = getLegacyCompatSlots(world.slug).filter((s) => !declaredIds.has(s.id));
    return [...declared, ...compat];
  }, [world.slug]);

  const railSlots = useMemo<readonly PluginSlotSpec[]>(
    () => craftKernel.getSlotsForWorld(world.slug, 'context-rail'),
    [world.slug]
  );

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
  const defaultSlot = primarySlots.find((slot) => slot.defaultActive) ?? primarySlots[0];
  const defaultTabId =
    defaultSlot?.id ?? views[0]?.wingId ?? views[0]?.id ?? queueTabId;

  const [localTab, setLocalTab] = useState<string>(activeWing ?? defaultTabId);
  const [emittingPulse, setEmittingPulse] = useState(false);

  useEffect(() => {
    setLocalTab(activeWing ?? defaultTabId);
  }, [activeWing, defaultTabId]);

  const handleTabChange = (tabId: string) => {
    setLocalTab(tabId);
    if (onSelectWing) {
      onSelectWing(tabId);
    }
  };

  const tabItems: SegmentedTabItem[] = useMemo(() => {
    const mapped: SegmentedTabItem[] = [];
    for (const slot of primarySlots) {
      mapped.push({
        id: slot.id,
        label: slot.label,
      });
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
    primarySlots,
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

  /**
   * How many work items the world really holds.
   *
   * The list of the work items is bounded — so the panel was holding a
   * page of them and calling it the whole. The ORM counts them for this
   * world, and that count is what the panel says.
   */
  const worldWorkItemsQuery = useQuery({
    queryKey: craftQueryKeys.orm.search(
      'craft.work_item',
      workspaceId,
      undefined,
      { destination_slug: world.slug }
    ),
    queryFn: () =>
      sdk.orm.search('craft.work_item', {
        workspaceId,
        filters: { destination_slug: world.slug },
      }),
    staleTime: 15_000,
  });
  const worldWorkItemsTotal = worldWorkItemsQuery.data?.total;

  const kpiMetrics: WorldKpiMetric[] = useMemo(
    () => [
      {
        label: 'ORM Models',
        value: addon?.models?.length ?? 0,
        detail: `${views.length + primarySlots.length} interactive sub-wings`,
      },
      {
        label: 'Open Queue',
        value: openQueueCount,
        // The number of the work items of the world, and the page the
        // panel holds — said out loud, so the panel is not taken for the
        // whole of the work.
        detail:
          typeof worldWorkItemsTotal === 'number'
            ? worldQueueItems.length < worldWorkItemsTotal
              ? `${openQueueCount} open · holding first ${worldQueueItems.length} of ${worldWorkItemsTotal}`
              : `${openQueueCount} open of ${worldWorkItemsTotal}`
            : `${worldQueueItems.length} in SQLite`,
        accent: openQueueCount > 0,
      },
      {
        label: 'Nexus Pulses',
        // The pulses that involve this world, out of the events the
        // Nexus recorded for the workspace.
        value: worldPulses.length,
        detail: `${nexusEvents.length} pulse${nexusEvents.length === 1 ? '' : 's'} recorded in the workspace`,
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
      primarySlots.length,
      openQueueCount,
      worldQueueItems.length,
      worldWorkItemsTotal,
      worldPulses.length,
      nexusEvents.length,
      world.neighborRelationships.length,
      primaryNeighbor?.name,
      primaryNeighborSlug,
    ]
  );

  const slotRenderProps: PluginSlotRenderProps = {
    world,
    workspaceId,
    items,
    nexusEvents,
    health,
    meta,
    isHealthError,
    isHealthFetching,
    onRefreshHealth,
    onNotify,
    onNavigateWorld,
    onTraceWorkflow,
  };

  const activePrimarySlot = primarySlots.find((slot) => slot.id === localTab);

  const renderSingleView = (view: ViewSpec) => {
    if (view.type === 'widget' && view.widgetKey) {
      return (
        <WorldWidgetRenderer
          key={view.id}
          widgetKey={view.widgetKey}
          world={world}
          workspaceId={workspaceId}
          nexusEvents={nexusEvents}
          workItemsTotal={workItemsTotal}
          workItemsShown={workItemsShown}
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
    // The records a world keeps are rendered the same way everywhere, so the
    // screens do not each build a table of their own.
    return (
      <AddonViewRenderer
        key={view.id}
        view={view}
        workspaceId={workspaceId}
        onNotify={onNotify}
      />
    );
  };

  const handleInstallNow = async () => {
    if (!addon || !onInstallWorldPlugin || installingPlugin) return;
    setInstallingPlugin(true);
    try {
      await onInstallWorldPlugin(addon.id);
    } catch (err) {
      // A refused install is told to the operator. It used to be an
      // unhandled rejection, so the button returned to its idle state and
      // the interface said nothing at all.
      onNotify(
        err instanceof Error ? err.message : 'The module could not be installed.'
      );
    } finally {
      setInstallingPlugin(false);
    }
  };

  const primaryContent = !isWorldInstalled ? (
    <div className="space-y-5">
      <div className="border-[2px] border-[var(--craft-border)] bg-[var(--craft-surface-alt)] p-6 space-y-4">
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-rust dark:text-acid">
          Uninstalled WASM World Module · {addon?.id ?? world.slug}
        </div>
        <h2 className="font-display text-2xl font-extrabold text-[var(--craft-text)]">
          {world.name} is not installed yet
        </h2>
        <p className="text-sm text-[var(--craft-muted)] leading-relaxed max-w-2xl">
          CRAFT boots cold with a minimal microkernel (Core + Mission Yard + Bazaar) so unused
          Worlds keep zero bloat and zero SQLite tables until needed. Install{' '}
          <code className="font-mono text-[var(--craft-text)]">{addon?.id ?? world.slug}</code>{' '}
          via Bazaar to verify its SHA-256 WASM module, create its{' '}
          <span className="font-mono font-bold">{addon?.models?.length ?? 0}</span> ORM tables, and
          mount its interactive UI slots.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {addon && onInstallWorldPlugin ? (
            <CraftButton variant="primary" size="sm" disabled={installingPlugin} onClick={handleInstallNow}>
              <span>{installingPlugin ? 'Installing WASM Module…' : `Install ${world.name} (WASM)`}</span>
            </CraftButton>
          ) : null}
          <CraftButton variant="paper" size="sm" onClick={() => onNavigateWorld('bazaar')}>
            Open Bazaar Store
          </CraftButton>
        </div>
      </div>

      {addon?.models?.length ? (
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2">
          <div className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--craft-text)]">
            Blueprint Schema Preview ({addon.models.length} tables provisioned on install)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {addon.models.map((m) => (
              <div
                key={m.name}
                className="px-3 py-2 border border-[var(--craft-border)]/25 bg-[var(--craft-surface-alt)]/60 font-mono text-xs"
              >
                <div className="font-bold text-[var(--craft-text)]">{m.name}</div>
                <div className="text-[11px] text-[var(--craft-muted)]">
                  table: {m.tableName} · {Object.keys(m.fields).length} fields
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  ) : (
    <div className="space-y-5">
      <SegmentedTabs
        items={tabItems}
        activeId={localTab}
        onChange={handleTabChange}
        ariaLabel={`${world.name} operating wings`}
      />
      {activePrimarySlot ? (
        <PluginSlotHost slot={activePrimarySlot} slotProps={slotRenderProps} />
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
      {railSlots.map((slot) => (
        <section key={slot.id} className="pb-4 border-b border-[var(--craft-border)]/20">
          <PluginSlotHost slot={slot} slotProps={slotRenderProps} />
        </section>
      ))}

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
          <dt className="text-[var(--craft-muted)]">UI Slots</dt>
          <dd className="text-right text-[var(--craft-text)]">{primarySlots.length + railSlots.length}</dd>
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
          preset={
            hideContextRail || !isWorldInstalled
              ? 'full-ledger'
              : (addon?.layoutPreset ?? 'main-rail')
          }
          primary={primaryContent}
          rail={
            hideContextRail || !isWorldInstalled || addon?.layoutPreset === 'full-ledger'
              ? undefined
              : contextRail
          }
        />
      </div>
    </div>
  );
}
