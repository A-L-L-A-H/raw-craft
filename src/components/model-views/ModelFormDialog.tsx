import React, { useEffect, useState } from 'react';
import { UNIVERSE_WORLDS } from '../../app/world/universeRegistry';
import type { FieldDefinition, ModelDefinition, OrmRecord } from '../../kernel/types';
import { CraftButton, CraftDialog } from '../primitives/CraftPrimitives';

interface ModelFormDialogProps {
  open: boolean;
  model: ModelDefinition;
  initialRecord?: OrmRecord | null;
  defaults?: Record<string, string | number | boolean>;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (values: Record<string, string | number | boolean>) => void;
}

function buildInitialState(
  model: ModelDefinition,
  record?: OrmRecord | null,
  defaults?: Record<string, string | number | boolean>
): Record<string, string | number | boolean> {
  const state: Record<string, string | number | boolean> = {};
  for (const [key, def] of Object.entries(model.fields)) {
    if (record && record[key] !== undefined && record[key] !== null) {
      state[key] = record[key] as string | number | boolean;
    } else if (defaults && defaults[key] !== undefined) {
      state[key] = defaults[key];
    } else if (def.default !== undefined) {
      state[key] = def.default;
    } else if (def.type === 'integer') {
      state[key] = 0;
    } else if (def.type === 'boolean') {
      state[key] = false;
    } else {
      state[key] = '';
    }
  }
  return state;
}

export function ModelFormDialog({
  open,
  model,
  initialRecord,
  defaults,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ModelFormDialogProps) {
  const [values, setValues] = useState<Record<string, string | number | boolean>>(() =>
    buildInitialState(model, initialRecord, defaults)
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValues(buildInitialState(model, initialRecord, defaults));
      setError(null);
    }
  }, [open, model, initialRecord, defaults]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    for (const [key, def] of Object.entries(model.fields)) {
      if (def.required && (values[key] === '' || values[key] === undefined)) {
        setError(`"${def.label}" is required.`);
        return;
      }
    }
    setError(null);
    onSubmit(values);
  };

  return (
    <CraftDialog
      open={open}
      title={initialRecord ? `Edit ${model.label}` : `New ${model.label}`}
      subtitle={`ORM Model · ${model.name}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="p-2.5 bg-[#C94D2B]/15 border-[1.5px] border-[#C94D2B] text-xs font-mono text-[#17191E]">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {Object.entries(model.fields).map(([key, def]) => (
            <FieldControl
              key={key}
              name={key}
              def={def}
              value={values[key]}
              onChange={(next) => setValues((prev) => ({ ...prev, [key]: next }))}
            />
          ))}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#17191E]/20">
          <CraftButton variant="paper" size="sm" onClick={onClose}>
            Cancel
          </CraftButton>
          <CraftButton variant="primary" size="sm" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : initialRecord ? 'Save Changes' : `Create ${model.label}`}
          </CraftButton>
        </div>
      </form>
    </CraftDialog>
  );
}

function FieldControl({
  name,
  def,
  value,
  onChange,
}: {
  name: string;
  def: FieldDefinition;
  value: string | number | boolean | undefined;
  onChange: (next: string | number | boolean) => void;
}) {
  const inputCls =
    'w-full px-3 py-2 text-sm bg-[#FAF8F2] text-[#17191E] border-[1.5px] border-[#17191E] rounded-[3px] focus:outline-none focus:ring-2 focus:ring-[#FF6A24]';
  const fullSpan = def.type === 'text' || name === 'title' || name === 'objective' || name === 'request';

  if (def.type === 'boolean') {
    return (
      <label className="flex items-center gap-2.5 pt-5 text-sm font-medium text-[#17191E] cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="w-4 h-4 accent-[#FF6A24]"
        />
        <span>{def.label}</span>
      </label>
    );
  }

  return (
    <label className={`block space-y-1 ${fullSpan ? 'sm:col-span-2' : ''}`}>
      <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-[#20232A]/80">
        {def.label}
        {def.required ? <span className="text-[#C94D2B] ml-1">*</span> : null}
      </span>

      {def.type === 'selection' ? (
        <select
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className={inputCls}
        >
          {(def.options ?? []).map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : def.type === 'world_ref' ? (
        <select
          value={String(value ?? 'mission-yard')}
          onChange={(e) => onChange(e.target.value)}
          className={inputCls}
        >
          {UNIVERSE_WORLDS.map((w) => (
            <option key={w.slug} value={w.slug}>
              {w.number} · {w.name}
            </option>
          ))}
        </select>
      ) : def.type === 'text' ? (
        <textarea
          rows={3}
          value={String(value ?? '')}
          placeholder={def.placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={inputCls}
        />
      ) : def.type === 'integer' ? (
        <input
          type="number"
          value={Number(value ?? 0)}
          onChange={(e) => onChange(Number(e.target.value || 0))}
          className={`${inputCls} font-mono tabular-nums`}
        />
      ) : (
        <input
          type="text"
          value={String(value ?? '')}
          placeholder={def.placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={inputCls}
        />
      )}
    </label>
  );
}
