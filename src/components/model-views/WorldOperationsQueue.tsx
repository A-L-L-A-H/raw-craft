import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { craftApi } from '../../app/providers/apiClient';
import { getWorldBySlug, UNIVERSE_WORLDS, type UniverseWorldMeta } from '../../app/world/universeRegistry';
import { craftKernel } from '../../kernel/addons';
import type { OrmRecord, WorkItemRecord } from '../../kernel/types';
import { SectionHeader } from '../clm/SectionHeader';
import { CraftButton } from '../primitives/CraftPrimitives';
import { ModelFormDialog } from './ModelFormDialog';

interface WorldOperationsQueueProps {
  world: UniverseWorldMeta;
  workspaceId: string;
  items: WorkItemRecord[];
  onNotify: (msg: string) => void;
  onNavigateWorld?: (slug: string) => void;
}

export function WorldOperationsQueue({
  world,
  workspaceId,
  items,
  onNotify,
  onNavigateWorld,
}: WorldOperationsQueueProps) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'in_progress' | 'done'>('all');
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WorkItemRecord | null>(null);
  const [handoffTarget, setHandoffTarget] = useState<Record<string, string>>({});

  const workModel = craftKernel.getModel('craft.work_item')!;
  const neighborSlugs = useMemo(() => {
    const preferred = world.neighborRelationships.filter((s) => s !== world.slug);
    return preferred.length > 0
      ? preferred
      : UNIVERSE_WORLDS.filter((w) => w.slug !== world.slug)
          .slice(0, 6)
          .map((w) => w.slug);
  }, [world]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['work-items'] });
    qc.invalidateQueries({ queryKey: ['nexus-events'] });
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['orm', 'craft.work_item'] });
    qc.invalidateQueries({ queryKey: ['meta'] });
  };

  const createMut = useMutation({
    mutationFn: (vals: Record<string, string | number | boolean>) =>
      craftApi.createWorkItem({
        workspaceId,
        destinationSlug: String(vals.destination_slug || world.slug),
        title: String(vals.title),
        kind: String(vals.kind || 'task') as WorkItemRecord['kind'],
        priority: String(vals.priority || 'normal') as WorkItemRecord['priority'],
        assignee: String(vals.assignee || 'Mina K.'),
      }),
    onSuccess: () => {
      invalidate();
      setDialogOpen(false);
      onNotify(`Work item created in ${world.name}.`);
    },
  });

  const updateMut = useMutation({
    mutationFn: (args: { id: string; patch: Parameters<typeof craftApi.updateWorkItem>[1] }) =>
      craftApi.updateWorkItem(args.id, { ...args.patch, workspaceId }),
    onSuccess: () => {
      invalidate();
      setDialogOpen(false);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => craftApi.deleteWorkItem(id, workspaceId),
    onSuccess: () => {
      invalidate();
      onNotify('Work item removed from SQLite.');
    },
  });

  const handoffMut = useMutation({
    mutationFn: (args: { id: string; toWorldSlug: string }) =>
      craftApi.handoffWorkItem(args.id, {
        toWorldSlug: args.toWorldSlug,
        workspaceId,
        workflowCode: world.slug === 'commerce-harbor' ? 'B' : 'A',
      }),
    onSuccess: (res) => {
      invalidate();
      const target = getWorldBySlug(res.item.destinationSlug);
      onNotify(`Handed off to ${target?.name ?? res.item.destinationSlug} · Nexus pulse recorded.`);
    },
  });

  const worldItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (item.destinationSlug !== world.slug) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.assignee.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, world.slug, statusFilter, query]);

  return (
    <section className="space-y-4">
      <SectionHeader
        title={`${world.name} Live Queue`}
        subtitle="SQLite deliverables · inline edit · atomic cross-world handoff"
        actions={
          <>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--craft-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search queue…"
                className="pl-8 pr-3 py-1.5 text-xs bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] rounded-[3px] w-44 focus:outline-none focus:ring-2 focus:ring-[#FF6A24]"
              />
            </div>
            <CraftButton
              variant="primary"
              size="sm"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Item</span>
            </CraftButton>
          </>
        }
      />

      <div className="flex items-center gap-1.5 flex-wrap font-mono text-xs">
        {(
          [
            ['all', 'All'],
            ['open', 'Open'],
            ['in_progress', 'In Progress'],
            ['done', 'Done'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setStatusFilter(val)}
            className={`px-2.5 py-1 border rounded-[3px] cursor-pointer whitespace-nowrap ${
              statusFilter === val
                ? 'bg-[#17191E] text-[#FAF8F2] border-[#17191E] dark:bg-[#FF6A24] dark:text-[#17191E] dark:border-[#FF6A24]'
                : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/45 hover:border-[#FF6A24]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]/20">
        {worldItems.length === 0 ? (
          <div className="p-6 text-center text-sm text-[var(--craft-muted)]">
            No items in {world.name} match this filter. Create one above to persist in SQLite.
          </div>
        ) : (
          worldItems.map((item) => {
            const targetSlug = handoffTarget[item.id] ?? neighborSlugs[0] ?? 'mission-yard';
            const nextStatus =
              item.status === 'open'
                ? 'in_progress'
                : item.status === 'in_progress'
                  ? 'done'
                  : 'open';

            return (
              <div
                key={item.id}
                className="p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 hover:bg-[var(--craft-surface-alt)] transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    aria-label={`Advance status for ${item.title}`}
                    onClick={() =>
                      updateMut.mutate(
                        { id: item.id, patch: { status: nextStatus } },
                        { onSuccess: () => onNotify(`Status → ${nextStatus.replace('_', ' ')}`) }
                      )
                    }
                    className="w-5 h-5 mt-0.5 border-[1.5px] border-[var(--craft-border)] rounded-[2px] shrink-0 flex items-center justify-center cursor-pointer"
                    style={{
                      backgroundColor:
                        item.status === 'done'
                          ? '#D9F04A'
                          : item.status === 'in_progress'
                            ? '#FF6A24'
                            : 'var(--craft-surface-alt)',
                    }}
                  >
                    {item.status === 'done' ? (
                      <span className="text-[11px] font-bold text-[#17191E]">✓</span>
                    ) : item.status === 'in_progress' ? (
                      <span className="w-2 h-2 bg-[#17191E] block" />
                    ) : null}
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold text-[var(--craft-text)] ${
                        item.status === 'done' ? 'line-through opacity-60' : ''
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="font-mono text-xs text-[var(--craft-muted)] flex items-center gap-1.5 flex-wrap">
                      <span>{item.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.kind}</span>
                      <span aria-hidden="true">·</span>
                      <span className={item.priority === 'urgent' || item.priority === 'high' ? 'text-[#C94D2B] dark:text-[#FF6A24] font-bold' : ''}>
                        {item.priority}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.assignee}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0 pl-8 xl:pl-0">
                  <select
                    aria-label={`Handoff target for ${item.title}`}
                    value={targetSlug}
                    onChange={(e) =>
                      setHandoffTarget((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    className="px-2 py-1 text-xs font-mono bg-[#F1EEE6] text-[#17191E] border border-[#17191E]/50 rounded-[3px]"
                  >
                    {neighborSlugs.map((slug) => {
                      const w = getWorldBySlug(slug);
                      return (
                        <option key={slug} value={slug}>
                          → {w ? `${w.number} ${w.name}` : slug}
                        </option>
                      );
                    })}
                  </select>
                  <CraftButton
                    size="sm"
                    variant="ink"
                    disabled={handoffMut.isPending}
                    onClick={() => handoffMut.mutate({ id: item.id, toWorldSlug: targetSlug })}
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                    <span>Hand Off</span>
                  </CraftButton>
                  <button
                    type="button"
                    aria-label={`Edit ${item.title}`}
                    onClick={() => {
                      setEditing(item);
                      setDialogOpen(true);
                    }}
                    className="p-1.5 border border-[#17191E]/35 rounded-[3px] hover:bg-[#17191E] hover:text-[#FAF8F2] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => deleteMut.mutate(item.id)}
                    className="p-1.5 border border-[#17191E]/35 rounded-[3px] hover:bg-[#C94D2B] hover:text-[#FAF8F2] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {onNavigateWorld && neighborSlugs.length > 0 ? (
        <div className="flex items-center gap-2 flex-wrap font-mono text-xs text-[#20232A]/75">
          <span>Connected Worlds:</span>
          {neighborSlugs.slice(0, 4).map((slug) => {
            const w = getWorldBySlug(slug);
            return (
              <button
                key={slug}
                type="button"
                onClick={() => onNavigateWorld(slug)}
                className="underline decoration-[#FF6A24] underline-offset-2 hover:text-[#17191E] cursor-pointer"
              >
                {w ? `${w.number} ${w.name}` : slug}
              </button>
            );
          })}
        </div>
      ) : null}

      <ModelFormDialog
        open={dialogOpen}
        model={workModel}
        initialRecord={
          editing
            ? ({
                id: editing.id,
                created_at: editing.createdAt,
                updated_at: editing.createdAt,
                destination_slug: editing.destinationSlug,
                title: editing.title,
                kind: editing.kind,
                status: editing.status,
                priority: editing.priority,
                assignee: editing.assignee,
              } as OrmRecord)
            : null
        }
        defaults={{ destination_slug: world.slug, status: 'open', priority: 'normal', kind: 'task' }}
        isSubmitting={createMut.isPending || updateMut.isPending}
        onClose={() => setDialogOpen(false)}
        onSubmit={(vals) => {
          if (editing) {
            updateMut.mutate(
              {
                id: editing.id,
                patch: {
                  title: String(vals.title),
                  status: String(vals.status) as WorkItemRecord['status'],
                  priority: String(vals.priority) as WorkItemRecord['priority'],
                  kind: String(vals.kind) as WorkItemRecord['kind'],
                  assignee: String(vals.assignee),
                  destinationSlug: String(vals.destination_slug),
                },
              },
              { onSuccess: () => onNotify('Work item updated in SQLite.') }
            );
          } else {
            createMut.mutate(vals);
          }
        }}
      />
    </section>
  );
}
