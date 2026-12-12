import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, Check, CheckCircle2, Copy, Info, X } from 'lucide-react';

export interface CraftPanelProps {
  variant?: 'flat' | 'elevated' | 'subtle' | 'ink';
  title?: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  padded?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function CraftPanel({
  variant = 'flat',
  title,
  subtitle,
  headerAction,
  padded = true,
  className = '',
  children,
}: CraftPanelProps) {
  const surfaceClasses = {
    flat: 'bg-[var(--craft-surface)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)]',
    elevated:
      'bg-[var(--craft-surface)] text-[var(--craft-text)] border-[1.5px] border-[var(--craft-border)] craft-ink-shadow-sm',
    subtle:
      'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border border-[var(--craft-border)]/35',
    ink: 'bg-ink text-warm border-[1.5px] border-[var(--craft-border)]',
  }[variant];

  return (
    <section className={`${surfaceClasses} ${className}`}>
      {title || subtitle || headerAction ? (
        <header
          className={`flex flex-wrap items-start justify-between gap-3 px-4 py-3 border-b ${
            variant === 'ink'
              ? 'border-bone/15'
              : 'border-[var(--craft-border)]/25 bg-[var(--craft-surface-alt)]/60'
          }`}
        >
          <div className="min-w-0">
            {title ? (
              <h3 className="font-display text-sm sm:text-base font-extrabold tracking-tight">
                {title}
              </h3>
            ) : null}
            {subtitle ? (
              <p
                className={`text-xs mt-0.5 ${
                  variant === 'ink' ? 'text-bone/70' : 'text-[var(--craft-muted)]'
                }`}
              >
                {subtitle}
              </p>
            ) : null}
          </div>
          {headerAction ? (
            <div className="flex items-center gap-2 shrink-0">{headerAction}</div>
          ) : null}
        </header>
      ) : null}
      <div className={padded ? 'p-4' : ''}>{children}</div>
    </section>
  );
}

export type CraftAlertTone = 'info' | 'success' | 'warning' | 'danger';

export function CraftAlert({
  tone = 'info',
  title,
  children,
  onDismiss,
  className = '',
}: {
  tone?: CraftAlertTone;
  title?: string;
  children: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  const meta = {
    info: {
      label: 'Info',
      Icon: Info,
      style:
        'bg-[var(--craft-status-info-bg)] border-[var(--craft-status-info)] text-[var(--craft-text)]',
      iconColor: 'text-[var(--craft-status-info)]',
    },
    success: {
      label: 'Success',
      Icon: CheckCircle2,
      style:
        'bg-[var(--craft-status-pass-bg)] border-[var(--craft-status-pass)] text-[var(--craft-text)]',
      iconColor: 'text-[var(--craft-status-pass)]',
    },
    warning: {
      label: 'Warning',
      Icon: AlertTriangle,
      style:
        'bg-[var(--craft-status-warn-bg)] border-[var(--craft-status-warn)] text-[var(--craft-text)]',
      iconColor: 'text-[var(--craft-status-warn)]',
    },
    danger: {
      label: 'Error',
      Icon: AlertCircle,
      style:
        'bg-[var(--craft-status-fail-bg)] border-[var(--craft-status-fail)] text-[var(--craft-text)]',
      iconColor: 'text-[var(--craft-status-fail)]',
    },
  }[tone];

  const Icon = meta.Icon;

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`border-[1.5px] px-3.5 py-2.5 flex items-start gap-2.5 text-sm ${meta.style} ${className}`}
    >
      <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${meta.iconColor}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="font-mono text-xs font-bold flex items-center gap-1.5">
          <span className={meta.iconColor}>{meta.label}</span>
          {title ? <span className="text-[var(--craft-text)]">· {title}</span> : null}
        </div>
        <div className="text-xs sm:text-sm leading-relaxed text-[var(--craft-text)]">
          {children}
        </div>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="w-6 h-6 inline-flex items-center justify-center text-[var(--craft-muted)] hover:text-[var(--craft-text)] cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : null}
    </div>
  );
}

export function CraftCodeBlock({
  code,
  title,
  language,
  maxHeightClass = 'max-h-72',
  copyable = true,
  className = '',
}: {
  code: string;
  title?: string;
  language?: string;
  maxHeightClass?: string;
  copyable?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div
      className={`border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-code-bg)] text-[var(--craft-code-text)] overflow-hidden ${className}`}
    >
      {title || language || copyable ? (
        <div className="flex items-center justify-between gap-3 px-3 py-1.5 border-b border-bone/15 text-[11px] font-mono text-bone/75">
          <div className="flex items-center gap-2 truncate">
            {title ? <span className="font-semibold text-bone truncate">{title}</span> : null}
            {language ? <span className="text-acid">{language}</span> : null}
          </div>
          {copyable ? (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-bone/80 hover:text-acid cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3 h-3 text-acid" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          ) : null}
        </div>
      ) : null}
      <pre
        className={`p-3 text-xs font-mono leading-relaxed overflow-auto whitespace-pre ${maxHeightClass}`}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function CraftKeyValueList({
  items,
  columns = 2,
  className = '',
}: {
  items: ReadonlyArray<{ label: string; value: React.ReactNode; mono?: boolean }>;
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  const gridCols = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  }[columns];

  return (
    <dl className={`grid ${gridCols} gap-3 ${className}`}>
      {items.map((item) => (
        <div
          key={item.label}
          className="px-3 py-2 border border-[var(--craft-border)]/25 bg-[var(--craft-surface-alt)]/55 min-w-0"
        >
          <dt className="font-mono text-[11px] text-[var(--craft-muted)] truncate">{item.label}</dt>
          <dd
            className={`mt-0.5 text-sm font-semibold text-[var(--craft-text)] break-words ${
              item.mono ? 'font-mono text-xs tabular-nums' : ''
            }`}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function CraftStatTile({
  label,
  value,
  detail,
  accent = false,
  tone = 'default',
  className = '',
}: {
  label: string;
  value: string | number;
  detail?: string;
  accent?: boolean;
  tone?: 'default' | 'pass' | 'warn' | 'fail';
  className?: string;
}) {
  const valueColor =
    tone === 'pass'
      ? 'text-[var(--craft-status-pass)]'
      : tone === 'warn'
        ? 'text-[var(--craft-status-warn)]'
        : tone === 'fail'
          ? 'text-[var(--craft-status-fail)]'
          : accent
            ? 'text-rust dark:text-signal'
            : 'text-[var(--craft-text)]';

  return (
    <div
      className={`border-[1.5px] border-[var(--craft-border)] bg-[var(--craft-surface)] px-3.5 py-3 flex flex-col justify-between gap-1 min-w-0 ${className}`}
    >
      <span className="font-mono text-[11px] text-[var(--craft-muted)] truncate">{label}</span>
      <span
        className={`font-display text-2xl font-extrabold tracking-tight tabular-nums leading-none ${valueColor}`}
      >
        {value}
      </span>
      {detail ? (
        <span className="font-mono text-[11px] text-[var(--craft-muted)] truncate">{detail}</span>
      ) : null}
    </div>
  );
}

export function CraftDivider({
  label,
  className = '',
}: {
  label?: string;
  className?: string;
}) {
  if (!label) {
    return <hr className={`border-0 border-t border-[var(--craft-border)]/25 ${className}`} />;
  }
  return (
    <div className={`flex items-center gap-3 ${className}`} role="separator">
      <span className="h-px flex-1 bg-[var(--craft-border)]/25" />
      <span className="font-mono text-[11px] text-[var(--craft-muted)] whitespace-nowrap">
        {label}
      </span>
      <span className="h-px flex-1 bg-[var(--craft-border)]/25" />
    </div>
  );
}

export function CraftSkeleton({
  lines = 3,
  heightClass = 'h-4',
  className = '',
}: {
  lines?: number;
  heightClass?: string;
  className?: string;
}) {
  return (
    <div className={`space-y-2.5 ${className}`} aria-busy="true" aria-live="polite">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`${heightClass} bg-[var(--craft-border)]/15 rounded-[2px] animate-pulse ${
            idx === lines - 1 && lines > 1 ? 'w-3/4' : 'w-full'
          }`}
        />
      ))}
    </div>
  );
}

/**
 * Sharp industrial status stamp (zero rounded capsule pill clutter).
 */
export function CraftTag({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: 'neutral' | 'accent' | 'highlight' | 'pass' | 'warn' | 'fail' | 'info';
  children: React.ReactNode;
  className?: string;
}) {
  const toneClass = {
    neutral:
      'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/35',
    accent: 'bg-signal/15 text-rust dark:text-signal border-signal/50',
    highlight: 'bg-acid text-ink border-ink',
    pass: 'bg-[var(--craft-status-pass-bg)] text-[var(--craft-status-pass)] border-[var(--craft-status-pass)]/45',
    warn: 'bg-[var(--craft-status-warn-bg)] text-[var(--craft-status-warn)] border-[var(--craft-status-warn)]/45',
    fail: 'bg-[var(--craft-status-fail-bg)] text-[var(--craft-status-fail)] border-[var(--craft-status-fail)]/45',
    info: 'bg-[var(--craft-status-info-bg)] text-[var(--craft-status-info)] border-[var(--craft-status-info)]/45',
  }[tone];

  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[11px] font-semibold border rounded-[2px] whitespace-nowrap shrink-0 ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}
