import React from 'react';

export type CraftLayoutPreset = 'main-rail' | 'balanced-split' | 'full-ledger';

export interface SegmentedTabItem {
  id: string;
  label: string;
  count?: number;
}

export interface WorldKpiMetric {
  label: string;
  value: string | number;
  detail: string;
  accent?: boolean;
}

/**
 * Consistent Column Layout Model (CLM)
 * Guarantees uniform 12-column grid cadence across all CRAFT workspaces.
 */
export function SplitWorkspaceLayout({
  preset = 'main-rail',
  primary,
  rail,
}: {
  preset?: CraftLayoutPreset;
  primary: React.ReactNode;
  rail?: React.ReactNode;
}) {
  if (preset === 'full-ledger' || !rail) {
    return (
      <div className="space-y-6">
        <div className="min-w-0 space-y-6">{primary}</div>
        {rail ? <div className="min-w-0">{rail}</div> : null}
      </div>
    );
  }

  const leftSpan = preset === 'balanced-split' ? 'lg:col-span-6' : 'lg:col-span-8';
  const rightSpan = preset === 'balanced-split' ? 'lg:col-span-6' : 'lg:col-span-4';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className={`${leftSpan} min-w-0 space-y-6`}>{primary}</div>
      <aside className={`${rightSpan} min-w-0 space-y-5`}>{rail}</aside>
    </div>
  );
}

/**
 * Physical Zine / Archival Index-Folder Tabs.
 */
export function SegmentedTabs({
  items,
  activeId,
  onChange,
  ariaLabel = 'Workspace sections',
}: {
  items: readonly SegmentedTabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap items-end gap-1 border-b-[2px] border-[var(--craft-border)] pt-1"
    >
      {items.map((item, idx) => {
        const active = item.id === activeId;
        const tabNum = String(idx + 1).padStart(2, '0');
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative px-3 py-2 text-[11.5px] font-mono font-bold tracking-wide border-t-[2px] border-x-[2px] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              active
                ? 'bg-[var(--craft-surface)] text-[var(--craft-text)] border-[var(--craft-border)] -mb-[2px] pb-[10px] z-10'
                : 'bg-[var(--craft-surface-alt)] text-[var(--craft-muted)] border-[var(--craft-border)]/35 hover:text-[var(--craft-text)] hover:border-[var(--craft-border)]'
            }`}
          >
            <span
              className={`text-[10px] tabular-nums ${
                active ? 'text-[#FF6A24] font-extrabold' : 'opacity-65'
              }`}
            >
              {tabNum}
            </span>
            <span>{item.label}</span>
            {item.count !== undefined ? (
              <span
                className={`text-[10.5px] tabular-nums font-extrabold px-1.5 py-0.5 ${
                  active
                    ? 'bg-[#17191E] text-[#D9F04A] dark:bg-[#D9F04A] dark:text-[#17191E]'
                    : 'text-[var(--craft-muted)]'
                }`}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-[var(--craft-border)]/25">
      <div className="min-w-[200px] flex-1">
        <h2 className="font-display text-lg font-extrabold tracking-tight text-[var(--craft-text)] craft-headline-balance">
          {title}
        </h2>
        {subtitle ? <p className="text-xs text-[var(--craft-muted)] mt-0.5">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div> : null}
    </div>
  );
}

/**
 * Edge-to-Edge Architectural Index Strip with tabular display numerals.
 */
export function WorldKpiStrip({ metrics }: { metrics: readonly WorldKpiMetric[] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 border-y-[2px] border-[var(--craft-border)] bg-[var(--craft-surface)] divide-x divide-y lg:divide-y-0 divide-[var(--craft-border)]/35">
      {metrics.map((m, idx) => (
        <div key={m.label} className="px-4 py-3.5 flex flex-col justify-between gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] text-[var(--craft-muted)]">
            <span className="truncate font-semibold">{m.label}</span>
            <span className="tabular-nums opacity-60">0{idx + 1}</span>
          </div>
          <div
            className={`font-display text-2xl sm:text-[28px] font-extrabold tracking-tight tabular-nums leading-none mt-0.5 ${
              m.accent ? 'text-[#C94D2B] dark:text-[#FF6A24]' : 'text-[var(--craft-text)]'
            }`}
          >
            {m.value}
          </div>
          <div className="font-mono text-[11px] text-[var(--craft-muted)] truncate">{m.detail}</div>
        </div>
      ))}
    </div>
  );
}
