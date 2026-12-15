import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { craftKernel } from '@craft/addons';
import { getWorldBySlug, type OrmRecord, type ViewSpec } from '@craft/kernel';
import { CraftButton, CraftSkeleton, SectionHeader, StatusIndicator } from '@craft/ui';
import { ModelFormDialog } from './ModelFormDialog';
import { RecordInspectorDrawer } from './RecordInspectorDrawer';
import {
  useModelAction,
  useModelCreate,
  useModelDelete,
  useModelRecords,
  useModelWrite,
} from './useOrmHooks';

export interface ModelCardGridViewProps {
  view: ViewSpec;
  workspaceId: string;
  onNotify: (msg: string) => void;
}

export function ModelCardGridView({ view, workspaceId, onNotify }: ModelCardGridViewProps) {
  const model = view.model ? craftKernel.getModel(view.model) : undefined;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<OrmRecord | null>(null);
  const [inspectingId, setInspectingId] = useState<string | null>(null);

  const { data, isLoading } = useModelRecords(model?.name, workspaceId);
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

  if (!model) return null;

  const rowActions = (view.rowActions ?? [])
    .map((name) => model.actions?.find((a) => a.name === name))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const boolField = Object.entries(model.fields).find(([, def]) => def.type === 'boolean')?.[0];

  const runActionOnCard = (rec: OrmRecord, actionName: string) => {
    const title = String(rec[model.recName] ?? rec.id);
    actionMut.mutate(
      { id: rec.id, action: actionName },
      {
        onSuccess: () => onNotify(`Updated "${title}" in SQLite.`),
        onError: (e) => onNotify(e.message),
      }
    );
  };

  return (
    <section className="space-y-4">
      <SectionHeader
        title={view.title}
        subtitle={view.subtitle}
        actions={
          view.allowCreate ? (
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
          ) : null
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1].map((n) => (
            <div
              key={n}
              className="p-4 border-[1.5px] border-[var(--craft-border)]/35 bg-[var(--craft-surface)]"
            >
              <CraftSkeleton lines={3} />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {records.map((rec) => {
            const isOn = boolField ? Boolean(rec[boolField]) : true;
            const title = String(rec[model.recName] ?? rec.id);
            const detailKeys = (view.columns ?? Object.keys(model.fields)).filter(
              (k) => k !== model.recName && k !== boolField
            );

            return (
              <div
                key={rec.id}
                onClick={() => setInspectingId(rec.id)}
                className="bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)] p-4 craft-ink-shadow-sm flex flex-col justify-between gap-4 hover:border-signal transition-colors cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display font-bold text-base text-[var(--craft-text)] leading-snug">
                      {title}
                    </h3>
                    {boolField ? (
                      <StatusIndicator
                        status={isOn ? 'healthy' : 'warning'}
                        label={formatBoolBadge(boolField, isOn)}
                      />
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap font-mono text-xs text-[var(--craft-muted)] tabular-nums">
                    {detailKeys.map((k, idx) => {
                      const def = model.fields[k];
                      const raw = rec[k];
                      const display =
                        def?.type === 'world_ref' && typeof raw === 'string'
                          ? (() => {
                              const w = getWorldBySlug(raw);
                              return w ? `${w.number} ${w.name}` : raw;
                            })()
                          : String(raw ?? '—');
                      return (
                        <React.Fragment key={k}>
                          {idx > 0 ? <span aria-hidden="true">·</span> : null}
                          <span>
                            <span className="text-[var(--craft-muted)]">{def?.label}:</span>{' '}
                            <strong className="text-[var(--craft-text)]">{display}</strong>
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>

                {rowActions.length > 0 ? (
                  <div
                    className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--craft-border)]/20"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {rowActions.map((act) => (
                      <CraftButton
                        key={act.name}
                        size="sm"
                        variant={
                          act.name === 'bump_metric'
                            ? act.variant ?? 'acid'
                            : isOn
                              ? 'paper'
                              : act.variant ?? 'acid'
                        }
                        disabled={actionMut.isPending}
                        onClick={() => runActionOnCard(rec, act.name)}
                      >
                        {formatCardActionLabel(act.name, act.label, isOn, boolField)}
                      </CraftButton>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <RecordInspectorDrawer
        open={Boolean(inspectingRecord)}
        model={model}
        record={inspectingRecord}
        actions={rowActions}
        allowEdit
        allowDelete
        isBusy={actionMut.isPending || deleteMut.isPending}
        onClose={() => setInspectingId(null)}
        onRunAction={(actionName) => {
          if (inspectingRecord) runActionOnCard(inspectingRecord, actionName);
        }}
        onEdit={(rec) => {
          setEditing(rec);
          setDialogOpen(true);
        }}
        onDelete={(rec) =>
          deleteMut.mutate(rec.id, {
            onSuccess: () => onNotify(`Deleted ${model.label}.`),
            onError: (e) => onNotify(e.message),
          })
        }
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
                onNotify(`${model.label} added to SQLite.`);
              },
              onError: (e) => onNotify(e.message),
            });
          }
        }}
      />
    </section>
  );
}

function formatBoolBadge(fieldKey: string, isOn: boolean): string {
  if (fieldKey === 'approved') return isOn ? 'Approved' : 'Pending';
  if (fieldKey === 'installed') return isOn ? 'Installed' : 'Available';
  if (fieldKey === 'pinned') return isOn ? 'Pinned' : 'Standard';
  if (fieldKey === 'running') return isOn ? 'Running' : 'Halted';
  if (fieldKey === 'enforced') return isOn ? 'Enforced' : 'Off';
  if (fieldKey === 'passed') return isOn ? 'Passed' : 'Attention';
  if (fieldKey === 'connected') return isOn ? 'Connected' : 'Standby';
  if (fieldKey === 'healthy') return isOn ? 'On Target' : 'Watch';
  return isOn ? 'Online' : 'Paused';
}

function formatCardActionLabel(
  actionName: string,
  defaultLabel: string,
  isOn: boolean,
  boolField?: string
): string {
  if (actionName === 'toggle_online') return isOn ? 'Pause Channel' : 'Resume Channel';
  if (actionName === 'toggle_approve') return isOn ? 'Revoke' : 'Approve';
  if (actionName === 'toggle_route') return isOn ? 'Disable Lane' : 'Enable Lane';
  if (actionName === 'toggle_flag') {
    if (boolField === 'installed') return isOn ? 'Uninstall' : 'Install Plugin';
    if (boolField === 'pinned') return isOn ? 'Unpin' : 'Pin Dispatch';
    if (boolField === 'running') return isOn ? 'Halt Cell' : 'Start Cell';
    return isOn ? 'Pause' : 'Activate';
  }
  return defaultLabel;
}
