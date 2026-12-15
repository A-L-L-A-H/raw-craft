import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { craftKernel } from '@craft/addons';
import { getWorldBySlug, type OrmRecord, type ViewSpec } from '@craft/kernel';
import {
  CraftButton,
  CraftConfirmDialog,
  CraftSearchInput,
  DataTable,
  SectionHeader,
} from '@craft/ui';
import { ModelFormDialog } from './ModelFormDialog';
import { RecordInspectorDrawer } from './RecordInspectorDrawer';
import {
  useModelAction,
  useModelCreate,
  useModelDelete,
  useModelRecords,
  useModelWrite,
} from './useOrmHooks';

export interface ModelListViewProps {
  view: ViewSpec;
  workspaceId: string;
  onNotify: (msg: string) => void;
}

export function ModelListView({ view, workspaceId, onNotify }: ModelListViewProps) {
  const model = view.model ? craftKernel.getModel(view.model) : undefined;
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<OrmRecord | null>(null);
  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<OrmRecord | null>(null);

  const { data, isLoading } = useModelRecords(model?.name, workspaceId, {
    search: search.trim() || undefined,
    filters:
      view.groupByField && groupFilter !== 'all'
        ? { [view.groupByField]: groupFilter }
        : undefined,
  });

  const createMut = useModelCreate(model?.name ?? '', workspaceId);
  const writeMut = useModelWrite(model?.name ?? '', workspaceId);
  const deleteMut = useModelDelete(model?.name ?? '', workspaceId);
  const actionMut = useModelAction(model?.name ?? '', workspaceId);

  // The records are kept as they are, so the memo that reads them is not
  // rebuilt on every render.
  //
  // The empty list was made anew every time, so the memo was never the
  // same twice — and the work it was there to avoid was done anyway.
  const records = useMemo(() => data?.records ?? [], [data?.records]);
  const inspectingRecord = useMemo(
    () => (inspectingId ? records.find((r) => r.id === inspectingId) ?? null : null),
    [records, inspectingId]
  );

  const columnKeys = useMemo(() => {
    if (!model) return [];
    return view.columns?.length ? [...view.columns] : Object.keys(model.fields).slice(0, 5);
  }, [model, view.columns]);

  if (!model) return null;

  const groupOptions = view.groupByField ? model.fields[view.groupByField]?.options ?? [] : [];
  const rowActions = (view.rowActions ?? [])
    .map((name) => model.actions?.find((a) => a.name === name))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const runActionOnRecord = (row: OrmRecord, actionName: string, actionLabel: string) => {
    actionMut.mutate(
      { id: row.id, action: actionName },
      {
        onSuccess: () =>
          onNotify(`${actionLabel} saved for ${String(row[model.recName] ?? row.id)}.`),
        onError: (e) => onNotify(e.message),
      }
    );
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    deleteMut.mutate(pendingDelete.id, {
      onSuccess: () => {
        setPendingDelete(null);
        onNotify(`Deleted ${model.label}.`);
      },
      onError: (e) => {
        setPendingDelete(null);
        onNotify(e.message);
      },
    });
  };

  const tableColumns = [
    ...columnKeys.map((colKey) => {
      const def = model.fields[colKey];
      return {
        key: colKey,
        header: def?.label ?? colKey,
        align:
          def?.align ?? (def?.type === 'integer' || def?.type === 'currency' ? 'right' : 'left'),
        render: (row: OrmRecord) => formatFieldCell(colKey, row[colKey], def?.type),
      } as const;
    }),
    ...(rowActions.length > 0 || view.allowEdit || view.allowDelete
      ? [
          {
            key: '__actions',
            header: 'Actions',
            align: 'right' as const,
            render: (row: OrmRecord) => (
              <div
                className="inline-flex items-center justify-end gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                {rowActions.map((act) => (
                  <CraftButton
                    key={act.name}
                    size="sm"
                    variant={act.variant ?? 'paper'}
                    disabled={actionMut.isPending}
                    onClick={() => runActionOnRecord(row, act.name, act.label)}
                  >
                    {act.label}
                  </CraftButton>
                ))}
                {view.allowEdit ? (
                  <button
                    type="button"
                    aria-label={`Edit ${String(row[model.recName] ?? row.id)}`}
                    onClick={() => {
                      setEditing(row);
                      setDialogOpen(true);
                    }}
                    className="p-1.5 border border-[var(--craft-border)]/45 rounded-[3px] hover:bg-ink hover:text-warm transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                {view.allowDelete ? (
                  <button
                    type="button"
                    aria-label={`Delete ${String(row[model.recName] ?? row.id)}`}
                    onClick={() => setPendingDelete(row)}
                    className="p-1.5 border border-[var(--craft-border)]/45 rounded-[3px] hover:bg-rust hover:text-warm transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <section className="space-y-4">
      <SectionHeader
        title={view.title}
        subtitle={view.subtitle}
        actions={
          <>
            <CraftSearchInput
              value={search}
              onChange={setSearch}
              placeholder={`Filter ${model.pluralLabel.toLowerCase()}…`}
              ariaLabel={`Filter ${model.pluralLabel}`}
              className="w-52"
            />
            {view.allowCreate ? (
              <CraftButton
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add {model.label}</span>
              </CraftButton>
            ) : null}
          </>
        }
      />

      {groupOptions.length > 0 ? (
        <div className="flex items-center gap-2 flex-wrap font-mono text-xs">
          {[{ value: 'all', label: 'All' }, ...groupOptions].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setGroupFilter(opt.value)}
              className={`px-2.5 py-1.5 border rounded-[3px] cursor-pointer whitespace-nowrap transition-colors ${
                groupFilter === opt.value
                  ? 'bg-ink text-warm border-ink dark:bg-signal dark:text-ink dark:border-signal'
                  : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/45 hover:border-signal'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}

      <DataTable
        columns={tableColumns}
        rows={records}
        rowKey={(r) => r.id}
        isLoading={isLoading}
        emptyText={`No ${model.pluralLabel.toLowerCase()} recorded yet.`}
        onRowClick={(row) => setInspectingId(row.id)}
      />

      <RecordInspectorDrawer
        open={Boolean(inspectingRecord)}
        model={model}
        record={inspectingRecord}
        actions={rowActions}
        allowEdit={view.allowEdit}
        allowDelete={view.allowDelete}
        isBusy={actionMut.isPending || deleteMut.isPending}
        onClose={() => setInspectingId(null)}
        onRunAction={(actionName) => {
          if (!inspectingRecord) return;
          const act = rowActions.find((a) => a.name === actionName);
          runActionOnRecord(inspectingRecord, actionName, act?.label ?? actionName);
        }}
        onEdit={(rec) => {
          setEditing(rec);
          setDialogOpen(true);
        }}
        onDelete={(rec) => setPendingDelete(rec)}
      />

      <ModelFormDialog
        open={dialogOpen}
        model={model}
        initialRecord={editing}
        isSubmitting={createMut.isPending || writeMut.isPending}
        onClose={() => setDialogOpen(false)}
        onSubmit={(values) => {
          if (editing) {
            writeMut.mutate(
              { id: editing.id, values },
              {
                onSuccess: () => {
                  setDialogOpen(false);
                  onNotify(`${model.label} updated in SQLite.`);
                },
                onError: (e) => onNotify(e.message),
              }
            );
          } else {
            createMut.mutate(values, {
              onSuccess: () => {
                setDialogOpen(false);
                onNotify(`${model.label} created in SQLite.`);
              },
              onError: (e) => onNotify(e.message),
            });
          }
        }}
      />

      <CraftConfirmDialog
        open={Boolean(pendingDelete)}
        title={`Delete ${model.label}`}
        description={`Remove "${String(pendingDelete?.[model.recName] ?? pendingDelete?.id ?? '')}" from SQLite? This action cannot be undone.`}
        confirmLabel="Delete Record"
        tone="danger"
        busy={deleteMut.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </section>
  );
}

function formatFieldCell(
  key: string,
  val: string | number | boolean | null | undefined,
  type?: string
): React.ReactNode {
  if (type === 'boolean') {
    return (
      <span
        className={`font-mono text-xs font-bold ${
          val ? 'text-[var(--craft-status-pass)]' : 'text-rust dark:text-signal'
        }`}
      >
        {val ? 'Active' : 'Off'}
      </span>
    );
  }
  if (type === 'world_ref' && typeof val === 'string') {
    const w = getWorldBySlug(val);
    return <span className="font-mono text-xs">{w ? `${w.number} ${w.name}` : val}</span>;
  }
  if (key === 'status' || key === 'pipeline' || key === 'stage' || key === 'outcome') {
    const text = String(val ?? '');
    const warn =
      text === 'Low Stock' ||
      text === 'Blocked' ||
      text === 'Watch' ||
      text === 'Evidence Needed' ||
      text === 'Redlining' ||
      text === 'Paused';
    return (
      <span
        className={`font-mono text-xs font-bold ${
          warn ? 'text-rust dark:text-signal' : 'text-[var(--craft-text)]'
        }`}
      >
        {text.replace('_', ' ')}
      </span>
    );
  }
  return <span>{String(val ?? '—')}</span>;
}
