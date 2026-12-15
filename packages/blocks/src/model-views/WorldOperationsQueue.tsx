import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { craftKernel } from '@craft/addons';
import {
  getWorldBySlug,
  UNIVERSE_WORLDS,
  type OrmRecord,
  type UniverseWorldMeta,
  type WorkItemRecord,
} from '@craft/kernel';
import { craftQueryKeys, useCraftSdk } from '@craft/sdk';
import { CraftButton, CraftSearchInput, CraftSelect, SectionHeader } from '@craft/ui';
import { ModelFormDialog } from './ModelFormDialog';

export interface WorldOperationsQueueProps {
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
  const sdk = useCraftSdk();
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
    qc.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
    qc.invalidateQueries({ queryKey: craftQueryKeys.workItems.all });
    qc.invalidateQueries({ queryKey: craftQueryKeys.nexus.all });
    qc.invalidateQueries({ queryKey: craftQueryKeys.notifications.all });
    qc.invalidateQueries({ queryKey: craftQueryKeys.orm.model('craft.work_item') });
    qc.invalidateQueries({ queryKey: craftQueryKeys.meta() });
  };

  // A change the server refused is reported.
  //
  // It used to be silent, so the button stopped turning and nothing
  // changed, with no message saying why.
  const reportFailure = (err: unknown) => {
    onNotify?.(err instanceof Error ? err.message : 'The change could not be made.');
  };

  const createMut = useMutation({
    mutationFn: (vals: Record<string, string | number | boolean>) =>
      sdk.workItems.create({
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
    onError: reportFailure,
  });

  const updateMut = useMutation({
    mutationFn: (args: {
      id: string;
      patch: Omit<Parameters<typeof sdk.workItems.update>[1], 'workspaceId'>;
    }) => sdk.workItems.update(args.id, { ...args.patch, workspaceId }),
    onSuccess: () => {
      invalidate();
      setDialogOpen(false);
    },
    onError: reportFailure,
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => sdk.workItems.delete(id, workspaceId),
    onSuccess: () => {
      invalidate();
      onNotify('Work item removed from SQLite.');
    },
    onError: reportFailure,
  });

  const handoffMut = useMutation({
    mutationFn: (args: { id: string; toWorldSlug: string }) =>
      sdk.workItems.handoff(args.id, {
        toWorldSlug: args.toWorldSlug,
        workspaceId,
        workflowCode: world.slug === 'commerce-harbor' ? 'B' : 'A',
      }),
    onSuccess: (res) => {
      invalidate();
      const target = getWorldBySlug(res.item.destinationSlug);
      onNotify(`Handed off to ${target?.name ?? res.item.destinationSlug} · Nexus pulse recorded.`);
    },
    onError: reportFailure,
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
            <CraftSearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search queue…"
              ariaLabel="Search queue"
              className="w-48"
            />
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
            className={`px-2.5 py-1.5 border rounded-[3px] cursor-pointer whitespace-nowrap transition-colors ${
              statusFilter === val
                ? 'bg-ink text-warm border-ink dark:bg-signal dark:text-ink dark:border-signal'
                : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/45 hover:border-signal'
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
            const statusBg =
              item.status === 'done'
                ? 'bg-acid'
                : item.status === 'in_progress'
                  ? 'bg-signal'
                  : 'bg-[var(--craft-surface-alt)]';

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
                    className={`w-5 h-5 mt-0.5 border-[1.5px] border-[var(--craft-border)] rounded-[2px] shrink-0 flex items-center justify-center cursor-pointer ${statusBg}`}
                  >
                    {item.status === 'done' ? (
                      <span className="text-[11px] font-bold text-ink">✓</span>
                    ) : item.status === 'in_progress' ? (
                      <span className="w-2 h-2 bg-ink block" />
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
                      <span
                        className={
                          item.priority === 'urgent' || item.priority === 'high'
                            ? 'text-rust dark:text-signal font-bold'
                            : ''
                        }
                      >
                        {item.priority}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.assignee}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0 pl-8 xl:pl-0">
                  <CraftSelect
                    controlSize="sm"
                    mono
                    aria-label={`Handoff target for ${item.title}`}
                    value={targetSlug}
                    onChange={(e) =>
                      setHandoffTarget((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    className="w-auto min-w-[160px]"
                    options={neighborSlugs.map((slug) => {
                      const w = getWorldBySlug(slug);
                      return { value: slug, label: `→ ${w ? `${w.number} ${w.name}` : slug}` };
                    })}
                  />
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
                    className="p-1.5 border border-[var(--craft-border)]/45 rounded-[3px] hover:bg-ink hover:text-warm cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => deleteMut.mutate(item.id)}
                    className="p-1.5 border border-[var(--craft-border)]/45 rounded-[3px] hover:bg-rust hover:text-warm cursor-pointer"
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
        <div className="flex items-center gap-2 flex-wrap font-mono text-xs text-[var(--craft-muted)]">
          <span>Connected Worlds:</span>
          {neighborSlugs.slice(0, 4).map((slug) => {
            const w = getWorldBySlug(slug);
            return (
              <button
                key={slug}
                type="button"
                onClick={() => onNavigateWorld(slug)}
                className="underline decoration-signal underline-offset-2 hover:text-[var(--craft-text)] cursor-pointer"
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
        defaults={{
          destination_slug: world.slug,
          status: 'open',
          priority: 'normal',
          kind: 'task',
        }}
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
