import React, { useMemo, useState } from 'react';
import { Columns3, Download, Pencil, Plus, Rows3, Trash2 } from 'lucide-react';
import { useTranslation } from '@craft/ts-addon-i18n';
import { craftKernel } from '@craft/ts-addons';
import { getCharacterBySlug } from '@craft/ts-contracts';
import {
  getWorldBySlug,
  type OrmRecord,
  type ViewSpec,
} from '@craft/ts-kernel';
import type { OrmSortDirection } from '@craft/ts-types';
import {
  CraftBreadcrumbs,
  CraftButton,
  CraftConfirmDialog,
  CraftDropdownMenu,
  CraftSearchInput,
  DataTable,
  SectionHeader,
} from '@craft/ts-ui';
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
  const { t } = useTranslation();
  const model = view.model ? craftKernel.getModel(view.model) : undefined;
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState<string>('updated_at');
  const [sortDir, setSortDir] = useState<OrmSortDirection>('desc');
  const [density, setDensity] = useState<'comfortable' | 'compact'>('comfortable');
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<OrmRecord | null>(null);
  const [inspectingId, setInspectingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<OrmRecord | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const { data, isLoading } = useModelRecords(model?.name, workspaceId, {
    search: search.trim() || undefined,
    filters:
      view.groupByField && groupFilter !== 'all'
        ? { [view.groupByField]: groupFilter }
        : undefined,
    page,
    pageSize,
    sortBy,
    sortDir,
  });

  const createMut = useModelCreate(model?.name ?? '', workspaceId);
  const writeMut = useModelWrite(model?.name ?? '', workspaceId);
  const deleteMut = useModelDelete(model?.name ?? '', workspaceId);
  const actionMut = useModelAction(model?.name ?? '', workspaceId);

  const records = data?.records ?? [];
  const total = data?.total ?? records.length;
  const totalPages = data?.totalPages ?? 1;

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
        setSelectedIds((prev) => prev.filter((id) => id !== pendingDelete.id));
        setPendingDelete(null);
        onNotify(`Deleted ${model.label}.`);
      },
      onError: (e) => {
        setPendingDelete(null);
        onNotify(e.message);
      },
    });
  };

  const confirmBulkDelete = async () => {
    const targets = [...selectedIds];
    for (const id of targets) {
      await deleteMut.mutateAsync(id).catch(() => undefined);
    }
    setSelectedIds([]);
    setBulkDeleteOpen(false);
    onNotify(`Deleted ${targets.length} ${model.pluralLabel.toLowerCase()} records.`);
  };

  const handleSortChange = (colKey: string) => {
    if (sortBy === colKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(colKey);
      setSortDir('asc');
    }
    setPage(1);
  };

  const toggleColumnVisibility = (colKey: string) => {
    setHiddenColumns((prev) =>
      prev.includes(colKey) ? prev.filter((k) => k !== colKey) : [...prev, colKey]
    );
  };

  const exportRows = (format: 'csv' | 'json') => {
    if (records.length === 0) return;
    const exportCols = columnKeys.filter((k) => !hiddenColumns.includes(k));
    const filename = `${model.name.replace(/\./g, '_')}_page${page}.${format}`;
    let content = '';
    let mime = 'application/json';

    if (format === 'json') {
      content = JSON.stringify(records, null, 2);
    } else {
      mime = 'text/csv;charset=utf-8';
      const esc = (v: unknown) => {
        const str = String(v ?? '');
        return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
      };
      const header = ['id', ...exportCols].join(',');
      const lines = records.map((r) => ['id', ...exportCols].map((k) => esc(r[k])).join(','));
      content = [header, ...lines].join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${records.length} rows as ${format.toUpperCase()}.`);
  };

  const tableColumns = [
    ...columnKeys.map((colKey) => {
      const def = model.fields[colKey];
      return {
        key: colKey,
        header: def?.label ?? colKey,
        sortable: true,
        align:
          def?.align ?? (def?.type === 'integer' || def?.type === 'currency' ? 'right' : 'left'),
        render: (row: OrmRecord) => formatFieldCell(colKey, row[colKey], def?.type),
      } as const;
    }),
    ...(rowActions.length > 0 || view.allowEdit || view.allowDelete
      ? [
          {
            key: '__actions',
            header: t('table.actions'),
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
                    aria-label={`${t('common.edit')} ${String(row[model.recName] ?? row.id)}`}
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
                    aria-label={`${t('common.delete')} ${String(row[model.recName] ?? row.id)}`}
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
      <CraftBreadcrumbs
        items={[
          { label: workspaceId },
          { label: model.pluralLabel },
          { label: view.title },
        ]}
      />

      <SectionHeader
        title={view.title}
        subtitle={view.subtitle}
        actions={
          <>
            <CraftSearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder={t('table.filterPlaceholder', { model: model.pluralLabel.toLowerCase() })}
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
                <span>{t('table.addRecord', { model: model.label })}</span>
              </CraftButton>
            ) : null}
          </>
        }
      />

      {groupOptions.length > 0 ? (
        <div className="flex items-center gap-2 flex-wrap font-mono text-xs">
          {[{ value: 'all', label: t('common.all') }, ...groupOptions].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                setGroupFilter(opt.value);
                setPage(1);
              }}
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
        emptyText={t('table.emptyRecords', { model: model.pluralLabel.toLowerCase() })}
        onRowClick={(row) => setInspectingId(row.id)}
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={handleSortChange}
        selectable={Boolean(view.allowDelete)}
        selectedKeys={selectedIds}
        onSelectionChange={setSelectedIds}
        density={density}
        hiddenColumns={hiddenColumns}
        pagination={{
          page,
          pageSize,
          total,
          totalPages,
          rowsPerPageLabel: t('table.rowsPerPage'),
          onPageChange: setPage,
          onPageSizeChange: (nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          },
        }}
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              {selectedIds.length > 0 && view.allowDelete ? (
                <>
                  <span className="font-mono text-xs font-bold text-rust dark:text-acid tabular-nums">
                    {t('table.selectedCount', { count: selectedIds.length })}
                  </span>
                  <CraftButton
                    variant="danger"
                    size="sm"
                    onClick={() => setBulkDeleteOpen(true)}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('table.deleteSelected')}</span>
                  </CraftButton>
                </>
              ) : (
                <span className="font-mono text-xs text-[var(--craft-muted)] tabular-nums">
                  {model.name} · {total} SQLite rows
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <CraftDropdownMenu
                label={t('table.columns')}
                icon={<Columns3 className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                <div className="space-y-1">
                  {columnKeys.map((colKey) => {
                    const def = model.fields[colKey];
                    const visible = !hiddenColumns.includes(colKey);
                    return (
                      <label
                        key={colKey}
                        className="flex items-center gap-2 px-2 py-1 text-xs font-mono hover:bg-[var(--craft-surface-alt)] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={visible}
                          onChange={() => toggleColumnVisibility(colKey)}
                          className="accent-signal"
                        />
                        <span>{def?.label ?? colKey}</span>
                      </label>
                    );
                  })}
                </div>
              </CraftDropdownMenu>

              <CraftButton
                variant="paper"
                size="sm"
                onClick={() =>
                  setDensity((prev) => (prev === 'comfortable' ? 'compact' : 'comfortable'))
                }
              >
                <Rows3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {density === 'compact' ? t('table.compact') : t('table.comfortable')}
                </span>
              </CraftButton>

              <CraftButton
                variant="paper"
                size="sm"
                disabled={records.length === 0}
                onClick={() => exportRows('csv')}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('table.exportCsv')}</span>
              </CraftButton>

              <CraftButton
                variant="paper"
                size="sm"
                disabled={records.length === 0}
                onClick={() => exportRows('json')}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('table.exportJson')}</span>
              </CraftButton>
            </div>
          </div>
        }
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

      <CraftConfirmDialog
        open={bulkDeleteOpen}
        title={t('table.bulkDeleteTitle')}
        description={t('table.bulkDeleteDesc', { count: selectedIds.length })}
        confirmLabel={t('table.deleteSelected')}
        tone="danger"
        busy={deleteMut.isPending}
        onCancel={() => setBulkDeleteOpen(false)}
        onConfirm={() => void confirmBulkDelete()}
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
  if (type === 'character_ref' && typeof val === 'string') {
    const char = getCharacterBySlug(val);
    return (
      <span className="font-mono text-xs font-semibold">
        {char ? `${char.displayName} (${char.role})` : val}
      </span>
    );
  }
  if (type === 'avatar_ref' && typeof val === 'string') {
    return (
      <span className="inline-flex items-center gap-2 font-mono text-xs">
        {val.startsWith('/assets/') ? (
          <img src={val} alt="Avatar" className="w-5 h-5 object-contain border border-[var(--craft-border)]/40" />
        ) : null}
        <span className="truncate max-w-[140px]">{val}</span>
      </span>
    );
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
