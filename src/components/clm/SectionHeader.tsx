import React from 'react';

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
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-[var(--craft-border)]/25">
      <div className="min-w-0">
        <h2 className="font-display text-lg font-extrabold tracking-tight text-[var(--craft-text)] craft-headline-balance">
          {title}
        </h2>
        {subtitle ? <p className="text-xs text-[var(--craft-muted)] mt-0.5">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div> : null}
    </div>
  );
}
