import { useMemo, useRef, useState } from 'react';
import { ArrowRight, Compass, GitBranch, Layers, Sparkles, X } from 'lucide-react';
import { useTheme } from '@craft/theme';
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
} from '@craft/kernel';
import { getBellumStats } from '@craft/kernel';
import type { NexusEventRecord, WorkItemRecord } from '@craft/kernel';
import { SevenLayerSceneCanvas } from '../engine/SevenLayerSceneCanvas';
import { resolveDetailTier, type CameraFocusTarget } from '../engine/cameraEngine';
import { CraftSceneDefs } from '../../../design/illustration/CraftSceneDefs';
import { CraftCrownMark, DestinationVignette } from '@craft/ui';
import { UniverseHoverCard } from './UniverseHoverCard';
import { UniverseWorkflowLayer } from './UniverseWorkflowLayer';
import { WorkflowSimulatorBar } from './WorkflowSimulatorBar';

interface UniverseSceneProps {
  workspaceId?: string;
  workspaceName?: string;
  enabledWorlds: string[];
  industryPackSlug: string;
  focusMode: boolean;
  progressiveMode?: 'focused' | 'full-99';
  nexusEvents: NexusEventRecord[];
  workItems: WorkItemRecord[];
  onOpenBroadsheet?: () => void;
  onSelectContinent: (continentId: ContinentId) => void;
  onSelectWorld: (slug: string) => void;
  onSelectIndustryPack: (packSlug: string) => void;
  onToggleWorldActive: (slug: WorldSlug) => void;
  onToggleProgressiveMode?: (mode: 'focused' | 'full-99') => void;
  onOpenAtlas: (workflowCode?: string) => void;
  onOpenNexus: () => void;
}

/** Coordinates on the 1600x960 Universe Panorama for all 27 World landmarks */
const UNIVERSE_STAGE_COORDS: Record<WorldSlug, { x: number; y: number; size: number }> = {
  // Continent I — The Core (Northwest Elevated Basalt Mesa)
  'signal-tower': { x: 200, y: 222, size: 78 },
  headquarters: { x: 375, y: 238, size: 112 },
  archive: { x: 548, y: 230, size: 84 },
  'circuit-lab': { x: 178, y: 348, size: 76 },
  'mission-yard': { x: 472, y: 352, size: 82 },
  workshop: { x: 282, y: 418, size: 76 },
  garage: { x: 562, y: 440, size: 78 },
  'crew-district': { x: 205, y: 500, size: 78 },
  'portal-gate': { x: 386, y: 512, size: 92 },

  // Continent II — The Business (Northeast Mercantile Peninsula & Harbor)
  exchange: { x: 1032, y: 244, size: 84 },
  treasury: { x: 1205, y: 214, size: 90 },
  'people-commons': { x: 1380, y: 242, size: 82 },
  'market-square': { x: 966, y: 358, size: 80 },
  'product-foundry': { x: 1128, y: 344, size: 80 },
  'town-square': { x: 1296, y: 342, size: 92 },
  'commerce-harbor': { x: 1040, y: 492, size: 108 },
  'service-quarter': { x: 1220, y: 486, size: 80 },
  'supply-yard': { x: 1392, y: 472, size: 86 },

  // Continent III — The Frontier (Southern High-Altitude Ridge & Horizon)
  observatory: { x: 486, y: 696, size: 86 },
  'guardian-citadel': { x: 656, y: 682, size: 92 },
  'legal-hall': { x: 830, y: 682, size: 84 },
  academy: { x: 1008, y: 696, size: 84 },
  cloudworks: { x: 440, y: 804, size: 84 },
  'operations-plant': { x: 608, y: 822, size: 84 },
  'research-lab': { x: 790, y: 816, size: 84 },
  bazaar: { x: 970, y: 808, size: 84 },
  network: { x: 1146, y: 782, size: 94 },
};

const CONTINENT_PORTALS: Array<{
  id: ContinentId;
  xPct: number;
  yPct: number;
  accent: string;
  tilt: number;
  focusTarget: CameraFocusTarget;
}> = [
  {
    id: 'the-core',
    xPct: 22.8,
    yPct: 12.8,
    accent: '#FF6A24',
    tilt: -2.2,
    focusTarget: { xPct: 24, yPct: 37, zoom: 1.55 },
  },
  {
    id: 'the-business',
    xPct: 77.2,
    yPct: 12.8,
    accent: '#C94D2B',
    tilt: 2.2,
    focusTarget: { xPct: 76, yPct: 37, zoom: 1.55 },
  },
  {
    id: 'the-frontier',
    xPct: 49.8,
    yPct: 60.8,
    accent: '#D9F04A',
    tilt: -1.4,
    focusTarget: { xPct: 50, yPct: 76, zoom: 1.5 },
  },
];

export function UniverseScene({
  workspaceId = 'ws-studio-zero',
  workspaceName = 'Studio Zero',
  enabledWorlds,
  industryPackSlug,
  focusMode,
  progressiveMode = 'focused',
  nexusEvents,
  workItems,
  onSelectContinent,
  onSelectWorld,
  onSelectIndustryPack,
  onToggleWorldActive,
  onToggleProgressiveMode,
  onOpenAtlas,
  onOpenNexus,
}: UniverseSceneProps) {
  const { resolved } = useTheme();
  const isLight = resolved === 'light';
  const [hoveredContinent, setHoveredContinent] = useState<ContinentId | null>(null);
  const [hoveredWorld, setHoveredWorld] = useState<WorldSlug | null>(null);
  const [activeWorkflowCode, setActiveWorkflowCode] = useState<string | null>(null);
  const [activeWorkflowStep, setActiveWorkflowStep] = useState<number | null>(null);
  const [cameraZoom, setCameraZoom] = useState<number>(1);
  const [cameraTarget, setCameraTarget] = useState<CameraFocusTarget | null>(null);
  const hoverCloseTimer = useRef<number | null>(null);

  const enabledSet = new Set(enabledWorlds);
  const activePack = getIndustryPackBySlug(industryPackSlug) ?? INDUSTRY_PACKS[0];
  const latestEvent = nexusEvents[0];
  const featuredPacks = INDUSTRY_PACKS.slice(0, 4);
  const bellumStats = useMemo(() => getBellumStats(), []);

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
    <div
      className={`relative w-full min-h-[calc(100dvh-3.5rem)] md:h-[100dvh] md:overflow-hidden ${
        isLight ? 'bg-[#EAE4D6] text-[#17191E]' : 'bg-[#17191E] text-[#FAF8F2]'
      }`}
    >
      {/* ===================================================================== */}
      {/* DESKTOP 7-LAYER ILLUSTRATED 3-CONTINENT UNIVERSE PANORAMA (md+)       */}
      {/* ===================================================================== */}
      <div className="hidden md:block w-full h-full">
        <SevenLayerSceneCanvas
          sceneId="craft-universe-canvas"
          ariaLabel="CRAFT Universe Panorama: Three Continents and Twenty-Seven Worlds anchored by Central Plaza and The Nexus"
          focusMode={focusMode}
          enableCamera
          cameraTarget={cameraTarget}
          onCameraZoomChange={setCameraZoom}
          defs={<CraftSceneDefs sceneKey="univ" />}
          layer01Sky={
            <>
              <rect x="0" y="0" width="1600" height="960" fill="url(#univ-sky-universe)" />
              <rect x="0" y="0" width="1600" height="960" fill="url(#univ-halftone-dots)" />

              {/* Golden Twilight Horizon Sunburst behind Central Nexus Spire */}
              <ellipse cx="795" cy="245" rx="340" ry="185" fill="url(#univ-dusk-sun)" />

              {/* Distant Mountain Range Silhouette framing the Horizon */}
              <path
                d="M0 320 L110 215 L235 278 L420 198 L560 258 L695 212 L795 256 L905 204 L1045 255 L1190 194 L1375 268 L1495 202 L1600 285 V520 H0 Z"
                fill={isLight ? '#CFC8B7' : '#1C1F2B'}
                stroke="#17191E"
                strokeWidth="4"
                opacity="0.88"
              />

              {/* Graphic-Novel Warm Twilight Cloud Banks */}
              <g opacity="0.34" fill="#F1EEE6" stroke="#17191E" strokeWidth="2.5">
                <path d="M510 185 Q545 148 595 164 Q635 136 688 168 Q728 164 744 190 H500 Z" />
                <path d="M852 192 Q885 154 935 170 Q978 142 1035 172 Q1074 166 1096 196 H842 Z" />
                <path d="M1260 156 Q1300 124 1348 144 Q1388 122 1435 152 H1250 Z" />
              </g>

              {/* Starfield & Crescent Moon */}
              {[
                [118, 86, 2.4],
                [265, 112, 2],
                [595, 92, 2.6],
                [995, 84, 2.4],
                [1128, 108, 2.2],
                [1318, 86, 2.4],
                [95, 635, 2],
                [1495, 690, 2.8],
                [1352, 842, 2.4],
                [275, 854, 2.2],
              ].map(([cx, cy, r], i) => (
                <circle key={i} cx={cx} cy={cy} r={r} fill="#FAF8F2" opacity="0.65" />
              ))}

              {/* NW Atmospheric Signal Saucer Beacon above The Core (nested <g> drift) */}
              <g transform="translate(505, 112)">
                <g className="animate-craft-drift">
                  <line x1="0" y1="16" x2="0" y2="96" stroke="#FF6A24" strokeWidth="4" opacity="0.45" />
                  <ellipse cx="0" cy="4" rx="46" ry="13" fill="#20232A" stroke="#17191E" strokeWidth="3.5" />
                  <path d="M-28 0 Q0 -20 28 0 Z" fill="#D9F04A" stroke="#17191E" strokeWidth="3" />
                  <ellipse cx="0" cy="8" rx="34" ry="6" fill="#FF6A24" />
                </g>
              </g>

              {/* NE Iconic CRAFT Airship floating above The Business */}
              <g transform="translate(1455, 114)">
                <g className="animate-craft-drift">
                  <ellipse cx="0" cy="0" rx="64" ry="23" fill="#FF6A24" stroke="#17191E" strokeWidth="4" />
                  <path d="M-46 0 H46" stroke="#17191E" strokeWidth="2.5" />
                  <rect x="-26" y="-8" width="52" height="16" rx="2" fill="#FAF8F2" stroke="#17191E" strokeWidth="2" />
                  <text y="3.5" textAnchor="middle" fill="#17191E" fontFamily="Bricolage Grotesque, sans-serif" fontSize="10.5" fontWeight="900" letterSpacing="1">
                    CRAFT
                  </text>
                  <rect x="-18" y="23" width="36" height="11" rx="3" fill="#20232A" stroke="#17191E" strokeWidth="3" />
                  <polygon points="-64,0 -80,-12 -80,12" fill="#C94D2B" stroke="#17191E" strokeWidth="3" />
                </g>
              </g>

              {/* Continent Atmospheric Aura Halos */}
              <ellipse cx="375" cy="365" rx="340" ry="220" fill="url(#univ-glow-orange)" />
              <ellipse cx="1195" cy="365" rx="350" ry="220" fill="url(#univ-glow-amber)" />
              <ellipse cx="795" cy="765" rx="450" ry="185" fill="url(#univ-glow-acid)" />
            </>
          }
          layer02Backdrop={
            <>
              {/* Deep-Water Harbor Basin & Southern Strait beneath The Business */}
              <path
                d="M840 474 Q1125 434 1600 462 V656 Q1235 616 840 622 Z"
                fill="url(#univ-water-harbor)"
                stroke="#17191E"
                strokeWidth="4"
              />
              {/* Golden Harbor Water Shimmer */}
              <g className="animate-craft-water" opacity="0.48">
                <rect x="980" y="556" width="128" height="6" rx="3" fill="#FFD262" />
                <rect x="1230" y="544" width="108" height="6" rx="3" fill="#FF6A24" />
                <rect x="1390" y="576" width="94" height="5" rx="2.5" fill="#FFD262" />
              </g>

              {/* CONTINENT I: THE CORE — Floating Terraced Basalt Mesa + Chiseled Cliff Underside */}
              <path
                d="M84 378 C98 512 204 598 378 604 C554 610 664 522 676 388 L662 358 L98 358 Z"
                fill="#14171E"
                stroke="#17191E"
                strokeWidth="6"
              />
              {/* Core Cliffside Waterfalls cascading off the underside rim */}
              <g opacity="0.82">
                <path d="M104 440 L132 440 L122 572 L96 572 Z" fill="url(#univ-waterfall-mist)" />
                <line x1="117" y1="446" x2="110" y2="564" stroke="#FAF8F2" strokeWidth="2.2" strokeDasharray="10 8" className="animate-craft-water" />
                <ellipse cx="109" cy="574" rx="22" ry="7" fill="#FAF8F2" opacity="0.28" />

                <path d="M236 552 L268 552 L260 662 L228 662 Z" fill="url(#univ-waterfall-mist)" />
                <line x1="251" y1="558" x2="246" y2="654" stroke="#FAF8F2" strokeWidth="2.2" strokeDasharray="10 8" className="animate-craft-water" />
                <ellipse cx="244" cy="664" rx="24" ry="7" fill="#FAF8F2" opacity="0.26" />
              </g>
              <path
                d="M86 355 C96 205 210 154 378 158 C545 162 668 228 672 365 C676 490 562 574 376 576 C192 578 78 498 86 355 Z"
                fill={isLight ? '#E0D9C8' : '#20232A'}
                stroke={hoveredContinent === 'the-core' ? '#FF6A24' : '#17191E'}
                strokeWidth={hoveredContinent === 'the-core' ? '7' : '6'}
              />
              <path
                d="M116 368 C126 240 230 190 378 194 C525 198 634 252 638 368 C640 468 544 542 376 544 C208 546 108 480 116 368 Z"
                fill={isLight ? '#EAE4D5' : '#262A34'}
                stroke="#FF6A24"
                strokeOpacity="0.35"
                strokeWidth="2.5"
              />

              {/* CONTINENT II: THE BUSINESS — Mercantile Peninsula + Cliff Underside */}
              <path
                d="M902 384 C916 516 1026 600 1206 604 C1392 608 1502 524 1510 392 L1494 364 L916 364 Z"
                fill={isLight ? '#B7B09F' : '#151820'}
                stroke="#17191E"
                strokeWidth="6"
              />
              {/* Business Gorge Waterfall emerging beneath southern terrace rim */}
              <g opacity="0.82">
                <path d="M1282 558 L1316 558 L1310 662 L1276 662 Z" fill="url(#univ-waterfall-mist)" />
                <line x1="1298" y1="564" x2="1294" y2="654" stroke="#FAF8F2" strokeWidth="2.2" strokeDasharray="10 8" className="animate-craft-water" />
                <ellipse cx="1293" cy="664" rx="24" ry="7" fill="#FAF8F2" opacity="0.28" />
              </g>
              <path
                d="M904 360 C916 208 1044 152 1214 156 C1382 160 1506 232 1508 370 C1510 502 1396 574 1205 574 C1018 574 892 500 904 360 Z"
                fill={isLight ? '#DDD7C7' : '#22252E'}
                stroke={hoveredContinent === 'the-business' ? '#FF6A24' : '#17191E'}
                strokeWidth={hoveredContinent === 'the-business' ? '7' : '6'}
              />
              <path
                d="M936 370 C946 244 1058 192 1212 196 C1364 200 1474 256 1476 372 C1478 476 1378 542 1205 542 C1034 542 926 482 936 370 Z"
                fill={isLight ? '#E8E2D4' : '#2B2C35'}
                stroke="#FFD262"
                strokeOpacity="0.35"
                strokeWidth="2.5"
              />

              {/* CONTINENT III: THE FRONTIER — High-Altitude Southern Ridge + Deep Canyon Cliff */}
              <path
                d="M318 796 C334 904 494 956 795 956 C1098 956 1258 906 1270 800 L1254 770 L334 770 Z"
                fill={isLight ? '#B3BAA8' : '#12151C'}
                stroke="#17191E"
                strokeWidth="6"
              />
              {/* Frontier Western Cliff Cascade emerging beneath canyon lip */}
              <g opacity="0.78">
                <path d="M358 846 L386 846 L380 946 L352 946 Z" fill="url(#univ-waterfall-mist)" />
                <line x1="371" y1="852" x2="367" y2="938" stroke="#FAF8F2" strokeWidth="2.1" strokeDasharray="9 8" className="animate-craft-water" />
                <ellipse cx="366" cy="948" rx="20" ry="6" fill="#FAF8F2" opacity="0.24" />
              </g>
              <path
                d="M320 770 C338 644 500 598 795 602 C1090 606 1254 652 1268 776 C1280 886 1106 936 795 936 C484 936 304 888 320 770 Z"
                fill={isLight ? '#D7DDD3' : '#1D2129'}
                stroke={hoveredContinent === 'the-frontier' ? '#D9F04A' : '#17191E'}
                strokeWidth={hoveredContinent === 'the-frontier' ? '7' : '6'}
              />
              <path
                d="M362 775 C378 672 522 632 795 636 C1068 640 1216 678 1228 778 C1238 864 1086 906 795 906 C504 906 348 866 362 775 Z"
                fill={isLight ? '#E3E8DF' : '#232833'}
                stroke="#D9F04A"
                strokeOpacity="0.35"
                strokeWidth="2.5"
              />
            </>
          }
          layer03Landmarks={
            <>
              {/* Great Waterfall cascading between Core & Central Gorge */}
              <path d="M680 302 L724 302 L716 428 L686 428 Z" fill="url(#univ-waterfall-mist)" />
              <line x1="696" y1="308" x2="694" y2="418" stroke="#FAF8F2" strokeWidth="2.5" strokeDasharray="10 8" className="animate-craft-water" />
              <line x1="710" y1="308" x2="708" y2="420" stroke="#FAF8F2" strokeWidth="2" strokeDasharray="8 10" className="animate-craft-water" />

              {/* Inter-Continent Bridges */}
              {/* 1. Sky Bridge (Core ↔ Business) */}
              <path
                d="M648 336 Q795 270 932 336"
                stroke="#17191E"
                strokeWidth="18"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d="M648 336 Q795 270 932 336"
                stroke="url(#univ-viaduct-energy)"
                strokeWidth="8"
                fill="none"
                strokeLinecap="round"
              />
              <text x="795" y="272" textAnchor="middle" fill="#FAF8F2" fontFamily="JetBrains Mono, monospace" fontSize="10.5" fontWeight="800" letterSpacing="1.6">
                SKY BRIDGE
              </text>

              {/* 2. Solid Elevated Energy Viaducts radiating from THE NEXUS to all 3 Continents */}
              {/* Nexus → Core Viaduct */}
              <path d="M718 446 Q652 414 584 416" stroke="#17191E" strokeWidth="18" fill="none" strokeLinecap="round" />
              <path d="M718 446 Q652 414 584 416" stroke="#FF6A24" strokeWidth="8" fill="none" strokeLinecap="round" />
              <path d="M718 446 Q652 414 584 416" stroke="#FFD262" strokeWidth="2.5" strokeDasharray="10 8" fill="none" className="animate-craft-pulse" />

              {/* Nexus → Business Viaduct */}
              <path d="M872 446 Q940 414 1008 416" stroke="#17191E" strokeWidth="18" fill="none" strokeLinecap="round" />
              <path d="M872 446 Q940 414 1008 416" stroke="#FF6A24" strokeWidth="8" fill="none" strokeLinecap="round" />
              <path d="M872 446 Q940 414 1008 416" stroke="#FFD262" strokeWidth="2.5" strokeDasharray="10 8" fill="none" className="animate-craft-pulse" />

              {/* Nexus → Core/Frontier SW Viaduct (Signal Pier) */}
              <path d="M726 516 Q622 574 532 632" stroke="#17191E" strokeWidth="16" fill="none" strokeLinecap="round" />
              <path d="M726 516 Q622 574 532 632" stroke="#FF6A24" strokeWidth="7" fill="none" strokeLinecap="round" />
              <path d="M726 516 Q622 574 532 632" stroke="#D9F04A" strokeWidth="2.5" strokeDasharray="10 8" fill="none" />
              <text x="596" y="570" textAnchor="end" fill="#D9F04A" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="800" letterSpacing="1.2">
                SIGNAL PIER
              </text>

              {/* Nexus → Business/Frontier SE Viaduct (Freight Viaduct) */}
              <path d="M864 516 Q966 574 1054 632" stroke="#17191E" strokeWidth="16" fill="none" strokeLinecap="round" />
              <path d="M864 516 Q966 574 1054 632" stroke="#C94D2B" strokeWidth="7" fill="none" strokeLinecap="round" />
              <path d="M864 516 Q966 574 1054 632" stroke="#FFD262" strokeWidth="2.5" strokeDasharray="10 8" fill="none" />
              <text x="994" y="570" textAnchor="start" fill="#F1EEE6" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="800" letterSpacing="1.2">
                FREIGHT VIADUCT
              </text>

              {/* ================================================================= */}
              {/* CENTRAL ARCHITECTURAL ANCHOR: THE NEXUS SPIRE & SIGNAL RING       */}
              {/* (Shared Operating Foundation — NOT a 28th World)                  */}
              {/* ================================================================= */}
              <g transform="translate(795, 466)">
                {/* Outer Ring Shadow & Elevated Circular Transit Deck */}
                <ellipse cx="0" cy="10" rx="108" ry="62" fill="#0C0E13" opacity="0.82" />
                <ellipse cx="0" cy="0" rx="104" ry="58" fill="#17191E" stroke="#FF6A24" strokeWidth="5" />
                <ellipse cx="0" cy="0" rx="84" ry="44" fill="#20232A" stroke="#FFD262" strokeWidth="3" />
                <ellipse cx="0" cy="0" rx="66" ry="34" fill="#17191E" stroke="#D9F04A" strokeWidth="2" strokeDasharray="8 6" />

                {/* Towering Central Gothic-Industrial Nexus Spire rising below Sky Bridge */}
                <g transform="translate(0, -18)">
                  <polygon points="-26,10 -16,-64 16,-64 26,10" fill="#20232A" stroke="#17191E" strokeWidth="4" />
                  <polygon points="-14,-64 -6,-116 6,-116 14,-64" fill="#2A2F3C" stroke="#17191E" strokeWidth="3.5" />
                  <polygon points="-5,-116 0,-148 5,-116" fill="#FF6A24" stroke="#17191E" strokeWidth="2.5" />
                  {/* Spire Glowing Clerestory Slits */}
                  <rect x="-4" y="-102" width="8" height="32" fill="#FFD262" />
                  <rect x="-12" y="-54" width="6" height="28" fill="#FF6A24" />
                  <rect x="6" y="-54" width="6" height="28" fill="#FF6A24" />
                  {/* Flanking Spire Pinnacles */}
                  <polygon points="-36,6 -30,-44 -24,6" fill="#17191E" stroke="#FF6A24" strokeWidth="2" />
                  <polygon points="24,6 30,-44 36,6" fill="#17191E" stroke="#FF6A24" strokeWidth="2" />
                </g>

                {/* Glowing CRAFT Core Emblem */}
                <circle cx="0" cy="-4" r="28" fill="#FF6A24" stroke="#17191E" strokeWidth="4" />
                <circle cx="0" cy="-4" r="21" fill="#17191E" stroke="#FAF8F2" strokeWidth="2.5" />
                <path
                  d="M-12 3 L-9 -11 L-2 -3 L0 -14 L2 -3 L9 -11 L12 3 Z"
                  fill="#FF6A24"
                  stroke="#FAF8F2"
                  strokeWidth="1.6"
                />

                {/* Architectural Title Plate */}
                <rect x="-68" y="32" width="136" height="22" rx="3" fill="#FAF8F2" stroke="#17191E" strokeWidth="3" />
                <text y="47" textAnchor="middle" fill="#17191E" fontFamily="Bricolage Grotesque, sans-serif" fontSize="13.5" fontWeight="900" letterSpacing="1.4">
                  THE NEXUS
                </text>
                <rect x="-82" y="55" width="164" height="17" rx="2" fill="#17191E" stroke="#D9F04A" strokeWidth="1.5" />
                <text y="66.5" textAnchor="middle" fill="#D9F04A" fontFamily="JetBrains Mono, monospace" fontSize="8" fontWeight="800" letterSpacing="0.9">
                  SHARED OPERATING FOUNDATION
                </text>
              </g>
            </>
          }
          layer04Architecture={
            <>
              {/* Render all 27 Standalone Vector Worlds with Progressive Detail Rendering */}
              {UNIVERSE_WORLDS.map((world) => {
                const pos = UNIVERSE_STAGE_COORDS[world.slug];
                const isActive = enabledSet.has(world.slug);
                const isHovered = hoveredWorld === world.slug;
                const detailTier = resolveDetailTier(cameraZoom, isActive, world.isPilotHero);
                const shortTitle = world.name.replace(/^The\s+/i, '').toUpperCase();
                return (
                  <g
                    key={world.slug}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    opacity={detailTier === 'silhouette' ? 0.36 : 1}
                    style={{
                      filter: detailTier === 'silhouette' ? 'grayscale(1)' : undefined,
                    }}
                  >
                    {/* Lightweight Ground Shadow + Active / Hover Halo Ring */}
                    <ellipse
                      cx="0"
                      cy={pos.size * 0.35}
                      rx={pos.size * 0.46}
                      ry={pos.size * 0.13}
                      fill="#0B0C10"
                      opacity="0.72"
                    />
                    {isActive && (
                      <ellipse
                        cx="0"
                        cy={pos.size * 0.32}
                        rx={pos.size * 0.48}
                        ry={pos.size * 0.14}
                        fill={detailTier === 'hero' ? '#FF6A24' : '#D9F04A'}
                        opacity={isHovered ? 0.62 : detailTier === 'hero' ? 0.34 : 0.18}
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
                    {/* Crisp Graphic-Novel Number + Name Plate (expands gracefully with zoom/pilot) */}
                    <g transform={`translate(0, ${pos.size * 0.47})`}>
                      {detailTier === 'hero' || isHovered ? (
                        <>
                          <rect
                            x="-56"
                            y="-10"
                            width="112"
                            height="18"
                            rx="3"
                            fill={world.isPilotHero ? '#FAF8F2' : '#17191E'}
                            stroke={world.isPilotHero ? '#17191E' : '#D9F04A'}
                            strokeWidth="2"
                          />
                          <text
                            y="2.5"
                            textAnchor="middle"
                            fill={world.isPilotHero ? '#17191E' : '#FAF8F2'}
                            fontFamily="JetBrains Mono, monospace"
                            fontSize="8.5"
                            fontWeight="900"
                          >
                            {world.number} {shortTitle.slice(0, 12)}
                          </text>
                        </>
                      ) : (
                        <>
                          <rect
                            x="-19"
                            y="-9"
                            width="38"
                            height="17"
                            rx="3"
                            fill={isActive ? '#17191E' : '#20232A'}
                            stroke={isActive ? '#D9F04A' : '#4C5260'}
                            strokeWidth="1.5"
                          />
                          <text
                            y="3"
                            textAnchor="middle"
                            fill={isActive ? '#FAF8F2' : '#81858D'}
                            fontFamily="JetBrains Mono, monospace"
                            fontSize="9.5"
                            fontWeight="800"
                          >
                            {world.number}
                          </text>
                        </>
                      )}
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
                nexusEvents.slice(0, 5).map((ev, idx) => {
                  const fromPos = UNIVERSE_STAGE_COORDS[ev.fromWorldSlug as WorldSlug];
                  const toPos = UNIVERSE_STAGE_COORDS[ev.toWorldSlug as WorldSlug];
                  if (!fromPos || !toPos) return null;
                  const midX = (fromPos.x + toPos.x) / 2;
                  const midY = (fromPos.y + toPos.y) / 2 - 42;
                  const stroke = idx % 2 === 0 ? '#D9F04A' : '#FF6A24';
                  return (
                    <g key={ev.id}>
                      <path
                        d={`M ${fromPos.x} ${fromPos.y} Q ${midX} ${midY} ${toPos.x} ${toPos.y}`}
                        stroke="#17191E"
                        strokeWidth="6"
                        fill="none"
                        opacity="0.55"
                      />
                      <path
                        d={`M ${fromPos.x} ${fromPos.y} Q ${midX} ${midY} ${toPos.x} ${toPos.y}`}
                        stroke={stroke}
                        strokeWidth="2.8"
                        strokeDasharray="10 10"
                        fill="none"
                        opacity="0.82"
                        className="animate-craft-pulse"
                      />
                      <circle cx={midX} cy={midY + 18} r="4.5" fill={stroke} stroke="#17191E" strokeWidth="2" />
                    </g>
                  );
                })}
              {/* Live Interactive Workflow A–J Trace Arcs & Numbered Waypoints */}
              <UniverseWorkflowLayer
                workflowCode={activeWorkflowCode}
                activeStepIndex={activeWorkflowStep}
                coords={UNIVERSE_STAGE_COORDS}
                onSelectWorld={onSelectWorld}
              />
            </>
          }
          layer06Foreground={
            <>
              {/* Top-Center Graphic-Novel CRAFT Master Crest (Framed between Floating Top HUDs) */}
              <g transform="translate(800, 62)">
                <path
                  d="M-192 -28 L192 -32 L182 26 L-182 30 Z"
                  fill="#17191E"
                  stroke="#F1EEE6"
                  strokeWidth="3"
                />
                <text
                  y="1"
                  textAnchor="middle"
                  fill="#FAF8F2"
                  fontFamily="Bricolage Grotesque, sans-serif"
                  fontWeight="900"
                  fontSize="28"
                  letterSpacing="4"
                >
                  CRAFT
                </text>
                <text
                  y="19"
                  textAnchor="middle"
                  fill="#FF6A24"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="800"
                  fontSize="9.5"
                  letterSpacing="2.4"
                >
                  MAKE WORK MOVE · 99 BELLUM · {workspaceName.toUpperCase()}
                </text>
              </g>

              {/* Bottom-Left Graphic-Novel Overlook: Jagged Cliff + Industrial Railing + Rocksoul */}
              <g>
                <path
                  d="M0 780 L76 742 L152 778 L232 824 L274 960 H0 Z"
                  fill="#14161D"
                  stroke="#17191E"
                  strokeWidth="5"
                />
                {/* Signal Orange Industrial Safety Railing angled toward the Universe */}
                <path
                  d="M0 822 L248 896 M0 848 L244 922"
                  stroke="#FF6A24"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M0 822 L248 896 M0 848 L244 922"
                  stroke="#17191E"
                  strokeWidth="2"
                  strokeDasharray="16 14"
                />
                {[42, 108, 174, 232].map((rx, idx) => (
                  <line
                    key={rx}
                    x1={rx}
                    y1={834 + idx * 20}
                    x2={rx}
                    y2={942}
                    stroke="#17191E"
                    strokeWidth="6"
                  />
                ))}
                {/* Rocksoul Protagonist gazing over the 3-Continent CRAFT Universe */}
                <image
                  href="/assets/illustrations/characters/rocksoul.svg"
                  x="10"
                  y="682"
                  width="178"
                  height="218"
                  preserveAspectRatio="xMidYMax meet"
                />
              </g>
            </>
          }
          layer07Hotspots={
            <>
              {/* 3 Tilted Graphic-Novel Continent Entrance Portals */}
              {CONTINENT_PORTALS.map((portal) => {
                const c = CONTINENTS.find((item) => item.id === portal.id)!;
                const cWorlds = getWorldsByContinent(portal.id);
                const activeCount = cWorlds.filter((w) => enabledSet.has(w.slug)).length;
                return (
                  <div
                    key={portal.id}
                    style={{
                      left: `${portal.xPct}%`,
                      top: `${portal.yPct}%`,
                      transform: `translate(-50%, -50%) rotate(${portal.tilt}deg)`,
                    }}
                    className="pointer-events-auto absolute flex items-center gap-1"
                  >
                    <button
                      type="button"
                      aria-label={`Enter Continent ${c.roman}: ${c.name} (${c.worldRange})`}
                      onClick={() => onSelectContinent(portal.id)}
                      onMouseEnter={() => setHoveredContinent(portal.id)}
                      onMouseLeave={() => setHoveredContinent(null)}
                      className="group flex items-center gap-2.5 bg-[#17191E]/95 hover:bg-[#FF6A24] text-[#FAF8F2] hover:text-[#17191E] border-2 border-[#F1EEE6] hover:border-[#17191E] px-3.5 py-2 shadow-[4px_4px_0_#0B0C10] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9F04A]"
                    >
                      <span
                        className="font-mono text-[11px] font-extrabold px-1.5 py-0.5 text-[#17191E]"
                        style={{ backgroundColor: portal.accent }}
                      >
                        {c.roman}
                      </span>
                      <div className="text-left leading-tight">
                        <div className="font-display text-sm font-extrabold uppercase tracking-wide flex items-center gap-1.5">
                          {c.name}
                          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                        </div>
                        <div className="font-mono text-[10px] text-[#D9F04A] group-hover:text-[#17191E] font-bold">
                          {c.worldRange} · {activeCount}/9 Active ·{' '}
                          {bellumStats.continentTotals.find((ct) => ct.continentId === portal.id)?.total ?? 0} Bellum
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`Zoom camera to ${c.name}`}
                      title={`Zoom camera onto ${c.name}`}
                      onClick={() =>
                        setCameraTarget((prev) =>
                          prev && prev.xPct === portal.focusTarget.xPct
                            ? null
                            : portal.focusTarget
                        )
                      }
                      className="px-2 py-2 bg-[#20232A]/95 hover:bg-[#D9F04A] text-[#D9F04A] hover:text-[#17191E] border-2 border-[#F1EEE6]/60 font-mono text-[10px] font-extrabold shadow-[3px_3px_0_#0B0C10] cursor-pointer transition-colors"
                    >
                      ⌖
                    </button>
                  </div>
                );
              })}

              {/* Central Plaza / THE NEXUS Interactive Inspector Portal */}
              <button
                type="button"
                aria-label="Inspect The Nexus: 10 Shared Services and Live Transit Events"
                title="Inspect The Nexus (10 Shared Services & Live Transit Feed)"
                onClick={onOpenNexus}
                style={{ left: '49.68%', top: '48.2%', width: '13.5%', height: '16.5%' }}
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
            <>
              {activeWorkflowCode && (
                <WorkflowSimulatorBar
                  workflowCode={activeWorkflowCode}
                  workspaceId={workspaceId}
                  onActiveStepChange={setActiveWorkflowStep}
                  onJumpWorld={onSelectWorld}
                  onClose={() => {
                    setActiveWorkflowCode(null);
                    setActiveWorkflowStep(null);
                  }}
                />
              )}

              {/* Bottom Diegetic Shelf: Industry Pack Switcher + Nexus Counter + Full Workflow A–J Tracer */}
              <div className="absolute bottom-3 left-4 right-4 z-20 flex items-center justify-between gap-2 pointer-events-none flex-wrap">
                <div className="pointer-events-auto flex items-center gap-1 bg-[#17191E]/95 border-[1.5px] border-[#F1EEE6]/45 px-2.5 py-1 shadow-[4px_4px_0_#0B0C10]">
                  <button
                    type="button"
                    onClick={() => onSelectWorld('bazaar')}
                    title="Open Bazaar WASM Plugin Marketplace"
                    className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#FF6A24] hover:text-[#D9F04A] px-1 flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Layers className="w-3 h-3" aria-hidden="true" />
                    Bazaar ({enabledWorlds.length}/27)
                  </button>
                  {featuredPacks.map((pack) => {
                    const selected = pack.slug === activePack.slug;
                    return (
                      <button
                        key={pack.slug}
                        type="button"
                        onClick={() => onSelectIndustryPack(pack.slug)}
                        className={`px-2 py-1 font-mono text-[10px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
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
                    className="px-2 py-1 font-mono text-[10px] font-bold text-[#D9F04A] hover:bg-[#262A34] whitespace-nowrap cursor-pointer"
                  >
                    All 10 →
                  </button>
                  {onToggleProgressiveMode && (
                    <div className="ml-1 pl-1.5 border-l border-[#343844] inline-flex items-center">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleProgressiveMode(
                            progressiveMode === 'full-99' ? 'focused' : 'full-99'
                          )
                        }
                        title="Switch between Focused Industry Pack and Full 99-Bellum Mode"
                        className={`px-2 py-1 font-mono text-[10px] font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                          progressiveMode === 'full-99'
                            ? 'bg-[#D9F04A] text-[#17191E]'
                            : 'bg-[#20232A] text-[#FAF8F2] hover:text-[#D9F04A]'
                        }`}
                      >
                        {progressiveMode === 'full-99' ? 'Full 99' : 'Focused'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="pointer-events-auto flex items-center gap-1 bg-[#17191E]/95 border-[1.5px] border-[#F1EEE6]/45 px-2.5 py-1 shadow-[4px_4px_0_#0B0C10]">
                  <button
                    type="button"
                    onClick={onOpenNexus}
                    className="px-2 py-1 bg-[#20232A] hover:bg-[#2B303B] text-[#D9F04A] border border-[#D9F04A]/50 font-mono text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer mr-1"
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    <span>Nexus · {nexusEvents.length}</span>
                  </button>

                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#A5A9B3] px-1 flex items-center gap-1 whitespace-nowrap">
                    <GitBranch className="w-3 h-3 text-[#D9F04A]" aria-hidden="true" />
                    WF
                  </span>
                  {UNIVERSE_WORKFLOWS.map((wf) => {
                    const selected = activeWorkflowCode === wf.code;
                    return (
                      <button
                        key={wf.code}
                        type="button"
                        title={`Simulate WF-${wf.code}: ${wf.name}`}
                        aria-label={`Trace Workflow ${wf.code}: ${wf.name}`}
                        aria-pressed={selected}
                        onClick={() => {
                          if (activeWorkflowCode === wf.code) {
                            setActiveWorkflowCode(null);
                            setActiveWorkflowStep(null);
                          } else {
                            setActiveWorkflowCode(wf.code);
                            setActiveWorkflowStep(0);
                          }
                        }}
                        className={`px-1.5 py-1 font-mono text-[10px] font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#D9F04A] text-[#17191E]'
                            : 'text-[#C8CBD3] hover:bg-[#262A34] hover:text-[#FAF8F2]'
                        }`}
                      >
                        {wf.code}
                      </button>
                    );
                  })}
                  {activeWorkflowCode ? (
                    <button
                      type="button"
                      aria-label="Clear workflow trace"
                      onClick={() => {
                        setActiveWorkflowCode(null);
                        setActiveWorkflowStep(null);
                      }}
                      className="p-1 text-[#FF6A24] hover:text-[#FAF8F2] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : latestEvent ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveWorkflowCode(latestEvent.workflowCode);
                        setActiveWorkflowStep(0);
                      }}
                      className="hidden 2xl:flex items-center gap-1.5 pl-2 ml-1 border-l border-[#343844] text-[10px] font-mono text-[#F1EEE6] hover:text-[#D9F04A] cursor-pointer max-w-[190px]"
                    >
                      <span className="truncate">{latestEvent.summary}</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </>
          }
        />
      </div>

      {/* ===================================================================== */}
      {/* MOBILE RESPONSIVE UNIVERSE DECK (< md, 390x844 zero horizontal scroll)*/}
      {/* ===================================================================== */}
      <div className="md:hidden pt-4 pb-8 px-4 space-y-4 max-w-full overflow-x-hidden">
        <div className="bg-[#20232A] border-2 border-[#F1EEE6] p-4 shadow-[4px_4px_0_#0D0E12]">
          <div className="flex items-center gap-2.5">
            <CraftCrownMark className="w-7 h-6 shrink-0" />
            <div>
              <h1 className="font-display text-xl font-extrabold uppercase tracking-wide text-[#FAF8F2]">
                CRAFT Universe
              </h1>
              <p className="font-mono text-[11px] text-[#FF6A24] font-bold">
                3 CONTINENTS · 99 BELLUM (27+72) · NEXUS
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
              className="w-full bg-[#17191E] text-[#FAF8F2] border border-[#464C59] px-3 py-2 font-sans text-xs font-semibold"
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
                className="bg-[#20232A] border-2 border-[#343844] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="font-mono text-[11px] font-extrabold px-1.5 py-0.5 text-[#17191E]"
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
                    className="shrink-0 bg-[#FF6A24] text-[#17191E] font-mono text-[11px] font-extrabold px-3 py-1.5 border border-[#17191E] cursor-pointer"
                  >
                    Enter →
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {cWorlds.slice(0, 3).map((w) => (
                    <button
                      key={w.slug}
                      type="button"
                      onClick={() => onSelectWorld(w.slug)}
                      className={`text-left p-2 border transition-colors cursor-pointer ${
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
            className="w-full flex items-center justify-center gap-2 bg-[#20232A] text-[#FAF8F2] border-2 border-[#FF6A24] py-2.5 font-mono text-xs font-extrabold uppercase tracking-wider cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#D9F04A]" />
            Inspect The Nexus (10 Shared Services)
          </button>
          <button
            type="button"
            onClick={() => onOpenAtlas('B')}
            className="w-full flex items-center justify-center gap-2 bg-[#D9F04A] text-[#17191E] border-2 border-[#17191E] py-2.5 font-mono text-xs font-extrabold uppercase tracking-wider cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            Open 99-Bellum Atlas &amp; Workflow Trace
          </button>
        </div>
      </div>
    </div>
  );
}
