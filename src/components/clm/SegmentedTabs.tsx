import React from 'react';

export interface SegmentedTabItem {
  id: string;
  label: string;
  count?: number;
}

/**
 * Physical Zine / Archival Index-Folder Tabs.
 * Anchored flush onto the workspace top rule instead of floating pill buttons.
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
