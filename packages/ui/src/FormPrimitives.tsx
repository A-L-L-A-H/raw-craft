import React from 'react';
import { Search, X } from 'lucide-react';

const CONTROL_BASE =
  'w-full bg-[var(--craft-surface)] text-[var(--craft-text)] placeholder:text-[var(--craft-muted)]/75 border-[1.5px] border-[var(--craft-border)] rounded-[3px] transition-colors focus:outline-none focus:border-signal disabled:opacity-55 disabled:cursor-not-allowed';

export interface CraftFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  className?: string;
  children: React.ReactNode;
}

export function CraftField({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  className = '',
  children,
}: CraftFieldProps) {
  // The label is tied to the control it names.
  //
  // It used to carry no `for` at all when the caller named none, so
  // clicking the label did nothing and a screen reader announced an
  // unlabelled field.
  const generatedId = React.useId();

  // The label and the control have to name the same control.
  //
  // The identifier of the control the caller brought was kept on the
  // control, while the label kept pointing at the one it had made — so
  // clicking the label did nothing and a screen reader announced the
  // field as unlabelled.
  const childId = React.isValidElement(children)
    ? (children.props as { id?: string }).id
    : undefined;
  const controlId = childId ?? htmlFor ?? `craft-field-${generatedId}`;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={controlId}
        className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--craft-text)]"
      >
        <span>
          {label}
          {required ? (
            <span className="text-signal ml-0.5" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
      </label>
      {/* The control carries the same identifier, so the label names it. */}
      {React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<{ id?: string }>, { id: controlId })
        : children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-[var(--craft-status-fail)]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11.5px] text-[var(--craft-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

export interface CraftInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  invalid?: boolean;
  mono?: boolean;
  controlSize?: 'sm' | 'md';
}

export function CraftInput({
  invalid = false,
  mono = false,
  controlSize = 'md',
  className = '',
  ...props
}: CraftInputProps) {
  const sizeClass = controlSize === 'sm' ? 'px-2.5 py-1.5 text-xs min-h-[34px]' : 'px-3 py-2 text-sm min-h-[40px]';
  return (
    <input
      aria-invalid={invalid || undefined}
      className={`${CONTROL_BASE} ${sizeClass} ${mono ? 'font-mono' : ''} ${
        invalid ? 'border-[var(--craft-status-fail)]' : ''
      } ${className}`}
      {...props}
    />
  );
}

export interface CraftTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  mono?: boolean;
}

export function CraftTextarea({
  invalid = false,
  mono = false,
  className = '',
  rows = 3,
  ...props
}: CraftTextareaProps) {
  return (
    <textarea
      rows={rows}
      aria-invalid={invalid || undefined}
      className={`${CONTROL_BASE} px-3 py-2 text-sm leading-relaxed ${mono ? 'font-mono text-xs' : ''} ${
        invalid ? 'border-[var(--craft-status-fail)]' : ''
      } ${className}`}
      {...props}
    />
  );
}

export interface CraftSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface CraftSelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  invalid?: boolean;
  mono?: boolean;
  controlSize?: 'sm' | 'md';
  options?: readonly CraftSelectOption[];
}

export function CraftSelect({
  invalid = false,
  mono = false,
  controlSize = 'md',
  options,
  className = '',
  children,
  ...props
}: CraftSelectProps) {
  const sizeClass = controlSize === 'sm' ? 'px-2.5 py-1.5 text-xs min-h-[34px]' : 'px-3 py-2 text-sm min-h-[40px]';
  return (
    <select
      aria-invalid={invalid || undefined}
      className={`${CONTROL_BASE} ${sizeClass} ${mono ? 'font-mono' : ''} ${
        invalid ? 'border-[var(--craft-status-fail)]' : ''
      } ${className}`}
      {...props}
    >
      {options
        ? options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))
        : children}
    </select>
  );
}

export interface CraftCheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
}

export interface CraftSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}

export function CraftSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
}: CraftSwitchProps) {
  // The label names the control even when the caller brings no
  // identifier. It used to carry no `for` at all, so the text of the
  // switch was loose text and a screen reader announced it as such.
  const generatedId = React.useId();
  const controlId = id ?? `craft-switch-${generatedId}`;

  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="min-w-0">
        <label
          htmlFor={controlId}
          className="block text-sm font-semibold text-[var(--craft-text)]"
        >
          {label}
        </label>
        {description ? (
          <p className="text-xs text-[var(--craft-muted)] mt-0.5">{description}</p>
        ) : null}
      </div>
      <button
        id={controlId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex items-center w-12 h-7 px-1 border-[1.5px] border-[var(--craft-border)] rounded-[3px] transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          checked ? 'bg-signal' : 'bg-[var(--craft-surface-alt)]'
        }`}
      >
        <span
          className={`inline-block w-4 h-4 bg-ink dark:bg-warm border border-ink transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function CraftCheckbox({
  label,
  description,
  className = '',
  id,
  ...props
}: CraftCheckboxProps) {
  // The label names the control even when the caller brings no
  // identifier. It used to carry no `for` at all, so the text of the box
  // was loose text and a screen reader announced it as such.
  const generatedId = React.useId();
  const controlId = id ?? `craft-checkbox-${generatedId}`;

  return (
    <label
      htmlFor={controlId}
      className={`inline-flex items-start gap-2.5 cursor-pointer select-none ${
        props.disabled ? 'opacity-55 cursor-not-allowed' : ''
      } ${className}`}
    >
      <input
        id={controlId}
        type="checkbox"
        className="mt-0.5 w-4 h-4 accent-signal border-[1.5px] border-[var(--craft-border)] rounded-[2px] cursor-pointer shrink-0"
        {...props}
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-[var(--craft-text)] leading-snug">
          {label}
        </span>
        {description ? (
          <span className="block text-xs text-[var(--craft-muted)] mt-0.5">{description}</span>
        ) : null}
      </span>
    </label>
  );
}


export interface CraftSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function CraftSearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  ariaLabel = 'Search',
  className = '',
}: CraftSearchInputProps) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search
        className="w-4 h-4 text-[var(--craft-muted)] absolute left-3 pointer-events-none"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`${CONTROL_BASE} pl-9 pr-8 py-2 text-sm min-h-[40px]`}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 w-6 h-6 inline-flex items-center justify-center text-[var(--craft-muted)] hover:text-[var(--craft-text)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : null}
    </div>
  );
}
