import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export function CraftBreadcrumbs({
  items,
  className = '',
}: {
  items: readonly BreadcrumbItem[];
  className?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={`flex items-center gap-1.5 flex-wrap font-mono text-xs ${className}`}>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${idx}`}>
            {idx > 0 ? (
              <ChevronRight className="w-3.5 h-3.5 text-[var(--craft-muted)] shrink-0" aria-hidden="true" />
            ) : null}
            {item.onClick && !isLast ? (
              <button
                type="button"
                onClick={item.onClick}
                className="text-[var(--craft-muted)] hover:text-signal cursor-pointer transition-colors"
              >
                {item.label}
              </button>
            ) : (
              <span
                className={
                  isLast
                    ? 'font-bold text-[var(--craft-text)]'
                    : 'text-[var(--craft-muted)]'
                }
                aria-current={isLast ? 'page' : undefined}
              >
                {item.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export interface AccordionItem {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  content: React.ReactNode;
}

export function CraftAccordion({
  items,
  defaultOpenIds = [],
  allowMultiple = false,
}: {
  items: readonly AccordionItem[];
  defaultOpenIds?: readonly string[];
  allowMultiple?: boolean;
}) {
  const [openIds, setOpenIds] = useState<string[]>(() => [...defaultOpenIds]);

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const exists = prev.includes(id);
      if (allowMultiple) {
        return exists ? prev.filter((item) => item !== id) : [...prev, id];
      }
      return exists ? [] : [id];
    });
  };

  return (
    <div className="border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]/25">
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        return (
          <div key={item.id}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggle(item.id)}
              className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-[var(--craft-surface-alt)] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-[var(--craft-text)] truncate">
                  {item.title}
                </div>
                {item.subtitle ? (
                  <div className="text-xs text-[var(--craft-muted)] truncate mt-0.5">
                    {item.subtitle}
                  </div>
                ) : null}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {item.meta ? (
                  <span className="font-mono text-xs text-rust dark:text-acid tabular-nums">
                    {item.meta}
                  </span>
                ) : null}
                <ChevronDown
                  className={`w-4 h-4 text-[var(--craft-muted)] transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </div>
            </button>
            {isOpen ? (
              <div className="px-4 pb-4 pt-1 border-t border-[var(--craft-border)]/15 bg-[var(--craft-surface-alt)]/45">
                {item.content}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export interface DropdownMenuItem {
  id: string;
  label: string;
  onClick?: () => void;
  icon?: React.ReactNode;
}

export function CraftDropdownMenu({
  label,
  icon,
  align = 'right',
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  align?: 'left' | 'right';
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-[4px] bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] hover:border-signal transition-colors cursor-pointer"
      >
        {icon}
        <span>{label}</span>
        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="menu"
          className={`absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } mt-1.5 min-w-[210px] z-40 bg-[var(--craft-surface)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] craft-ink-shadow-sm p-2 space-y-1`}
        >
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      ) : null}
    </div>
  );
}

export function CraftTooltip({
  content,
  children,
}: {
  content: string;
  children: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && content ? (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-40 px-2.5 py-1 bg-ink text-warm border border-ink font-mono text-[11px] whitespace-nowrap craft-ink-shadow-sm"
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}

export interface StepperStep {
  id: string;
  label: string;
  detail?: string;
  status: 'done' | 'active' | 'pending' | 'error';
}

export type StepItem = StepperStep;

export function CraftStepper({
  steps,
  onStepClick,
}: {
  steps: readonly StepperStep[];
  onStepClick?: (stepId: string) => void;
}) {
  return (
    <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
      {steps.map((step, idx) => {
        const tone =
          step.status === 'done'
            ? 'bg-acid text-ink border-ink'
            : step.status === 'active'
              ? 'bg-signal text-ink border-ink'
              : step.status === 'error'
                ? 'bg-[var(--craft-status-fail)] text-warm border-ink'
                : 'bg-[var(--craft-surface-alt)] text-[var(--craft-muted)] border-[var(--craft-border)]/45';

        const Tag = onStepClick ? 'button' : 'div';
        return (
          <li key={step.id}>
            <Tag
              {...(onStepClick ? { type: 'button' as const, onClick: () => onStepClick(step.id) } : {})}
              className={`w-full text-left p-2.5 border-[1.5px] flex items-center gap-2.5 transition-colors ${tone} ${
                onStepClick ? 'cursor-pointer hover:brightness-105' : ''
              }`}
            >
              <span className="font-mono text-xs font-extrabold tabular-nums w-6 h-6 border border-current flex items-center justify-center shrink-0">
                {idx + 1}
              </span>
              <span className="min-w-0">
                <span className="block font-display font-bold text-xs truncate">{step.label}</span>
                {step.detail ? (
                  <span className="block font-mono text-[10.5px] opacity-80 truncate">
                    {step.detail}
                  </span>
                ) : null}
              </span>
            </Tag>
          </li>
        );
      })}
    </ol>
  );
}

export interface TimelineEntry {
  id: string;
  timestamp: string;
  title: string;
  subtitle?: string;
  badge?: string;
  tone?: 'accent' | 'acid' | 'neutral' | 'danger';
}

export type TimelineEvent = TimelineEntry;

export function CraftTimeline({ items }: { items: readonly TimelineEntry[] }) {
  return (
    <ol className="relative space-y-3 pl-5 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[var(--craft-border)]/30">
      {items.map((item) => {
        const dotClass =
          item.tone === 'acid'
            ? 'bg-acid'
            : item.tone === 'accent'
              ? 'bg-signal'
              : item.tone === 'danger'
                ? 'bg-[var(--craft-status-fail)]'
                : 'bg-[var(--craft-surface-alt)]';

        return (
          <li key={item.id} className="relative pl-3">
            <span
              className={`absolute -left-5 top-1.5 w-3.5 h-3.5 border-[1.5px] border-[var(--craft-border)] ${dotClass}`}
              aria-hidden="true"
            />
            <div className="flex items-baseline justify-between gap-3">
              <div className="font-display font-bold text-sm text-[var(--craft-text)]">
                {item.title}
              </div>
              <span className="font-mono text-[11px] text-[var(--craft-muted)] tabular-nums shrink-0">
                {item.timestamp}
              </span>
            </div>
            {item.subtitle ? (
              <p className="text-xs text-[var(--craft-muted)] mt-0.5 leading-relaxed">
                {item.subtitle}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export function CraftPagination({
  page,
  pageSize,
  total,
  totalPages,
  pageSizeOptions = [10, 25, 50, 100],
  onPageChange,
  onPageSizeChange,
  rowsPerPageLabel = 'Rows',
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  pageSizeOptions?: readonly number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  rowsPerPageLabel?: string;
}) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5 border-t-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface-alt)] font-mono text-xs tabular-nums">
      <div className="flex items-center gap-3 flex-wrap text-[var(--craft-muted)]">
        <span>
          {from}–{to} / {total}
        </span>
        {onPageSizeChange ? (
          <label className="inline-flex items-center gap-1.5">
            <span>{rowsPerPageLabel}:</span>
            <select
              aria-label={rowsPerPageLabel}
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="bg-[var(--craft-surface)] text-[var(--craft-text)] border border-[var(--craft-border)]/50 px-1.5 py-0.5 rounded-[2px] cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="First page"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
          className="p-1.5 border border-[var(--craft-border)]/45 bg-[var(--craft-surface)] rounded-[2px] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:border-signal"
        >
          <ChevronsLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="p-1.5 border border-[var(--craft-border)]/45 bg-[var(--craft-surface)] rounded-[2px] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:border-signal"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="px-2.5 text-[var(--craft-text)] font-bold">
          {page} / {Math.max(1, totalPages)}
        </span>
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="p-1.5 border border-[var(--craft-border)]/45 bg-[var(--craft-surface)] rounded-[2px] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:border-signal"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-label="Last page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(totalPages)}
          className="p-1.5 border border-[var(--craft-border)]/45 bg-[var(--craft-surface)] rounded-[2px] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:border-signal"
        >
          <ChevronsRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
