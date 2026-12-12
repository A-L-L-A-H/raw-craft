import React from 'react';
import { ArrowRight, Check, Plus, Sparkles } from 'lucide-react';
import {
  getContinentById,
  type ContinentId,
  type UniverseWorldMeta,
  type WorldSlug,
} from '../universeRegistry';
import { CraftSceneDefs } from '../../../design/illustration/CraftSceneDefs';

export interface WorldHeroWing {
  id: string;
  label: string;
  sublabel: string;
  xPct: number;
  yPct: number;
}

export const HEADQUARTERS_WINGS: readonly WorldHeroWing[] = [
  { id: 'org', label: 'Org Chart', sublabel: 'Teams · Roles', xPct: 21, yPct: 68 },
  { id: 'goals', label: 'Strategic Goals', sublabel: 'Quarterly OKRs', xPct: 43, yPct: 36 },
  { id: 'budgets', label: 'Budgets', sublabel: 'Q4 Envelopes', xPct: 64, yPct: 36 },
  { id: 'policies', label: 'Policies', sublabel: 'Charter · Governance', xPct: 79, yPct: 68 },
];

export const COMMERCE_HARBOR_WINGS: readonly WorldHeroWing[] = [
  { id: 'catalog', label: 'Catalog & SKUs', sublabel: 'Pricing · Variants', xPct: 23, yPct: 62 },
  { id: 'storefronts', label: 'Storefronts & POS', sublabel: 'Web · Retail Terminals', xPct: 50, yPct: 54 },
  { id: 'fulfillment', label: 'Orders & Fulfillment', sublabel: 'Dispatch → Supply Yard', xPct: 77, yPct: 48 },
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
  const continent = getContinentById(world.continent);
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

  return (
    <section
      aria-label={`${world.name} exterior arrival scene`}
      data-focus-mode={focusMode ? 'true' : 'false'}
      className="relative w-full overflow-hidden border-[2px] border-[#17191E] bg-[#17191E] text-[#FAF8F2]"
    >
      {/* 7-Layer Cinematic Architectural Arrival Diorama */}
      <div className="relative w-full aspect-[16/6.2] min-h-[220px] max-h-[340px]">
        <svg
          viewBox="0 0 1600 480"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full block"
          role="img"
          aria-label={`Illustrated exterior architecture of ${world.number} ${world.name}`}
        >
          <defs>
            <CraftSceneDefs sceneKey={sceneKey} />
          </defs>

          {/* LAYER 01: Sky & Atmospheric Backdrop */}
          <g data-layer="01-sky">
            <rect x="0" y="0" width="1600" height="480" fill={skyGradient} />
            <rect x="0" y="0" width="1600" height="480" fill={`url(#${sceneKey}-halftone-dots)`} />
            {world.continent === 'the-frontier' && (
              <rect x="0" y="0" width="1600" height="480" fill={`url(#${sceneKey}-blueprint-grid)`} />
            )}
            <circle cx="1440" cy="86" r="34" fill="#F1EEE6" stroke="#17191E" strokeWidth="5" />
            <ellipse
              cx="800"
              cy="280"
              rx="420"
              ry="170"
              fill={
                world.continent === 'the-frontier'
                  ? `url(#${sceneKey}-glow-acid)`
                  : `url(#${sceneKey}-glow-orange)`
              }
            />
          </g>

          {/* LAYER 02: Specialized Terrain & Horizon */}
          <g data-layer="02-backdrop">
            {world.continent === 'the-core' && (
              <>
                <path
                  d="M0 320 L240 245 L510 278 L800 220 L1120 272 L1390 238 L1600 305 V480 H0 Z"
                  fill="#20232A"
                  stroke="#17191E"
                  strokeWidth="6"
                />
                <path
                  d="M0 398 Q420 356 800 374 Q1200 356 1600 396 V480 H0 Z"
                  fill="#191C22"
                  stroke="#17191E"
                  strokeWidth="5"
                />
                <path
                  d="M1240 264 L1288 264 L1278 468 L1234 468 Z"
                  fill={`url(#${sceneKey}-waterfall-mist)`}
                />
                <line
                  x1="1256"
                  y1="274"
                  x2="1252"
                  y2="458"
                  stroke="#FAF8F2"
                  strokeWidth="2.5"
                  strokeDasharray="12 10"
                  className="animate-craft-water"
                />
              </>
            )}

            {world.continent === 'the-business' && (
              <>
                <path
                  d="M0 296 Q400 248 800 262 Q1220 248 1600 298 V372 H0 Z"
                  fill="#232631"
                  stroke="#17191E"
                  strokeWidth="6"
                />
                <rect x="0" y="366" width="1600" height="114" fill={`url(#${sceneKey}-water-harbor)`} stroke="#17191E" strokeWidth="5" />
                <rect x="0" y="352" width="1600" height="20" fill="#636976" stroke="#17191E" strokeWidth="4" />
                <g className="animate-craft-water">
                  <rect x="260" y="400" width="160" height="8" rx="4" fill="#FFD056" opacity="0.58" />
                  <rect x="705" y="418" width="210" height="9" rx="4" fill="#FF6A24" opacity="0.52" />
                  <rect x="1150" y="404" width="150" height="8" rx="4" fill="#FFD056" opacity="0.48" />
                </g>
              </>
            )}

            {world.continent === 'the-frontier' && (
              <>
                <path
                  d="M0 326 L260 250 L620 270 L1000 245 L1360 274 L1600 320 V480 H0 Z"
                  fill="#1B2029"
                  stroke="#17191E"
                  strokeWidth="6"
                />
                <path
                  d="M0 402 Q480 374 800 388 Q1180 374 1600 404 V480 H0 Z"
                  fill="#151820"
                  stroke="#17191E"
                  strokeWidth="5"
                />
              </>
            )}
          </g>

          {/* LAYER 03–04: Bespoke Pilot Hero Diorama OR Modular Standalone World Master SVG */}
          <g data-layer="04-architecture">
            {world.slug === 'headquarters' ? (
              /* PILOT HERO #1 — 01 THE HEADQUARTERS (Bespoke Citadel Panorama) */
              <g>
                {/* Flanking Governance Wings (Left & Right Buttresses) */}
                <rect x="235" y="232" width="260" height="162" rx="6" fill="#2B2F3A" stroke="#17191E" strokeWidth="6" />
                <rect x="258" y="256" width="54" height="44" fill="#FF9636" stroke="#17191E" strokeWidth="3.5" />
                <rect x="328" y="256" width="54" height="44" fill="#FFD056" stroke="#17191E" strokeWidth="3.5" />
                <rect x="398" y="256" width="54" height="44" fill="#FF9636" stroke="#17191E" strokeWidth="3.5" />
                <rect x="258" y="318" width="194" height="16" fill="#17191E" />

                <rect x="1105" y="232" width="260" height="162" rx="6" fill="#2B2F3A" stroke="#17191E" strokeWidth="6" />
                <rect x="1132" y="256" width="54" height="44" fill="#FFD056" stroke="#17191E" strokeWidth="3.5" />
                <rect x="1202" y="256" width="54" height="44" fill="#FF9636" stroke="#17191E" strokeWidth="3.5" />
                <rect x="1272" y="256" width="54" height="44" fill="#D9F04A" stroke="#17191E" strokeWidth="3.5" />
                <rect x="1132" y="318" width="194" height="16" fill="#17191E" />

                {/* Connecting Sky-Walks */}
                <rect x="488" y="280" width="142" height="36" fill="#3B4150" stroke="#17191E" strokeWidth="5" />
                <rect x="970" y="280" width="142" height="36" fill="#3B4150" stroke="#17191E" strokeWidth="5" />

                {/* Central Citadel Master SVG (High-Res Standalone Vector) */}
                <image
                  href="/assets/illustrations/districts/headquarters.svg"
                  x="610"
                  y="34"
                  width="380"
                  height="380"
                  preserveAspectRatio="xMidYMid meet"
                />

                {/* Drifting CRAFT Airship above Citadel */}
                <g transform="translate(310, 96)">
                  <g className="animate-craft-drift">
                    <ellipse cx="0" cy="0" rx="52" ry="19" fill="#FF6A24" stroke="#17191E" strokeWidth="4" />
                    <path d="M-36 0 H36" stroke="#17191E" strokeWidth="2.5" />
                    <rect x="-16" y="19" width="32" height="10" rx="2" fill="#20232A" stroke="#17191E" strokeWidth="3" />
                  </g>
                </g>
              </g>
            ) : world.slug === 'commerce-harbor' ? (
              /* PILOT HERO #2 — 14 THE COMMERCE HARBOR (Bespoke Waterfront Crane & Quay) */
              <g>
                {/* Left Catalog Warehouse & Storefront Arcade */}
                <rect x="210" y="198" width="275" height="156" rx="6" fill="#2B2F3A" stroke="#17191E" strokeWidth="6" />
                <path d="M198 202 L242 152 H456 L496 202 Z" fill="#C94D2B" stroke="#17191E" strokeWidth="6" />
                {/* Striped Mercantile Awning */}
                <path d="M224 268 H470 L460 296 H234 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="4" />
                <rect x="242" y="220" width="60" height="40" fill="#FFD056" stroke="#17191E" strokeWidth="3.5" />
                <rect x="318" y="220" width="60" height="40" fill="#FF9636" stroke="#17191E" strokeWidth="3.5" />
                <rect x="394" y="220" width="60" height="40" fill="#FFD056" stroke="#17191E" strokeWidth="3.5" />

                {/* Right Towering Gantry Crane + Freight Barge toward Supply Yard */}
                <g transform="translate(1150, 74)">
                  <path d="M40 278 L72 34 H110 L142 278 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="6" />
                  <path d="M-40 52 L225 22 L232 48 L-34 76 Z" fill="#FF6A24" stroke="#17191E" strokeWidth="6" />
                  <line x1="175" y1="46" x2="175" y2="176" stroke="#FAF8F2" strokeWidth="4" />
                  {/* Hanging Cargo Container */}
                  <rect x="128" y="176" width="96" height="58" rx="4" fill="#D9F04A" stroke="#17191E" strokeWidth="5" />
                  <line x1="152" y1="184" x2="152" y2="226" stroke="#17191E" strokeWidth="3" />
                  <line x1="176" y1="184" x2="176" y2="226" stroke="#17191E" strokeWidth="3" />
                  <line x1="200" y1="184" x2="200" y2="226" stroke="#17191E" strokeWidth="3" />
                </g>

                {/* Central Commerce Harbor Master SVG */}
                <image
                  href="/assets/illustrations/districts/commerce-harbor.svg"
                  x="612"
                  y="36"
                  width="376"
                  height="376"
                  preserveAspectRatio="xMidYMid meet"
                />
              </g>
            ) : (
              /* ALL OTHER 25 WORLDS — High-Impact Standalone Vector Centerpiece */
              <g>
                <ellipse cx="800" cy="364" rx="235" ry="34" fill="#0E1015" opacity="0.72" />
                <image
                  href={world.svgAssetPath}
                  x="618"
                  y="38"
                  width="364"
                  height="364"
                  preserveAspectRatio="xMidYMid meet"
                />
              </g>
            )}
          </g>

          {/* LAYER 05: Ambient Conduit Lines */}
          <g data-layer="05-signals" opacity="0.65">
            <line
              x1="40"
              y1="382"
              x2="600"
              y2="382"
              stroke={continent?.accentCue ?? '#FF6A24'}
              strokeWidth="2.5"
              strokeDasharray="10 10"
              className="animate-craft-pulse"
            />
            <line
              x1="1000"
              y1="382"
              x2="1560"
              y2="382"
              stroke={continent?.accentCue ?? '#FF6A24'}
              strokeWidth="2.5"
              strokeDasharray="10 10"
              className="animate-craft-pulse"
            />
          </g>

          {/* LAYER 06: Diegetic Character Presence across all 3 Continents */}
          {(() => {
            const heroChar =
              world.slug === 'headquarters' || world.slug === 'mission-yard' || world.slug === 'town-square'
                ? '/assets/illustrations/characters/rocksoul.svg'
                : world.slug === 'workshop' || world.slug === 'garage' || world.slug === 'product-foundry' || world.slug === 'market-square'
                  ? '/assets/illustrations/characters/craft-cat.svg'
                  : world.slug === 'crew-district' || world.slug === 'cloudworks' || world.slug === 'operations-plant' || world.slug === 'circuit-lab' || world.slug === 'signal-tower'
                    ? '/assets/illustrations/characters/craft-bot.svg'
                    : world.slug === 'commerce-harbor' || world.slug === 'exchange' || world.slug === 'treasury' || world.slug === 'supply-yard' || world.slug === 'bazaar'
                      ? '/assets/illustrations/characters/rocks-mascot.svg'
                      : world.slug === 'archive' || world.slug === 'academy' || world.slug === 'research-lab' || world.slug === 'observatory' || world.slug === 'legal-hall' || world.slug === 'guardian-citadel'
                        ? '/assets/illustrations/characters/muthenroshi.svg'
                        : '/assets/illustrations/characters/craft-bot.svg';
            return (
              <g data-layer="06-foreground">
                <image
                  href={heroChar}
                  x="30"
                  y="314"
                  width="144"
                  height="162"
                  preserveAspectRatio="xMidYMax meet"
                />
              </g>
            );
          })()}
        </svg>

        {/* LAYER 07: Interactive Wing Hotspots (Pilot Heroes #1 & #2) */}
        {wings.length > 0 && onSelectWing && (
          <div className="absolute inset-0 pointer-events-none z-10 hidden sm:block">
            {wings.map((wing) => {
              const selected = activeWing === wing.id;
              return (
                <button
                  key={wing.id}
                  type="button"
                  onClick={() => onSelectWing(wing.id)}
                  style={{ left: `${wing.xPct}%`, top: `${wing.yPct}%` }}
                  className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 text-left px-3 py-1.5 rounded-[5px] border-2 shadow-[3px_3px_0_#17191E] transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#D9F04A] text-[#17191E] border-[#17191E] scale-105'
                      : 'bg-[#17191E]/92 hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border-[#F1EEE6] hover:border-[#17191E]'
                  }`}
                >
                  <div className="font-display text-xs font-extrabold uppercase tracking-wide flex items-center gap-1">
                    {wing.label}
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </div>
                  <div
                    className={`font-mono text-[9.5px] ${
                      selected ? 'text-[#17191E]/80' : 'text-[#A5A9B3]'
                    }`}
                  >
                    {wing.sublabel}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Top-Left Diegetic Continent & Pilot Stamp */}
        <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2">
          {continent && (
            <button
              type="button"
              onClick={() => onSelectContinent(continent.id)}
              className="px-2.5 py-1 bg-[#17191E]/92 hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border border-[#F1EEE6]/40 font-mono text-[10.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              Continent {continent.roman} · {continent.name}
            </button>
          )}
          {world.isPilotHero && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#D9F04A] text-[#17191E] border border-[#17191E] font-mono text-[10px] font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              Pilot Hero Architecture
            </span>
          )}
        </div>

        {/* Top-Right World Activation Toggle (Progressive Disclosure) */}
        {onToggleWorldActive && (
          <div className="absolute top-3 right-3 z-20">
            <button
              type="button"
              onClick={() => onToggleWorldActive(world.slug)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border font-mono text-[10.5px] font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                isWorldActive
                  ? 'bg-[#17191E]/92 text-[#D9F04A] border-[#D9F04A]/60 hover:bg-[#20232A]'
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

      {/* Mobile Wing Switcher Strip for Pilot Heroes */}
      {wings.length > 0 && onSelectWing && (
        <div
          className={`sm:hidden grid border-t border-[#343844] bg-[#20232A] ${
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
                className={`py-2 px-1.5 font-mono text-[10px] font-extrabold uppercase border-r last:border-r-0 border-[#343844] ${
                  selected ? 'bg-[#D9F04A] text-[#17191E]' : 'text-[#FAF8F2]'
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
