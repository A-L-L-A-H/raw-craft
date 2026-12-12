export interface ChartDatum {
  label: string;
  value: number;
  tone?: 'accent' | 'acid' | 'ink' | 'muted' | 'danger';
}

const TONE_FILL: Record<NonNullable<ChartDatum['tone']>, string> = {
  accent: 'var(--craft-accent)',
  acid: 'var(--craft-highlight)',
  ink: 'var(--craft-ink)',
  muted: 'var(--craft-muted)',
  danger: 'var(--craft-status-fail)',
};

export function CraftBarChart({
  data,
  height = 140,
  unit = '',
  ariaLabel = 'Bar chart',
}: {
  data: readonly ChartDatum[];
  height?: number;
  unit?: string;
  ariaLabel?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="space-y-2" role="img" aria-label={ariaLabel}>
      <div className="flex items-end gap-2.5 border-b border-[var(--craft-border)]/30 pb-1" style={{ height }}>
        {data.map((item) => {
          const pct = Math.max(6, Math.round((item.value / max) * 100));
          const fill = TONE_FILL[item.tone ?? 'accent'];
          return (
            <div key={item.label} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1">
              <span className="font-mono text-[10px] font-bold tabular-nums text-[var(--craft-text)]">
                {item.value}
                {unit}
              </span>
              <div
                className="w-full border border-[var(--craft-border)] transition-all"
                style={{ height: `${pct}%`, backgroundColor: fill }}
                title={`${item.label}: ${item.value}${unit}`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-2.5">
        {data.map((item) => (
          <div
            key={`${item.label}-lbl`}
            className="flex-1 min-w-0 text-center font-mono text-[10px] text-[var(--craft-muted)] truncate"
          >
            {item.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CraftDonutChart({
  segments,
  centerValue,
  centerLabel,
  size = 132,
}: {
  segments: readonly ChartDatum[];
  centerValue: string | number;
  centerLabel: string;
  size?: number;
}) {
  const total = Math.max(
    1,
    segments.reduce((sum, s) => sum + Math.max(0, s.value), 0)
  );
  const r = 42;
  const circumference = 2 * Math.PI * r;
  const arcs = segments.reduce<Array<{ seg: ChartDatum; dash: number; offset: number; nextCum: number }>>(
    (acc, seg) => {
      const prevCum = acc.length > 0 ? acc[acc.length - 1].nextCum : 0;
      const ratio = Math.max(0, seg.value) / total;
      acc.push({
        seg,
        dash: ratio * circumference,
        offset: -prevCum * circumference,
        nextCum: prevCum + ratio,
      });
      return acc;
    },
    []
  );

  return (
    <div className="flex items-center gap-5 flex-wrap">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90" aria-hidden="true">
          <circle
            cx="55"
            cy="55"
            r={r}
            fill="none"
            stroke="var(--craft-surface-alt)"
            strokeWidth="16"
          />
          {arcs.map(({ seg, dash, offset }) => (
            <circle
              key={seg.label}
              cx="55"
              cy="55"
              r={r}
              fill="none"
              stroke={TONE_FILL[seg.tone ?? 'accent']}
              strokeWidth="16"
              strokeDasharray={`${dash} ${circumference}`}
              strokeDashoffset={offset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-display text-lg font-extrabold tabular-nums leading-none">
            {centerValue}
          </span>
          <span className="font-mono text-[10px] text-[var(--craft-muted)] mt-0.5">
            {centerLabel}
          </span>
        </div>
      </div>

      <ul className="space-y-1.5 min-w-[140px] flex-1 font-mono text-xs tabular-nums">
        {segments.map((seg) => (
          <li key={seg.label} className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 border border-[var(--craft-border)] shrink-0"
                style={{ backgroundColor: TONE_FILL[seg.tone ?? 'accent'] }}
                aria-hidden="true"
              />
              <span className="truncate text-[var(--craft-text)]">{seg.label}</span>
            </span>
            <span className="font-bold text-[var(--craft-text)]">{seg.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CraftSparkline({
  values,
  width = 120,
  height = 32,
}: {
  values: readonly number[];
  width?: number;
  height?: number;
}) {
  if (values.length < 2) {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="var(--craft-accent)"
          strokeWidth="2"
        />
      </svg>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const points = values
    .map((val, idx) => {
      const x = (idx / (values.length - 1)) * (width - 4) + 2;
      const y = height - 4 - ((val - min) / span) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke="var(--craft-accent)"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
      />
    </svg>
  );
}
