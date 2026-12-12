import { useMemo, useRef, useState } from 'react';
import { ArrowRight, Compass, GitBranch, Layers, Sparkles, X } from 'lucide-react';
import {
  CONTINENTS,
  INDUSTRY_PACKS,
  UNIVERSE_WORKFLOWS,
  UNIVERSE_WORLDS,
  getIndustryPackBySlug,
  getWorldBySlug,
  getWorldsByContinent,
  type ContinentId,
  type WorldSlug,
} from '../universeRegistry';
import type { NexusEventRecord, WorkItemRecord } from '../../../kernel/types';
import { SevenLayerSceneCanvas } from '../engine/SevenLayerSceneCanvas';
import { CraftSceneDefs } from '../../../design/illustration/CraftSceneDefs';
import { CraftCrownMark, DestinationVignette } from '../../../design/illustration/CraftBrandMarks';
import { UniverseHoverCard } from './UniverseHoverCard';
import { UniverseWorkflowLayer } from './UniverseWorkflowLayer';

interface UniverseSceneProps {
  enabledWorlds: string[];
  industryPackSlug: string;
  focusMode: boolean;
  nexusEvents: NexusEventRecord[];
  workItems: WorkItemRecord[];
  onSelectContinent: (continentId: ContinentId) => void;
  onSelectWorld: (slug: WorldSlug) => void;
  onSelectIndustryPack: (packSlug: string) => void;
  onToggleWorldActive: (slug: WorldSlug) => void;
  onOpenAtlas: (workflowCode?: string) => void;
  onOpenNexus: () => void;
}

/** Coordinates on the 1600x960 Universe Panorama for iconic World landmarks */
const UNIVERSE_STAGE_COORDS: Record<WorldSlug, { x: number; y: number; size: number }> = {
  // Continent I — The Core (Northwest Elevated Basalt Mesa)
  'signal-tower': { x: 205, y: 215, size: 78 },
  headquarters: { x: 375, y: 235, size: 112 },
  archive: { x: 545, y: 225, size: 84 },
  'circuit-lab': { x: 180, y: 345, size: 76 },
  'mission-yard': { x: 475, y: 350, size: 82 },
  workshop: { x: 280, y: 420, size: 74 },
  garage: { x: 560, y: 440, size: 78 },
  'crew-district': { x: 200, y: 500, size: 78 },
  'portal-gate': { x: 385, y: 515, size: 92 },

  // Continent II — The Business (Northeast Mercantile Peninsula & Harbor)
  exchange: { x: 1030, y: 245, size: 84 },
  treasury: { x: 1205, y: 210, size: 90 },
  'people-commons': { x: 1380, y: 240, size: 82 },
  'market-square': { x: 965, y: 360, size: 80 },
  'product-foundry': { x: 1125, y: 345, size: 80 },
  'town-square': { x: 1295, y: 340, size: 92 },
  'commerce-harbor': { x: 1035, y: 495, size: 108 },
  'service-quarter': { x: 1215, y: 485, size: 80 },
  'supply-yard': { x: 1390, y: 470, size: 86 },

  // Continent III — The Frontier (Southern High-Altitude Ridge & Horizon)
  observatory: { x: 485, y: 690, size: 86 },
  'guardian-citadel': { x: 655, y: 675, size: 92 },
  'legal-hall': { x: 830, y: 675, size: 84 },
  academy: { x: 1010, y: 690, size: 84 },
  cloudworks: { x: 435, y: 805, size: 86 },
  'operations-plant': { x: 605, y: 825, size: 86 },
  'research-lab': { x: 790, y: 820, size: 84 },
  bazaar: { x: 970, y: 810, size: 84 },
  network: { x: 1145, y: 780, size: 94 },
};

const CONTINENT_PORTALS: Array<{
  id: ContinentId;
  xPct: number;
  yPct: number;
  accent: string;
}> = [
  { id: 'the-core', xPct: 24, yPct: 12.2, accent: '#FF6A24' },
  { id: 'the-business', xPct: 75.5, yPct: 12.2, accent: '#C94D2B' },
  { id: 'the-frontier', xPct: 50, yPct: 62.5, accent: '#D9F04A' },
];

export function UniverseScene({
  enabledWorlds,
  industryPackSlug,
  focusMode,
  nexusEvents,
  workItems,
  onSelectContinent,
  onSelectWorld,
  onSelectIndustryPack,
  onToggleWorldActive,
  onOpenAtlas,
  onOpenNexus,
}: UniverseSceneProps) {
  const [hoveredContinent, setHoveredContinent] = useState<ContinentId | null>(null);
  const [hoveredWorld, setHoveredWorld] = useState<WorldSlug | null>(null);
  const [activeWorkflowCode, setActiveWorkflowCode] = useState<string | null>(null);
  const hoverCloseTimer = useRef<number | null>(null);

  const enabledSet = new Set(enabledWorlds);
  const activePack = getIndustryPackBySlug(industryPackSlug) ?? INDUSTRY_PACKS[0];
  const latestEvent = nexusEvents[0];
  const featuredPacks = INDUSTRY_PACKS.slice(0, 4);
  const featuredWorkflows = UNIVERSE_WORKFLOWS.slice(0, 6);

  const itemCountByWorld = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of workItems) {
      if (item.status !== 'done') {
        counts[item.destinationSlug] = (counts[item.destinationSlug] ?? 0) + 1;
      }
    }
    return counts;
  }, [workItems]);

  const scheduleHoverClose = () => {
    if (hoverCloseTimer.current) window.clearTimeout(hoverCloseTimer.current);
    hoverCloseTimer.current = window.setTimeout(() => setHoveredWorld(null), 160);
  };

  const keepHoverOpen = (slug?: WorldSlug) => {
    if (hoverCloseTimer.current) window.clearTimeout(hoverCloseTimer.current);
    if (slug) setHoveredWorld(slug);
  };

  const hoveredWorldMeta = hoveredWorld ? getWorldBySlug(hoveredWorld) : null;

  return (
    <div className="relative w-full min-h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-3.5rem)] md:overflow-hidden bg-[#17191E] text-[#FAF8F2]">
      {/* ===================================================================== */}
      {/* DESKTOP 7-LAYER ILLUSTRATED 3-CONTINENT UNIVERSE PANORAMA (md+)       */}
      {/* ===================================================================== */}
      <div className="hidden md:block w-full h-full">
        <SevenLayerSceneCanvas
          sceneId="craft-universe-canvas"
          ariaLabel="CRAFT Universe Panorama: Three Continents and Twenty-Seven Worlds anchored by Central Plaza and The Nexus"
          focusMode={focusMode}
          defs={<CraftSceneDefs sceneKey="univ" />}
          layer01Sky={
            <>
              <rect x="0" y="0" width="1600" height="960" fill="url(#univ-sky-universe)" />
              <rect x="0" y="0" width="1600" height="960" fill="url(#univ-halftone-dots)" />
              {/* Crisp comic-zine starfield & crescent moon */}
              <circle cx="1445" cy="94" r="38" fill="#F1EEE6" stroke="#17191E" strokeWidth="5" />
              <circle cx="1460" cy="86" r="32" fill="#12141A" />
              {[
                [120, 80, 2.5],
                [275, 112, 2],
                [690, 96, 3],
                [885, 74, 2.2],
                [1085, 108, 2.4],
                [1310, 82, 2.5],
                [95, 650, 2],
                [1495, 690, 2.8],
                [1350, 845, 2.4],
                [265, 860, 2.2],
              ].map(([cx, cy, r], i) => (
                <circle key={i} cx={cx} cy={cy} r={r} fill="#FAF8F2" opacity="0.65" />
              ))}
              {/* Subtle atmospheric continent aura halos */}
              <ellipse cx="375" cy="365" rx="340" ry="220" fill="url(#univ-glow-orange)" />
              <ellipse cx="1195" cy="365" rx="350" ry="220" fill="url(#univ-glow-amber)" />
              <ellipse cx="795" cy="765" rx="450" ry="185" fill="url(#univ-glow-acid)" />
            </>
          }
          layer02Backdrop={
            <>
              {/* Harbor Water Sea separating Business Waterfront & Southern Strait */}
              <path
                d="M840 480 Q1120 440 1600 470 V635 Q1220 605 840 610 Z"
                fill="url(#univ-water-harbor)"
                stroke="#17191E"
                strokeWidth="4"
              />
              {/* Continent I: The Core — Basalt Subterranean Mesa */}
              <path
                d="M86 355 C96 205 210 154 378 158 C545 162 668 228 672 365 C676 490 562 574 376 576 C192 578 78 498 86 355 Z"
                fill="#20232A"
                stroke={hoveredContinent === 'the-core' ? '#FF6A24' : '#17191E'}
                strokeWidth={hoveredContinent === 'the-core' ? '7' : '6'}
              />
              <path
                d="M116 368 C126 240 230 190 378 194 C525 198 634 252 638 368 C640 468 544 542 376 544 C208 546 108 480 116 368 Z"
                fill="#262A34"
                stroke="#353B48"
                strokeWidth="2.5"
              />

              {/* Continent II: The Business — Mercantile Peninsula & Quay */}
              <path
                d="M904 360 C916 208 1044 152 1214 156 C1382 160 1506 232 1508 370 C1510 502 1396 574 1205 574 C1018 574 892 500 904 360 Z"
                fill="#22252E"
                stroke={hoveredContinent === 'the-business' ? '#FF6A24' : '#17191E'}
                strokeWidth={hoveredContinent === 'the-business' ? '7' : '6'}
              />
              <path
                d="M936 370 C946 244 1058 192 1212 196 C1364 200 1474 256 1476 372 C1478 476 1378 542 1205 542 C1034 542 926 482 936 370 Z"
                fill="#2B2C35"
                stroke="#433E44"
                strokeWidth="2.5"
              />

              {/* Continent III: The Frontier — High-Altitude Southern Ridge */}
              <path
                d="M320 770 C338 644 500 598 795 602 C1090 606 1254 652 1268 776 C1280 886 1106 936 795 936 C484 936 304 888 320 770 Z"
                fill="#1D2129"
                stroke={hoveredContinent === 'the-frontier' ? '#D9F04A' : '#17191E'}
                strokeWidth={hoveredContinent === 'the-frontier' ? '7' : '6'}
              />
              <path
                d="M362 775 C378 672 522 632 795 636 C1068 640 1216 678 1228 778 C1238 864 1086 906 795 906 C504 906 348 866 362 775 Z"
                fill="#232833"
                stroke="#363D4C"
                strokeWidth="2.5"
              />
            </>
          }
          layer03Landmarks={
            <>
              {/* Great Waterfall cascading between Core & Central Gorge */}
              <path d="M680 302 L724 302 L716 426 L686 426 Z" fill="url(#univ-waterfall-mist)" />
              <line x1="696" y1="308" x2="694" y2="416" stroke="#FAF8F2" strokeWidth="2.5" strokeDasharray="10 8" className="animate-craft-water" />
              <line x1="710" y1="308" x2="708" y2="418" stroke="#FAF8F2" strokeWidth="2" strokeDasharray="8 10" className="animate-craft-water" />

              {/* Inter-Continent Bridges: Sky Bridge (Core ↔ Business), Signal Pier (Core ↔ Frontier), Freight Viaduct (Business ↔ Frontier) */}
              {/* 1. Sky Bridge (Core ↔ Business) */}
              <path
                id="bridge-sky"
                d="M652 340 Q795 278 928 340"
                stroke="#17191E"
                strokeWidth="16"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d="M652 340 Q795 278 928 340"
                stroke="#FF6A24"
                strokeWidth="7"
                fill="none"
                strokeLinecap="round"
              />
              <text x="795" y="294" textAnchor="middle" fill="#F1EEE6" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700" letterSpacing="1.6">
                SKY BRIDGE
              </text>

              {/* 2. Signal Pier (Core ↔ Frontier) */}
              <path
                d="M465 552 Q565 628 635 660"
                stroke="#17191E"
                strokeWidth="14"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d="M465 552 Q565 628 635 660"
                stroke="#D9F04A"
                strokeWidth="5.5"
                strokeDasharray="10 8"
                fill="none"
              />
              <text x="515" y="618" textAnchor="end" fill="#D9F04A" fontFamily="JetBrains Mono, monospace" fontSize="10.5" fontWeight="700" letterSpacing="1.2">
                SIGNAL PIER
              </text>

              {/* 3. Freight Viaduct (Business ↔ Frontier) */}
              <path
                d="M1135 554 Q1045 626 968 658"
                stroke="#17191E"
                strokeWidth="14"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d="M1135 554 Q1045 626 968 658"
                stroke="#C94D2B"
                strokeWidth="6"
                fill="none"
              />
              <text x="1085" y="618" textAnchor="start" fill="#F1EEE6" fontFamily="JetBrains Mono, monospace" fontSize="10.5" fontWeight="700" letterSpacing="1.2">
                FREIGHT VIADUCT
              </text>

              {/* Central Plaza / The Nexus Heart */}
              <g transform="translate(795, 472)">
                <circle cx="0" cy="0" r="88" fill="#17191E" stroke="#FF6A24" strokeWidth="4" />
                <circle cx="0" cy="0" r="70" fill="#20232A" stroke="#D9F04A" strokeWidth="2.5" strokeDasharray="8 6" />
                <circle cx="0" cy="0" r="48" fill="#17191E" stroke="#F1EEE6" strokeWidth="2.5" />
                {/* Crown emblem */}
                <path
                  d="M-19 2 L-15 -18 L-4 -7 L0 -22 L4 -7 L15 -18 L19 2 Z"
                  fill="#FF6A24"
                  stroke="#FAF8F2"
                  strokeWidth="2.2"
                  strokeLinejoin="miter"
                />
                <text y="24" textAnchor="middle" fill="#D9F04A" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="800" letterSpacing="1.6">
                  THE NEXUS
                </text>
                <rect x="-64" y="54" width="128" height="18" rx="3" fill="#17191E" stroke="#D9F04A" strokeWidth="1.5" />
                <text y="66.5" textAnchor="middle" fill="#FAF8F2" fontFamily="JetBrains Mono, monospace" fontSize="8.5" fontWeight="800" letterSpacing="0.8">
                  10 SHARED SERVICES
                </text>
              </g>

              {/* Meridian Conduit Spokes linking Central Plaza to all 3 Continents */}
              <line x1="712" y1="450" x2="585" y2="418" stroke="#FF6A24" strokeWidth="3" strokeDasharray="6 6" opacity="0.7" />
              <line x1="878" y1="450" x2="1008" y2="418" stroke="#FF6A24" strokeWidth="3" strokeDasharray="6 6" opacity="0.7" />
              <line x1="795" y1="560" x2="795" y2="628" stroke="#D9F04A" strokeWidth="3" strokeDasharray="6 6" opacity="0.7" />
            </>
          }
          layer04Architecture={
            <>
              {/* Render all 27 Standalone Vector Worlds with Industry Pack Progressive Disclosure */}
              {UNIVERSE_WORLDS.map((world) => {
                const pos = UNIVERSE_STAGE_COORDS[world.slug];
                const isActive = enabledSet.has(world.slug);
                const isHovered = hoveredWorld === world.slug;
                return (
                  <g
                    key={world.slug}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    opacity={isActive ? 1 : 0.32}
                    style={{
                      filter: isActive
                        ? isHovered
                          ? 'drop-shadow(0 0 12px rgba(255,106,36,0.7))'
                          : 'drop-shadow(0 4px 6px rgba(0,0,0,0.65))'
                        : 'grayscale(1) contrast(0.85)',
                    }}
                  >
                    {/* Base glow pad for active Worlds */}
                    {isActive && (
                      <ellipse
                        cx="0"
                        cy={pos.size * 0.32}
                        rx={pos.size * 0.44}
                        ry={pos.size * 0.14}
                        fill={world.isPilotHero ? '#FF6A24' : '#D9F04A'}
                        opacity={world.isPilotHero ? 0.35 : 0.18}
                      />
                    )}
                    <image
                      href={world.svgAssetPath}
                      x={-pos.size / 2}
                      y={-pos.size / 2}
                      width={pos.size}
                      height={pos.size}
                      preserveAspectRatio="xMidYMid meet"
                    />
                    {/* Crisp comic number tag under each World */}
                    <g transform={`translate(0, ${pos.size * 0.46})`}>
                      <rect
                        x={world.isPilotHero ? -28 : -18}
                        y="-9"
                        width={world.isPilotHero ? 56 : 36}
                        height="17"
                        rx="3"
                        fill={world.isPilotHero ? '#D9F04A' : isActive ? '#17191E' : '#20232A'}
                        stroke={world.isPilotHero ? '#17191E' : isActive ? '#D9F04A' : '#4C5260'}
                        strokeWidth="1.5"
                      />
                      <text
                        y="3"
                        textAnchor="middle"
                        fill={world.isPilotHero ? '#17191E' : isActive ? '#FAF8F2' : '#81858D'}
                        fontFamily="JetBrains Mono, monospace"
                        fontSize="9.5"
                        fontWeight="800"
                      >
                        {world.isPilotHero ? `★ ${world.number}` : world.number}
                      </text>
                    </g>
                  </g>
                );
              })}
            </>
          }
          layer05Signals={
            <>
              {/* Live Nexus Transit Pulse Lines driven by real SQLite nexus_events */}
              {!activeWorkflowCode &&
                nexusEvents.slice(0, 4).map((ev, idx) => {
                  const fromPos = UNIVERSE_STAGE_COORDS[ev.fromWorldSlug as WorldSlug];
                  const toPos = UNIVERSE_STAGE_COORDS[ev.toWorldSlug as WorldSlug];
                  if (!fromPos || !toPos) return null;
                  const midX = (fromPos.x + toPos.x) / 2;
                  const midY = (fromPos.y + toPos.y) / 2 - 36;
                  const stroke = idx % 2 === 0 ? '#D9F04A' : '#FF6A24';
                  return (
                    <g key={ev.id}>
                      <path
                        d={`M ${fromPos.x} ${fromPos.y} Q ${midX} ${midY} ${toPos.x} ${toPos.y}`}
                        stroke={stroke}
                        strokeWidth="2.5"
                        strokeDasharray="10 10"
                        fill="none"
                        opacity="0.72"
                        className="animate-craft-pulse"
                      />
                      <circle cx={midX} cy={midY + 14} r="4.5" fill={stroke} stroke="#17191E" strokeWidth="2" />
                    </g>
                  );
                })}
              {/* Live Interactive Workflow A–J Trace Arcs & Numbered Waypoints */}
              <UniverseWorkflowLayer
                workflowCode={activeWorkflowCode}
                coords={UNIVERSE_STAGE_COORDS}
                onSelectWorld={onSelectWorld}
              />
            </>
          }
          layer06Foreground={
            <>
              {/* Subtle Punk-Zine Brand Crest Header integrated into Sky Top Center */}
              <g transform="translate(800, 74)">
                <path
                  d="M-236 -28 L236 -33 L226 23 L-226 27 Z"
                  fill="#17191E"
                  stroke="#F1EEE6"
                  strokeWidth="3"
                />
                <text
                  y="-1"
                  textAnchor="middle"
                  fill="#FAF8F2"
                  fontFamily="Bricolage Grotesque, sans-serif"
                  fontWeight="800"
                  fontSize="22"
                  letterSpacing="2.5"
                >
                  THE CRAFT UNIVERSE
                </text>
                <text
                  y="16"
                  textAnchor="middle"
                  fill="#FF6A24"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fontSize="10"
                  letterSpacing="2"
                >
                  3 CONTINENTS · 27 WORLDS · ONE OPERATING SYSTEM
                </text>
              </g>
            </>
          }
          layer07Hotspots={
            <>
              {/* 3 Interactive Continent Entrance Portals */}
              {CONTINENT_PORTALS.map((portal) => {
                const c = CONTINENTS.find((item) => item.id === portal.id)!;
                const cWorlds = getWorldsByContinent(portal.id);
                const activeCount = cWorlds.filter((w) => enabledSet.has(w.slug)).length;
                return (
                  <button
                    key={portal.id}
                    type="button"
                    aria-label={`Enter Continent ${c.roman}: ${c.name} (${c.worldRange})`}
                    onClick={() => onSelectContinent(portal.id)}
                    onMouseEnter={() => setHoveredContinent(portal.id)}
                    onMouseLeave={() => setHoveredContinent(null)}
                    style={{ left: `${portal.xPct}%`, top: `${portal.yPct}%` }}
                    className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 group flex items-center gap-2.5 bg-[#17191E]/95 hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border-2 border-[#F1EEE6] hover:border-[#17191E] px-3.5 py-2 rounded-[6px] shadow-[4px_4px_0_#17191E] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9F04A]"
                  >
                    <span
                      className="font-mono text-[11px] font-extrabold px-1.5 py-0.5 rounded-[3px] text-[#17191E]"
                      style={{ backgroundColor: portal.accent }}
                    >
                      {c.roman}
                    </span>
                    <div className="text-left leading-tight">
                      <div className="font-display text-sm font-extrabold uppercase tracking-wide flex items-center gap-1.5">
                        {c.name}
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <div className="font-mono text-[10px] text-[#A5A9B3] group-hover:text-[#17191E]/85">
                        {c.worldRange} · {activeCount}/9 Active
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Central Plaza / THE NEXUS Interactive Inspector Portal */}
              <button
                type="button"
                aria-label="Inspect The Nexus: 10 Shared Services and Live Transit Events"
                title="Inspect The Nexus (10 Shared Services & Live Transit Feed)"
                onClick={onOpenNexus}
                style={{ left: '49.68%', top: '49.16%', width: '11.2%', height: '18.6%' }}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent hover:ring-2 hover:ring-[#D9F04A] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9F04A]"
              />

              {/* Clickable Hit Areas over every single World on the Panorama */}
              {UNIVERSE_WORLDS.map((w) => {
                const pos = UNIVERSE_STAGE_COORDS[w.slug];
                const leftPct = (pos.x / 1600) * 100;
                const topPct = (pos.y / 960) * 100;
                const isActive = enabledSet.has(w.slug);
                return (
                  <button
                    key={`hit-${w.slug}`}
                    type="button"
                    aria-label={`Open ${w.number} ${w.name} — ${w.category}${isActive ? '' : ' (Dormant Blueprint)'}`}
                    title={`${w.number} ${w.name} · ${w.category}`}
                    onClick={() => onSelectWorld(w.slug)}
                    onMouseEnter={() => keepHoverOpen(w.slug)}
                    onMouseLeave={scheduleHoverClose}
                    onFocus={() => keepHoverOpen(w.slug)}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${(pos.size / 1600) * 100}%`,
                      height: `${(pos.size / 960) * 100}%`,
                    }}
                    className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent hover:ring-2 hover:ring-[#D9F04A]/80 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9F04A]"
                  />
                );
              })}

              {/* Diegetic Punk-Zine Floating World Preview Card */}
              {hoveredWorldMeta && (
                <UniverseHoverCard
                  world={hoveredWorldMeta}
                  pos={UNIVERSE_STAGE_COORDS[hoveredWorldMeta.slug]}
                  isActive={enabledSet.has(hoveredWorldMeta.slug)}
                  openItemCount={itemCountByWorld[hoveredWorldMeta.slug] ?? 0}
                  onEnter={onSelectWorld}
                  onActivate={onToggleWorldActive}
                  onKeepOpen={() => keepHoverOpen(hoveredWorldMeta.slug)}
                  onLeave={scheduleHoverClose}
                />
              )}
            </>
          }
          overlays={
            /* Bottom Diegetic Industry Pack Switcher + Live Workflow A–J Map Tracer */
            <div className="absolute bottom-3 left-4 right-4 z-20 flex items-center justify-between gap-3 pointer-events-none flex-wrap">
              <div className="pointer-events-auto flex items-center gap-1.5 bg-[#17191E]/95 border-2 border-[#343844] px-2.5 py-1.5 rounded-[6px] shadow-[4px_4px_0_#0D0E12]">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF6A24] px-1.5 flex items-center gap-1 whitespace-nowrap">
                  <Layers className="w-3 h-3" />
                  Pack
                </span>
                {featuredPacks.map((pack) => {
                  const selected = pack.slug === activePack.slug;
                  return (
                    <button
                      key={pack.slug}
                      type="button"
                      onClick={() => onSelectIndustryPack(pack.slug)}
                      className={`px-2 py-1 rounded-[4px] font-mono text-[10px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#FF6A24] text-[#17191E]'
                          : 'text-[#C8CBD3] hover:bg-[#262A34] hover:text-[#FAF8F2]'
                      }`}
                    >
                      {pack.name.split(' & ')[0]}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => onOpenAtlas()}
                  className="px-2 py-1 rounded-[4px] font-mono text-[10px] font-bold text-[#D9F04A] hover:bg-[#262A34] whitespace-nowrap cursor-pointer"
                >
                  All 10 →
                </button>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 bg-[#17191E]/95 border-2 border-[#343844] px-2.5 py-1.5 rounded-[6px] shadow-[4px_4px_0_#0D0E12]">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#D9F04A] px-1 flex items-center gap-1 whitespace-nowrap">
                  <GitBranch className="w-3 h-3" />
                  Trace
                </span>
                {featuredWorkflows.map((wf) => {
                  const selected = activeWorkflowCode === wf.code;
                  return (
                    <button
                      key={wf.code}
                      type="button"
                      title={`Trace WF-${wf.code}: ${wf.name}`}
                      onClick={() =>
                        setActiveWorkflowCode((prev) => (prev === wf.code ? null : wf.code))
                      }
                      className={`px-2 py-1 rounded-[4px] font-mono text-[10px] font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#D9F04A] text-[#17191E]'
                          : 'text-[#C8CBD3] hover:bg-[#262A34] hover:text-[#FAF8F2]'
                      }`}
                    >
                      WF-{wf.code}
                    </button>
                  );
                })}
                {activeWorkflowCode ? (
                  <button
                    type="button"
                    aria-label="Clear workflow trace"
                    onClick={() => setActiveWorkflowCode(null)}
                    className="p-1 text-[#FF6A24] hover:text-[#FAF8F2] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : latestEvent ? (
                  <button
                    type="button"
                    onClick={() => setActiveWorkflowCode(latestEvent.workflowCode)}
                    className="hidden xl:flex items-center gap-1.5 pl-2 ml-1 border-l border-[#343844] text-[10px] font-mono text-[#F1EEE6] hover:text-[#D9F04A] cursor-pointer max-w-[200px]"
                  >
                    <Sparkles className="w-3 h-3 text-[#D9F04A] shrink-0" />
                    <span className="truncate">{latestEvent.summary}</span>
                  </button>
                ) : null}
              </div>
            </div>
          }
        />
      </div>

      {/* ===================================================================== */}
      {/* MOBILE RESPONSIVE UNIVERSE DECK (< md, 390x844 zero horizontal scroll)*/}
      {/* ===================================================================== */}
      <div className="md:hidden pt-16 pb-10 px-4 space-y-5 max-w-full overflow-x-hidden">
        <div className="bg-[#20232A] border-2 border-[#F1EEE6] rounded-[8px] p-4 shadow-[4px_4px_0_#0D0E12]">
          <div className="flex items-center gap-2.5">
            <CraftCrownMark className="w-7 h-6 shrink-0" />
            <div>
              <h1 className="font-display text-xl font-extrabold uppercase tracking-wide text-[#FAF8F2]">
                CRAFT Universe
              </h1>
              <p className="font-mono text-[11px] text-[#FF6A24] font-bold">
                3 CONTINENTS · 27 WORLDS · THE NEXUS
              </p>
            </div>
          </div>

          {/* Mobile Industry Pack Picker */}
          <div className="mt-3 pt-3 border-t border-[#343844]">
            <label htmlFor="mobile-industry-pack" className="block font-mono text-[10px] uppercase text-[#A5A9B3] mb-1.5">
              Active Industry Pack ({enabledWorlds.length}/27 Worlds Active)
            </label>
            <select
              id="mobile-industry-pack"
              value={activePack.slug}
              onChange={(e) => onSelectIndustryPack(e.target.value)}
              className="w-full bg-[#17191E] text-[#FAF8F2] border border-[#464C59] rounded-[6px] px-3 py-2 font-sans text-xs font-semibold"
            >
              {INDUSTRY_PACKS.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name} ({p.requiredWorlds.length} Core Worlds)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 3 Continent Cards */}
        <div className="space-y-3">
          {CONTINENTS.map((c) => {
            const cWorlds = getWorldsByContinent(c.id);
            const activeCount = cWorlds.filter((w) => enabledSet.has(w.slug)).length;
            return (
              <div
                key={c.id}
                className="bg-[#20232A] border-2 border-[#343844] rounded-[8px] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="font-mono text-[11px] font-extrabold px-1.5 py-0.5 rounded-[3px] text-[#17191E]"
                        style={{ backgroundColor: c.accentCue }}
                      >
                        CONTINENT {c.roman}
                      </span>
                      <span className="font-mono text-[11px] text-[#A5A9B3]">
                        {activeCount}/9 active
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-extrabold text-[#FAF8F2] mt-1">
                      {c.name}
                    </h2>
                    <p className="text-xs text-[#A5A9B3]">{c.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectContinent(c.id)}
                    className="shrink-0 bg-[#FF6A24] text-[#17191E] font-mono text-[11px] font-extrabold px-3 py-1.5 rounded-[4px] border border-[#17191E]"
                  >
                    Enter →
                  </button>
                </div>

                {/* Compact 3-column preview of key worlds */}
                <div className="grid grid-cols-3 gap-2">
                  {cWorlds.slice(0, 3).map((w) => (
                    <button
                      key={w.slug}
                      type="button"
                      onClick={() => onSelectWorld(w.slug)}
                      className={`text-left p-2 rounded-[6px] border transition-colors ${
                        enabledSet.has(w.slug)
                          ? 'bg-[#17191E] border-[#3B404E] text-[#FAF8F2]'
                          : 'bg-[#17191E]/50 border-[#2A2E38] text-[#81858D]'
                      }`}
                    >
                      <DestinationVignette slug={w.slug} className="w-8 h-8 mb-1.5" />
                      <div className="font-mono text-[10px] font-bold text-[#FF6A24]">{w.number}</div>
                      <div className="text-[11px] font-bold truncate">{w.name.replace('The ', '')}</div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={onOpenNexus}
            className="w-full flex items-center justify-center gap-2 bg-[#20232A] text-[#FAF8F2] border-2 border-[#FF6A24] rounded-[6px] py-2.5 font-mono text-xs font-extrabold uppercase tracking-wider"
          >
            <Sparkles className="w-4 h-4 text-[#D9F04A]" />
            Inspect The Nexus (10 Shared Services)
          </button>
          <button
            type="button"
            onClick={() => onOpenAtlas('B')}
            className="w-full flex items-center justify-center gap-2 bg-[#D9F04A] text-[#17191E] border-2 border-[#17191E] rounded-[6px] py-2.5 font-mono text-xs font-extrabold uppercase tracking-wider"
          >
            <Compass className="w-4 h-4" />
            Open 27-World Atlas &amp; Workflow Trace
          </button>
        </div>
      </div>
    </div>
  );
}
