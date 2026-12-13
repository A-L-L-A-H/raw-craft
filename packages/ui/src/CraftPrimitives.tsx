import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { AgentAvatarGlyph } from './BrandMarks';

export interface CraftButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ink' | 'paper' | 'acid' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export function CraftButton({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: CraftButtonProps) {
  const variantClasses = {
    primary:
      'bg-signal text-ink border-[1.5px] border-ink hover:brightness-105 active:translate-y-[1px] craft-ink-shadow-sm',
    ink:
      'bg-ink text-warm border-[1.5px] border-ink dark:border-[var(--craft-border)] hover:bg-charcoal active:translate-y-[1px] craft-ink-shadow-sm',
    paper:
      'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] hover:border-signal active:translate-y-[1px] craft-ink-shadow-sm',
    acid:
      'bg-acid text-ink border-[1.5px] border-ink hover:brightness-105 active:translate-y-[1px] craft-ink-shadow-sm',
    danger:
      'bg-[var(--craft-status-fail)] text-warm border-[1.5px] border-ink hover:brightness-105 active:translate-y-[1px] craft-ink-shadow-sm',
    ghost:
      'bg-transparent text-current border border-transparent hover:bg-ink/10 dark:hover:bg-bone/10',
  }[variant];

  const sizeClasses = size === 'sm' ? 'px-3 py-1.5 min-h-[34px] text-xs' : 'px-4 py-2 min-h-[40px] text-sm';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap shrink-0 rounded-[4px] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses} ${sizeClasses} ${className}`}
      {...props}
    />
  );
}

export function CraftIconButton({
  label,
  className = '',
  tone = 'dark',
  active = false,
  badge,
  size = 'default',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  tone?: 'dark' | 'paper';
  /** Whether the control is on. */
  active?: boolean;
  /** A count shown on the corner of the control. */
  badge?: number;
  /** The size of the control. */
  size?: 'default' | 'compact';
}) {
  const toneStyle =
    tone === 'dark'
      ? 'bg-charcoal/95 text-bone border-[1.5px] border-bone/25 hover:border-signal hover:text-warm'
      : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] hover:bg-acid hover:text-ink craft-ink-shadow-sm';

  const sizeStyle =
    size === 'compact'
      ? 'min-w-[32px] min-h-[32px] w-8 h-8 rounded-none'
      : 'min-w-[40px] min-h-[40px] rounded-[4px]';

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`relative inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${sizeStyle} ${toneStyle} ${className}`}
      {...props}
    >
      {children}
      {badge !== undefined ? (
        <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 bg-signal text-ink font-mono text-[9.5px] font-extrabold flex items-center justify-center border border-ink tabular-nums">
          {badge}
        </span>
      ) : null}
    </button>
  );
}

export function StatusIndicator({
  status,
  label,
  surface = 'paper',
}: {
  status: 'healthy' | 'warning' | 'error' | 'idle';
  label: string;
  surface?: 'paper' | 'dark';
}) {
  const markerClass = {
    healthy: 'bg-acid',
    warning: 'bg-signal',
    error: 'bg-rust',
    idle: 'bg-steel',
  }[status];

  const textColor = surface === 'dark' ? 'text-bone' : 'text-[var(--craft-text)]';

  return (
    <span className={`inline-flex items-center gap-2 font-mono text-xs ${textColor}`}>
      <span
        className={`inline-block w-2.5 h-2.5 border border-ink shrink-0 ${markerClass}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

export function AgentIdentity({
  name,
  role,
  avatar,
  statusText,
}: {
  name: string;
  role: string;
  avatar: 'crt-bot' | 'owl-router' | 'wrench-rig' | 'ink-cat';
  statusText: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <AgentAvatarGlyph variant={avatar} className="w-10 h-10 shrink-0" />
      <div className="min-w-0">
        <div className="font-display font-bold text-sm text-[var(--craft-text)] truncate">{name}</div>
        <div className="text-xs text-[var(--craft-muted)] flex items-center gap-1.5 flex-wrap">
          <span>{role}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-rust dark:text-acid">{statusText}</span>
        </div>
      </div>
    </div>
  );
}

export function PageHeading({
  number,
  title,
  osLabel,
  description,
  actions,
}: {
  number: string;
  title: string;
  osLabel: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b-[2px] border-[var(--craft-border)]">
      <div className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2.5 font-mono text-xs text-[var(--craft-muted)]">
          <span className="font-bold text-[var(--craft-text)]">{number}</span>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-rust dark:text-acid">{osLabel}</span>
        </div>
        <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--craft-text)] craft-headline-balance">
          {title}
        </h1>
        <p className="text-sm md:text-[15px] text-[var(--craft-muted)] leading-relaxed">{description}</p>
      </div>
      {actions ? <div className="flex items-center gap-2.5 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function ActivityItem({
  actor,
  action,
  target,
  timestamp,
}: {
  actor: string;
  action: string;
  target: string;
  timestamp: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 border-b border-[var(--craft-border)]/20 last:border-b-0">
      <p className="text-sm text-[var(--craft-text)]">
        <span className="font-semibold">{actor}</span>{' '}
        <span className="text-[var(--craft-muted)]">{action}</span>{' '}
        <span className="font-medium underline decoration-signal decoration-2 underline-offset-2">{target}</span>
      </p>
      <span className="font-mono text-xs text-[var(--craft-muted)] whitespace-nowrap shrink-0">{timestamp}</span>
    </div>
  );
}

export function WorkItemRow({
  id,
  title,
  kind,
  status,
  priority,
  assignee,
  onCycleStatus,
}: {
  id: string;
  title: string;
  kind: string;
  status: 'open' | 'in_progress' | 'done';
  priority: string;
  assignee: string;
  onCycleStatus?: () => void;
}) {
  const statusLabel = status === 'in_progress' ? 'In Progress' : status === 'done' ? 'Done' : 'Open';
  const markerClass =
    status === 'done'
      ? 'bg-acid'
      : status === 'in_progress'
        ? 'bg-signal'
        : 'bg-[var(--craft-surface-alt)]';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 px-3 border-b border-[var(--craft-border)]/20 last:border-b-0 hover:bg-[var(--craft-surface-alt)] transition-colors">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        {onCycleStatus ? (
          <button
            type="button"
            onClick={onCycleStatus}
            aria-label={`Change status for ${title} (currently ${statusLabel})`}
            className={`w-5 h-5 mt-0.5 sm:mt-0 border-[1.5px] border-[var(--craft-border)] rounded-[2px] shrink-0 cursor-pointer flex items-center justify-center transition-transform active:scale-95 ${markerClass}`}
            title={`Status: ${statusLabel} — click to advance`}
          >
            {status === 'done' ? (
              <span className="text-[11px] font-bold text-ink leading-none">✓</span>
            ) : status === 'in_progress' ? (
              <span className="w-2 h-2 bg-ink block" />
            ) : null}
          </button>
        ) : (
          <span
            className={`w-3.5 h-3.5 border-[1.5px] border-[var(--craft-border)] shrink-0 ${markerClass}`}
            aria-hidden="true"
          />
        )}
        <div className="min-w-0">
          <div className={`text-sm font-semibold text-[var(--craft-text)] truncate ${status === 'done' ? 'line-through opacity-65' : ''}`}>
            {title}
          </div>
          <div className="text-xs text-[var(--craft-muted)] flex items-center gap-1.5 flex-wrap font-mono">
            <span>{id}</span>
            <span aria-hidden="true">·</span>
            <span>{kind}</span>
            <span aria-hidden="true">·</span>
            <span className={priority === 'urgent' || priority === 'high' ? 'text-rust dark:text-signal font-semibold' : ''}>
              {priority}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs font-mono text-[var(--craft-muted)] shrink-0 pl-8 sm:pl-0">
        <span>{assignee}</span>
        <span aria-hidden="true">·</span>
        <span className="font-semibold text-[var(--craft-text)]">{statusLabel}</span>
      </div>
    </div>
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading = false,
  emptyText = 'No records match this view yet.',
  onRowClick,
}: {
  columns: Array<{ key: string; header: string; align?: 'left' | 'right'; render: (row: T) => React.ReactNode }>;
  rows: T[];
  rowKey: (row: T) => string;
  isLoading?: boolean;
  emptyText?: string;
  onRowClick?: (row: T) => void;
}) {
  return (
    <div className="w-full overflow-x-auto border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)]">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface-alt)]">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`py-2.5 px-3 font-mono text-xs font-semibold text-[var(--craft-text)] whitespace-nowrap ${
                  col.align === 'right' ? 'text-right' : 'text-left'
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            [0, 1, 2].map((idx) => (
              <tr key={`skel-${idx}`} className="border-b border-[var(--craft-border)]/15">
                {columns.map((col) => (
                  <td key={col.key} className="py-3 px-3">
                    <div className="h-3.5 w-24 bg-[var(--craft-border)]/20 rounded-[2px] animate-pulse" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-8 px-4 text-center text-sm text-[var(--craft-muted)]">
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`border-b border-[var(--craft-border)]/15 last:border-b-0 transition-colors ${
                  onRowClick
                    ? 'hover:bg-acid/15 cursor-pointer'
                    : 'hover:bg-[var(--craft-surface-alt)]/70'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-2.5 px-3 text-sm text-[var(--craft-text)] ${
                      col.align === 'right' ? 'text-right font-mono tabular-nums' : ''
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="border-[1.5px] border-dashed border-[var(--craft-border)]/50 bg-[var(--craft-surface-alt)]/70 p-8 text-center space-y-3">
      <h3 className="font-display text-lg font-bold text-[var(--craft-text)]">{title}</h3>
      <p className="text-sm text-[var(--craft-muted)] max-w-md mx-auto">{description}</p>
      {actionLabel && onAction ? (
        <div className="pt-1">
          <CraftButton variant="primary" size="sm" onClick={onAction}>
            {actionLabel}
          </CraftButton>
        </div>
      ) : null}
    </div>
  );
}

export function CraftDialog({
  open,
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-xl',
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/82"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-[var(--craft-surface)] text-[var(--craft-text)] border-[2px] border-[var(--craft-border)] craft-ink-shadow overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 bg-ink text-warm border-b-[2px] border-[var(--craft-border)]">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight">{title}</h2>
            {subtitle ? <p className="text-xs text-bone/75 mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="w-8 h-8 inline-flex items-center justify-center text-bone hover:bg-signal hover:text-ink rounded-[3px] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function CraftDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/75"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-[var(--craft-surface)] text-[var(--craft-text)] border-l-[2px] border-[var(--craft-border)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 bg-ink text-warm">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight">{title}</h2>
            {subtitle ? <p className="text-xs text-bone/75 mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="w-8 h-8 inline-flex items-center justify-center text-bone hover:bg-signal hover:text-ink rounded-[3px] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function CraftToast({
  message,
  tone = 'info',
  onDismiss,
}: {
  message: string | null;
  tone?: 'info' | 'success' | 'warning' | 'danger';
  onDismiss: () => void;
}) {
  if (!message) return null;

  const borderClass = {
    info: 'border-signal',
    success: 'border-acid',
    warning: 'border-signal',
    danger: 'border-rust',
  }[tone];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-50 max-w-sm bg-ink text-warm border-[1.5px] ${borderClass} px-4 py-3 craft-ink-shadow-orange flex items-center justify-between gap-4`}
    >
      <span className="text-sm font-medium">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="text-xs font-mono text-acid hover:underline cursor-pointer shrink-0"
      >
        Dismiss
      </button>
    </div>
  );
}
