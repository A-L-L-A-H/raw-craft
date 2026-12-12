import React from 'react';

export interface SegmentedTabItem {
  id: string;
  label: string;
  count?: number;
}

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
      className="flex items-center gap-1.5 flex-wrap border-b-[2px] border-[var(--craft-border)] pb-3"
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`px-3.5 py-2 text-xs font-mono font-bold uppercase tracking-wider border-[1.5px] rounded-[3px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-[#17191E] text-[#FAF8F2] border-[#17191E] dark:bg-[#FF6A24] dark:text-[#17191E] dark:border-[#FF6A24] craft-ink-shadow-sm'
                : 'bg-[var(--craft-surface-alt)] text-[var(--craft-text)] border-[var(--craft-border)]/45 hover:border-[#FF6A24]'
            }`}
          >
            <span>{item.label}</span>
            {item.count !== undefined ? (
              <span
                className={`ml-2 tabular-nums ${
                  active ? 'text-[#D9F04A] dark:text-[#17191E]' : 'text-[var(--craft-muted)]'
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
