import React, { useEffect, useMemo, useState } from 'react';
import {
  getWorkflowsForWorld,
  getWorldBySlug,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../../app/world/universeRegistry';
import { craftKernel } from '../../kernel/addons';
import type { HealthStatus, MetaInfo, ViewSpec, WorkItemRecord } from '../../kernel/types';
import { SegmentedTabs, type SegmentedTabItem } from '../../components/clm/SegmentedTabs';
import { SplitWorkspaceLayout } from '../../components/clm/SplitWorkspaceLayout';
import { ModelCardGridView } from '../../components/model-views/ModelCardGridView';
import { ModelListView } from '../../components/model-views/ModelListView';
import { WorldOperationsQueue } from '../../components/model-views/WorldOperationsQueue';
import { CraftButton } from '../../components/primitives/CraftPrimitives';
import { WorldWidgetRenderer } from './WorldWidgets';

interface WorldAddonRendererProps {
  world: UniverseWorldMeta;
  workspaceId: string;
  items: WorkItemRecord[];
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
}

export function WorldAddonRenderer({
  world,
  workspaceId,
  items,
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
}: WorldAddonRendererProps) {
  const addon = craftKernel.getAddonByWorldSlug(world.slug);
  const views = addon?.views ?? [];

  const worldQueueCount = useMemo(
    () => items.filter((i) => i.destinationSlug === world.slug).length,
    [items, world.slug]
  );

  // Build segmented tabs when an Add-On declares wing-linked views (e.g. HQ 4 wings, Harbor 3 wings)
  const hasWingViews = views.some((v) => Boolean(v.wingId));
  const [localTab, setLocalTab] = useState<string>(
    activeWing ?? views[0]?.wingId ?? views[0]?.id ?? 'queue'
  );

  useEffect(() => {
    if (activeWing) {
      setLocalTab(activeWing);
    } else {
      setLocalTab(views[0]?.wingId ?? views[0]?.id ?? 'queue');
    }
  }, [world.slug, activeWing, views]);

  const handleTabChange = (tabId: string) => {
    setLocalTab(tabId);
    if (onSelectWing && hasWingViews) {
      onSelectWing(tabId);
    }
  };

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
          health={health}
          meta={meta}
          isHealthError={isHealthError}
          isHealthFetching={isHealthFetching}
          onRefreshHealth={onRefreshHealth}
          onNavigateWorld={onNavigateWorld}
          onTraceWorkflow={onTraceWorkflow}
        />
      );
    }
    return null;
  };

  const tabItems: SegmentedTabItem[] = useMemo(() => {
    if (!hasWingViews) return [];
    const mapped: SegmentedTabItem[] = views.map((v) => ({
      id: v.wingId ?? v.id,
      label: v.title,
    }));
    if (world.slug === 'commerce-harbor') {
      mapped.push({ id: 'fulfillment', label: 'Fulfillment Queue', count: worldQueueCount });
    } else if (addon?.showWorldQueue) {
      mapped.push({ id: 'queue', label: 'Live Queue', count: worldQueueCount });
    }
    return mapped;
  }, [hasWingViews, views, world.slug, addon?.showWorldQueue, worldQueueCount]);

  const primaryContent = hasWingViews ? (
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
      ) : (
        views
          .filter((v) => (v.wingId ?? v.id) === localTab)
          .map((v) => renderSingleView(v))
      )}
    </div>
  ) : (
    <div className="space-y-8">
      {views.map((v) => renderSingleView(v))}
      {addon?.showWorldQueue && world.slug !== 'mission-yard' ? (
        <WorldOperationsQueue
          world={world}
          workspaceId={workspaceId}
          items={items}
          onNotify={onNotify}
          onNavigateWorld={(slug) => onNavigateWorld(slug as WorldSlug)}
        />
      ) : null}
    </div>
  );

  const workflows = getWorkflowsForWorld(world.slug);

  const contextRail = (
    <div className="space-y-4">
      <section className="bg-[#FAF8F2] border-[1.5px] border-[#17191E] p-4 craft-ink-shadow-sm space-y-2.5">
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#C94D2B]">
          Plug-and-Play Add-On
        </div>
        <div className="font-display font-bold text-base text-[#17191E]">
          {addon?.name ?? world.name}
        </div>
        <dl className="grid grid-cols-2 gap-y-1.5 text-xs font-mono pt-2 border-t border-[#17191E]/15 tabular-nums">
          <dt className="text-[#81858D]">Add-On ID</dt>
          <dd className="text-right text-[#17191E]">{addon?.id ?? 'core'}</dd>
          <dt className="text-[#81858D]">CLM Preset</dt>
          <dd className="text-right text-[#17191E]">{addon?.layoutPreset ?? 'main-rail'}</dd>
          <dt className="text-[#81858D]">ORM Models</dt>
          <dd className="text-right text-[#17191E]">{addon?.models?.length ?? 0}</dd>
          <dt className="text-[#81858D]">Live Queue</dt>
          <dd className="text-right font-bold text-[#C94D2B]">{worldQueueCount} items</dd>
        </dl>
      </section>

      <section className="bg-[#FAF8F2] border-[1.5px] border-[#17191E] p-4 space-y-2.5">
        <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#17191E]">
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
                className="px-2.5 py-1 text-xs font-mono bg-[#F1EEE6] border border-[#17191E] hover:bg-[#D9F04A] transition-colors cursor-pointer"
              >
                {n ? `${n.number} ${n.name}` : slug}
              </button>
            );
          })}
        </div>
      </section>

      {workflows.length > 0 ? (
        <section className="bg-[#FAF8F2] border-[1.5px] border-[#17191E] p-4 space-y-2.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#17191E]">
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
    <SplitWorkspaceLayout
      preset={addon?.layoutPreset ?? 'main-rail'}
      primary={primaryContent}
      rail={addon?.layoutPreset === 'full-ledger' ? undefined : contextRail}
    />
  );
}
