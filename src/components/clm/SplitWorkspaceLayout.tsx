import React from 'react';
import type { LayoutPreset } from '../../kernel/types';

/**
 * Consistent Column Layout Model (CLM)
 * Guarantees uniform 12-column grid cadence across all 27 Worlds:
 * - `main-rail`: 8 cols primary canvas / 4 cols context rail
 * - `balanced-split`: 6 cols left / 6 cols right
 * - `full-ledger`: 12 cols full width (optional bottom rail)
 */
export function SplitWorkspaceLayout({
  preset = 'main-rail',
  primary,
  rail,
}: {
  preset?: LayoutPreset;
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

  const gridCols =
    preset === 'balanced-split'
      ? 'grid-cols-1 lg:grid-cols-12'
      : 'grid-cols-1 lg:grid-cols-12';

  const leftSpan = preset === 'balanced-split' ? 'lg:col-span-6' : 'lg:col-span-8';
  const rightSpan = preset === 'balanced-split' ? 'lg:col-span-6' : 'lg:col-span-4';

  return (
    <div className={`grid ${gridCols} gap-6 items-start`}>
      <div className={`${leftSpan} min-w-0 space-y-6`}>{primary}</div>
      <aside className={`${rightSpan} min-w-0 space-y-5`}>{rail}</aside>
    </div>
  );
}
