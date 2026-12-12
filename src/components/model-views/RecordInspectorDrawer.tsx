import React from 'react';
import { Pencil, Trash2, Zap } from 'lucide-react';
import { getWorldBySlug } from '../../app/world/universeRegistry';
import type { ModelDefinition, OrmRecord } from '../../kernel/types';
import { CraftButton, CraftDrawer } from '../primitives/CraftPrimitives';

type ModelActionItem = NonNullable<ModelDefinition['actions']>[number];

interface RecordInspectorDrawerProps {
  open: boolean;
  model: ModelDefinition;
  record: OrmRecord | null;
  actions?: readonly ModelActionItem[];
  allowEdit?: boolean;
  allowDelete?: boolean;
  isBusy?: boolean;
  onClose: () => void;
  onRunAction?: (actionName: string) => void;
  onEdit?: (record: OrmRecord) => void;
  onDelete?: (record: OrmRecord) => void;
}

export function RecordInspectorDrawer({
  open,
  model,
  record,
  actions = [],
  allowEdit = false,
  allowDelete = false,
  isBusy = false,
  onClose,
  onRunAction,
  onEdit,
  onDelete,
}: RecordInspectorDrawerProps) {
  if (!record) return null;

  const title = String(record[model.recName] ?? record.id);
  const fieldEntries = Object.entries(model.fields);

  return (
    <CraftDrawer
      open={open}
      onClose={onClose}
      title={title}
      subtitle={`${model.label} · SQLite ${model.tableName}`}
    >
      <div className="space-y-5">
        {/* ORM Record Metadata */}
        <div className="bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)] p-3.5 font-mono text-xs space-y-1.5 tabular-nums">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--craft-muted)]">Record ID</span>
            <span className="font-bold text-[var(--craft-text)]">{record.id}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--craft-muted)]">ORM Model</span>
            <span className="text-[#C94D2B] dark:text-[#D9F04A] font-semibold">{model.name}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--craft-muted)]">Last Synced</span>
            <span className="text-[var(--craft-text)]">{formatTimestamp(record.updated_at)}</span>
          </div>
        </div>

        {/* Declarative Model Actions */}
        {actions.length > 0 && onRunAction ? (
          <div className="space-y-2">
            <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text)] flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#FF6A24]" aria-hidden="true" />
              <span>Live Domain Actions</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {actions.map((act) => (
                <CraftButton
                  key={act.name}
                  size="sm"
                  variant={act.variant ?? 'acid'}
                  disabled={isBusy}
                  onClick={() => onRunAction(act.name)}
                >
                  {act.label}
                </CraftButton>
              ))}
            </div>
          </div>
        ) : null}

        {/* All Model Fields */}
        <div className="space-y-2">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text)]">
            Record Fields
          </div>
          <dl className="bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)] divide-y divide-[var(--craft-border)]/20">
            {fieldEntries.map(([key, def]) => (
              <div key={key} className="px-3.5 py-2.5 flex items-baseline justify-between gap-4">
                <dt className="font-mono text-xs text-[var(--craft-muted)] shrink-0">{def.label}</dt>
                <dd className="text-sm font-semibold text-[var(--craft-text)] text-right tabular-nums break-words">
                  {formatInspectorValue(record[key], def.type)}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Edit / Delete Controls */}
        {(allowEdit || allowDelete) && (
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--craft-border)]/25">
            {allowEdit && onEdit ? (
              <CraftButton
                variant="ink"
                size="sm"
                onClick={() => {
                  onClose();
                  onEdit(record);
                }}
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Record</span>
              </CraftButton>
            ) : (
              <span />
            )}
            {allowDelete && onDelete ? (
              <CraftButton
                variant="paper"
                size="sm"
                disabled={isBusy}
                onClick={() => {
                  onDelete(record);
                  onClose();
                }}
                className="hover:!bg-[#C94D2B] hover:!text-[#FAF8F2]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete</span>
              </CraftButton>
            ) : null}
          </div>
        )}
      </div>
    </CraftDrawer>
  );
}

function formatInspectorValue(
  val: string | number | boolean | null | undefined,
  type: string
): string {
  if (type === 'boolean') return val ? 'Active / Enabled' : 'Paused / Off';
  if (type === 'world_ref' && typeof val === 'string') {
    const w = getWorldBySlug(val);
    return w ? `${w.number} ${w.name}` : val;
  }
  if (val === null || val === undefined || val === '') return '—';
  return String(val);
}

function formatTimestamp(iso?: string): string {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
