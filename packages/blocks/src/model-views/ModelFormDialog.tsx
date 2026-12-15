import React, { useEffect, useState } from 'react';
import { UNIVERSE_WORLDS } from '@craft/kernel';
import type { FieldDefinition, ModelDefinition, OrmRecord } from '@craft/kernel';
import {
  CraftAlert,
  CraftButton,
  CraftCheckbox,
  CraftDialog,
  CraftField,
  CraftInput,
  CraftSelect,
  CraftTextarea,
} from '@craft/ui';

export interface ModelFormDialogProps {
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
  /**
   * The fields the person has filled in.
   *
   * A number that the person has not filled in holds the zero of the
   * form, and a zero is a value the person may have chosen — so the two
   * are told apart by whether the person has been in the field.
   */
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValues(buildInitialState(model, initialRecord, defaults));
      setTouched({});
      setError(null);
    }
  }, [open, model, initialRecord, defaults]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    for (const [key, def] of Object.entries(model.fields)) {
      // A number of zero and a false are values the person chose, so they
      // are not empty.
      //
      // A required number was checked the way a text is, so it was never
      // reported as missing and the server refused it instead. And a zero
      // the person chose was reported as missing, so a legitimate zero
      // could not be saved at all.
      const empty =
        values[key] === '' ||
        values[key] === undefined ||
        (def.type === 'integer' &&
          values[key] === 0 &&
          def.default === undefined &&
          !touched[key]);
      if (def.required && empty) {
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
        {error ? <CraftAlert tone="danger">{error}</CraftAlert> : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {Object.entries(model.fields).map(([key, def]) => (
            <FieldControl
              key={key}
              name={key}
              def={def}
              value={values[key]}
              onChange={(next) => {
                // The field is marked as filled in, so a zero the person
                // chose is not read as a field that was never filled in.
                setTouched((prev) => ({ ...prev, [key]: true }));
                setValues((prev) => ({ ...prev, [key]: next }));
              }}
            />
          ))}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--craft-border)]/20">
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
  const fullSpan =
    def.type === 'text' || name === 'title' || name === 'objective' || name === 'request';

  if (def.type === 'boolean') {
    return (
      <div className="pt-5">
        <CraftCheckbox
          label={def.label}
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
      </div>
    );
  }

  return (
    <CraftField
      label={def.label}
      required={def.required}
      className={fullSpan ? 'sm:col-span-2' : ''}
    >
      {def.type === 'selection' ? (
        <CraftSelect
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          options={def.options ?? []}
        />
      ) : def.type === 'world_ref' ? (
        <CraftSelect
          value={String(value ?? 'mission-yard')}
          onChange={(e) => onChange(e.target.value)}
          options={UNIVERSE_WORLDS.map((w) => ({
            value: w.slug,
            label: `${w.number} · ${w.name}`,
          }))}
        />
      ) : def.type === 'text' ? (
        <CraftTextarea
          rows={3}
          value={String(value ?? '')}
          placeholder={def.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : def.type === 'integer' ? (
        <CraftInput
          type="number"
          mono
          value={Number(value ?? 0)}
          onChange={(e) => onChange(Number(e.target.value || 0))}
        />
      ) : (
        <CraftInput
          type="text"
          value={String(value ?? '')}
          placeholder={def.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </CraftField>
  );
}
