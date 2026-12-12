import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { AgentAvatarGlyph } from '../../design/illustration/CraftBrandMarks';

export interface CraftButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ink' | 'paper' | 'acid' | 'ghost';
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
      'bg-[#FF6A24] text-[#17191E] border-[1.5px] border-[#17191E] hover:bg-[#ff7d40] active:translate-y-[1px] craft-ink-shadow-sm',
    ink:
      'bg-[#17191E] text-[#FAF8F2] border-[1.5px] border-[#17191E] hover:bg-[#20232A] active:translate-y-[1px] craft-ink-shadow-sm',
    paper:
      'bg-[#FAF8F2] text-[#17191E] border-[1.5px] border-[#17191E] hover:bg-[#F1EEE6] active:translate-y-[1px] craft-ink-shadow-sm',
    acid:
      'bg-[#D9F04A] text-[#17191E] border-[1.5px] border-[#17191E] hover:bg-[#e4f768] active:translate-y-[1px] craft-ink-shadow-sm',
    ghost:
      'bg-transparent text-current border border-transparent hover:bg-black/10',
  }[variant];

  const sizeClasses = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm';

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
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  tone?: 'dark' | 'paper';
}) {
  const toneStyle =
    tone === 'dark'
      ? 'bg-[#20232A]/95 text-[#F1EEE6] border-[1.5px] border-[#F1EEE6]/25 hover:border-[#FF6A24] hover:text-[#FAF8F2]'
      : 'bg-[#FAF8F2] text-[#17191E] border-[1.5px] border-[#17191E] hover:bg-[#D9F04A] craft-ink-shadow-sm';

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-[4px] transition-colors cursor-pointer shrink-0 ${toneStyle} ${className}`}
      {...props}
    >
      {children}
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
  const markerColor = {
    healthy: '#D9F04A',
    warning: '#FF6A24',
    error: '#C94D2B',
    idle: '#81858D',
  }[status];

  const textColor = surface === 'dark' ? 'text-[#F1EEE6]' : 'text-[#17191E]';

  return (
    <span className={`inline-flex items-center gap-2 font-mono text-xs ${textColor}`}>
      <span
        className="inline-block w-2.5 h-2.5 border border-[#17191E] shrink-0"
        style={{ backgroundColor: markerColor }}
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
        <div className="font-display font-bold text-sm text-[#17191E] truncate">{name}</div>
        <div className="text-xs text-[#20232A]/75 flex items-center gap-1.5 flex-wrap">
          <span>{role}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-[#C94D2B]">{statusText}</span>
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
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b-[2px] border-[#17191E]">
      <div className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2.5 font-mono text-xs text-[#20232A]/75">
          <span className="font-bold text-[#17191E]">{number}</span>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-[#C94D2B]">{osLabel}</span>
        </div>
        <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-tight text-[#17191E] craft-headline-balance">
          {title}
        </h1>
        <p className="text-sm md:text-[15px] text-[#20232A]/85 leading-relaxed">{description}</p>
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
    <div className="flex items-baseline justify-between gap-4 py-2.5 border-b border-[#17191E]/15 last:border-b-0">
      <p className="text-sm text-[#17191E]">
        <span className="font-semibold">{actor}</span>{' '}
        <span className="text-[#20232A]/80">{action}</span>{' '}
        <span className="font-medium underline decoration-[#FF6A24] decoration-2 underline-offset-2">{target}</span>
      </p>
      <span className="font-mono text-xs text-[#81858D] whitespace-nowrap shrink-0">{timestamp}</span>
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
  const markerBg =
    status === 'done' ? '#D9F04A' : status === 'in_progress' ? '#FF6A24' : '#FAF8F2';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 px-3 border-b border-[#17191E]/15 last:border-b-0 hover:bg-[#FAF8F2] transition-colors">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        {onCycleStatus ? (
          <button
            type="button"
            onClick={onCycleStatus}
            aria-label={`Change status for ${title} (currently ${statusLabel})`}
            className="w-5 h-5 mt-0.5 sm:mt-0 border-[1.5px] border-[#17191E] rounded-[2px] shrink-0 cursor-pointer flex items-center justify-center transition-transform active:scale-95"
            style={{ backgroundColor: markerBg }}
            title={`Status: ${statusLabel} — click to advance`}
          >
            {status === 'done' ? (
              <span className="text-[11px] font-bold text-[#17191E] leading-none">✓</span>
            ) : status === 'in_progress' ? (
              <span className="w-2 h-2 bg-[#17191E] block" />
            ) : null}
          </button>
        ) : (
          <span
            className="w-3.5 h-3.5 border-[1.5px] border-[#17191E] shrink-0"
            style={{ backgroundColor: markerBg }}
            aria-hidden="true"
          />
        )}
        <div className="min-w-0">
          <div className={`text-sm font-semibold text-[#17191E] truncate ${status === 'done' ? 'line-through opacity-65' : ''}`}>
            {title}
          </div>
          <div className="text-xs text-[#20232A]/70 flex items-center gap-1.5 flex-wrap font-mono">
            <span>{id}</span>
            <span aria-hidden="true">·</span>
            <span>{kind}</span>
            <span aria-hidden="true">·</span>
            <span className={priority === 'urgent' || priority === 'high' ? 'text-[#C94D2B] font-semibold' : ''}>
              {priority}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs font-mono text-[#20232A]/80 shrink-0 pl-8 sm:pl-0">
        <span>{assignee}</span>
        <span aria-hidden="true">·</span>
        <span className="font-semibold text-[#17191E]">{statusLabel}</span>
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
    <div className="w-full overflow-x-auto border-[1.5px] border-[#17191E] bg-[#FAF8F2]">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b-[1.5px] border-[#17191E] bg-[#F1EEE6]">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`py-2.5 px-3 font-mono text-xs font-semibold text-[#17191E] whitespace-nowrap ${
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
              <tr key={`skel-${idx}`} className="border-b border-[#17191E]/12">
                {columns.map((col) => (
                  <td key={col.key} className="py-3 px-3">
                    <div className="h-3.5 w-24 bg-[#17191E]/10 rounded-[2px] animate-pulse" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-8 px-4 text-center text-sm text-[#20232A]/65">
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`border-b border-[#17191E]/12 last:border-b-0 transition-colors ${
                  onRowClick ? 'hover:bg-[#D9F04A]/20 cursor-pointer' : 'hover:bg-[#F1EEE6]/60'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-2.5 px-3 text-sm text-[#17191E] ${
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
    <div className="border-[1.5px] border-dashed border-[#17191E]/40 bg-[#FAF8F2]/80 p-8 text-center space-y-3">
      <h3 className="font-display text-lg font-bold text-[#17191E]">{title}</h3>
      <p className="text-sm text-[#20232A]/75 max-w-md mx-auto">{description}</p>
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#17191E]/75 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-[#F1EEE6] text-[#17191E] border-[2px] border-[#17191E] craft-ink-shadow overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 bg-[#17191E] text-[#FAF8F2] border-b-[2px] border-[#17191E]">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight">{title}</h2>
            {subtitle ? <p className="text-xs text-[#F1EEE6]/75 mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="w-8 h-8 inline-flex items-center justify-center text-[#F1EEE6] hover:bg-[#FF6A24] hover:text-[#17191E] rounded-[3px] transition-colors cursor-pointer"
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
      className="fixed inset-0 z-50 flex justify-end bg-[#17191E]/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-[#F1EEE6] text-[#17191E] border-l-[2px] border-[#17191E] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 bg-[#17191E] text-[#FAF8F2]">
          <div>
            <h2 className="font-display text-lg font-extrabold tracking-tight">{title}</h2>
            {subtitle ? <p className="text-xs text-[#F1EEE6]/75 mt-0.5">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="w-8 h-8 inline-flex items-center justify-center text-[#F1EEE6] hover:bg-[#FF6A24] hover:text-[#17191E] rounded-[3px] transition-colors cursor-pointer"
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
  onDismiss,
}: {
  message: string | null;
  onDismiss: () => void;
}) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#17191E] text-[#FAF8F2] border-[1.5px] border-[#FF6A24] px-4 py-3 craft-ink-shadow-orange flex items-center justify-between gap-4"
    >
      <span className="text-sm font-medium">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="text-xs font-mono text-[#D9F04A] hover:underline cursor-pointer shrink-0"
      >
        Dismiss
      </button>
    </div>
  );
}
