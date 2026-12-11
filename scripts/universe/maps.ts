import { craftCrownPaths, craftWordmarkPaths } from '../assets/branding';
import type { ContinentSpec, LandmarkSpec, NexusCapabilitySpec, WorkflowSpec, WorldSpec } from './types';

export interface UniverseMapSpec {
  id: string;
  name: string;
  svgRelPath: string;
  pngRelPath?: string;
  width: number;
  height: number;
  svg: string;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function truncateWords(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxLen * 0.55) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,&·\-/]+$/, '').trimEnd()}…`;
}

function mapChrome(w: number, h: number, title: string, subtitle: string, badge: string): string {
  return `<rect x="0" y="0" width="${w}" height="${h}" fill="#17191E"/>
  <rect x="16" y="16" width="${w - 32}" height="${h - 32}" rx="14" fill="#17191E" stroke="#F1EEE6" stroke-width="3.5"/>
  <rect x="26" y="26" width="${w - 52}" height="${h - 52}" rx="10" fill="none" stroke="#2D313B" stroke-width="1.5"/>
  <rect x="40" y="40" width="${w - 80}" height="92" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  <path d="M40 50 Q40 40 50 40 L370 40 L348 132 L50 132 Q40 132 40 122 Z" fill="#FF6A24"/>
  <g transform="translate(56, 56) scale(0.62)">${craftCrownPaths('#17191E', '#FAF8F2', 5)}</g>
  <g transform="translate(142, 56) scale(0.46)">${craftWordmarkPaths('#17191E')}</g>
  <text x="386" y="81" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="25" letter-spacing="1">${esc(title)}</text>
  <text x="386" y="110" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13.5">${esc(subtitle)}</text>
  <rect x="${w - 304}" y="62" width="246" height="46" rx="6" fill="#D9F04A" stroke="#17191E" stroke-width="2"/>
  <text x="${w - 181}" y="90" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="14">${esc(badge)}</text>`;
}

function worldNodeBadge(world: WorldSpec, cx: number, cy: number, accent: string, compact = false): string {
  const shortName = world.name.replace(/^The\s+/, '');
  const boxW = compact ? 192 : 228;
  const boxH = compact ? 64 : 76;
  const x = cx - boxW / 2;
  const y = cy - boxH / 2;
  const statusColor =
    world.productionStatus === 'pilot-foundation-ready'
      ? '#D9F04A'
      : world.productionStatus === 'standalone-svg-ready'
        ? '#FF6A24'
        : '#81858D';

  const catLabel = truncateWords(world.category, compact ? 27 : 28);

  return `<g id="node-${world.slug}">
    <rect x="${x + 4}" y="${y + 5}" width="${boxW}" height="${boxH}" rx="10" fill="#0E1014" opacity="0.72"/>
    <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="10" fill="#20232A" stroke="${accent}" stroke-width="2.4"/>
    <rect x="${x + 10}" y="${y + 10}" width="32" height="24" rx="5" fill="${accent}"/>
    <text x="${x + 26}" y="${y + 27}" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="12.5">${world.number}</text>
    <circle cx="${x + boxW - 14}" cy="${y + 18}" r="4.5" fill="${statusColor}"/>
    <text x="${x + 49}" y="${y + 27}" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="${compact ? 11.5 : 13.5}">${esc(shortName)}</text>
    <text x="${x + 12}" y="${y + boxH - 14}" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="${compact ? 9.5 : 11}">${esc(catLabel)}</text>
  </g>`;
}

export function buildUniverseMaps(
  continents: ContinentSpec[],
  worlds: WorldSpec[],
  nexus: NexusCapabilitySpec[],
  landmarks: LandmarkSpec[],
  workflows: WorkflowSpec[],
): UniverseMapSpec[] {
  const bySlug = new Map(worlds.map((w) => [w.slug, w]));
  const maps: UniverseMapSpec[] = [];

  // =========================================================================
  // 1. MASTER UNIVERSE MAP (2400 x 1600) — Organic 3-Continent Geography + Central Nexus
  // =========================================================================
  {
    const W = 2400;
    const H = 1600;

    // Draw unique inter-world neighbor lines first
    const seenEdges = new Set<string>();
    const edgePaths: string[] = [];
    for (const w of worlds) {
      for (const nSlug of w.neighboringWorlds) {
        const target = bySlug.get(nSlug);
        if (!target) continue;
        const key = [w.slug, target.slug].sort().join('--');
        if (seenEdges.has(key)) continue;
        seenEdges.add(key);
        const crossContinent = w.continent !== target.continent;
        const stroke = crossContinent ? '#D9F04A' : '#5B616E';
        const dash = crossContinent ? '10 7' : 'none';
        const width = crossContinent ? 2.6 : 1.8;
        const mx = (w.universePos.x + target.universePos.x) / 2;
        const my = (w.universePos.y + target.universePos.y) / 2 - (crossContinent ? 18 : 8);
        edgePaths.push(
          `<path d="M${w.universePos.x} ${w.universePos.y} Q${mx} ${my} ${target.universePos.x} ${target.universePos.y}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}" opacity="${crossContinent ? 0.75 : 0.55}"/>`,
        );
      }
    }

    const landmarkPins = landmarks
      .map(
        (lm) => `<g id="lm-${lm.id}" transform="translate(${lm.universePos.x}, ${lm.universePos.y})">
        <polygon points="0,-11 11,0 0,11 -11,0" fill="#17191E" stroke="#F1EEE6" stroke-width="2"/>
        <circle cx="0" cy="0" r="3.5" fill="#FF6A24"/>
        <rect x="-78" y="14" width="156" height="22" rx="4" fill="#17191E" fill-opacity="0.92" stroke="#3B404E" stroke-width="1"/>
        <text x="0" y="29" text-anchor="middle" fill="#F1EEE6" font-family="JetBrains Mono, monospace" font-weight="700" font-size="10.5">◆ ${esc(lm.name.replace(/^The\s+/, ''))}</text>
      </g>`,
      )
      .join('\n');

    const worldNodes = worlds
      .map((w) => {
        const accent =
          w.continent === 'the-core' ? '#FF6A24' : w.continent === 'the-business' ? '#F1EEE6' : '#D9F04A';
        return worldNodeBadge(w, w.universePos.x, w.universePos.y, accent, true);
      })
      .join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <title>CRAFT Complete Universe Map — 3 Continents, 27 Worlds &amp; The Nexus</title>
  <desc>Architectural schematic geography of the CRAFT Universe showing Continent I (The Core), Continent II (The Business), Continent III (The Frontier), The Central Nexus, 12 landmarks, and inter-continent transit corridors.</desc>
  <defs>
    <pattern id="um-grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="#242832" stroke-width="1"/>
    </pattern>
    <radialGradient id="um-nexus-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FF6A24" stop-opacity="0.34"/>
      <stop offset="65%" stop-color="#D9F04A" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#17191E" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${mapChrome(W, H, 'CRAFT COMPLETE UNIVERSE ATLAS — SCHEMATIC BLUEPRINT', 'ONE UNIVERSE · 3 CONTINENTS · 27 WORLDS · 1 SHARED NEXUS · ARCHITECTURAL SCHEMATIC (NOT FINAL WORLD ART)', 'PROMPT 02.5 ATLAS')}

  <!-- Blueprint Field -->
  <rect x="40" y="148" width="2320" height="1274" rx="12" fill="url(#um-grid)" stroke="#2D313B" stroke-width="1.5"/>

  <!-- Organic Continent Landmass Silhouettes -->
  <!-- Continent I: The Core (Northwest Elevated Mesa) -->
  <path d="M165 265 Q360 195 650 215 Q890 230 985 365 Q1025 565 940 735 Q760 835 450 825 Q215 815 160 640 Q120 440 165 265 Z"
    fill="#211D1B" stroke="#FF6A24" stroke-width="3.5" stroke-dasharray="14 8"/>
  <rect x="196" y="218" width="388" height="40" rx="6" fill="#FF6A24"/>
  <text x="214" y="244" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="16">CONTINENT I · THE CORE (WORLDS 01–09)</text>

  <!-- Continent II: The Business (Northeast Mercantile Peninsula & Harbor) -->
  <path d="M1225 265 Q1540 210 1985 245 Q2095 385 2075 645 Q2025 795 1675 815 Q1365 830 1225 710 Q1165 495 1225 265 Z"
    fill="#1E2026" stroke="#F1EEE6" stroke-width="3.5" stroke-dasharray="14 8"/>
  <rect x="1558" y="218" width="440" height="40" rx="6" fill="#F1EEE6"/>
  <text x="1576" y="244" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="16">CONTINENT II · THE BUSINESS (WORLDS 10–18)</text>

  <!-- Continent III: The Frontier (South High Ridge & Outer Horizon) -->
  <path d="M640 1015 Q1025 955 1515 990 Q1705 1045 1705 1355 Q1665 1530 1165 1535 Q735 1540 620 1375 Q565 1170 640 1015 Z"
    fill="#1B211E" stroke="#D9F04A" stroke-width="3.5" stroke-dasharray="14 8"/>
  <rect x="548" y="968" width="448" height="40" rx="6" fill="#D9F04A"/>
  <text x="566" y="994" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="16">CONTINENT III · THE FRONTIER (WORLDS 19–27)</text>

  <!-- Central Nexus Shared Operating Foundation Ring -->
  <circle cx="1125" cy="845" r="235" fill="url(#um-nexus-glow)"/>
  <circle cx="1125" cy="845" r="146" fill="#17191E" fill-opacity="0.92" stroke="#FF6A24" stroke-width="3.5"/>
  <circle cx="1125" cy="845" r="126" fill="none" stroke="#D9F04A" stroke-width="2" stroke-dasharray="9 6"/>
  <text x="1125" y="838" text-anchor="middle" fill="#FF6A24" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="21">THE NEXUS</text>
  <text x="1125" y="860" text-anchor="middle" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-weight="700" font-size="11.5">SHARED OPERATING LAYER</text>
  <text x="1125" y="881" text-anchor="middle" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="10.5">Identity · Search · Events</text>
  <text x="1125" y="899" text-anchor="middle" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="10.5">Workflow · Agents · Memory</text>
  <text x="1125" y="918" text-anchor="middle" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="700" font-size="10.5">(NOT A 28TH WORLD)</text>

  <!-- Connections -->
  <g id="world-connections">${edgePaths.join('\n')}</g>

  <!-- Landmarks -->
  <g id="universe-landmarks">${landmarkPins}</g>

  <!-- 27 World Nodes -->
  <g id="universe-worlds">${worldNodes}</g>

  <!-- Right-Side Legend & Navigation Hierarchy Panel -->
  <g transform="translate(1738, 976)">
    <rect x="0" y="0" width="596" height="422" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
    <rect x="0" y="0" width="596" height="38" rx="8" fill="#FF6A24"/>
    <text x="18" y="25" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="14">UNIVERSE LEGEND &amp; PRODUCTION STATUS</text>

    <circle cx="26" cy="68" r="6" fill="#D9F04A"/>
    <text x="44" y="73" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="13">Pilot Foundation Ready (01 Headquarters)</text>
    <circle cx="26" cy="98" r="6" fill="#FF6A24"/>
    <text x="44" y="103" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="13">Prompt 02 Standalone SVG Ready (Worlds 02–09)</text>
    <circle cx="26" cy="128" r="6" fill="#81858D"/>
    <text x="44" y="133" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="13">Prompt 02.5 Blueprint Spec Ready (Worlds 10–27)</text>

    <line x1="18" y1="154" x2="578" y2="154" stroke="#343844" stroke-width="1.5"/>
    <line x1="20" y1="178" x2="66" y2="178" stroke="#5B616E" stroke-width="2.5"/>
    <text x="80" y="183" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">Intra-Continent Route / Walkway / Rail</text>
    <line x1="20" y1="206" x2="66" y2="206" stroke="#D9F04A" stroke-width="2.8" stroke-dasharray="10 6"/>
    <text x="80" y="211" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-size="12.5">Inter-Continent Bridge / Nexus Conduit</text>
    <polygon points="43,226 51,234 43,242 35,234" fill="#17191E" stroke="#F1EEE6" stroke-width="2"/>
    <text x="80" y="239" fill="#F1EEE6" font-family="JetBrains Mono, monospace" font-size="12.5">Non-Functional Environmental Landmark (12 Total)</text>

    <line x1="18" y1="262" x2="578" y2="262" stroke="#343844" stroke-width="1.5"/>
    <text x="20" y="288" fill="#FF6A24" font-family="JetBrains Mono, monospace" font-weight="800" font-size="13">NAVIGATION HIERARCHY</text>
    <text x="20" y="314" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">UNIVERSE → CONTINENT (I–III) → WORLD (01–27)</text>
    <text x="20" y="338" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="12">  ├── DISTRICT AREA → BUILDING / LANDMARK</text>
    <text x="20" y="360" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="12">  └── WORKSPACE (Powered by Shared Nexus)</text>
    <text x="20" y="394" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="700" font-size="12">PROMPT 03 PILOTS: 01 HEADQUARTERS + 14 COMMERCE HARBOR</text>
  </g>

  <!-- Footer Strip -->
  <text x="48" y="1556" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13.5">CRAFT UNIVERSE ARCHITECTURE · REGISTRY: docs/universe/world-registry.json · SPECIFICATIONS: docs/universe/world-specifications/01..27.md</text>
  <text x="2352" y="1556" text-anchor="end" fill="#FF6A24" font-family="JetBrains Mono, monospace" font-weight="700" font-size="13.5">RIOT IN THE VISUALS. ORDER IN THE SYSTEM. FREEDOM IN THE WORKFLOW.</text>
</svg>`;

    maps.push({
      id: 'map-universe',
      name: 'CRAFT Complete Universe Map',
      svgRelPath: 'docs/design/universe/universe-map.svg',
      pngRelPath: 'docs/design/universe/universe-map.png',
      width: W,
      height: H,
      svg,
    });
  }

  // =========================================================================
  // 2, 3, 4. INDIVIDUAL CONTINENT MAPS (1600 x 1040 each)
  // =========================================================================
  for (const cont of continents) {
    const W = 1600;
    const H = 1040;
    const cWorlds = worlds.filter((w) => w.continent === cont.id);
    const accent = cont.accentCue === '#C94D2B' ? '#F1EEE6' : cont.accentCue;

    // Scale continentPos (0..1000 x 0..640) into canvas stage (70..1530 x 185..895)
    const mapX = (x: number) => Math.round(90 + (x / 1000) * 1420);
    const mapY = (y: number) => Math.round(205 + (y / 640) * 675);

    const edges: string[] = [];
    const seen = new Set<string>();
    for (const w of cWorlds) {
      for (const nSlug of w.neighboringWorlds) {
        const target = cWorlds.find((x) => x.slug === nSlug);
        if (!target) continue;
        const key = [w.slug, target.slug].sort().join('--');
        if (seen.has(key)) continue;
        seen.add(key);
        const x1 = mapX(w.continentPos.x);
        const y1 = mapY(w.continentPos.y);
        const x2 = mapX(target.continentPos.x);
        const y2 = mapY(target.continentPos.y);
        edges.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${accent}" stroke-width="2.5" stroke-dasharray="8 6" opacity="0.65"/>`);
      }
    }

    const nodesXml = cWorlds
      .map((w) => {
        const cx = mapX(w.continentPos.x);
        const cy = mapY(w.continentPos.y);
        return `${worldNodeBadge(w, cx, cy, accent, false)}
        <text x="${cx}" y="${cy + 55}" text-anchor="middle" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="10.5">${esc(truncateWords(w.primaryBuildingType, 36))}</text>`;
      })
      .join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <title>Continent ${cont.roman} — ${esc(cont.name)} Schematic Map</title>
  <desc>${esc(cont.purpose)}</desc>
  <defs>
    <pattern id="cm-${cont.id}-grid" width="36" height="36" patternUnits="userSpaceOnUse">
      <path d="M36 0H0V36" fill="none" stroke="#242832" stroke-width="1"/>
    </pattern>
  </defs>
  ${mapChrome(W, H, `CONTINENT ${cont.roman} — ${cont.name.toUpperCase()}`, `${cont.worldRange} · ${cont.subtitle}`, `CONTINENT ${cont.roman}`)}
  <rect x="40" y="148" width="1520" height="776" rx="12" fill="url(#cm-${cont.id}-grid)" stroke="#343844" stroke-width="1.5"/>
  <path d="M110 250 Q420 175 820 190 Q1260 205 1475 315 Q1525 565 1445 815 Q1160 895 785 885 Q340 895 125 775 Q75 515 110 250 Z"
    fill="#20232A" fill-opacity="0.45" stroke="${accent}" stroke-width="3" stroke-dasharray="14 8"/>
  <g id="continent-edges">${edges.join('\n')}</g>
  <g id="continent-nodes">${nodesXml}</g>
  <rect x="40" y="938" width="1520" height="62" rx="8" fill="#20232A" stroke="#343844" stroke-width="1.5"/>
  <text x="60" y="964" fill="${accent}" font-family="JetBrains Mono, monospace" font-weight="800" font-size="12.5">TERRAIN &amp; SPINE:</text>
  <text x="200" y="964" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-size="13">${esc(cont.primaryTransitSpine)}</text>
  <text x="60" y="986" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="12">FOCAL CENTERPIECE: ${esc(cont.focalCenterpiece)}  ·  STATUS: SCHEMATIC GEOGRAPHY BLUEPRINT</text>
</svg>`;

    maps.push({
      id: `map-${cont.id}`,
      name: `Continent ${cont.roman} — ${cont.name} Map`,
      svgRelPath: `docs/design/universe/${cont.id}-map.svg`,
      pngRelPath: `docs/design/universe/${cont.id}-map.png`,
      width: W,
      height: H,
      svg,
    });
  }

  // =========================================================================
  // 5. THE NEXUS ARCHITECTURE MAP (1800 x 1160)
  // =========================================================================
  {
    const W = 1800;
    const H = 1160;
    const capCards = nexus
      .map((cap, i) => {
        const col = i % 5;
        const row = Math.floor(i / 5);
        const cw = 330;
        const ch = 196;
        const gap = 18;
        const x = 44 + col * (cw + gap);
        const y = 414 + row * (ch + gap);
        const accent = i % 2 === 0 ? '#FF6A24' : '#D9F04A';
        return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="${cw}" height="${ch}" rx="10" fill="#20232A" stroke="${accent}" stroke-width="2"/>
        <rect x="14" y="14" width="38" height="26" rx="5" fill="${accent}"/>
        <text x="33" y="32" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="13">${cap.number}</text>
        <text x="64" y="32" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="15.5">${esc(cap.name)}</text>
        ${cap.capabilities
          .slice(0, 4)
          .map(
            (c, j) =>
              `<text x="16" y="${70 + j * 24}" fill="#F1EEE6" font-family="JetBrains Mono, monospace" font-size="10.5">• ${esc(truncateWords(c, 42))}</text>`,
          )
          .join('\n')}
        <text x="16" y="${ch - 14}" fill="#81858D" font-family="JetBrains Mono, monospace" font-size="9.5">CONSUMERS: ${esc(truncateWords(cap.primaryConsumers.slice(0, 2).join(', '), 34))}</text>
      </g>`;
      })
      .join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <title>The Nexus — CRAFT Shared Operating Layer Architecture</title>
  <desc>Architectural blueprint of The Nexus showing how 10 shared platform capabilities serve all 27 Worlds across 3 Continents without creating a 28th World or duplicating core infrastructure.</desc>
  ${mapChrome(W, H, 'THE NEXUS — SHARED OPERATING FOUNDATION', '10 SHARED PLATFORM CAPABILITIES SERVING ALL 27 WORLDS · EXPLICITLY NOT A 28TH WORLD', 'NEXUS LAYER')}

  <!-- Top Band: 3 Continents Sitting Above The Nexus -->
  <g transform="translate(44, 154)">
    <rect x="0" y="0" width="548" height="176" rx="10" fill="#20232A" stroke="#FF6A24" stroke-width="2.5"/>
    <rect x="0" y="0" width="548" height="36" rx="8" fill="#FF6A24"/>
    <text x="18" y="24" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="14">CONTINENT I · THE CORE (01–09)</text>
    <text x="18" y="68" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">01 Headquarters · 02 Mission Yard · 03 Garage</text>
    <text x="18" y="96" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">04 Crew District · 05 Workshop · 06 Circuit Lab</text>
    <text x="18" y="124" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">07 Signal Tower · 08 Archive · 09 Portal Gate</text>
    <text x="18" y="156" fill="#FF6A24" font-family="JetBrains Mono, monospace" font-size="11.5">Operations · Engineering · Agents · Automation · AI</text>
  </g>
  <g transform="translate(626, 154)">
    <rect x="0" y="0" width="548" height="176" rx="10" fill="#20232A" stroke="#F1EEE6" stroke-width="2.5"/>
    <rect x="0" y="0" width="548" height="36" rx="8" fill="#F1EEE6"/>
    <text x="18" y="24" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="14">CONTINENT II · THE BUSINESS (10–18)</text>
    <text x="18" y="68" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">10 Exchange · 11 Treasury · 12 People Commons</text>
    <text x="18" y="96" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">13 Market Square · 14 Commerce Harbor · 15 Service</text>
    <text x="18" y="124" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">16 Supply Yard · 17 Product Foundry · 18 Town Square</text>
    <text x="18" y="156" fill="#F1EEE6" font-family="JetBrains Mono, monospace" font-size="11.5">Sales · Finance · HR · Commerce · Logistics · Product</text>
  </g>
  <g transform="translate(1208, 154)">
    <rect x="0" y="0" width="548" height="176" rx="10" fill="#20232A" stroke="#D9F04A" stroke-width="2.5"/>
    <rect x="0" y="0" width="548" height="36" rx="8" fill="#D9F04A"/>
    <text x="18" y="24" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="14">CONTINENT III · THE FRONTIER (19–27)</text>
    <text x="18" y="68" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">19 Observatory · 20 Guardian Citadel · 21 Cloudworks</text>
    <text x="18" y="96" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">22 Operations Plant · 23 Legal Hall · 24 Bazaar</text>
    <text x="18" y="124" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-size="12.5">25 Academy · 26 Research Lab · 27 Network</text>
    <text x="18" y="156" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-size="11.5">Data · Security · Cloud · Ops · Legal · R&amp;D · Ecosystem</text>
  </g>

  <!-- Vertical Connectors down to Shared Bus -->
  <line x1="318" y1="330" x2="318" y2="394" stroke="#FF6A24" stroke-width="3.5" stroke-dasharray="6 4"/>
  <line x1="900" y1="330" x2="900" y2="394" stroke="#F1EEE6" stroke-width="3.5" stroke-dasharray="6 4"/>
  <line x1="1482" y1="330" x2="1482" y2="394" stroke="#D9F04A" stroke-width="3.5" stroke-dasharray="6 4"/>

  <rect x="44" y="352" width="1712" height="44" rx="8" fill="#17191E" stroke="#FF6A24" stroke-width="2.5"/>
  <text x="900" y="380" text-anchor="middle" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="800" font-size="15">UNIFIED NEXUS CONTRACT BUS · CANONICAL URN ADDRESSING (craft://world/entity/id) · TYPED DOMAIN EVENTS</text>

  <!-- 10 Nexus Capability Cards (5 x 2) -->
  ${capCards}

  <!-- Bottom Principle Banner -->
  <rect x="44" y="852" width="1712" height="256" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  <text x="72" y="894" fill="#FF6A24" font-family="JetBrains Mono, monospace" font-weight="800" font-size="16">ANTI-DUPLICATION INVARIANTS (ONE OPERATING SYSTEM)</text>
  <text x="72" y="932" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-size="15">1. Every business entity has ONE authoritative owning World; peer Worlds link via canonical Nexus URN rather than duplicating mutable state.</text>
  <text x="72" y="966" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-size="15">2. Authentication, RBAC enforcement, audit trails, search indexing, and inbox alerts execute uniformly inside The Nexus across all 27 Worlds.</text>
  <text x="72" y="1000" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-size="15">3. Domain UIs (e.g., Guardian Citadel for policies, Circuit Lab for workflow graphs, Crew District for agent orgs) configure Nexus primitives cleanly.</text>
  <rect x="72" y="1028" width="1656" height="52" rx="6" fill="#F1EEE6"/>
  <text x="900" y="1060" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="16">ONE IDENTITY · ONE DATA FOUNDATION · ONE EVENT BUS · ONE AGENT RUNTIME · TWENTY-SEVEN FOCUSED WORLDS</text>
</svg>`;

    maps.push({
      id: 'map-nexus-architecture',
      name: 'The Nexus Shared Operating Layer Map',
      svgRelPath: 'docs/design/universe/nexus-architecture.svg',
      pngRelPath: 'docs/design/universe/nexus-architecture.png',
      width: W,
      height: H,
      svg,
    });
  }

  // =========================================================================
  // 6. WORLD RELATIONSHIPS & CROSS-WORLD WORKFLOWS MAP (2048 x 1360)
  // =========================================================================
  {
    const W = 2048;
    const H = 1360;
    const wfRows = workflows
      .map((wf, idx) => {
        const y = 176 + idx * 112;
        const accent = idx % 3 === 0 ? '#FF6A24' : idx % 3 === 1 ? '#D9F04A' : '#F1EEE6';
        const stepChips = wf.steps
          .map((st, sIdx) => {
            const chipW = Math.min(182, Math.floor((1446 - (wf.steps.length - 1) * 16) / wf.steps.length));
            const sx = 540 + sIdx * (chipW + 16);
            const targetW = bySlug.get(st.worldSlug);
            const cColor =
              targetW?.continent === 'the-core'
                ? '#FF6A24'
                : targetW?.continent === 'the-business'
                  ? '#F1EEE6'
                  : '#D9F04A';
            const arrow =
              sIdx < wf.steps.length - 1
                ? `<path d="M${sx + chipW + 2} ${y + 48} H${sx + chipW + 12} M${sx + chipW + 8} ${y + 43} L${sx + chipW + 13} ${y + 48} L${sx + chipW + 8} ${y + 53}" fill="none" stroke="#81858D" stroke-width="2"/>`
                : '';
            const shortWorld = st.worldName.replace(/^The\s+/, '');
            const maxDataChars = Math.max(16, Math.floor((chipW - 18) / 5.9));
            return `<g>
            <rect x="${sx}" y="${y + 22}" width="${chipW}" height="52" rx="6" fill="#17191E" stroke="${cColor}" stroke-width="1.8"/>
            <text x="${sx + 9}" y="${y + 42}" fill="${cColor}" font-family="JetBrains Mono, monospace" font-weight="800" font-size="10">${targetW?.number ?? '00'} ${esc(truncateWords(shortWorld, 18))}</text>
            <text x="${sx + 9}" y="${y + 62}" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="9">${esc(truncateWords(st.dataExchanged, maxDataChars))}</text>
            ${arrow}
          </g>`;
          })
          .join('\n');

        return `<g>
        <rect x="44" y="${y}" width="1960" height="96" rx="10" fill="#20232A" stroke="#343844" stroke-width="1.6"/>
        <rect x="58" y="${y + 18}" width="44" height="60" rx="6" fill="${accent}"/>
        <text x="80" y="${y + 56}" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="22">${wf.code}</text>
        <text x="116" y="${y + 42}" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="14.5">${esc(truncateWords(wf.name, 42))}</text>
        <text x="116" y="${y + 66}" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="10.5">NEXUS: ${esc(truncateWords(wf.nexusServices.slice(0, 3).join(' · '), 48))}</text>
        ${stepChips}
      </g>`;
      })
      .join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <title>CRAFT Cross-World Business Workflows &amp; Relationship Map</title>
  <desc>End-to-end operational flows A through J proving how all 27 Worlds across 3 Continents interoperate via The Nexus.</desc>
  ${mapChrome(W, H, 'WORLD RELATIONSHIPS & END-TO-END WORKFLOWS (A–J)', 'PROVEN INTER-WORLD DATA HANDOFFS · ORANGE = CORE (01–09) · BONE = BUSINESS (10–18) · ACID = FRONTIER (19–27)', 'WORKFLOWS A–J')}
  ${wfRows}
  <text x="48" y="1322" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">DETAILED SPECIFICATIONS: docs/universe/workflows/workflow-a..j.md  ·  OWNERSHIP MATRIX: docs/universe/world-responsibility-matrix.md</text>
</svg>`;

    maps.push({
      id: 'map-world-relationships',
      name: 'World Relationships & Workflows Map',
      svgRelPath: 'docs/design/universe/world-relationships.svg',
      pngRelPath: 'docs/design/universe/world-relationships.png',
      width: W,
      height: H,
      svg,
    });
  }

  // =========================================================================
  // 7. INTER-CONTINENT TRANSPORTATION & TRANSIT NETWORK MAP (1800 x 1100)
  // =========================================================================
  {
    const W = 1800;
    const H = 1100;
    const corridors = [
      { name: '01 · THE SKY BRIDGE (Elevated Suspension)', from: 'Core (02 Mission Yard / 08 Archive)', to: 'Business (10 Exchange / 11 Treasury)', mode: 'Executive & Spec Transit', color: '#FF6A24' },
      { name: '02 · CENTRAL NEXUS CAUSEWAY (Surface)', from: 'Core (09 Portal Gate)', to: 'Central Plaza → All 3 Continents', mode: 'Primary Pedestrian & Shuttle', color: '#FAF8F2' },
      { name: '03 · UNDERGROUND NEXUS TUNNELS (Sub-Surface)', from: 'Core (04 Crew / 05 Workshop / 06 Circuit)', to: 'Business (12 People) & Frontier (21 Cloud)', mode: 'High-Speed Subterranean Rail', color: '#D9F04A' },
      { name: '04 · THE FREIGHT VIADUCT (Heavy Rail)', from: 'Business (14 Commerce Harbor / 16 Supply Yard)', to: 'Frontier (22 Operations Plant)', mode: 'Container & Raw Material Freight', color: '#C94D2B' },
      { name: '05 · THE SIGNAL PIER (Optical / Radio Beam)', from: 'Core (07 Signal Tower)', to: 'Frontier (19 Observatory & 21 Cloudworks)', mode: 'High-Bandwidth Telemetry Trunk', color: '#D9F04A' },
      { name: '06 · SCHOLAR & GOVERNANCE ARCH (Upper Bridge)', from: 'Core (08 Archive)', to: 'Frontier (23 Legal Hall & 25 Academy)', mode: 'Knowledge & Audit Corridor', color: '#F1EEE6' },
      { name: '07 · HORIZON GATEWAY SPINE (Outward Axis)', from: 'Core (09 Portal Gate) + Frontier (24 Bazaar)', to: 'Frontier (27 Network → Outer Gate)', mode: 'External Ecosystem & API Axis', color: '#FF6A24' },
    ];

    const rows = corridors
      .map((c, idx) => {
        const y = 200 + idx * 116;
        return `<g transform="translate(44, ${y})">
        <rect x="0" y="0" width="1712" height="96" rx="10" fill="#20232A" stroke="#343844" stroke-width="1.8"/>
        <rect x="0" y="0" width="12" height="96" rx="4" fill="${c.color}"/>
        <text x="32" y="38" fill="${c.color}" font-family="JetBrains Mono, monospace" font-weight="800" font-size="16">${esc(c.name)}</text>
        <text x="32" y="70" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-size="14.5">${esc(c.from)}  ━━━▶  ${esc(c.to)}</text>
        <rect x="1352" y="26" width="332" height="44" rx="6" fill="#17191E" stroke="${c.color}" stroke-width="1.5"/>
        <text x="1518" y="53" text-anchor="middle" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-weight="700" font-size="13">${esc(c.mode)}</text>
      </g>`;
      })
      .join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <title>CRAFT Inter-Continent Transportation &amp; Transit Network Map</title>
  <desc>Seven primary architectural bridges, tunnels, freight rails, and signal piers connecting Continents I, II, and III.</desc>
  ${mapChrome(W, H, 'INTER-CONTINENT TRANSPORTATION & TRANSIT NETWORK', 'BRIDGES · SUBTERRANEAN NEXUS TUNNELS · HEAVY FREIGHT RAIL · TELEMETRY PIERS', 'TRANSIT ATLAS')}
  ${rows}
  <text x="48" y="1050" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">TRANSIT HUBS: 01 Central Plaza · 07 Underground Tunnels · 08 The Transit Station · 10 The Outer Gate</text>
</svg>`;

    maps.push({
      id: 'map-transit-network',
      name: 'Inter-Continent Transportation Map',
      svgRelPath: 'docs/design/universe/transit-network-map.svg',
      pngRelPath: 'docs/design/universe/transit-network-map.png',
      width: W,
      height: H,
      svg,
    });
  }

  return maps;
}
