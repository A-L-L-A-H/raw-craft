import React from 'react';
import { ArrowRight, Check, Plus, Sparkles } from 'lucide-react';
import { useTheme } from '@craft/theme';
import {
  getContinentById,
  type ContinentId,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../universeRegistry';
import { CraftSceneDefs } from '../../../design/illustration/CraftSceneDefs';
import { getWorldDioramaBlueprint } from './worldDioramaRegistry';
import { WorldArchetypeWings } from './WorldArchetypeWings';

export interface WorldHeroWing {
  id: string;
  label: string;
  sublabel: string;
  xPct: number;
  yPct: number;
}

export const HEADQUARTERS_WINGS: readonly WorldHeroWing[] = [
  { id: 'org', label: 'Org Chart', sublabel: 'Teams · Roles', xPct: 21, yPct: 64 },
  { id: 'goals', label: 'Strategic Goals', sublabel: 'Quarterly OKRs', xPct: 41, yPct: 31 },
  { id: 'budgets', label: 'Budgets', sublabel: 'Q4 Envelopes', xPct: 60, yPct: 31 },
  { id: 'policies', label: 'Policies', sublabel: 'Charter · Governance', xPct: 79, yPct: 64 },
];

export const COMMERCE_HARBOR_WINGS: readonly WorldHeroWing[] = [
  { id: 'catalog', label: 'Catalog & SKUs', sublabel: 'Pricing · Variants', xPct: 22, yPct: 58 },
  { id: 'storefronts', label: 'Storefronts & POS', sublabel: 'Web · Retail Terminals', xPct: 50, yPct: 56 },
  { id: 'fulfillment', label: 'Orders & Fulfillment', sublabel: 'Dispatch → Supply Yard', xPct: 78, yPct: 45 },
];

interface WorldHeroBannerProps {
  world: UniverseWorldMeta;
  isWorldActive: boolean;
  focusMode: boolean;
  activeWing?: string;
  dynamicWings?: readonly WorldHeroWing[];
  onSelectWing?: (wingId: string) => void;
  onToggleWorldActive?: (slug: WorldSlug) => void;
  onSelectContinent: (continentId: ContinentId) => void;
}

/**
 * 7-Layer Modular L2 World Arrival Environment.
 * Features bespoke full-environment Pilot A (01 Headquarters), Pilot B (14 Commerce Harbor),
 * and bespoke architectural wing dioramas for all other 25 Worlds in both Dark Ink and Light Paper.
 */
export function WorldHeroBanner({
  world,
  isWorldActive,
  focusMode,
  activeWing,
  dynamicWings,
  onSelectWing,
  onToggleWorldActive,
  onSelectContinent,
}: WorldHeroBannerProps) {
  const { resolved } = useTheme();
  const isLight = resolved === 'light';
  const continent = getContinentById(world.continent);
  const blueprint = getWorldDioramaBlueprint(world.slug);
  const sceneKey = `hero-${world.slug}`;

  const skyGradient =
    world.continent === 'the-core'
      ? `url(#${sceneKey}-sky-core)`
      : world.continent === 'the-business'
        ? `url(#${sceneKey}-sky-business)`
        : `url(#${sceneKey}-sky-frontier)`;

  const wings: readonly WorldHeroWing[] =
    world.slug === 'headquarters'
      ? HEADQUARTERS_WINGS
      : world.slug === 'commerce-harbor'
        ? COMMERCE_HARBOR_WINGS
        : dynamicWings ?? [];

  const ridgeFill = isLight ? '#D4CEBE' : '#20232A';
  const ridgeFrontFill = isLight ? '#C4BDAB' : '#181B22';
  const businessRidgeFill = isLight ? '#D6D0C2' : '#232631';
  const frontierRidgeFill = isLight ? '#CFD5CE' : '#1B2029';
  const frontierFrontFill = isLight ? '#BFC7BF' : '#141820';

  return (
    <section
      aria-label={`${world.name} L2 exterior arrival scene`}
      data-testid={`world-l2-diorama-${world.slug}`}
      data-archetype={blueprint.archetype}
      data-focus-mode={focusMode ? 'true' : 'false'}
      className="relative w-full overflow-hidden border-b-[2px] border-[var(--craft-border)] bg-[var(--craft-surface-alt)] text-[var(--craft-text)]"
    >
      {/* 7-Layer Cinematic Architectural Arrival Diorama */}
      <div className="relative w-full aspect-[16/5.6] min-h-[220px] max-h-[340px]">
        <svg
          viewBox="0 0 1600 480"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full block"
          role="img"
          aria-label={`Illustrated 7-layer exterior architecture of ${world.number} ${world.name}`}
        >
          <CraftSceneDefs sceneKey={sceneKey} />

          {/* LAYER 01: Far Sky, Cavern Struts / Horizon Glow & Celestial Bodies */}
          <g data-layer="01-sky">
            <rect x="0" y="0" width="1600" height="480" fill={skyGradient} />
            <rect x="0" y="0" width="1600" height="480" fill={`url(#${sceneKey}-halftone-dots)`} />
            {world.continent === 'the-frontier' && (
              <rect x="0" y="0" width="1600" height="480" fill={`url(#${sceneKey}-blueprint-grid)`} />
            )}
            {/* Warm Golden Twilight Horizon Band */}
            <ellipse
              cx="800"
              cy="285"
              rx="520"
              ry="190"
              fill={
                world.continent === 'the-frontier'
                  ? `url(#${sceneKey}-glow-acid)`
                  : world.slug === 'commerce-harbor'
                    ? `url(#${sceneKey}-glow-amber)`
                    : `url(#${sceneKey}-glow-orange)`
              }
            />
            {/* Cavern Ceiling Arch Ribs for Subterranean Core Worlds */}
            {world.continent === 'the-core' && (
              <g opacity={isLight ? '0.32' : '0.55'} stroke="#17191E" strokeWidth="6" fill="none">
                <path
                  d="M0 78 Q380 18 800 32 Q1220 18 1600 78"
                  stroke={isLight ? '#A8A191' : '#252934'}
                  strokeWidth="14"
                />
                <path
                  d="M120 0 L210 175 M1480 0 L1390 175"
                  stroke={isLight ? '#B6AFA0' : '#1F232E'}
                  strokeWidth="18"
                />
              </g>
            )}
            {/* Sun (Light Paper) or Crescent Moon & Crisp Stars (Dark Ink) */}
            {isLight ? (
              <circle cx="1452" cy="78" r="32" fill="#FF6A24" stroke="#17191E" strokeWidth="4.5" opacity="0.88" />
            ) : (
              <>
                <circle cx="1452" cy="78" r="32" fill="#F1EEE6" stroke="#17191E" strokeWidth="5" />
                <circle cx="1464" cy="72" r="25" fill="#141821" />
                {[
                  [140, 58, 2.2],
                  [340, 44, 2.5],
                  [620, 62, 2],
                  [1010, 52, 2.5],
                  [1270, 66, 2],
                ].map(([cx, cy, r], i) => (
                  <circle key={i} cx={cx} cy={cy} r={r} fill="#FAF8F2" opacity="0.6" />
                ))}
              </>
            )}
            {/* Drifting CRAFT Airship in Core & Frontier Skies */}
            {world.slug !== 'commerce-harbor' && (
              <g transform="translate(295, 86)">
                <g className="animate-craft-drift">
                  <ellipse cx="0" cy="0" rx="54" ry="20" fill="#FF6A24" stroke="#17191E" strokeWidth="4" />
                  <path d="M-38 0 H38" stroke="#17191E" strokeWidth="2.5" />
                  <rect x="-18" y="20" width="36" height="11" rx="2" fill="#20232A" stroke="#17191E" strokeWidth="3" />
                  <polygon points="-54,0 -68,-11 -68,11" fill="#C94D2B" stroke="#17191E" strokeWidth="3" />
                  <text y="4" textAnchor="middle" fill="#17191E" fontFamily="JetBrains Mono, monospace" fontSize="9" fontWeight="900">
                    CRAFT
                  </text>
                </g>
              </g>
            )}
          </g>

          {/* LAYER 02: Continent-Authentic Terrain, Cliffs, Waterfalls & Harbor Sea */}
          <g data-layer="02-backdrop">
            {world.continent === 'the-core' && (
              <>
                <path
                  d="M0 302 L180 232 L420 264 L640 218 L800 202 L970 220 L1185 262 L1410 228 L1600 295 V480 H0 Z"
                  fill={ridgeFill}
                  stroke="#17191E"
                  strokeWidth="6"
                />
                <path
                  d="M0 388 Q400 348 800 364 Q1200 348 1600 388 V480 H0 Z"
                  fill={ridgeFrontFill}
                  stroke="#17191E"
                  strokeWidth="5"
                />
                {/* Cascading Gorge Waterfall (Eastern Basalt Cliff) */}
                <path
                  d="M1370 250 L1428 250 L1416 472 L1362 472 Z"
                  fill={`url(#${sceneKey}-waterfall-mist)`}
                />
                <line
                  x1="1388"
                  y1="262"
                  x2="1382"
                  y2="462"
                  stroke="#FAF8F2"
                  strokeWidth="3"
                  strokeDasharray="12 10"
                  className="animate-craft-water"
                />
                <line
                  x1="1408"
                  y1="262"
                  x2="1402"
                  y2="462"
                  stroke="#FAF8F2"
                  strokeWidth="2.2"
                  strokeDasharray="9 12"
                  className="animate-craft-water"
                />
              </>
            )}

            {world.continent === 'the-business' && (
              <>
                {/* Upper Mercantile Bluff & Freight Rail Ridge */}
                <path
                  d="M0 288 Q360 228 795 244 Q1240 224 1600 286 V362 H0 Z"
                  fill={businessRidgeFill}
                  stroke="#17191E"
                  strokeWidth="6"
                />
                {/* Distant Container Rail Arch Bridge to Supply Yard */}
                <path
                  d="M1040 252 H1600 V274 H1040 Z"
                  fill={isLight ? '#B7B2A3' : '#2E3340'}
                  stroke="#17191E"
                  strokeWidth="4"
                />
                {[1100, 1210, 1320, 1430, 1540].map((ax) => (
                  <path key={ax} d={`M${ax} 274 V332`} stroke="#17191E" strokeWidth="8" />
                ))}
                {/* Harbor Water Basin */}
                <rect
                  x="0"
                  y="356"
                  width="1600"
                  height="124"
                  fill={`url(#${sceneKey}-water-harbor)`}
                  stroke="#17191E"
                  strokeWidth="5"
                />
                {/* Elevated Timber & Concrete Harbor Quay Wall */}
                <rect
                  x="0"
                  y="340"
                  width="1600"
                  height="22"
                  fill={isLight ? '#9FA4AE' : '#636976'}
                  stroke="#17191E"
                  strokeWidth="4.5"
                />
                <rect x="0" y="340" width="1600" height="6" fill="#F1EEE6" opacity="0.28" />
                {/* Stepped Golden & Signal Orange Water Reflections */}
                <g className="animate-craft-water">
                  <rect x="210" y="384" width="175" height="9" rx="4" fill="#FFD056" opacity="0.62" />
                  <rect x="255" y="408" width="128" height="7" rx="3.5" fill="#FF6A24" opacity="0.52" />
                  <rect x="685" y="394" width="230" height="10" rx="5" fill="#FFD056" opacity="0.58" />
                  <rect x="735" y="422" width="150" height="7" rx="3.5" fill="#FF6A24" opacity="0.48" />
                  <rect x="1140" y="388" width="180" height="9" rx="4" fill="#FFD056" opacity="0.55" />
                  <rect x="1195" y="416" width="118" height="7" rx="3.5" fill="#D9F04A" opacity="0.4" />
                </g>
              </>
            )}

            {world.continent === 'the-frontier' && (
              <>
                <path
                  d="M0 318 L240 242 L590 264 L980 235 L1350 268 L1600 312 V480 H0 Z"
                  fill={frontierRidgeFill}
                  stroke="#17191E"
                  strokeWidth="6"
                />
                <path
                  d="M0 398 Q460 368 800 384 Q1180 368 1600 400 V480 H0 Z"
                  fill={frontierFrontFill}
                  stroke="#17191E"
                  strokeWidth="5"
                />
              </>
            )}
          </g>

          {/* LAYER 03: Structural Viaducts, Approach Stairs & Moored Harbor Vessel */}
          <g data-layer="03-landmarks">
            {world.slug === 'headquarters' && (
              <g>
                <path
                  d="M460 288 H650 V340 H460 Z"
                  fill={isLight ? '#C7C1B0' : '#3B4150'}
                  stroke="#17191E"
                  strokeWidth="5"
                />
                <path d="M515 340 A35 32 0 0 1 595 340 Z" fill="#17191E" />
                <path
                  d="M950 288 H1140 V340 H950 Z"
                  fill={isLight ? '#C7C1B0' : '#3B4150'}
                  stroke="#17191E"
                  strokeWidth="5"
                />
                <path d="M1005 340 A35 32 0 0 1 1085 340 Z" fill="#17191E" />
                <polygon
                  points="712,374 888,374 934,474 666,474"
                  fill={isLight ? '#D7D1C2' : '#2C313D'}
                  stroke="#17191E"
                  strokeWidth="5"
                />
                {[392, 412, 432, 452].map((sy, i) => (
                  <line
                    key={sy}
                    x1={704 - i * 8}
                    y1={sy}
                    x2={896 + i * 8}
                    y2={sy}
                    stroke={isLight ? '#17191E' : '#F1EEE6'}
                    strokeOpacity="0.32"
                    strokeWidth="3"
                  />
                ))}
              </g>
            )}

            {world.slug === 'commerce-harbor' && (
              <g>
                <g transform="translate(1038, 304)">
                  <path d="M0 44 H276 L252 84 H22 Z" fill="#1D212B" stroke="#17191E" strokeWidth="5" />
                  <path d="M14 54 H260" stroke="#FF6A24" strokeWidth="6" />
                  <rect x="28" y="6" width="66" height="38" fill="#F1EEE6" stroke="#17191E" strokeWidth="4" />
                  <rect x="38" y="16" width="18" height="14" fill="#FFD056" stroke="#17191E" strokeWidth="2.5" />
                  <rect x="64" y="16" width="18" height="14" fill="#FFD056" stroke="#17191E" strokeWidth="2.5" />
                  <rect x="44" y="-18" width="22" height="24" fill="#FF6A24" stroke="#17191E" strokeWidth="3.5" />
                  <rect x="108" y="18" width="54" height="26" fill="#C94D2B" stroke="#17191E" strokeWidth="3.5" />
                  <rect x="166" y="18" width="54" height="26" fill="#D9F04A" stroke="#17191E" strokeWidth="3.5" />
                  <rect x="134" y="-6" width="52" height="24" fill="#FF6A24" stroke="#17191E" strokeWidth="3.5" />
                  <text
                    x="150"
                    y="75"
                    textAnchor="middle"
                    fill="#FAF8F2"
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="13"
                    fontWeight="900"
                    letterSpacing="2.4"
                  >
                    CRAFT CARGO
                  </text>
                </g>
              </g>
            )}

            {world.slug !== 'headquarters' && world.slug !== 'commerce-harbor' && (
              /* Bespoke Approach Causeway Plaza for all other 25 Worlds */
              <g>
                <polygon
                  points="724,376 876,376 922,474 678,474"
                  fill={isLight ? '#D7D1C2' : '#262B36'}
                  stroke="#17191E"
                  strokeWidth="4.5"
                />
                <line
                  x1="800"
                  y1="382"
                  x2="800"
                  y2="466"
                  stroke={blueprint.conduitAccent}
                  strokeWidth="3"
                  strokeDasharray="10 8"
                />
              </g>
            )}
          </g>

          {/* LAYER 04: Hero Architecture — Pilot A, Pilot B, or Bespoke 25-World Flanking Wings + Standalone Master */}
          <g data-layer="04-architecture" opacity={isWorldActive ? 1 : 0.88}>
            {world.slug === 'headquarters' ? (
              /* PILOT A — 01 THE HEADQUARTERS */
              <g>
                <rect x="200" y="218" width="272" height="168" rx="6" fill={isLight ? '#E7E2D5' : '#282C36'} stroke="#17191E" strokeWidth="6" />
                <path d="M188 220 L224 186 H448 L484 220 Z" fill="#C94D2B" stroke="#17191E" strokeWidth="5" />
                <rect x="224" y="244" width="58" height="46" fill="#FF9636" stroke="#17191E" strokeWidth="3.5" />
                <rect x="304" y="244" width="58" height="46" fill="#FFD056" stroke="#17191E" strokeWidth="3.5" />
                <rect x="384" y="244" width="58" height="46" fill="#FF9636" stroke="#17191E" strokeWidth="3.5" />
                <rect x="224" y="308" width="218" height="20" fill="#17191E" />
                <rect x="234" y="314" width="76" height="8" fill="#D9F04A" opacity="0.7" />

                <rect x="1128" y="218" width="272" height="168" rx="6" fill={isLight ? '#E7E2D5' : '#282C36'} stroke="#17191E" strokeWidth="6" />
                <path d="M1116 220 L1152 186 H1376 L1412 220 Z" fill="#C94D2B" stroke="#17191E" strokeWidth="5" />
                <rect x="1156" y="244" width="58" height="46" fill="#FFD056" stroke="#17191E" strokeWidth="3.5" />
                <rect x="1236" y="244" width="58" height="46" fill="#FF9636" stroke="#17191E" strokeWidth="3.5" />
                <rect x="1316" y="244" width="58" height="46" fill="#D9F04A" stroke="#17191E" strokeWidth="3.5" />
                <rect x="1156" y="308" width="218" height="20" fill="#17191E" />
                <rect x="1282" y="314" width="80" height="8" fill="#FF6A24" opacity="0.85" />

                <image
                  href="/assets/illustrations/districts/headquarters.svg"
                  x="604"
                  y="24"
                  width="392"
                  height="392"
                  preserveAspectRatio="xMidYMid meet"
                />
              </g>
            ) : world.slug === 'commerce-harbor' ? (
              /* PILOT B — 14 THE COMMERCE HARBOR */
              <g>
                <rect x="172" y="186" width="296" height="158" rx="5" fill={isLight ? '#E7E2D5' : '#282C37'} stroke="#17191E" strokeWidth="6" />
                <path d="M158 190 L204 142 H442 L482 190 Z" fill="#C94D2B" stroke="#17191E" strokeWidth="6" />
                <rect x="198" y="208" width="68" height="44" fill="#FFD056" stroke="#17191E" strokeWidth="3.5" />
                <rect x="286" y="208" width="68" height="44" fill="#FF9636" stroke="#17191E" strokeWidth="3.5" />
                <rect x="374" y="208" width="68" height="44" fill="#FFD056" stroke="#17191E" strokeWidth="3.5" />
                <path d="M186 258 H454 L444 288 H196 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="4" />
                {[214, 258, 302, 346, 390, 424].map((sx) => (
                  <path key={sx} d={`M${sx} 258 L${sx - 3} 288`} stroke="#FAF8F2" strokeWidth="10" />
                ))}
                <rect x="212" y="294" width="54" height="50" fill="#17191E" stroke="#F1EEE6" strokeWidth="2" />
                <rect x="292" y="294" width="54" height="50" fill="#FFD056" stroke="#17191E" strokeWidth="3" />
                <rect x="372" y="294" width="54" height="50" fill="#17191E" stroke="#F1EEE6" strokeWidth="2" />

                <image
                  href="/assets/illustrations/districts/commerce-harbor.svg"
                  x="602"
                  y="24"
                  width="386"
                  height="386"
                  preserveAspectRatio="xMidYMid meet"
                />

                <g transform="translate(1152, 54)">
                  <path d="M36 286 L70 30 H112 L146 286 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="6" />
                  <path d="M52 164 H130 M44 224 H138" stroke="#17191E" strokeWidth="5" />
                  <path d="M-54 48 L244 16 L252 46 L-48 76 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="6" />
                  <circle cx="91" cy="22" r="9" fill="#D9F04A" stroke="#17191E" strokeWidth="3" />
                  <line x1="186" y1="42" x2="186" y2="164" stroke="#FAF8F2" strokeWidth="4" />
                  <rect x="134" y="164" width="106" height="60" rx="4" fill="#D9F04A" stroke="#17191E" strokeWidth="5" />
                  <line x1="158" y1="172" x2="158" y2="216" stroke="#17191E" strokeWidth="3" />
                  <line x1="186" y1="172" x2="186" y2="216" stroke="#17191E" strokeWidth="3" />
                  <line x1="214" y1="172" x2="214" y2="216" stroke="#17191E" strokeWidth="3" />
                </g>

                <g transform="translate(1476, 128)">
                  <polygon points="18,214 32,48 56,48 70,214" fill="#F1EEE6" stroke="#17191E" strokeWidth="5" />
                  <rect x="27" y="102" width="34" height="24" fill="#FF6A24" stroke="#17191E" strokeWidth="3" />
                  <rect x="23" y="156" width="42" height="24" fill="#FF6A24" stroke="#17191E" strokeWidth="3" />
                  <rect x="28" y="24" width="32" height="24" fill="#FFD056" stroke="#17191E" strokeWidth="4" />
                  <polygon points="22,24 44,4 66,24" fill="#17191E" />
                </g>
              </g>
            ) : (
              /* ALL OTHER 25 WORLDS — Bespoke Flanking Architectural Wings + Standalone Vector Master */
              <g>
                <WorldArchetypeWings blueprint={blueprint} isLight={isLight} />
                <ellipse
                  cx="800"
                  cy="366"
                  rx="242"
                  ry="32"
                  fill="#0E1015"
                  opacity={isLight ? '0.28' : '0.72'}
                />
                <image
                  href={world.svgAssetPath}
                  x="612"
                  y="28"
                  width="376"
                  height="376"
                  preserveAspectRatio="xMidYMid meet"
                />
              </g>
            )}
          </g>

          {/* LAYER 05: Environmental Props & Animated Conduit Signals */}
          <g data-layer="05-signals">
            {blueprint.props.map((prop, idx) => (
              <image
                key={`${prop.href}-${idx}`}
                href={prop.href}
                x={prop.x}
                y={prop.y}
                width={prop.width}
                height={prop.height}
              />
            ))}

            <g opacity="0.75">
              <line
                x1="40"
                y1="382"
                x2="585"
                y2="382"
                stroke={blueprint.conduitAccent}
                strokeWidth="2.5"
                strokeDasharray="10 10"
                className="animate-craft-pulse"
              />
              <line
                x1="1015"
                y1="382"
                x2="1560"
                y2="382"
                stroke={blueprint.conduitAccent}
                strokeWidth="2.5"
                strokeDasharray="10 10"
                className="animate-craft-pulse"
              />
            </g>
          </g>

          {/* LAYER 06: Foreground Framing (Pointer-Safe — Parapet / Timber Pilings + Character) */}
          <g data-layer="06-foreground" style={{ pointerEvents: 'none' }}>
            {world.slug === 'commerce-harbor' ? (
              <>
                <rect x="16" y="376" width="30" height="104" fill="#3B2D25" stroke="#17191E" strokeWidth="5" />
                <rect x="1552" y="376" width="30" height="104" fill="#3B2D25" stroke="#17191E" strokeWidth="5" />
                <path d="M46 418 Q135 458 215 446" stroke="#C94D2B" strokeWidth="6" fill="none" />
              </>
            ) : (
              <image
                href="/assets/illustrations/environmental/industrial-railing.svg"
                x="1360"
                y="384"
                width="226"
                height="96"
                preserveAspectRatio="xMidYMax meet"
              />
            )}
            <image
              href={blueprint.characterHref}
              x="28"
              y="306"
              width="148"
              height="172"
              preserveAspectRatio="xMidYMax meet"
            />
          </g>
        </svg>

        {/* LAYER 07: Interactive Contextual Wing Hotspots */}
        {wings.length > 0 && onSelectWing && (
          <div className="absolute inset-0 pointer-events-none z-10 hidden sm:block">
            {wings.map((wing) => {
              const selected = activeWing === wing.id;
              return (
                <button
                  key={wing.id}
                  type="button"
                  onClick={() => onSelectWing(wing.id)}
                  aria-pressed={selected}
                  style={{ left: `${wing.xPct}%`, top: `${wing.yPct}%` }}
                  className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 text-left px-3 py-1.5 border-2 shadow-[3px_3px_0_#17191E] transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#D9F04A] text-[#17191E] border-[#17191E] scale-105'
                      : isLight
                        ? 'bg-[#FAF8F2]/95 hover:bg-[#FF6A24] text-[#17191E] border-[#17191E]'
                        : 'bg-[#17191E]/92 hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border-[#F1EEE6] hover:border-[#17191E]'
                  }`}
                >
                  <div className="font-display text-xs font-extrabold uppercase tracking-wide flex items-center gap-1">
                    {wing.label}
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </div>
                  <div
                    className={`font-mono text-[9.5px] ${
                      selected
                        ? 'text-[#17191E]/80'
                        : isLight
                          ? 'text-[#525660]'
                          : 'text-[#A5A9B3]'
                    }`}
                  >
                    {wing.sublabel}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Top-Left Diegetic Continent & Architecture Stamp */}
        <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2">
          {continent && (
            <button
              type="button"
              onClick={() => onSelectContinent(continent.id)}
              className={`px-2.5 py-1 border font-mono text-[10.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                isLight
                  ? 'bg-[#FAF8F2]/95 hover:bg-[#FF6A24] text-[#17191E] border-[#17191E]'
                  : 'bg-[#17191E]/92 hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border-[#F1EEE6]/45'
              }`}
            >
              Continent {continent.roman} · {continent.name}
            </button>
          )}
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 bg-[#D9F04A] text-[#17191E] border border-[#17191E] font-mono text-[10px] font-extrabold uppercase tracking-wider">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            {world.isPilotHero ? 'Pilot L2 Architecture' : 'Bespoke L2 Diorama'}
          </span>
        </div>

        {/* Top-Right World Activation Toggle (Progressive Disclosure) */}
        {onToggleWorldActive && (
          <div className="absolute top-3 right-3 z-20">
            <button
              type="button"
              onClick={() => onToggleWorldActive(world.slug)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border font-mono text-[10.5px] font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                isWorldActive
                  ? isLight
                    ? 'bg-[#17191E] text-[#D9F04A] border-[#17191E] hover:bg-[#2A2E3A]'
                    : 'bg-[#17191E]/92 text-[#D9F04A] border-[#D9F04A]/60 hover:bg-[#20232A]'
                  : 'bg-[#D9F04A] text-[#17191E] border-[#17191E] hover:bg-[#FAF8F2]'
              }`}
            >
              {isWorldActive ? (
                <>
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>Active in Workspace</span>
                </>
              ) : (
                <>
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>Activate Blueprint</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Mobile Wing Switcher Strip */}
      {wings.length > 0 && onSelectWing && (
        <div
          className={`sm:hidden grid border-t border-[var(--craft-border)] bg-[var(--craft-surface)] ${
            wings.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {wings.map((wing) => {
            const selected = activeWing === wing.id;
            return (
              <button
                key={wing.id}
                type="button"
                onClick={() => onSelectWing(wing.id)}
                className={`py-2 px-1.5 font-mono text-[10px] font-extrabold uppercase border-r last:border-r-0 border-[var(--craft-border)] ${
                  selected ? 'bg-[#D9F04A] text-[#17191E]' : 'text-[var(--craft-text)]'
                }`}
              >
                {wing.label.split(' ')[0]}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
