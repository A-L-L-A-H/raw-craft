import React, { useEffect, useMemo, useState } from 'react';
import { Radio, Send } from 'lucide-react';
import {
  getWorkflowsForWorld,
  getWorldBySlug,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../../app/world/universeRegistry';
import { craftKernel } from '../../kernel/addons';
import type {
  HealthStatus,
  MetaInfo,
  NexusEventRecord,
  ViewSpec,
  WorkItemRecord,
} from '../../kernel/types';
import { SegmentedTabs, type SegmentedTabItem } from '../../components/clm/SegmentedTabs';
import { SplitWorkspaceLayout } from '../../components/clm/SplitWorkspaceLayout';
import { WorldKpiStrip, type WorldKpiMetric } from '../../components/clm/WorldKpiStrip';
import { ModelCardGridView } from '../../components/model-views/ModelCardGridView';
import { ModelListView } from '../../components/model-views/ModelListView';
import { WorldOperationsQueue } from '../../components/model-views/WorldOperationsQueue';
import { CraftButton } from '../../components/primitives/CraftPrimitives';
import { WorldWidgetRenderer } from './WorldWidgets';

interface WorldAddonRendererProps {
  world: UniverseWorldMeta;
  workspaceId: string;
  items: WorkItemRecord[];
  nexusEvents?: NexusEventRecord[];
  activeWing?: string;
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
  const defaultTabId = views[0]?.wingId ?? views[0]?.id ?? queueTabId;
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
    const mapped: SegmentedTabItem[] = views.map((v) => ({
      id: v.wingId ?? v.id,
      label: v.title,
    }));
    if (addon?.showWorldQueue) {
      mapped.push({
        id: queueTabId,
        label: world.slug === 'commerce-harbor' ? 'Fulfillment Queue' : 'Live Queue',
        count: worldQueueItems.length,
      });
    }
    const alreadyHasCharter = views.some((v) => v.widgetKey === 'world-domain-atlas');
    if (!alreadyHasCharter) {
      mapped.push({ id: 'charter', label: 'Domain Charter' });
    }
    return mapped;
  }, [views, addon?.showWorldQueue, queueTabId, world.slug, worldQueueItems.length]);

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
      {localTab === 'fulfillment' || localTab === 'queue' ? (
        <WorldOperationsQueue
          world={world}
          workspaceId={workspaceId}
          items={items}
          onNotify={onNotify}
          onNavigateWorld={(slug) => onNavigateWorld(slug as WorldSlug)}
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
    <div className="space-y-4">
      <section className="bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)] p-4 craft-ink-shadow-sm space-y-2.5">
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#C94D2B] dark:text-[#D9F04A]">
          Plug-and-Play Add-On
        </div>
        <div className="font-display font-bold text-base text-[var(--craft-text)]">
          {addon?.name ?? world.name}
        </div>
        <dl className="grid grid-cols-2 gap-y-1.5 text-xs font-mono pt-2 border-t border-[var(--craft-border)]/20 tabular-nums">
          <dt className="text-[var(--craft-muted)]">Add-On ID</dt>
          <dd className="text-right text-[var(--craft-text)]">{addon?.id ?? 'core'}</dd>
          <dt className="text-[var(--craft-muted)]">CLM Preset</dt>
          <dd className="text-right text-[var(--craft-text)]">{addon?.layoutPreset ?? 'main-rail'}</dd>
          <dt className="text-[var(--craft-muted)]">ORM Models</dt>
          <dd className="text-right text-[var(--craft-text)]">{addon?.models?.length ?? 0}</dd>
          <dt className="text-[var(--craft-muted)]">Live Queue</dt>
          <dd className="text-right font-bold text-[#C94D2B] dark:text-[#FF6A24]">
            {worldQueueItems.length} items
          </dd>
        </dl>
      </section>

      <section className="bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text)] flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
            <span>Live World Pulses</span>
          </div>
          <span className="font-mono text-[10px] text-[var(--craft-muted)] tabular-nums">
            {worldPulses.length}
          </span>
        </div>

        {worldPulses.length === 0 ? (
          <p className="text-xs text-[var(--craft-muted)] leading-relaxed">
            No pulses logged yet for {world.name}. Run an action or emit a live bridge sync below.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--craft-border)]/20">
            {worldPulses.slice(0, 3).map((ev) => (
              <li key={ev.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                <div className="font-mono text-[10px] font-bold text-[#C94D2B] dark:text-[#D9F04A]">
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

      <section className="bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)] p-4 space-y-2.5">
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text)]">
          Connected Bridges
        </div>
        <div className="flex flex-wrap gap-1.5">
          {world.neighborRelationships.map((slug) => {
            const n = getWorldBySlug(slug);
            return (
              <button
                key={slug}
                type="button"
                onClick={() => onNavigateWorld(slug)}
                className="px-2.5 py-1 text-xs font-mono bg-[var(--craft-surface)] text-[var(--craft-text)] border border-[var(--craft-border)] hover:bg-[#D9F04A] hover:text-[#17191E] transition-colors cursor-pointer"
              >
                {n ? `${n.number} ${n.name}` : slug}
              </button>
            );
          })}
        </div>
      </section>

      {workflows.length > 0 ? (
        <section className="bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)] p-4 space-y-2.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text)]">
            Workflow Traces
          </div>
          <div className="space-y-2">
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
    <div className="space-y-5">
      <WorldKpiStrip metrics={kpiMetrics} />
      <SplitWorkspaceLayout
        preset={addon?.layoutPreset ?? 'main-rail'}
        primary={primaryContent}
        rail={addon?.layoutPreset === 'full-ledger' ? undefined : contextRail}
      />
    </div>
  );
}
