import React from 'react';
import { useTheme } from '@craft/theme';
import type { BellumExpansionWorldMeta } from '../../app/world/bellumRegistry';
import { resolveBlueprintArchetype, type BlueprintArchetype } from '../../kernel/rbac';

interface BlueprintArchetypeBannerProps {
  subWorld: BellumExpansionWorldMeta;
  parentNumber: string;
  parentName: string;
  parentSvgAssetPath?: string;
  accentCue: string;
  recordCount: number;
}

const ARCHETYPE_PLATES: Record<
  BlueprintArchetype,
  {
    folioCode: string;
    blueprintTitle: string;
    renderDrawing: (ink: string, mute: string, accent: string, acid: string) => React.ReactNode;
  }
> = {
  governance: {
    folioCode: 'PLATE I · GOVERNANCE',
    blueprintTitle: 'EXECUTIVE CHARTER & PORTFOLIO AXIS',
    renderDrawing: (ink, mute, accent, acid) => (
      <g>
        {/* Architectural compass & boardroom triad */}
        <circle cx="1180" cy="140" r="96" fill="none" stroke={mute} strokeWidth="1.25" strokeDasharray="4 4" />
        <circle cx="1180" cy="140" r="64" fill="none" stroke={ink} strokeWidth="1.5" />
        <line x1="1060" y1="140" x2="1300" y2="140" stroke={mute} strokeWidth="1" />
        <line x1="1180" y1="24" x2="1180" y2="256" stroke={mute} strokeWidth="1" />
        <polygon points="1180,58 1236,184 1124,184" fill="none" stroke={accent} strokeWidth="2.5" />
        <rect x="1156" y="124" width="48" height="32" fill={acid} stroke={ink} strokeWidth="1.5" />
        {/* Structural hierarchy columns */}
        <rect x="830" y="70" width="170" height="44" fill="none" stroke={ink} strokeWidth="1.5" />
        <line x1="915" y1="114" x2="915" y2="150" stroke={ink} strokeWidth="1.5" />
        <line x1="845" y1="150" x2="985" y2="150" stroke={ink} strokeWidth="1.5" />
        <rect x="810" y="150" width="72" height="36" fill="none" stroke={mute} strokeWidth="1.25" />
        <rect x="948" y="150" width="72" height="36" fill="none" stroke={mute} strokeWidth="1.25" />
        <circle cx="915" cy="150" r="4" fill={accent} />
      </g>
    ),
  },
  engineering: {
    folioCode: 'PLATE II · ENGINEERING',
    blueprintTitle: 'CI/CD PIPELINE & COMMIT GRAPH',
    renderDrawing: (ink, mute, accent, acid) => (
      <g>
        {/* Parallel git/release tracks */}
        <line x1="780" y1="90" x2="1320" y2="90" stroke={ink} strokeWidth="2" />
        <path d="M890 90 C920 90, 930 165, 970 165 L1170 165 C1210 165, 1220 90, 1250 90" fill="none" stroke={accent} strokeWidth="2.5" />
        <path d="M970 165 C1000 165, 1015 215, 1055 215 L1145 215" fill="none" stroke={mute} strokeWidth="1.5" strokeDasharray="5 4" />
        {[830, 890, 1050, 1250, 1300].map((cx) => (
          <circle key={cx} cx={cx} cy="90" r="8" fill={cx === 1250 ? acid : ink} stroke={ink} strokeWidth="2" />
        ))}
        {[970, 1070, 1170].map((cx) => (
          <rect key={cx} x={cx - 7} y="158" width="14" height="14" fill={accent} stroke={ink} strokeWidth="1.5" />
        ))}
        {/* Caliper gauge lines */}
        <line x1="780" y1="54" x2="1320" y2="54" stroke={mute} strokeWidth="0.9" strokeDasharray="2 6" />
        <line x1="780" y1="234" x2="1320" y2="234" stroke={mute} strokeWidth="0.9" strokeDasharray="2 6" />
      </g>
    ),
  },
  'agent-ai': {
    folioCode: 'PLATE III · AGENT & AI OPS',
    blueprintTitle: 'ORCHESTRATION & EVAL GUARDRAILS',
    renderDrawing: (ink, mute, accent, acid) => (
      <g>
        {/* Neural routing lattice */}
        {[90, 145, 200].map((y1) =>
          [75, 145, 215].map((y2) => (
            <line key={`${y1}-${y2}`} x1="880" y1={y1} x2="1060" y2={y2} stroke={mute} strokeWidth="1" opacity="0.65" />
          ))
        )}
        {[75, 145, 215].map((y2) => (
          <line key={`out-${y2}`} x1="1060" y1={y2} x2="1235" y2="145" stroke={accent} strokeWidth="1.8" />
        ))}
        {[90, 145, 200].map((cy) => (
          <circle key={`l-${cy}`} cx="880" cy={cy} r="9" fill="none" stroke={ink} strokeWidth="2" />
        ))}
        {[75, 145, 215].map((cy) => (
          <rect key={`m-${cy}`} x="1048" y={cy - 12} width="24" height="24" fill="none" stroke={ink} strokeWidth="1.8" />
        ))}
        <polygon points="1235,105 1272,145 1235,185 1198,145" fill={acid} stroke={ink} strokeWidth="2" />
        <circle cx="1235" cy="145" r="7" fill={ink} />
      </g>
    ),
  },
  'finance-ledger': {
    folioCode: 'PLATE IV · TREASURY LEDGER',
    blueprintTitle: 'DOUBLE-ENTRY CLEARING & RECONCILIATION',
    renderDrawing: (ink, mute, accent, acid) => (
      <g>
        {/* Precision accounting rule lines & balance scale */}
        {[64, 96, 128, 160, 192, 224].map((y) => (
          <line key={y} x1="800" y1={y} x2="1320" y2={y} stroke={mute} strokeWidth="0.85" />
        ))}
        <line x1="1060" y1="48" x2="1060" y2="240" stroke={ink} strokeWidth="2" />
        {/* Debit / Credit balanced bars */}
        <rect x="840" y="102" width="188" height="18" fill={accent} />
        <rect x="890" y="134" width="138" height="18" fill={ink} opacity="0.7" />
        <rect x="940" y="166" width="88" height="18" fill={mute} />
        <rect x="1092" y="102" width="188" height="18" fill={acid} stroke={ink} strokeWidth="1.25" />
        <rect x="1092" y="134" width="138" height="18" fill={ink} opacity="0.7" />
        <rect x="1092" y="166" width="88" height="18" fill={mute} />
        <rect x="1044" y="54" width="32" height="18" fill={ink} />
      </g>
    ),
  },
  'revenue-commerce': {
    folioCode: 'PLATE V · REVENUE & COMMERCE',
    blueprintTitle: 'CONVERSION FUNNEL & COMMERCIAL FLOW',
    renderDrawing: (ink, mute, accent, acid) => (
      <g>
        {/* Geometric commercial funnel */}
        <polygon points="810,66 1310,66 1245,118 875,118" fill="none" stroke={ink} strokeWidth="1.8" />
        <polygon points="875,126 1245,126 1185,176 935,176" fill="none" stroke={accent} strokeWidth="2.2" />
        <polygon points="935,184 1185,184 1125,228 995,228" fill={acid} stroke={ink} strokeWidth="1.8" />
        <line x1="1060" y1="44" x2="1060" y2="248" stroke={mute} strokeWidth="1" strokeDasharray="4 4" />
        <circle cx="810" cy="66" r="4" fill={accent} />
        <circle cx="1310" cy="66" r="4" fill={accent} />
      </g>
    ),
  },
  'people-culture': {
    folioCode: 'PLATE VI · PEOPLE & TALENT',
    blueprintTitle: 'ORG COHORTS & CAPABILITY MATRIX',
    renderDrawing: (ink, mute, accent, acid) => (
      <g>
        {/* Concentric cohort rings & org lattice */}
        <circle cx="960" cy="145" r="78" fill="none" stroke={ink} strokeWidth="1.5" />
        <circle cx="1075" cy="145" r="78" fill="none" stroke={accent} strokeWidth="2" />
        <circle cx="1190" cy="145" r="78" fill="none" stroke={mute} strokeWidth="1.5" strokeDasharray="5 4" />
        <circle cx="1018" cy="145" r="16" fill={acid} stroke={ink} strokeWidth="1.5" />
        <circle cx="1132" cy="145" r="12" fill={ink} />
        <line x1="840" y1="145" x2="1310" y2="145" stroke={mute} strokeWidth="1" />
      </g>
    ),
  },
  'supply-physical': {
    folioCode: 'PLATE VII · SUPPLY & PHYSICAL OPS',
    blueprintTitle: 'WAREHOUSE GRID & LOGISTICS CORRIDOR',
    renderDrawing: (ink, mute, accent, acid) => (
      <g>
        {/* Isometric rack bays & freight vector */}
        {[820, 910, 1000, 1090, 1180].map((x, i) => (
          <g key={x}>
            <rect x={x} y={84 + (i % 2) * 18} width="66" height="96" fill="none" stroke={i === 2 ? accent : ink} strokeWidth={i === 2 ? 2.2 : 1.4} />
            <line x1={x} y1={116 + (i % 2) * 18} x2={x + 66} y2={116 + (i % 2) * 18} stroke={mute} strokeWidth="1" />
            <line x1={x} y1={148 + (i % 2) * 18} x2={x + 66} y2={148 + (i % 2) * 18} stroke={mute} strokeWidth="1" />
          </g>
        ))}
        <path d="M790 222 L1295 222" stroke={ink} strokeWidth="2.5" />
        <polygon points="1295,214 1318,222 1295,230" fill={acid} stroke={ink} strokeWidth="1.5" />
      </g>
    ),
  },
  'data-observability': {
    folioCode: 'PLATE VIII · DATA & TELEMETRY',
    blueprintTitle: 'SIGNAL SPECTRUM & TOPOLOGY STREAM',
    renderDrawing: (ink, mute, accent, acid) => (
      <g>
        {/* Precision telemetry waveform */}
        {[75, 115, 155, 195, 235].map((y) => (
          <line key={y} x1="790" y1={y} x2="1320" y2={y} stroke={mute} strokeWidth="0.75" strokeDasharray="3 5" />
        ))}
        <polyline
          points="790,195 850,180 910,130 970,152 1030,96 1090,122 1150,74 1210,110 1270,84 1320,98"
          fill="none"
          stroke={accent}
          strokeWidth="2.6"
        />
        <polyline
          points="790,220 860,204 930,186 1000,190 1070,162 1140,174 1210,148 1280,158 1320,144"
          fill="none"
          stroke={ink}
          strokeWidth="1.5"
        />
        <circle cx="1150" cy="74" r="7" fill={acid} stroke={ink} strokeWidth="1.8" />
        <circle cx="1030" cy="96" r="5" fill={accent} />
      </g>
    ),
  },
  'security-legal': {
    folioCode: 'PLATE IX · SECURITY & COMPLIANCE',
    blueprintTitle: 'ZERO-TRUST PERIMETER & AUDIT SEAL',
    renderDrawing: (ink, mute, accent, acid) => (
      <g>
        {/* Architectural octagon vault & lock seal */}
        <polygon
          points="1060,44 1148,74 1178,145 1148,216 1060,246 972,216 942,145 972,74"
          fill="none"
          stroke={ink}
          strokeWidth="2"
        />
        <polygon
          points="1060,74 1122,96 1144,145 1122,194 1060,216 998,194 976,145 998,96"
          fill="none"
          stroke={accent}
          strokeWidth="2"
          strokeDasharray="6 4"
        />
        <rect x="1034" y="122" width="52" height="46" fill={acid} stroke={ink} strokeWidth="2" />
        <circle cx="1060" cy="145" r="7" fill={ink} />
        <line x1="810" y1="145" x2="942" y2="145" stroke={mute} strokeWidth="1.5" />
        <line x1="1178" y1="145" x2="1310" y2="145" stroke={mute} strokeWidth="1.5" />
      </g>
    ),
  },
};

export function BlueprintArchetypeBanner({
  subWorld,
  parentNumber,
  parentName,
  parentSvgAssetPath,
  accentCue,
  recordCount,
}: BlueprintArchetypeBannerProps) {
  const { resolved } = useTheme();
  const isLight = resolved === 'light';
  const archetype = resolveBlueprintArchetype(subWorld.slug);
  const plate = ARCHETYPE_PLATES[archetype];

  const inkColor = isLight ? '#181A20' : '#ECEBE4';
  const muteColor = isLight ? '#9A9386' : '#4C5364';
  const surfaceBg = isLight ? '#F8F5EC' : '#14171E';
  const acidColor = '#D9F04A';

  return (
    <section
      aria-label={`${subWorld.name} architectural blueprint masthead`}
      className="relative w-full overflow-hidden border-b border-[var(--craft-border)] craft-blueprint-grid"
      style={{ backgroundColor: surfaceBg }}
    >
      {/* Architectural vector plate spanning right half */}
      <svg
        viewBox="0 0 1400 280"
        preserveAspectRatio="xMaxYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-85"
        aria-hidden="true"
      >
        {/* Outer editorial crop marks */}
        <path d="M18 32 V18 H32 M1368 18 H1382 V32 M18 248 V262 H32 M1368 262 H1382 V248" fill="none" stroke={muteColor} strokeWidth="1.5" />
        {plate.renderDrawing(inkColor, muteColor, accentCue || '#FF6A24', acidColor)}
      </svg>

      {/* Foreground asymmetric editorial broadsheet header */}
      <div className="relative z-10 px-5 sm:px-7 py-5 sm:py-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--craft-muted)]">
            <span>{plate.folioCode}</span>
            <span aria-hidden="true"> · </span>
            <span>WORLD {subWorld.number} / 99</span>
            <span aria-hidden="true"> · </span>
            <span style={{ color: accentCue }}>{subWorld.enterpriseDiscipline}</span>
          </div>

          <div className="flex items-baseline gap-3 flex-wrap">
            <span
              className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight"
              style={{ color: accentCue }}
            >
              {subWorld.number}
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--craft-text)] craft-headline-balance">
              {subWorld.name}
            </h2>
          </div>

          <p className="text-[13px] text-[var(--craft-muted)] leading-relaxed max-w-xl">
            {subWorld.description}
          </p>
        </div>

        {/* Right accession stamp + Parent Landmark emblem */}
        <div className="flex items-center gap-4 shrink-0 self-start lg:self-end">
          {parentSvgAssetPath && (
            <img
              src={parentSvgAssetPath}
              alt={`${parentName} parent landmark`}
              className="w-16 h-16 sm:w-20 sm:h-20 object-contain opacity-95"
            />
          )}
          <div className="border-l-2 border-[var(--craft-border)] pl-3.5 font-mono text-[10.5px] space-y-1">
            <div className="text-[var(--craft-muted)] uppercase tracking-wider">
              {plate.blueprintTitle}
            </div>
            <div className="text-[var(--craft-text)] font-bold">
              Parent: {parentNumber} {parentName}
            </div>
            <div className="text-[var(--craft-muted)] tabular-nums">
              {recordCount} SQLite Ledger Rows · {subWorld.ownedEntities.length} Entities
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
