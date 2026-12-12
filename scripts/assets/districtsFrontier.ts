import type { SvgAssetSpec } from './branding';

/**
 * Continent III — The Frontier (Worlds 19–27)
 * Nine standalone, modular, high-detail CRAFT architectural SVG masters (640x640)
 * strictly prefixed with unique IDs (ob, gc, cw, op, lh, bz, ac, rl, nw)
 * adhering to the CRAFT 8-color palette & comic-ink linework discipline.
 */
export function buildFrontierDistrictAssets(): SvgAssetSpec[] {
  return [
    // =========================================================================
    // 19. THE OBSERVATORY — Data & Intelligence OS (prefix: ob)
    // =========================================================================
    {
      id: 'district-19-observatory',
      name: '19 The Observatory (Data & Intelligence OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/observatory/observatory.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/observatory.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/observatory.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 19 The Observatory (Data & Intelligence OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>19 The Observatory — Data &amp; Intelligence OS</title>
  <desc>Hilltop astronomical-industrial observatory with a split-shutter charcoal dome, protruding telemetry telescope barrel, Acid Yellow measurement ring, and panoramic glass data terrace.</desc>
  <defs>
    <linearGradient id="ob-dome" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#5B6272"/>
      <stop offset="60%" stop-color="#2D323E"/>
      <stop offset="100%" stop-color="#1A1D24"/>
    </linearGradient>
    <linearGradient id="ob-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF4B8"/>
      <stop offset="100%" stop-color="#FF9A3C"/>
    </linearGradient>
  </defs>

  <!-- Protruding Telemetry Telescope Barrel -->
  <g id="ob-telescope">
    <g transform="translate(362, 168) rotate(-32)">
      <rect x="0" y="-26" width="176" height="52" rx="6" fill="#F1EEE6" stroke="#17191E" stroke-width="7"/>
      <rect x="148" y="-32" width="32" height="64" rx="5" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
      <rect x="44" y="-26" width="22" height="52" fill="#20232A" stroke="#17191E" stroke-width="5"/>
      <ellipse cx="184" cy="0" rx="10" ry="24" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    </g>
  </g>

  <!-- Split-Shutter Charcoal Observatory Dome -->
  <g id="ob-dome-group">
    <path d="M168 308 C168 188 232 134 320 134 C408 134 472 188 472 308 Z" fill="url(#ob-dome)" stroke="#17191E" stroke-width="8"/>
    <!-- Open dome shutter slit -->
    <path d="M294 138 L368 148 L352 308 H294 Z" fill="#17191E"/>
    <path d="M214 196 Q204 252 206 308 M426 196 Q436 252 434 308" stroke="#81858D" stroke-width="4.5" fill="none"/>
    <!-- Acid Yellow Azimuth Measurement Ring -->
    <rect x="146" y="298" width="348" height="24" rx="6" fill="#D9F04A" stroke="#17191E" stroke-width="7"/>
    <line x1="202" y1="298" x2="202" y2="322" stroke="#17191E" stroke-width="4"/>
    <line x1="262" y1="298" x2="262" y2="322" stroke="#17191E" stroke-width="4"/>
    <line x1="320" y1="298" x2="320" y2="322" stroke="#17191E" stroke-width="4"/>
    <line x1="378" y1="298" x2="378" y2="322" stroke="#17191E" stroke-width="4"/>
    <line x1="438" y1="298" x2="438" y2="322" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Cylindrical Stepped Drum & Panoramic Data Terrace -->
  <g id="ob-drum">
    <rect x="156" y="322" width="328" height="212" fill="#464D5B" stroke="#17191E" stroke-width="8"/>
    <rect x="128" y="366" width="384" height="66" rx="8" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <rect x="144" y="380" width="352" height="38" rx="4" fill="url(#ob-glow)" stroke="#17191E" stroke-width="5"/>
    <line x1="214" y1="380" x2="214" y2="418" stroke="#17191E" stroke-width="4"/>
    <line x1="284" y1="380" x2="284" y2="418" stroke="#17191E" stroke-width="4"/>
    <line x1="356" y1="380" x2="356" y2="418" stroke="#17191E" stroke-width="4"/>
    <line x1="426" y1="380" x2="426" y2="418" stroke="#17191E" stroke-width="4"/>
    <!-- Entry -->
    <path d="M276 534 V474 C276 452 364 452 364 474 V534 Z" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
    <line x1="320" y1="458" x2="320" y2="534" stroke="#17191E" stroke-width="5"/>
  </g>

  <g id="ob-base">
    <rect x="82" y="532" width="476" height="24" rx="5" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="58" y="556" width="524" height="18" rx="4" fill="#323742" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 20. THE GUARDIAN CITADEL — Security & Governance OS (prefix: gc)
    // =========================================================================
    {
      id: 'district-20-guardian-citadel',
      name: '20 The Guardian Citadel (Security & Governance OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/guardian-citadel/guardian-citadel.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/guardian-citadel.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/guardian-citadel.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 20 The Guardian Citadel (Security & Governance OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>20 The Guardian Citadel — Security &amp; Governance OS</title>
  <desc>Fortified octagonal angular steel security bastion with sloped armored ramparts, twin crenelated gatehouse pylons, and a glowing Acid Yellow shield-seal portcullis.</desc>
  <defs>
    <linearGradient id="gc-steel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#59606F"/>
      <stop offset="100%" stop-color="#242831"/>
    </linearGradient>
  </defs>

  <!-- Central Chamfered Bastion Keep -->
  <g id="gc-keep">
    <polygon points="216,136 254,104 386,104 424,136 444,332 196,332" fill="url(#gc-steel)" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <!-- Crenellations -->
    <rect x="242" y="88" width="28" height="24" fill="#81858D" stroke="#17191E" stroke-width="6"/>
    <rect x="306" y="82" width="28" height="30" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <rect x="370" y="88" width="28" height="24" fill="#81858D" stroke="#17191E" stroke-width="6"/>
    <!-- Illuminated Shield Emblem on Keep -->
    <path d="M320 156 L364 176 V218 C364 252 344 276 320 288 C296 276 276 252 276 218 V176 Z" fill="#17191E" stroke="#D9F04A" stroke-width="6" stroke-linejoin="round"/>
    <path d="M302 222 L315 236 L342 204" stroke="#D9F04A" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  </g>

  <!-- Sloped Armored Ramparts & Twin Gatehouse Pylons -->
  <g id="gc-ramparts">
    <path d="M92 534 L126 306 H514 L548 534 Z" fill="url(#gc-steel)" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <!-- Left & Right Gatehouse Pylons -->
    <rect x="118" y="216" width="84" height="318" rx="4" fill="#373D4A" stroke="#17191E" stroke-width="8"/>
    <rect x="438" y="216" width="84" height="318" rx="4" fill="#373D4A" stroke="#17191E" stroke-width="8"/>
    <rect x="110" y="206" width="100" height="24" rx="3" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <rect x="430" y="206" width="100" height="24" rx="3" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <!-- Watch slits -->
    <rect x="152" y="264" width="16" height="62" rx="3" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <rect x="152" y="362" width="16" height="62" rx="3" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    <rect x="472" y="264" width="16" height="62" rx="3" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <rect x="472" y="362" width="16" height="62" rx="3" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Portcullis Gate with Acid Yellow Perimeter Seal -->
  <g id="gc-gate">
    <path d="M242 534 V392 L272 356 H368 L398 392 V534 Z" fill="#17191E" stroke="#D9F04A" stroke-width="7" stroke-linejoin="round"/>
    <line x1="278" y1="364" x2="278" y2="534" stroke="#81858D" stroke-width="6"/>
    <line x1="320" y1="364" x2="320" y2="534" stroke="#81858D" stroke-width="6"/>
    <line x1="362" y1="364" x2="362" y2="534" stroke="#81858D" stroke-width="6"/>
    <line x1="246" y1="422" x2="394" y2="422" stroke="#81858D" stroke-width="6"/>
    <line x1="246" y1="478" x2="394" y2="478" stroke="#81858D" stroke-width="6"/>
  </g>

  <g id="gc-base">
    <rect x="64" y="532" width="512" height="24" rx="4" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="46" y="556" width="548" height="18" rx="4" fill="#20232A" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 21. THE CLOUDWORKS — Cloud & Infrastructure OS (prefix: cw)
    // =========================================================================
    {
      id: 'district-21-cloudworks',
      name: '21 The Cloudworks (Cloud & Infrastructure OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/cloudworks/cloudworks.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/cloudworks.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/cloudworks.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 21 The Cloudworks (Cloud & Infrastructure OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>21 The Cloudworks — Cloud &amp; Infrastructure OS</title>
  <desc>Three staggered tall slatted server monolith towers bridged by glowing fiber sky-bridges, twin cylindrical cooling turbines, and Acid Yellow rack telemetry bands.</desc>
  <defs>
    <linearGradient id="cw-tower" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#585F6D"/>
      <stop offset="100%" stop-color="#222630"/>
    </linearGradient>
  </defs>

  <!-- Stylized Steam Cloud Rings behind towers -->
  <g id="cw-clouds">
    <path d="M124 176 C124 148 164 136 184 156 C204 128 260 132 272 162 C298 158 318 176 312 198 H124 Z" fill="#F1EEE6" opacity="0.22" stroke="#81858D" stroke-width="4"/>
    <path d="M356 154 C356 126 396 116 418 136 C442 110 498 118 508 148 C532 148 544 168 534 188 H356 Z" fill="#F1EEE6" opacity="0.22" stroke="#81858D" stroke-width="4"/>
  </g>

  <!-- Twin Horizontal Fiber Sky-Bridges -->
  <g id="cw-bridges">
    <rect x="194" y="252" width="252" height="28" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <line x1="202" y1="266" x2="438" y2="266" stroke="#D9F04A" stroke-width="5" stroke-dasharray="14 8"/>
    <rect x="194" y="384" width="252" height="28" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <line x1="202" y1="398" x2="438" y2="398" stroke="#FF6A24" stroke-width="5" stroke-dasharray="14 8"/>
  </g>

  <!-- Three Staggered Slatted Server Monolith Towers -->
  <g id="cw-monoliths">
    <!-- Left Tower -->
    <rect x="108" y="188" width="114" height="346" rx="8" fill="url(#cw-tower)" stroke="#17191E" stroke-width="8"/>
    <rect x="124" y="216" width="82" height="12" rx="3" fill="#D9F04A"/>
    <rect x="124" y="246" width="82" height="12" rx="3" fill="#81858D"/>
    <rect x="124" y="276" width="82" height="12" rx="3" fill="#FF6A24"/>
    <rect x="124" y="306" width="82" height="12" rx="3" fill="#81858D"/>
    <rect x="124" y="336" width="82" height="12" rx="3" fill="#D9F04A"/>
    <rect x="124" y="366" width="82" height="12" rx="3" fill="#81858D"/>
    <rect x="124" y="426" width="82" height="12" rx="3" fill="#FF6A24"/>

    <!-- Center Tallest Monolith -->
    <rect x="256" y="114" width="128" height="420" rx="8" fill="url(#cw-tower)" stroke="#17191E" stroke-width="8"/>
    <rect x="280" y="96" width="80" height="22" rx="4" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <rect x="274" y="142" width="92" height="14" rx="3" fill="#D9F04A"/>
    <rect x="274" y="176" width="92" height="14" rx="3" fill="#81858D"/>
    <rect x="274" y="210" width="92" height="14" rx="3" fill="#FF6A24"/>
    <rect x="274" y="294" width="92" height="14" rx="3" fill="#D9F04A"/>
    <rect x="274" y="328" width="92" height="14" rx="3" fill="#81858D"/>
    <rect x="274" y="428" width="92" height="14" rx="3" fill="#D9F04A"/>
    <rect x="274" y="462" width="92" height="14" rx="3" fill="#FF6A24"/>

    <!-- Right Tower -->
    <rect x="418" y="164" width="114" height="370" rx="8" fill="url(#cw-tower)" stroke="#17191E" stroke-width="8"/>
    <rect x="434" y="194" width="82" height="12" rx="3" fill="#FF6A24"/>
    <rect x="434" y="224" width="82" height="12" rx="3" fill="#D9F04A"/>
    <rect x="434" y="284" width="82" height="12" rx="3" fill="#81858D"/>
    <rect x="434" y="314" width="82" height="12" rx="3" fill="#D9F04A"/>
    <rect x="434" y="344" width="82" height="12" rx="3" fill="#81858D"/>
    <rect x="434" y="424" width="82" height="12" rx="3" fill="#D9F04A"/>
  </g>

  <!-- Cooling Turbine Pods at Base -->
  <g id="cw-turbines">
    <circle cx="165" cy="492" r="24" fill="#17191E" stroke="#81858D" stroke-width="5"/>
    <circle cx="165" cy="492" r="9" fill="#FF6A24"/>
    <circle cx="475" cy="492" r="24" fill="#17191E" stroke="#81858D" stroke-width="5"/>
    <circle cx="475" cy="492" r="9" fill="#D9F04A"/>
    <rect x="64" y="532" width="512" height="24" rx="5" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="48" y="556" width="544" height="18" rx="4" fill="#20232A" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 22. THE OPERATIONS PLANT — Physical Operations OS (prefix: op)
    // =========================================================================
    {
      id: 'district-22-operations-plant',
      name: '22 The Operations Plant (Physical Operations OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/operations-plant/operations-plant.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/operations-plant.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/operations-plant.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 22 The Operations Plant (Physical Operations OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>22 The Operations Plant — Physical Operations OS</title>
  <desc>Heavy manufacturing factory complex with twin tall banded Signal Orange smokestacks, multi-bay clerestory assembly halls, and a giant exposed interlocking gear drum.</desc>
  <defs>
    <linearGradient id="op-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BA"/>
      <stop offset="100%" stop-color="#FF9A3C"/>
    </linearGradient>
  </defs>

  <!-- Twin Tall Banded Smokestacks -->
  <g id="op-stacks">
    <path d="M126 322 L144 98 H194 L212 322 Z" fill="#C94D2B" stroke="#17191E" stroke-width="8"/>
    <rect x="140" y="138" width="58" height="22" fill="#F1EEE6" stroke="#17191E" stroke-width="4"/>
    <rect x="136" y="192" width="66" height="22" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>

    <path d="M226 322 L242 126 H288 L304 322 Z" fill="#C94D2B" stroke="#17191E" stroke-width="8"/>
    <rect x="238" y="162" width="54" height="22" fill="#F1EEE6" stroke="#17191E" stroke-width="4"/>
    <rect x="234" y="212" width="62" height="22" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Multi-Bay Clerestory Assembly Hall -->
  <g id="op-hall">
    <path d="M90 322 H418 L434 276 H540 V534 H90 Z" fill="#464D5B" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <rect x="82" y="314" width="346" height="22" rx="3" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <!-- Clerestory warm bays -->
    <rect x="114" y="360" width="84" height="58" rx="4" fill="url(#op-glow)" stroke="#17191E" stroke-width="6"/>
    <rect x="218" y="360" width="84" height="58" rx="4" fill="url(#op-glow)" stroke="#17191E" stroke-width="6"/>
    <!-- Fleet Loading Bay Door -->
    <rect x="114" y="446" width="188" height="88" rx="4" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <rect x="122" y="454" width="172" height="16" fill="#D9F04A"/>
  </g>

  <!-- Giant Exposed Interlocking Gear Drum Assembly -->
  <g id="op-gears">
    <!-- Main Large Gear -->
    <circle cx="448" cy="414" r="88" fill="#20232A" stroke="#17191E" stroke-width="8"/>
    <circle cx="448" cy="414" r="68" fill="#FF6A24" stroke="#17191E" stroke-width="6" stroke-dasharray="22 14"/>
    <circle cx="448" cy="414" r="46" fill="#81858D" stroke="#17191E" stroke-width="6"/>
    <circle cx="448" cy="414" r="18" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <!-- Upper Interlocking Secondary Gear -->
    <circle cx="386" cy="316" r="46" fill="#C94D2B" stroke="#17191E" stroke-width="6" stroke-dasharray="14 10"/>
    <circle cx="386" cy="316" r="24" fill="#F1EEE6" stroke="#17191E" stroke-width="5"/>
    <circle cx="386" cy="316" r="9" fill="#17191E"/>
  </g>

  <g id="op-base">
    <rect x="62" y="532" width="516" height="24" rx="4" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="46" y="556" width="548" height="18" rx="4" fill="#20232A" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 23. THE LEGAL HALL — Legal & Contract OS (prefix: lh)
    // =========================================================================
    {
      id: 'district-23-legal-hall',
      name: '23 The Legal Hall (Legal & Contract OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/legal-hall/legal-hall.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/legal-hall.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/legal-hall.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 23 The Legal Hall (Legal & Contract OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>23 The Legal Hall — Legal &amp; Contract OS</title>
  <desc>Formal neoclassical-industrial civic records hall with six fluted Bone Paper columns, steel-ribbed triangular pediment, balanced iron scales finial, and sealed bronze doors.</desc>
  <defs>
    <linearGradient id="lh-stone" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FAF8F2"/>
      <stop offset="100%" stop-color="#D6D1C4"/>
    </linearGradient>
    <linearGradient id="lh-bronze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FF8142"/>
      <stop offset="100%" stop-color="#9B3D24"/>
    </linearGradient>
  </defs>

  <!-- Balanced Industrial Scales Pediment Finial -->
  <g id="lh-scales">
    <line x1="320" y1="88" x2="320" y2="148" stroke="#17191E" stroke-width="7"/>
    <line x1="258" y1="104" x2="382" y2="104" stroke="#FF6A24" stroke-width="7" stroke-linecap="round"/>
    <circle cx="320" cy="104" r="9" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <path d="M242 134 H274 L258 104 Z" fill="#F1EEE6" stroke="#17191E" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M366 134 H398 L382 104 Z" fill="#F1EEE6" stroke="#17191E" stroke-width="4.5" stroke-linejoin="round"/>
  </g>

  <!-- Steel-Ribbed Triangular Pediment -->
  <g id="lh-pediment">
    <polygon points="84,244 320,144 556,244" fill="#3B414E" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <polygon points="138,232 320,164 502,232" fill="#20232A" stroke="#FF6A24" stroke-width="5" stroke-linejoin="round"/>
    <circle cx="320" cy="204" r="16" fill="#D9F04A" stroke="#17191E" stroke-width="4.5"/>
    <rect x="94" y="244" width="452" height="30" rx="3" fill="url(#lh-stone)" stroke="#17191E" stroke-width="7"/>
  </g>

  <!-- Six Fluted Bone Paper Columns & Recessed Archive Hall -->
  <g id="lh-portico">
    <rect x="114" y="274" width="412" height="236" fill="#20232A" stroke="#17191E" stroke-width="8"/>
    <!-- Sealed Bronze Doors -->
    <rect x="268" y="344" width="104" height="166" rx="4" fill="url(#lh-bronze)" stroke="#17191E" stroke-width="6"/>
    <line x1="320" y1="344" x2="320" y2="510" stroke="#17191E" stroke-width="5"/>
    <circle cx="304" cy="430" r="6" fill="#D9F04A"/>
    <circle cx="336" cy="430" r="6" fill="#D9F04A"/>

    <!-- Six Tall Columns -->
    <rect x="122" y="274" width="32" height="236" fill="url(#lh-stone)" stroke="#17191E" stroke-width="6"/>
    <rect x="186" y="274" width="32" height="236" fill="url(#lh-stone)" stroke="#17191E" stroke-width="6"/>
    <rect x="242" y="274" width="30" height="236" fill="url(#lh-stone)" stroke="#17191E" stroke-width="6"/>
    <rect x="368" y="274" width="30" height="236" fill="url(#lh-stone)" stroke="#17191E" stroke-width="6"/>
    <rect x="422" y="274" width="32" height="236" fill="url(#lh-stone)" stroke="#17191E" stroke-width="6"/>
    <rect x="486" y="274" width="32" height="236" fill="url(#lh-stone)" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Stepped Grand Plinth -->
  <g id="lh-steps">
    <rect x="86" y="510" width="468" height="22" rx="3" fill="url(#lh-stone)" stroke="#17191E" stroke-width="7"/>
    <rect x="64" y="532" width="512" height="22" rx="3" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="44" y="554" width="552" height="20" rx="3" fill="#3B414E" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 24. THE BAZAAR — Marketplace & Extensions OS (prefix: bz)
    // =========================================================================
    {
      id: 'district-24-bazaar',
      name: '24 The Bazaar (Marketplace & Extensions OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/bazaar/bazaar.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/bazaar.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/bazaar.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 24 The Bazaar (Marketplace & Extensions OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>24 The Bazaar — Marketplace &amp; Extensions OS</title>
  <desc>Modular night-market arcade of stacked interlocking shipping-pod plugin booths with Signal Orange and Acid Yellow canopies, elevated catwalks, and crisscrossing lanterns.</desc>
  <defs>
    <linearGradient id="bz-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BA"/>
      <stop offset="100%" stop-color="#FF9B38"/>
    </linearGradient>
  </defs>

  <!-- Crisscrossing Overhead Night-Market Lantern Wires -->
  <g id="bz-lanterns">
    <path d="M98 188 Q320 250 542 174" stroke="#17191E" stroke-width="5" fill="none"/>
    <circle cx="152" cy="202" r="10" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    <circle cx="230" cy="216" r="10" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <circle cx="320" cy="222" r="11" fill="#FFF5BA" stroke="#17191E" stroke-width="4"/>
    <circle cx="410" cy="212" r="10" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    <circle cx="486" cy="194" r="10" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Stacked Interlocking Upper Plugin Pods -->
  <g id="bz-upper-pods">
    <!-- Top Left Pod -->
    <rect x="132" y="230" width="164" height="114" rx="8" fill="#464D5B" stroke="#17191E" stroke-width="7"/>
    <path d="M120 236 L142 206 H286 L308 236 Z" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
    <rect x="154" y="256" width="120" height="62" rx="4" fill="url(#bz-glow)" stroke="#17191E" stroke-width="5"/>
    <!-- Puzzle plugin emblem -->
    <rect x="194" y="272" width="38" height="30" rx="4" fill="#17191E"/>
    <circle cx="213" cy="272" r="8" fill="#17191E"/>

    <!-- Top Right Staggered Pod -->
    <rect x="336" y="204" width="176" height="140" rx="8" fill="#C94D2B" stroke="#17191E" stroke-width="7"/>
    <path d="M324 210 L352 174 H496 L524 210 Z" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <rect x="360" y="234" width="128" height="76" rx="5" fill="#17191E" stroke="#F1EEE6" stroke-width="4"/>
    <rect x="376" y="250" width="38" height="44" rx="3" fill="#D9F04A"/>
    <rect x="424" y="250" width="48" height="20" rx="3" fill="#FF6A24"/>
    <rect x="424" y="276" width="48" height="18" rx="3" fill="#F1EEE6"/>
  </g>

  <!-- Elevated Steel Catwalk -->
  <rect x="82" y="344" width="476" height="22" rx="4" fill="#81858D" stroke="#17191E" stroke-width="6"/>

  <!-- Ground Modular Arcade Booths -->
  <g id="bz-ground-booths">
    <rect x="86" y="366" width="146" height="168" rx="6" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <path d="M78 400 L94 374 H224 L238 400 Z" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <rect x="104" y="414" width="110" height="84" rx="5" fill="url(#bz-glow)" stroke="#17191E" stroke-width="5"/>

    <rect x="246" y="366" width="148" height="168" rx="6" fill="#3B414E" stroke="#17191E" stroke-width="7"/>
    <path d="M238 400 L254 374 H386 L400 400 Z" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <rect x="266" y="414" width="108" height="118" rx="5" fill="url(#bz-glow)" stroke="#17191E" stroke-width="5"/>

    <rect x="408" y="366" width="146" height="168" rx="6" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <path d="M400 400 L416 374 H546 L560 400 Z" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <rect x="426" y="414" width="110" height="84" rx="5" fill="url(#bz-glow)" stroke="#17191E" stroke-width="5"/>
  </g>

  <g id="bz-base">
    <rect x="60" y="532" width="520" height="24" rx="5" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="44" y="556" width="552" height="18" rx="4" fill="#20232A" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 25. THE ACADEMY — Learning & Enablement OS (prefix: ac)
    // =========================================================================
    {
      id: 'district-25-academy',
      name: '25 The Academy (Learning & Enablement OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/academy/academy.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/academy.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/academy.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 25 The Academy (Learning & Enablement OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>25 The Academy — Learning &amp; Enablement OS</title>
  <desc>Stepped slate-and-orange lecture amphitheater hall paired with a slender square guild clock campanile bell tower on the right flank.</desc>
  <defs>
    <linearGradient id="ac-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BD"/>
      <stop offset="100%" stop-color="#FF9A3C"/>
    </linearGradient>
  </defs>

  <!-- Slender Square Guild Clock Campanile (Right Flank) -->
  <g id="ac-campanile">
    <rect x="434" y="162" width="96" height="372" rx="4" fill="#525866" stroke="#17191E" stroke-width="8"/>
    <path d="M422 164 L482 88 L542 164 Z" fill="#FF6A24" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <line x1="482" y1="88" x2="482" y2="62" stroke="#17191E" stroke-width="6" stroke-linecap="round"/>
    <circle cx="482" cy="58" r="7" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <!-- Campanile Clock -->
    <circle cx="482" cy="228" r="32" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>
    <path d="M482 228 V208 M482 228 L498 234" stroke="#FF6A24" stroke-width="5" stroke-linecap="round"/>
    <!-- Tall Lancet Window -->
    <path d="M464 388 V304 C464 286 500 286 500 304 V388 Z" fill="url(#ac-glow)" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Stepped Sawtooth Lecture Amphitheater Hall (Left/Center) -->
  <g id="ac-amphitheater">
    <!-- Stepped ascending roof silhouette -->
    <path d="M90 358 L90 296 L204 238 L204 278 L322 214 L322 260 L434 260 V534 H90 Z" fill="#3D4352" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <path d="M84 300 L206 236 L206 256 L92 316 Z" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <path d="M200 278 L324 212 L324 234 L208 296 Z" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <!-- Stepped Classroom Windows -->
    <rect x="116" y="336" width="66" height="62" rx="5" fill="url(#ac-glow)" stroke="#17191E" stroke-width="6"/>
    <rect x="204" y="314" width="84" height="84" rx="5" fill="url(#ac-glow)" stroke="#17191E" stroke-width="6"/>
    <rect x="310" y="294" width="96" height="104" rx="5" fill="url(#ac-glow)" stroke="#17191E" stroke-width="6"/>
    <!-- Courtyard Arched Breezeways -->
    <path d="M116 534 V464 C116 440 184 440 184 464 V534 Z" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <path d="M214 534 V452 C214 426 302 426 302 452 V534 Z" fill="url(#ac-glow)" stroke="#17191E" stroke-width="6"/>
    <path d="M332 534 V464 C332 440 400 440 400 464 V534 Z" fill="#20232A" stroke="#17191E" stroke-width="6"/>
  </g>

  <g id="ac-base">
    <rect x="64" y="532" width="512" height="24" rx="4" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="46" y="556" width="548" height="18" rx="4" fill="#20232A" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 26. THE RESEARCH LAB — Research & Development OS (prefix: rl)
    // =========================================================================
    {
      id: 'district-26-research-lab',
      name: '26 The Research Lab (Research & Development OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/research-lab/research-lab.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/research-lab.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/research-lab.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 26 The Research Lab (Research & Development OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>26 The Research Lab — Research &amp; Development OS</title>
  <desc>Cantilevered scientific prototype laboratory cradling a suspended faceted geodesic glass test sphere glowing Acid Yellow, flanked by twin ringed Tesla-coil induction pylons.</desc>
  <defs>
    <radialGradient id="rl-sphere" cx="42%" cy="38%" r="60%">
      <stop offset="0%" stop-color="#F6FF9E"/>
      <stop offset="55%" stop-color="#D9F04A"/>
      <stop offset="100%" stop-color="#6A8C1E"/>
    </radialGradient>
  </defs>

  <!-- Twin Ringed Tesla-Coil Induction Pylons -->
  <g id="rl-coils">
    <!-- Left Coil -->
    <rect x="116" y="182" width="30" height="218" fill="#464D5B" stroke="#17191E" stroke-width="7"/>
    <ellipse cx="131" cy="214" rx="34" ry="11" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <ellipse cx="131" cy="248" rx="34" ry="11" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <ellipse cx="131" cy="282" rx="34" ry="11" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <circle cx="131" cy="166" r="18" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>

    <!-- Right Coil -->
    <rect x="494" y="182" width="30" height="218" fill="#464D5B" stroke="#17191E" stroke-width="7"/>
    <ellipse cx="509" cy="214" rx="34" ry="11" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <ellipse cx="509" cy="248" rx="34" ry="11" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <ellipse cx="509" cy="282" rx="34" ry="11" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <circle cx="509" cy="166" r="18" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Suspended Faceted Geodesic Glass Test Sphere -->
  <g id="rl-geodesic">
    <circle cx="320" cy="238" r="118" fill="url(#rl-sphere)" stroke="#17191E" stroke-width="8"/>
    <!-- Geodesic triangular lattice struts -->
    <polygon points="320,124 222,192 260,330 380,330 418,192" fill="none" stroke="#17191E" stroke-width="5"/>
    <polygon points="320,174 268,238 320,302 372,238" fill="#FAF8F2" fill-opacity="0.35" stroke="#17191E" stroke-width="5"/>
    <line x1="320" y1="124" x2="320" y2="174" stroke="#17191E" stroke-width="4.5"/>
    <line x1="222" y1="192" x2="268" y2="238" stroke="#17191E" stroke-width="4.5"/>
    <line x1="418" y1="192" x2="372" y2="238" stroke="#17191E" stroke-width="4.5"/>
    <line x1="260" y1="330" x2="268" y2="238" stroke="#17191E" stroke-width="4.5"/>
    <line x1="380" y1="330" x2="372" y2="238" stroke="#17191E" stroke-width="4.5"/>
  </g>

  <!-- Cantilevered Steel Laboratory Deck & Cradle -->
  <g id="rl-cantilever">
    <path d="M74 398 H566 L536 458 H104 Z" fill="#20232A" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <rect x="136" y="414" width="368" height="24" rx="4" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <!-- Angled Support Piers -->
    <path d="M188 458 L152 534 H238 L266 458 Z" fill="#525866" stroke="#17191E" stroke-width="7"/>
    <path d="M452 458 L488 534 H402 L374 458 Z" fill="#525866" stroke="#17191E" stroke-width="7"/>
    <!-- Central Lab Atrium -->
    <rect x="266" y="458" width="108" height="76" fill="#323743" stroke="#17191E" stroke-width="7"/>
    <rect x="288" y="476" width="64" height="58" rx="4" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
  </g>

  <g id="rl-base">
    <rect x="64" y="532" width="512" height="24" rx="5" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="46" y="556" width="548" height="18" rx="4" fill="#20232A" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 27. THE NETWORK — External Ecosystem OS (prefix: nw)
    // =========================================================================
    {
      id: 'district-27-network',
      name: '27 The Network (External Ecosystem OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/network/network.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/network.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/network.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 27 The Network (External Ecosystem OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>27 The Network — External Ecosystem OS</title>
  <desc>Radial concentric ecosystem hub crowned by an open wireframe globe-lantern, three outward-reaching horizon truss piers, and twin Signal Orange Outer Gate beacon pylons.</desc>
  <defs>
    <linearGradient id="nw-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BD"/>
      <stop offset="100%" stop-color="#FF9A3C"/>
    </linearGradient>
  </defs>

  <!-- Twin Outer Gate Beacon Pylons -->
  <g id="nw-pylons">
    <path d="M96 474 L112 222 H144 L160 474 Z" fill="#C94D2B" stroke="#17191E" stroke-width="7"/>
    <circle cx="128" cy="204" r="14" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <path d="M480 474 L496 222 H528 L544 474 Z" fill="#C94D2B" stroke="#17191E" stroke-width="7"/>
    <circle cx="512" cy="204" r="14" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Open Wireframe Globe-Lantern Crown -->
  <g id="nw-globe">
    <circle cx="320" cy="212" r="98" fill="#20232A" fill-opacity="0.72" stroke="#FF6A24" stroke-width="8"/>
    <ellipse cx="320" cy="212" rx="46" ry="98" fill="none" stroke="#F1EEE6" stroke-width="5"/>
    <ellipse cx="320" cy="212" rx="98" ry="38" fill="none" stroke="#F1EEE6" stroke-width="5"/>
    <line x1="320" y1="114" x2="320" y2="310" stroke="#FF6A24" stroke-width="5"/>
    <circle cx="320" cy="212" r="24" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
    <!-- Orbiting ecosystem nodes -->
    <circle cx="242" cy="176" r="10" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    <circle cx="398" cy="176" r="10" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <circle cx="394" cy="248" r="10" fill="#FAF8F2" stroke="#17191E" stroke-width="4"/>
    <circle cx="246" cy="248" r="10" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Concentric Hub Pavilion & Three Radiating Horizon Piers -->
  <g id="nw-hub">
    <rect x="176" y="316" width="288" height="158" rx="14" fill="#464D5B" stroke="#17191E" stroke-width="8"/>
    <rect x="160" y="308" width="320" height="24" rx="6" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <!-- Panoramic Ecosystem Lounge Windows -->
    <rect x="200" y="352" width="72" height="58" rx="6" fill="url(#nw-glow)" stroke="#17191E" stroke-width="5"/>
    <rect x="284" y="352" width="72" height="122" rx="6" fill="url(#nw-glow)" stroke="#17191E" stroke-width="6"/>
    <rect x="368" y="352" width="72" height="58" rx="6" fill="url(#nw-glow)" stroke="#17191E" stroke-width="5"/>
    <!-- Left, Right, and Center Forward Horizon Truss Piers -->
    <path d="M54 474 H176 V514 H54 Z" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <path d="M464 474 H586 V514 H464 Z" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <ellipse cx="320" cy="498" rx="224" ry="44" fill="#3B414E" stroke="#17191E" stroke-width="8"/>
    <ellipse cx="320" cy="494" rx="154" ry="26" fill="#20232A" stroke="#D9F04A" stroke-width="5"/>
    <path d="M276 516 H364 L392 574 H248 Z" fill="#FF6A24" stroke="#17191E" stroke-width="7" stroke-linejoin="round"/>
  </g>
</svg>`,
    },
  ];
}
