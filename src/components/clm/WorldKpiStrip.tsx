import React from 'react';

export interface WorldKpiMetric {
  label: string;
  value: string | number;
  detail: string;
  accent?: boolean;
}

export function WorldKpiStrip({ metrics }: { metrics: readonly WorldKpiMetric[] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {metrics.map((m) => (
        <div
          key={m.label}
          className="bg-[var(--craft-surface-alt)] border-[1.5px] border-[var(--craft-border)] px-3.5 py-3 flex flex-col justify-between gap-1"
        >
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--craft-muted)]">
            {m.label}
          </div>
          <div
            className={`font-display text-2xl font-extrabold tracking-tight tabular-nums leading-none ${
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
