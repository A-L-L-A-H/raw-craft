import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  useModelAction,
  useModelCreate,
  useModelRecords,
} from '../../app/providers/useOrm';
import { craftKernel } from '../../kernel/addons';
import type { ViewSpec } from '../../kernel/types';
import { SectionHeader } from '../clm/SectionHeader';
import { CraftButton, StatusIndicator } from '../primitives/CraftPrimitives';
import { ModelFormDialog } from './ModelFormDialog';

export function ModelCardGridView({
  view,
  workspaceId,
  onNotify,
}: {
  view: ViewSpec;
  workspaceId: string;
  onNotify: (msg: string) => void;
}) {
  const model = view.model ? craftKernel.getModel(view.model) : undefined;
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data, isLoading } = useModelRecords(model?.name, workspaceId);
  const createMut = useModelCreate(model?.name ?? '', workspaceId);
  const actionMut = useModelAction(model?.name ?? '', workspaceId);

  if (!model) return null;

  const records = data?.records ?? [];
  const rowActions = (view.rowActions ?? [])
    .map((name) => model.actions?.find((a) => a.name === name))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const boolField = Object.entries(model.fields).find(([, def]) => def.type === 'boolean')?.[0];

  return (
    <section className="space-y-4">
      <SectionHeader
        title={view.title}
        subtitle={view.subtitle}
        actions={
          view.allowCreate ? (
            <CraftButton variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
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
              className="h-32 border-[1.5px] border-[#17191E]/30 bg-[#FAF8F2] animate-pulse"
            />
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
                className="bg-[#FAF8F2] border-[1.5px] border-[#17191E] p-4 craft-ink-shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display font-bold text-base text-[#17191E] leading-snug">
                      {title}
                    </h3>
                    {boolField ? (
                      <StatusIndicator
                        status={isOn ? 'healthy' : 'warning'}
                        label={
                          boolField === 'approved'
                            ? isOn
                              ? 'Approved'
                              : 'Pending'
                            : isOn
                              ? 'Online'
                              : 'Paused'
                        }
                      />
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap font-mono text-xs text-[#20232A]/75 tabular-nums">
                    {detailKeys.map((k, idx) => (
                      <React.Fragment key={k}>
                        {idx > 0 ? <span aria-hidden="true">·</span> : null}
                        <span>
                          <span className="text-[#81858D]">{model.fields[k]?.label}:</span>{' '}
                          <strong className="text-[#17191E]">{String(rec[k] ?? '—')}</strong>
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {rowActions.length > 0 ? (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#17191E]/15">
                    {rowActions.map((act) => (
                      <CraftButton
                        key={act.name}
                        size="sm"
                        variant={isOn ? 'paper' : act.variant ?? 'acid'}
                        disabled={actionMut.isPending}
                        onClick={() =>
                          actionMut.mutate(
                            { id: rec.id, action: act.name },
                            {
                              onSuccess: () => onNotify(`Updated "${title}" in SQLite.`),
                              onError: (e) => onNotify(e.message),
                            }
                          )
                        }
                      >
                        {act.name === 'toggle_online'
                          ? isOn
                            ? 'Pause Channel'
                            : 'Resume Channel'
                          : act.name === 'toggle_approve'
                            ? isOn
                              ? 'Revoke'
                              : 'Approve'
                            : act.name === 'toggle_route'
                              ? isOn
                                ? 'Disable Lane'
                                : 'Enable Lane'
                              : act.label}
                      </CraftButton>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <ModelFormDialog
        open={dialogOpen}
        model={model}
        isSubmitting={createMut.isPending}
        onClose={() => setDialogOpen(false)}
        onSubmit={(values) =>
          createMut.mutate(values, {
            onSuccess: () => {
              setDialogOpen(false);
              onNotify(`${model.label} added to SQLite.`);
            },
            onError: (e) => onNotify(e.message),
          })
        }
      />
    </section>
  );
}
