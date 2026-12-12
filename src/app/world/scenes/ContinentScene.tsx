import { useState } from 'react';
import { ArrowLeftRight, Check, Plus, Sparkles } from 'lucide-react';
import {
  CONTINENTS,
  getContinentById,
  getWorldsByContinent,
  type ContinentId,
  type WorldSlug,
} from '../universeRegistry';
import { SevenLayerSceneCanvas } from '../engine/SevenLayerSceneCanvas';
import { CraftSceneDefs } from '../../../design/illustration/CraftSceneDefs';
import { DestinationVignette } from '../../../design/illustration/CraftBrandMarks';
import { ContinentForegroundProps } from './ContinentForegroundProps';

interface ContinentSceneProps {
  continentId: ContinentId;
  enabledWorlds: string[];
  focusMode: boolean;
  onSelectWorld: (slug: WorldSlug) => void;
  onSelectContinent: (continentId: ContinentId) => void;
  onToggleWorldActive: (slug: WorldSlug) => void;
  onReturnUniverse: () => void;
}

const CONTINENT_BRIDGES: Record<
  ContinentId,
  Array<{ label: string; target: ContinentId; side: 'left' | 'right' }>
> = {
  'the-core': [
    { label: 'Signal Pier → Frontier', target: 'the-frontier', side: 'left' },
    { label: 'Sky Bridge → Business', target: 'the-business', side: 'right' },
  ],
  'the-business': [
    { label: '← Sky Bridge · The Core', target: 'the-core', side: 'left' },
    { label: 'Freight Viaduct → Frontier', target: 'the-frontier', side: 'right' },
  ],
  'the-frontier': [
    { label: '← Signal Pier · The Core', target: 'the-core', side: 'left' },
    { label: 'Freight Viaduct → Business', target: 'the-business', side: 'right' },
  ],
};

export function ContinentScene({
  continentId,
  enabledWorlds,
  focusMode,
  onSelectWorld,
  onSelectContinent,
  onToggleWorldActive,
  onReturnUniverse,
}: ContinentSceneProps) {
  const [hoveredSlug, setHoveredSlug] = useState<WorldSlug | null>(null);
  const continent = getContinentById(continentId) ?? CONTINENTS[0];
  const worlds = getWorldsByContinent(continent.id);
  const enabledSet = new Set(enabledWorlds);
  const bridges = CONTINENT_BRIDGES[continent.id];

  const skyGradient =
    continent.id === 'the-core'
      ? 'url(#cont-sky-core)'
      : continent.id === 'the-business'
        ? 'url(#cont-sky-business)'
        : 'url(#cont-sky-frontier)';

  return (
    <div className="relative w-full min-h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-3.5rem)] md:overflow-hidden bg-[#17191E] text-[#FAF8F2]">
      {/* ===================================================================== */}
      {/* DESKTOP 7-LAYER LIVING CONTINENT SCENE (md+)                          */}
      {/* ===================================================================== */}
      <div className="hidden md:block w-full h-full">
        <SevenLayerSceneCanvas
          sceneId={`continent-scene-${continent.id}`}
          ariaLabel={`Continent ${continent.roman}: ${continent.name} — ${continent.subtitle}`}
          focusMode={focusMode}
          defs={<CraftSceneDefs sceneKey="cont" />}
          layer01Sky={
            <>
              <rect x="0" y="0" width="1600" height="960" fill={skyGradient} />
              <rect x="0" y="0" width="1600" height="960" fill="url(#cont-halftone-dots)" />
              {continent.id === 'the-frontier' && (
                <rect x="0" y="0" width="1600" height="960" fill="url(#cont-blueprint-grid)" />
              )}
              {/* Moon / Horizon Celestial Cue */}
              <circle cx="1450" cy="118" r="44" fill="#F1EEE6" stroke="#17191E" strokeWidth="6" />
              {continent.id === 'the-core' && <circle cx="1434" cy="108" r="10" fill="#DCD7C9" />}
              {continent.id === 'the-frontier' && (
                <circle cx="1450" cy="118" r="64" fill="none" stroke="#D9F04A" strokeWidth="1.5" strokeDasharray="6 6" opacity="0.55" />
              )}
            </>
          }
          layer02Backdrop={
            <>
              {continent.id === 'the-core' && (
                <>
                  {/* Subterranean Basalt Cliffs & Stepped Terraces */}
                  <path d="M0 320 L220 205 L470 250 L800 180 L1140 245 L1390 198 L1600 285 V960 H0 Z" fill="#1F222A" stroke="#17191E" strokeWidth="6" />
                  <path d="M0 490 Q340 420 795 455 Q1220 420 1600 485 V960 H0 Z" fill="#252933" stroke="#17191E" strokeWidth="6" />
                  <path d="M0 710 Q420 650 810 685 Q1210 650 1600 715 V960 H0 Z" fill="#1B1E25" stroke="#17191E" strokeWidth="6" />
                  {/* Cascading Great Waterfall on East & Center Gorge */}
                  <path d="M982 285 L1038 285 L1026 670 L974 670 Z" fill="url(#cont-waterfall-mist)" />
                  <line x1="998" y1="294" x2="994" y2="655" stroke="#FAF8F2" strokeWidth="3" strokeDasharray="14 10" className="animate-craft-water" />
                  <line x1="1018" y1="294" x2="1014" y2="655" stroke="#FAF8F2" strokeWidth="2.5" strokeDasharray="10 12" className="animate-craft-water" />
                  {/* Drifting CRAFT Airship (nested <g> for safe CSS drift!) */}
                  <g transform="translate(360, 128)">
                    <g className="animate-craft-drift">
                      <ellipse cx="0" cy="0" rx="58" ry="22" fill="#FF6A24" stroke="#17191E" strokeWidth="4" />
                      <path d="M-42 0 H42" stroke="#17191E" strokeWidth="2.5" />
                      <rect x="-18" y="22" width="36" height="12" rx="3" fill="#20232A" stroke="#17191E" strokeWidth="3" />
                      <polygon points="-58,0 -74,-12 -74,12" fill="#C94D2B" stroke="#17191E" strokeWidth="3" />
                    </g>
                  </g>
                </>
              )}

              {continent.id === 'the-business' && (
                <>
                  {/* Upper Civic Terraces descending into Waterfront Harbor Quay */}
                  <path d="M0 295 Q420 220 820 235 Q1220 220 1600 290 V680 H0 Z" fill="#232631" stroke="#17191E" strokeWidth="6" />
                  <path d="M0 495 Q440 448 805 462 Q1220 446 1600 502 V695 H0 Z" fill="#2B2C37" stroke="#17191E" strokeWidth="6" />
                  {/* Harbor Waterfront Basin (Bottom Tier) */}
                  <rect x="0" y="688" width="1600" height="272" fill="url(#cont-water-harbor)" stroke="#17191E" strokeWidth="6" />
                  {/* Stone Harbor Quay Wall */}
                  <rect x="0" y="672" width="1600" height="24" fill="#636976" stroke="#17191E" strokeWidth="5" />
                  {/* Animated Golden Waterfront Reflections */}
                  <g className="animate-craft-water">
                    <rect x="195" y="758" width="146" height="9" rx="4" fill="#FFD056" opacity="0.55" />
                    <rect x="242" y="792" width="118" height="7" rx="3.5" fill="#FF6A24" opacity="0.48" />
                    <rect x="745" y="772" width="136" height="8" rx="4" fill="#FFD056" opacity="0.45" />
                    <rect x="1190" y="762" width="152" height="9" rx="4" fill="#FF9636" opacity="0.5" />
                    <rect x="1224" y="798" width="102" height="7" rx="3.5" fill="#D9F04A" opacity="0.38" />
                  </g>
                </>
              )}

              {continent.id === 'the-frontier' && (
                <>
                  {/* High-Altitude Observatory & Governance Ridge */}
                  <path d="M0 290 L260 198 L610 218 L990 195 L1360 225 L1600 280 V960 H0 Z" fill="#1C202A" stroke="#17191E" strokeWidth="6" />
                  <path d="M0 515 Q420 462 820 492 Q1220 462 1600 520 V960 H0 Z" fill="#222734" stroke="#17191E" strokeWidth="6" />
                  <path d="M0 735 Q460 695 820 715 Q1220 695 1600 740 V960 H0 Z" fill="#181C24" stroke="#17191E" strokeWidth="6" />
                  {/* Outer Gate Starlit Horizon Beacon (Southeast) */}
                  <ellipse cx="1320" cy="705" rx="220" ry="130" fill="url(#cont-glow-orange)" />
                  <ellipse cx="310" cy="240" rx="200" ry="110" fill="url(#cont-glow-acid)" />
                </>
              )}
            </>
          }
          layer03Landmarks={
            <>
              {/* Transit Roads / Viaducts / Conduit Spines connecting the 9 Worlds */}
              {worlds.map((w) =>
                w.neighborRelationships
                  .map((nSlug) => worlds.find((other) => other.slug === nSlug))
                  .filter((other): other is (typeof worlds)[number] => Boolean(other && other.number > w.number))
                  .map((other) => {
                    const x1 = (w.continentHotspot.x / 100) * 1600;
                    const y1 = (w.continentHotspot.y / 100) * 960 + 28;
                    const x2 = (other.continentHotspot.x / 100) * 1600;
                    const y2 = (other.continentHotspot.y / 100) * 960 + 28;
                    const isHighlighted = hoveredSlug === w.slug || hoveredSlug === other.slug;
                    return (
                      <g key={`${w.slug}-${other.slug}`}>
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#17191E"
                          strokeWidth={isHighlighted ? '9' : '6'}
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={isHighlighted ? '#D9F04A' : continent.accentCue}
                          strokeWidth={isHighlighted ? '4' : '2.2'}
                          strokeDasharray="10 8"
                          opacity={isHighlighted ? 0.95 : 0.45}
                          className={isHighlighted ? 'animate-craft-pulse' : undefined}
                        />
                      </g>
                    );
                  })
              )}
            </>
          }
          layer04Architecture={
            <>
              {/* All 9 Modular Standalone District SVGs mounted crisply on the Continent Stage */}
              {worlds.map((w) => {
                const cx = (w.continentHotspot.x / 100) * 1600;
                const cy = (w.continentHotspot.y / 100) * 960;
                const isActive = enabledSet.has(w.slug);
                const isHovered = hoveredSlug === w.slug;
                const size = w.isPilotHero ? 214 : 184;
                return (
                  <g
                    key={w.slug}
                    transform={`translate(${cx}, ${cy})`}
                    opacity={isActive ? 1 : 0.34}
                    style={{
                      transition: 'opacity 180ms ease',
                      filter: isActive
                        ? isHovered
                          ? 'drop-shadow(0 0 18px rgba(255,106,36,0.75))'
                          : 'drop-shadow(0 8px 10px rgba(0,0,0,0.68))'
                        : 'grayscale(1) contrast(0.9)',
                    }}
                  >
                    {/* Grounding Plinth Shadow + Warm Active Halo */}
                    <ellipse
                      cx="0"
                      cy={size * 0.38}
                      rx={size * 0.48}
                      ry={size * 0.12}
                      fill="#0E1015"
                      opacity="0.72"
                    />
                    {isActive && (
                      <ellipse
                        cx="0"
                        cy={size * 0.34}
                        rx={size * 0.42}
                        ry={size * 0.09}
                        fill={w.isPilotHero ? '#FF6A24' : '#D9F04A'}
                        opacity={isHovered ? 0.52 : 0.24}
                      />
                    )}
                    <image
                      href={w.svgAssetPath}
                      x={-size / 2}
                      y={-size / 2}
                      width={size}
                      height={size}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  </g>
                );
              })}
            </>
          }
          layer06Foreground={
            <>
              <ContinentForegroundProps continentId={continent.id} />
              {/* Continent Identity Banner Plate (Top Center) */}
              <g transform="translate(800, 72)">
                <path
                  d="M-305 -27 L305 -31 L295 23 L-295 25 Z"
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
                  fontSize="20"
                  letterSpacing="2"
                >
                  CONTINENT {continent.roman} · {continent.name.toUpperCase()}
                </text>
                <text
                  y="15"
                  textAnchor="middle"
                  fill={continent.accentCue}
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fontSize="9.5"
                  letterSpacing="1.3"
                >
                  {continent.worldRange.toUpperCase()} · {continent.subtitle.toUpperCase()}
                </text>
              </g>
            </>
          }
          layer07Hotspots={
            <>
              {/* 9 Accessible Native <button> World Hotspots */}
              {worlds.map((w) => {
                const isActive = enabledSet.has(w.slug);
                const isHovered = hoveredSlug === w.slug;
                return (
                  <div
                    key={w.slug}
                    style={{
                      left: `${w.continentHotspot.x}%`,
                      top: `${w.continentHotspot.y}%`,
                    }}
                    className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                    onMouseEnter={() => setHoveredSlug(w.slug)}
                    onMouseLeave={() => setHoveredSlug(null)}
                  >
                    {/* Clickable Building Target Area */}
                    <button
                      type="button"
                      aria-label={`Enter ${w.number} ${w.name} (${w.category})`}
                      onClick={() => onSelectWorld(w.slug)}
                      className="w-36 h-28 rounded-[10px] bg-transparent cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9F04A]"
                    />

                    {/* Punk-Zine Architectural Label Plate */}
                    <div
                      style={{ transform: `rotate(${w.continentHotspot.tiltDeg}deg)` }}
                      className="mt-0.5 flex items-center gap-1"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectWorld(w.slug)}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border-2 shadow-[3px_3px_0_#17191E] transition-all cursor-pointer ${
                          isActive
                            ? isHovered
                              ? 'bg-[#FF6A24] text-[#17191E] border-[#17191E]'
                              : 'bg-[#17191E]/95 text-[#FAF8F2] border-[#F1EEE6]'
                            : 'bg-[#20232A]/90 text-[#A5A9B3] border-[#525866]'
                        }`}
                      >
                        <span
                          className={`font-mono text-[10px] font-extrabold px-1 py-0.2 rounded-[2px] ${
                            isActive
                              ? isHovered
                                ? 'bg-[#17191E] text-[#D9F04A]'
                                : 'bg-[#FF6A24] text-[#17191E]'
                              : 'bg-[#343844] text-[#A5A9B3]'
                          }`}
                        >
                          {w.number}
                        </span>
                        <span className="font-display text-xs font-extrabold uppercase tracking-wide whitespace-nowrap">
                          {w.name.replace('The ', '')}
                        </span>
                        {w.isPilotHero && (
                          <Sparkles className="w-3 h-3 text-[#D9F04A] shrink-0" aria-hidden="true" />
                        )}
                      </button>

                      {/* Progressive Disclosure: One-click Activate button on dormant blueprint Worlds */}
                      {!isActive && (
                        <button
                          type="button"
                          aria-label={`Activate ${w.name} in workspace`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWorldActive(w.slug);
                          }}
                          className="flex items-center gap-0.5 px-2 py-1 rounded-[4px] bg-[#D9F04A] hover:bg-[#FAF8F2] text-[#17191E] border-2 border-[#17191E] font-mono text-[10px] font-extrabold shadow-[2px_2px_0_#17191E] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Activate
                        </button>
                      )}
                    </div>

                    {/* Crisp OS subtitle ribbon */}
                    <span
                      className={`mt-0.5 px-2 py-0.5 rounded-[3px] font-mono text-[9.5px] font-bold tracking-wider uppercase ${
                        isActive
                          ? 'bg-[#FF6A24]/95 text-[#17191E]'
                          : 'bg-[#17191E]/80 text-[#81858D]'
                      }`}
                    >
                      {w.category}
                    </span>
                  </div>
                );
              })}

              {/* Inter-Continent Transit Bridge Portals (Open Upper Sky Margins) */}
              {bridges.map((bridge) => (
                <button
                  key={bridge.target}
                  type="button"
                  onClick={() => onSelectContinent(bridge.target)}
                  className={`pointer-events-auto absolute top-[12.5%] ${
                    bridge.side === 'left' ? 'left-4' : 'right-4'
                  } flex items-center gap-1.5 bg-[#17191E]/95 hover:bg-[#D9F04A] text-[#FAF8F2] hover:text-[#17191E] border-2 border-[#F1EEE6] hover:border-[#17191E] px-3 py-1.5 rounded-[6px] shadow-[4px_4px_0_#17191E] font-mono text-[10.5px] font-extrabold uppercase tracking-wider cursor-pointer transition-colors`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  {bridge.label}
                </button>
              ))}
            </>
          }
          overlays={
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-[#17191E]/95 border-2 border-[#343844] px-3 py-1.5 rounded-[6px] shadow-[4px_4px_0_#0D0E12]">
              <button
                type="button"
                onClick={onReturnUniverse}
                className="font-mono text-[10px] font-extrabold uppercase text-[#FF6A24] hover:text-[#D9F04A] cursor-pointer px-1.5"
              >
                ← Universe Panorama
              </button>
              <span className="text-[#464C59]">|</span>
              <span className="font-mono text-[10px] text-[#A5A9B3]">
                Keys <strong className="text-[#FAF8F2]">1–9</strong> jump Worlds ·{' '}
                <strong className="text-[#FAF8F2]">⇧1–3</strong> switch Continents ·{' '}
                <strong className="text-[#FAF8F2]">Esc</strong> zoom out
              </span>
            </div>
          }
        />
      </div>

      {/* ===================================================================== */}
      {/* MOBILE RESPONSIVE CONTINENT GRID (< md, 390x844 zero horizontal scroll)*/}
      {/* ===================================================================== */}
      <div className="md:hidden pt-16 pb-10 px-4 space-y-4 max-w-full overflow-x-hidden">
        <div className="bg-[#20232A] border-2 border-[#F1EEE6] rounded-[8px] p-4">
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-[3px] text-[#17191E]"
              style={{ backgroundColor: continent.accentCue }}
            >
              CONTINENT {continent.roman}
            </span>
            <button
              type="button"
              onClick={onReturnUniverse}
              className="font-mono text-[11px] font-bold text-[#FF6A24]"
            >
              ← Universe
            </button>
          </div>
          <h1 className="font-display text-xl font-extrabold text-[#FAF8F2] mt-1.5">
            {continent.name}
          </h1>
          <p className="text-xs text-[#A5A9B3] mt-0.5">{continent.subtitle}</p>

          {/* Continent Switcher Tabs */}
          <div className="grid grid-cols-3 gap-1.5 mt-3">
            {CONTINENTS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectContinent(c.id)}
                className={`py-1.5 rounded-[4px] font-mono text-[10px] font-extrabold uppercase border ${
                  c.id === continent.id
                    ? 'bg-[#FF6A24] text-[#17191E] border-[#17191E]'
                    : 'bg-[#17191E] text-[#A5A9B3] border-[#343844]'
                }`}
              >
                {c.roman} · {c.name.replace('The ', '')}
              </button>
            ))}
          </div>
        </div>

        {/* All 9 Worlds in Continent */}
        <div className="space-y-2.5">
          {worlds.map((w) => {
            const isActive = enabledSet.has(w.slug);
            return (
              <div
                key={w.slug}
                className={`flex items-center gap-3 p-3 rounded-[8px] border-2 ${
                  isActive
                    ? 'bg-[#20232A] border-[#3B404E]'
                    : 'bg-[#17191E] border-[#292D36] opacity-80'
                }`}
              >
                <DestinationVignette slug={w.slug} className="w-11 h-11" />
                <button
                  type="button"
                  onClick={() => onSelectWorld(w.slug)}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-extrabold text-[#FF6A24]">
                      {w.number}
                    </span>
                    <span className="font-display text-sm font-extrabold text-[#FAF8F2] truncate">
                      {w.name}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-[#A5A9B3]">{w.category}</div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWorldActive(w.slug)}
                  aria-label={isActive ? `Deactivate ${w.name}` : `Activate ${w.name}`}
                  className={`shrink-0 px-2.5 py-1.5 rounded-[4px] font-mono text-[10px] font-extrabold border ${
                    isActive
                      ? 'bg-[#17191E] text-[#D9F04A] border-[#3B404E]'
                      : 'bg-[#D9F04A] text-[#17191E] border-[#17191E]'
                  }`}
                >
                  {isActive ? <Check className="w-3.5 h-3.5" /> : 'Activate'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
