import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, BarChart3, Columns3, Plus, Send, Wallet } from 'lucide-react';
import {
  getWorkflowsForWorld,
  getWorldBySlug,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../../app/world/universeRegistry';
import { craftApi } from '../../app/providers/apiClient';
import { craftKernel } from '../../kernel/addons';
import type { NexusEventRecord, WorkItemRecord } from '../../kernel/types';
import { CraftButton } from '../../components/primitives/CraftPrimitives';

const KANBAN_COLUMNS: Array<{
  status: WorkItemRecord['status'];
  label: string;
  accent: string;
}> = [
  { status: 'open', label: 'Queued / Open', accent: '#81858D' },
  { status: 'in_progress', label: 'In Progress', accent: '#FF6A24' },
  { status: 'done', label: 'Shipped / Done', accent: '#D9F04A' },
];

interface WorldKanbanBoardProps {
  world: UniverseWorldMeta;
  workspaceId: string;
  items: WorkItemRecord[];
  onNotify: (msg: string) => void;
  onNavigateWorld: (slug: WorldSlug) => void;
}

export function WorldKanbanBoard({
  world,
  workspaceId,
  items,
  onNotify,
  onNavigateWorld,
}: WorldKanbanBoardProps) {
  const queryClient = useQueryClient();
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<WorkItemRecord['priority']>('high');

  const worldItems = useMemo(
    () => items.filter((item) => item.destinationSlug === world.slug),
    [items, world.slug]
  );

  const primaryNeighbor = world.neighborRelationships[0] ?? 'headquarters';
  const neighborMeta = getWorldBySlug(primaryNeighbor);
  const defaultWorkflowCode = getWorkflowsForWorld(world.slug)[0]?.code ?? 'A';

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: WorkItemRecord['status'] }) =>
      craftApi.updateWorkItemStatus(id, status),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['work-items'] });
      onNotify(`Moved work item to ${vars.status.replace('_', ' ')}`);
    },
    onError: (err: Error) => onNotify(`Stage update failed: ${err.message}`),
  });

  const createMutation = useMutation({
    mutationFn: (title: string) =>
      craftApi.createWorkItem({
        workspaceId,
        destinationSlug: world.slug,
        title,
        kind: 'task',
        priority: newPriority,
        assignee: 'Workspace Operator',
      }),
    onSuccess: (res) => {
      setNewTitle('');
      void queryClient.invalidateQueries({ queryKey: ['work-items'] });
      void queryClient.invalidateQueries({ queryKey: ['meta'] });
      onNotify(`Added "${res.item.title}" to ${world.name} board`);
    },
    onError: (err: Error) => onNotify(`Could not create item: ${err.message}`),
  });

  const handoffMutation = useMutation({
    mutationFn: (id: string) =>
      craftApi.handoffWorkItem(id, {
        toWorldSlug: primaryNeighbor,
        workspaceId,
        workflowCode: defaultWorkflowCode,
        note: `Dispatched from ${world.name} Kanban board`,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['work-items'] });
      void queryClient.invalidateQueries({ queryKey: ['nexus-events'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      onNotify(`Handed off item → ${neighborMeta?.name ?? primaryNeighbor}`);
    },
    onError: (err: Error) => onNotify(`Handoff failed: ${err.message}`),
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    createMutation.mutate(trimmed);
  };

  return (
    <section className="space-y-4" data-testid={`world-kanban-${world.slug}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-extrabold text-[var(--craft-text)] flex items-center gap-2">
            <Columns3 className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
            <span>{world.name} Live Stage Board</span>
          </h3>
          <p className="font-mono text-[11px] text-[var(--craft-muted)]">
            Move items across execution gates or hand off directly to {neighborMeta?.name ?? primaryNeighbor} (SQLite synced)
          </p>
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={`Add ${world.name} task…`}
            className="px-2.5 py-1.5 text-xs bg-[var(--craft-surface)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] focus:outline-none focus:border-[#FF6A24] min-w-[180px]"
          />
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as WorkItemRecord['priority'])}
            aria-label="Priority"
            className="px-2 py-1.5 text-xs font-mono bg-[var(--craft-surface)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]"
          >
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <CraftButton type="submit" variant="acid" size="sm" disabled={createMutation.isPending}>
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add</span>
          </CraftButton>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {KANBAN_COLUMNS.map((col, colIdx) => {
          const colItems = worldItems.filter((item) => item.status === col.status);
          return (
            <div
              key={col.status}
              className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface-alt)] flex flex-col min-h-[220px]"
            >
              <div className="px-3 py-2 border-b-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-[var(--craft-text)] flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 inline-block border border-[#17191E]"
                    style={{ backgroundColor: col.accent }}
                    aria-hidden="true"
                  />
                  {col.label}
                </span>
                <span className="font-mono text-[11px] font-bold text-[var(--craft-muted)] tabular-nums">
                  {colItems.length}
                </span>
              </div>

              <div className="p-2.5 space-y-2.5 flex-1">
                {colItems.length === 0 ? (
                  <p className="font-mono text-[10.5px] text-[var(--craft-muted)] py-6 text-center">
                    No cards in stage
                  </p>
                ) : (
                  colItems.map((item) => {
                    const prevStatus = colIdx > 0 ? KANBAN_COLUMNS[colIdx - 1].status : null;
                    const nextStatus =
                      colIdx < KANBAN_COLUMNS.length - 1 ? KANBAN_COLUMNS[colIdx + 1].status : null;

                    return (
                      <article
                        key={item.id}
                        className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-2.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-display text-xs font-extrabold text-[var(--craft-text)] leading-snug">
                            {item.title}
                          </h4>
                          <span
                            className={`font-mono text-[9.5px] font-extrabold uppercase px-1.5 py-0.5 shrink-0 border border-[#17191E] ${
                              item.priority === 'urgent'
                                ? 'bg-[#FF6A24] text-[#17191E]'
                                : item.priority === 'high'
                                  ? 'bg-[#FFD056] text-[#17191E]'
                                  : 'bg-[var(--craft-surface-alt)] text-[var(--craft-muted)]'
                            }`}
                          >
                            {item.priority}
                          </span>
                        </div>

                        <div className="font-mono text-[10px] text-[var(--craft-muted)] flex items-center justify-between gap-1">
                          <span className="truncate">{item.assignee || 'Unassigned'}</span>
                          <span className="uppercase">{item.kind}</span>
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-[var(--craft-border)]/20">
                          <div className="flex items-center gap-1">
                            {prevStatus && (
                              <button
                                type="button"
                                onClick={() => statusMutation.mutate({ id: item.id, status: prevStatus })}
                                title={`Move back to ${prevStatus}`}
                                className="p-1 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] hover:bg-[#FF6A24] hover:text-[#17191E] text-[var(--craft-text)] cursor-pointer"
                              >
                                <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                              </button>
                            )}
                            {nextStatus && (
                              <button
                                type="button"
                                onClick={() => statusMutation.mutate({ id: item.id, status: nextStatus })}
                                title={`Advance to ${nextStatus}`}
                                className="p-1 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] hover:bg-[#D9F04A] hover:text-[#17191E] text-[var(--craft-text)] cursor-pointer"
                              >
                                <ArrowRight className="w-3 h-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handoffMutation.mutate(item.id)}
                            disabled={handoffMutation.isPending}
                            title={`Handoff to ${neighborMeta?.name ?? primaryNeighbor}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] hover:bg-[#FF6A24] hover:text-[#17191E] text-[var(--craft-text)] cursor-pointer"
                          >
                            <Send className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>Handoff</span>
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {neighborMeta && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => onNavigateWorld(neighborMeta.slug)}
            className="font-mono text-[11px] font-bold text-[#FF6A24] hover:underline cursor-pointer"
          >
            Jump to linked bridge → {neighborMeta.number} {neighborMeta.name}
          </button>
        </div>
      )}
    </section>
  );
}

interface WorldLedgerVisualizerProps {
  world: UniverseWorldMeta;
  workspaceId: string;
}

export function WorldLedgerVisualizer({ world, workspaceId }: WorldLedgerVisualizerProps) {
  const addon = craftKernel.getAddonByWorldSlug(world.slug);

  const numericTarget = useMemo(() => {
    const models = addon?.models ?? [];
    for (const model of models) {
      const numericField = Object.entries(model.fields).find(
        ([, field]) => field.type === 'currency' || field.type === 'integer'
      );
      if (numericField) {
        return {
          model,
          valueKey: numericField[0],
          isCurrency: numericField[1].type === 'currency',
          valueLabel: numericField[1].label,
        };
      }
    }
    return null;
  }, [addon]);

  const recordsQuery = useQuery({
    queryKey: ['orm-ledger', numericTarget?.model.name, workspaceId],
    queryFn: () =>
      numericTarget
        ? craftApi.ormSearch(numericTarget.model.name, { workspaceId })
        : Promise.resolve({ records: [] }),
    enabled: Boolean(numericTarget),
  });

  const rows = useMemo(() => {
    if (!numericTarget) return [];
    const recs = recordsQuery.data?.records ?? [];
    const recNameKey = numericTarget.model.recName;
    return recs.map((r) => {
      const rawField = r[numericTarget.valueKey];
      const cleaned =
        typeof rawField === 'number'
          ? rawField
          : Number.parseFloat(String(rawField ?? '0').replace(/[^0-9.-]/g, ''));
      const val = Number.isFinite(cleaned) ? cleaned : 0;
      const primary =
        (recNameKey ? r[recNameKey] : undefined) ??
        r.name ??
        r.title ??
        r.code ??
        r.id ??
        'Record';
      const secondary =
        r.customer ?? r.vendor ?? r.account ?? r.owner ?? r.department ?? r.category ?? null;
      const label =
        secondary && String(secondary) !== String(primary)
          ? `${String(primary)} · ${String(secondary)}`
          : String(primary);
      const state = String(r.state ?? r.status ?? 'active');
      return { id: String(r.id), label, val, state };
    });
  }, [numericTarget, recordsQuery.data?.records]);

  const total = useMemo(() => rows.reduce((acc, r) => acc + r.val, 0), [rows]);
  const maxVal = useMemo(() => Math.max(1, ...rows.map((r) => r.val)), [rows]);

  const formatMetric = (v: number) =>
    numericTarget?.isCurrency
      ? `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
      : v.toLocaleString('en-US', { maximumFractionDigits: 1 });

  if (!numericTarget) {
    return (
      <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 font-mono text-xs text-[var(--craft-muted)]">
        No numeric ledger model registered for {world.name}. Switch to Stage Board or Analytics view.
      </div>
    );
  }

  return (
    <section className="space-y-4" data-testid={`world-ledger-${world.slug}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-extrabold text-[var(--craft-text)] flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
            <span>{numericTarget.model.label} — Live Allocation Ledger</span>
          </h3>
          <p className="font-mono text-[11px] text-[var(--craft-muted)]">
            Backed by SQLite ORM table `{numericTarget.model.name}` · Metric: {numericTarget.valueLabel}
          </p>
        </div>
        <div className="px-3 py-1.5 border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] font-mono text-xs tabular-nums">
          <span className="text-[var(--craft-muted)] mr-2">TOTAL:</span>
          <strong className="text-[#FF6A24] text-sm">{formatMetric(total)}</strong>
        </div>
      </div>

      <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]/20">
        {rows.length === 0 ? (
          <div className="p-6 text-center font-mono text-xs text-[var(--craft-muted)]">
            No ledger entries recorded yet in {numericTarget.model.label}.
          </div>
        ) : (
          rows.map((row) => {
            const pct = Math.max(4, Math.round((row.val / maxVal) * 100));
            return (
              <div key={row.id} className="p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-display font-bold text-[var(--craft-text)] truncate">
                    {row.label}
                  </span>
                  <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                    <span className="text-[10px] uppercase px-1.5 py-0.5 border border-[var(--craft-border)]/50 text-[var(--craft-muted)]">
                      {row.state}
                    </span>
                    <span className="font-extrabold text-[var(--craft-text)]">
                      {formatMetric(row.val)}
                    </span>
                  </div>
                </div>
                <div className="w-full h-2.5 bg-[var(--craft-surface-alt)] border border-[var(--craft-border)]/50 overflow-hidden">
                  <div
                    className="h-full bg-[#FF6A24] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

interface WorldAnalyticsMatrixProps {
  world: UniverseWorldMeta;
  items: WorkItemRecord[];
  nexusEvents: NexusEventRecord[];
  onNavigateWorld: (slug: WorldSlug) => void;
}

export function WorldAnalyticsMatrix({
  world,
  items,
  nexusEvents,
  onNavigateWorld,
}: WorldAnalyticsMatrixProps) {
  const worldItems = useMemo(
    () => items.filter((i) => i.destinationSlug === world.slug),
    [items, world.slug]
  );

  const stageCounts = useMemo(
    () =>
      KANBAN_COLUMNS.map((col) => ({
        label: col.label.split(' ')[0],
        count: worldItems.filter((i) => i.status === col.status).length,
        color: col.accent,
      })),
    [worldItems]
  );

  const maxStage = Math.max(1, ...stageCounts.map((s) => s.count));

  const bridgeActivity = useMemo(
    () =>
      world.neighborRelationships.map((neighborSlug) => {
        const meta = getWorldBySlug(neighborSlug);
        const pulseCount = nexusEvents.filter(
          (ev) =>
            (ev.fromWorldSlug === world.slug && ev.toWorldSlug === neighborSlug) ||
            (ev.fromWorldSlug === neighborSlug && ev.toWorldSlug === world.slug)
        ).length;
        return {
          slug: neighborSlug,
          label: meta ? `${meta.number} ${meta.name}` : neighborSlug,
          pulseCount,
        };
      }),
    [world.slug, world.neighborRelationships, nexusEvents]
  );

  return (
    <section className="space-y-4" data-testid={`world-analytics-${world.slug}`}>
      <div>
        <h3 className="font-display text-base font-extrabold text-[var(--craft-text)] flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#FF6A24]" aria-hidden="true" />
          <span>{world.name} Telemetry & Bridge Matrix</span>
        </h3>
        <p className="font-mono text-[11px] text-[var(--craft-muted)]">
          Pure-SVG live distribution computed from SQLite work items and Nexus bridge events
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Pure SVG Stage Distribution Chart */}
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
          <div className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-[var(--craft-muted)]">
            Work Item Stage Distribution
          </div>
          <svg
            viewBox="0 0 360 156"
            className="w-full h-auto block"
            role="img"
            aria-label="Work item distribution by stage"
          >
            {stageCounts.map((stage, idx) => {
              const y = 14 + idx * 34;
              const barW = Math.max(10, Math.round((stage.count / maxStage) * 200));
              return (
                <g key={stage.label}>
                  <text
                    x="4"
                    y={y + 15}
                    fill="currentColor"
                    className="text-[var(--craft-text)]"
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {stage.label}
                  </text>
                  <rect
                    x="92"
                    y={y + 2}
                    width="206"
                    height="18"
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.22"
                    strokeWidth="1.2"
                  />
                  <rect
                    x="92"
                    y={y + 2}
                    width={barW}
                    height="18"
                    fill={stage.color}
                    stroke="#17191E"
                    strokeWidth="1.5"
                  />
                  <text
                    x="312"
                    y={y + 15}
                    fill="currentColor"
                    className="text-[var(--craft-text)]"
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="11"
                    fontWeight="800"
                  >
                    {stage.count}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Cross-World Bridge Throughput Matrix */}
        <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
          <div className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-[var(--craft-muted)]">
            Connected World Bridge Throughput
          </div>
          <div className="divide-y divide-[var(--craft-border)]/20">
            {bridgeActivity.map((bridge) => (
              <div
                key={bridge.slug}
                className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => onNavigateWorld(bridge.slug)}
                  className="font-display text-xs font-bold text-[var(--craft-text)] hover:text-[#FF6A24] text-left cursor-pointer"
                >
                  {bridge.label}
                </button>
                <span className="font-mono text-[11px] font-extrabold tabular-nums px-2 py-0.5 border border-[var(--craft-border)] bg-[var(--craft-surface-alt)] text-[var(--craft-text)]">
                  {bridge.pulseCount} pulses
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
