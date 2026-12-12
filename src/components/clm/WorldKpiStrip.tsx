import React from 'react';

export interface WorldKpiMetric {
  label: string;
  value: string | number;
  detail: string;
  accent?: boolean;
}

/**
 * Edge-to-Edge Architectural Index Strip (replaces boxy 4-card SaaS KPI grids).
 * Uses tight print-ledger rules and oversized tabular display numerals.
 */
export function WorldKpiStrip({ metrics }: { metrics: readonly WorldKpiMetric[] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 border-y-[2px] border-[var(--craft-border)] bg-[var(--craft-surface)] divide-x divide-y lg:divide-y-0 divide-[var(--craft-border)]/35">
      {metrics.map((m, idx) => (
        <div
          key={m.label}
          className="px-4 py-3.5 flex flex-col justify-between gap-1 min-w-0"
        >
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
