import type { SvgAssetSpec } from './branding';

/**
 * Nine standalone, modular, high-detail CRAFT district architectural illustrations.
 * Reconstructed as clean, editable vector SVG masters (viewBox="0 0 640 640")
 * modeled on the CRAFT nine-district reference sheet silhouettes and palette:
 * Graphite Ink #17191E, Deep Charcoal #20232A, Bone Paper #F1EEE6,
 * Warm White #FAF8F2, Signal Orange #FF6A24, Rust #C94D2B,
 * Acid Yellow #D9F04A, Steel Grey #81858D.
 */
export function buildDistrictAssets(): SvgAssetSpec[] {
  return [
    // =========================================================================
    // 01. THE HEADQUARTERS — Company OS
    // =========================================================================
    {
      id: 'district-01-headquarters',
      name: '01 The Headquarters (Company OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/headquarters/headquarters.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/headquarters.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/headquarters.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 01 The Headquarters (Company OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>01 The Headquarters — Company OS</title>
  <desc>Domed underground creative citadel with copper-orange rotunda, angled satellite dish, twin glowing clerestory levels, arched entrance plaza, and CRAFT crown banners.</desc>
  <defs>
    <linearGradient id="hq-dome" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FF8142"/>
      <stop offset="55%" stop-color="#FF6A24"/>
      <stop offset="100%" stop-color="#C94D2B"/>
    </linearGradient>
    <linearGradient id="hq-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BA"/>
      <stop offset="55%" stop-color="#FFD059"/>
      <stop offset="100%" stop-color="#FF9A3C"/>
    </linearGradient>
    <linearGradient id="hq-stone" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#6A7180"/>
      <stop offset="100%" stop-color="#3E4452"/>
    </linearGradient>
  </defs>

  <!-- Roof Antennas & Dish -->
  <g id="hq-antennas">
    <line x1="126" y1="305" x2="126" y2="188" stroke="#17191E" stroke-width="8" stroke-linecap="round"/>
    <line x1="126" y1="305" x2="126" y2="188" stroke="#81858D" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="126" cy="182" r="7" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>

    <line x1="176" y1="262" x2="176" y2="148" stroke="#17191E" stroke-width="8" stroke-linecap="round"/>
    <line x1="176" y1="262" x2="176" y2="148" stroke="#F1EEE6" stroke-width="3" stroke-linecap="round"/>
    <circle cx="176" cy="144" r="6" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>

    <line x1="484" y1="268" x2="484" y2="162" stroke="#17191E" stroke-width="8" stroke-linecap="round"/>
    <line x1="484" y1="268" x2="484" y2="162" stroke="#81858D" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="484" cy="156" r="7" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>

    <!-- Angled Satellite Dish -->
    <g transform="translate(418, 128) rotate(-26)">
      <rect x="-12" y="34" width="24" height="58" fill="#464D5B" stroke="#17191E" stroke-width="6"/>
      <ellipse cx="0" cy="0" rx="84" ry="38" fill="#F1EEE6" stroke="#17191E" stroke-width="7"/>
      <ellipse cx="0" cy="-4" rx="64" ry="26" fill="#D5D0C3" stroke="#17191E" stroke-width="4"/>
      <line x1="0" y1="0" x2="0" y2="-46" stroke="#17191E" stroke-width="6"/>
      <line x1="-42" y1="-8" x2="0" y2="-44" stroke="#17191E" stroke-width="4"/>
      <line x1="42" y1="-8" x2="0" y2="-44" stroke="#17191E" stroke-width="4"/>
      <circle cx="0" cy="-48" r="9" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    </g>
  </g>

  <!-- Ribbed Signal Orange Rotunda Dome -->
  <g id="hq-rotunda">
    <path d="M174 268 C174 176 236 138 320 138 C404 138 466 176 466 268 Z" fill="url(#hq-dome)" stroke="#17191E" stroke-width="8"/>
    <path d="M234 156 Q216 206 218 268 M320 138 V268 M406 156 Q424 206 422 268" stroke="#17191E" stroke-width="5.5" fill="none"/>
    <path d="M188 214 Q320 198 452 214" stroke="#17191E" stroke-width="5" fill="none"/>
    <rect x="292" y="122" width="56" height="22" rx="6" fill="#3E4452" stroke="#17191E" stroke-width="6"/>
    <circle cx="320" cy="116" r="9" fill="#FF6A24" stroke="#17191E" stroke-width="4.5"/>
  </g>

  <!-- Upper Clerestory Tier -->
  <g id="hq-upper-tier">
    <rect x="142" y="256" width="356" height="90" rx="8" fill="url(#hq-stone)" stroke="#17191E" stroke-width="8"/>
    <rect x="132" y="246" width="376" height="22" rx="4" fill="#81858D" stroke="#17191E" stroke-width="6"/>
    <!-- Glowing windows -->
    <rect x="162" y="280" width="38" height="48" rx="4" fill="url(#hq-glow)" stroke="#17191E" stroke-width="5"/>
    <rect x="212" y="276" width="46" height="54" rx="4" fill="url(#hq-glow)" stroke="#17191E" stroke-width="5"/>
    <rect x="270" y="274" width="100" height="56" rx="4" fill="url(#hq-glow)" stroke="#17191E" stroke-width="5"/>
    <line x1="304" y1="274" x2="304" y2="330" stroke="#17191E" stroke-width="4.5"/>
    <line x1="336" y1="274" x2="336" y2="330" stroke="#17191E" stroke-width="4.5"/>
    <line x1="270" y1="302" x2="370" y2="302" stroke="#17191E" stroke-width="4.5"/>
    <rect x="382" y="276" width="46" height="54" rx="4" fill="url(#hq-glow)" stroke="#17191E" stroke-width="5"/>
    <rect x="440" y="280" width="38" height="48" rx="4" fill="url(#hq-glow)" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Middle Balcony & Lower Fortress Ring -->
  <g id="hq-lower-tier">
    <rect x="102" y="346" width="436" height="28" rx="6" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
    <path d="M90 374 H550 L568 548 H72 Z" fill="url(#hq-stone)" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <!-- Mid ribbon windows -->
    <rect x="132" y="392" width="52" height="42" rx="4" fill="url(#hq-glow)" stroke="#17191E" stroke-width="5"/>
    <rect x="200" y="392" width="240" height="44" rx="4" fill="url(#hq-glow)" stroke="#17191E" stroke-width="5"/>
    <path d="M248 392 V436 M296 392 V436 M344 392 V436 M392 392 V436 M200 414 H440" stroke="#17191E" stroke-width="4.5"/>
    <rect x="456" y="392" width="52" height="42" rx="4" fill="url(#hq-glow)" stroke="#17191E" stroke-width="5"/>

    <!-- Grand Arched Entrance -->
    <path d="M238 548 V486 C238 446 274 426 320 426 C366 426 402 446 402 486 V548 Z" fill="#20232A" stroke="#17191E" stroke-width="8"/>
    <path d="M254 548 V488 C254 456 282 442 320 442 C358 442 386 456 386 488 V548 Z" fill="url(#hq-glow)" stroke="#17191E" stroke-width="5"/>
    <path d="M294 446 V548 M320 442 V548 M346 446 V548 M254 494 H386" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Hanging CRAFT Crown Banners -->
  <g id="hq-banners">
    <!-- Far Left Flag -->
    <g transform="translate(80, 278)">
      <line x1="0" y1="-16" x2="0" y2="86" stroke="#17191E" stroke-width="6"/>
      <path d="M2 0 L48 8 L44 68 L22 56 L2 68 Z" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
      <path d="M12 40 L15 24 L23 32 L27 20 L31 32 L38 24 L40 40 Z" fill="#FAF8F2"/>
    </g>
    <!-- Far Right Flag -->
    <g transform="translate(514, 214)">
      <line x1="50" y1="-22" x2="50" y2="128" stroke="#17191E" stroke-width="6"/>
      <path d="M0 6 L48 0 L48 90 L24 74 L0 90 Z" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
      <path d="M10 52 L13 32 L22 42 L26 28 L30 42 L38 32 L40 52 Z" fill="#FAF8F2"/>
    </g>
    <!-- Entrance Flank Banners -->
    <g transform="translate(178, 444)">
      <path d="M0 0 H54 V88 L27 72 L0 88 Z" fill="#FF6A24" stroke="#17191E" stroke-width="5.5"/>
      <path d="M12 46 L15 28 L24 38 L27 24 L30 38 L39 28 L42 46 Z" fill="#FAF8F2"/>
    </g>
    <g transform="translate(408, 444)">
      <path d="M0 0 H54 V88 L27 72 L0 88 Z" fill="#FF6A24" stroke="#17191E" stroke-width="5.5"/>
      <path d="M12 46 L15 28 L24 38 L27 24 L30 38 L39 28 L42 46 Z" fill="#FAF8F2"/>
    </g>
  </g>

  <!-- Stepped Stone Foundation Plaza -->
  <g id="hq-base">
    <rect x="46" y="544" width="548" height="24" rx="4" fill="#6F7685" stroke="#17191E" stroke-width="7"/>
    <path d="M222 544 H418 L442 588 H198 Z" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <line x1="214" y1="559" x2="426" y2="559" stroke="#17191E" stroke-width="4.5"/>
    <line x1="206" y1="573" x2="434" y2="573" stroke="#17191E" stroke-width="4.5"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 02. THE MISSION YARD — Work OS
    // =========================================================================
    {
      id: 'district-02-mission-yard',
      name: '02 The Mission Yard (Work OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/mission-yard/mission-yard.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/mission-yard.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/mission-yard.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 02 The Mission Yard (Work OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>02 The Mission Yard — Work OS</title>
  <desc>Industrial command yard under a sweeping Signal Orange canvas canopy with string lights, planning desks, red crosshair roadmap easel, and CRAFT flag.</desc>
  <defs>
    <linearGradient id="my-tent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FF8345"/>
      <stop offset="60%" stop-color="#FF6A24"/>
      <stop offset="100%" stop-color="#C94D2B"/>
    </linearGradient>
  </defs>

  <!-- Rear Poles & CRAFT Crown Flag -->
  <g id="my-flag">
    <line x1="472" y1="544" x2="472" y2="138" stroke="#17191E" stroke-width="8" stroke-linecap="round"/>
    <path d="M476 154 H552 V270 L514 246 L476 270 Z" fill="#FF6A24" stroke="#17191E" stroke-width="6.5"/>
    <path d="M494 218 L498 190 L510 204 L514 184 L518 204 L530 190 L534 218 Z" fill="#FAF8F2"/>
    <circle cx="472" cy="134" r="8" fill="#D9F04A" stroke="#17191E" stroke-width="4.5"/>
  </g>

  <!-- Canopy Frame & Sweeping Signal Orange Tent -->
  <g id="my-canopy">
    <line x1="112" y1="274" x2="62" y2="394" stroke="#17191E" stroke-width="6"/>
    <line x1="126" y1="276" x2="126" y2="544" stroke="#17191E" stroke-width="10"/>
    <line x1="518" y1="302" x2="518" y2="544" stroke="#17191E" stroke-width="10"/>
    <line x1="354" y1="168" x2="354" y2="364" stroke="#17191E" stroke-width="10"/>
    <circle cx="354" cy="158" r="9" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>

    <path d="M62 288 Q210 250 354 176 Q442 260 578 312 L528 338 Q390 294 348 242 Q232 292 108 322 Z"
      fill="url(#my-tent)" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <path d="M180 286 L348 208 M258 272 L352 216 M424 276 L358 214" stroke="#17191E" stroke-width="4.5"/>

    <!-- Warm Acid-Yellow String Lights -->
    <path d="M132 324 Q240 352 344 268 Q438 334 520 332" stroke="#17191E" stroke-width="4" fill="none"/>
    <circle cx="176" cy="338" r="9" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <circle cx="242" cy="334" r="9" fill="#FFF2A6" stroke="#17191E" stroke-width="4"/>
    <circle cx="304" cy="304" r="9" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <circle cx="394" cy="312" r="9" fill="#FFF2A6" stroke="#17191E" stroke-width="4"/>
    <circle cx="466" cy="332" r="9" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Left Operations Desk & Monitors -->
  <g id="my-monitors">
    <rect x="86" y="468" width="168" height="76" fill="#C94D2B" stroke="#17191E" stroke-width="7"/>
    <rect x="76" y="454" width="188" height="22" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <rect x="114" y="388" width="66" height="50" rx="4" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <rect x="122" y="396" width="50" height="34" fill="#17191E"/>
    <path d="M128 408 H162 M128 418 H152" stroke="#D9F04A" stroke-width="4" stroke-linecap="round"/>
    <rect x="192" y="372" width="76" height="60" rx="4" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <rect x="200" y="380" width="60" height="44" fill="#474F5E"/>
    <path d="M208 394 H246 M208 406 H238" stroke="#FAF8F2" stroke-width="4" stroke-linecap="round"/>
  </g>

  <!-- Central Tactical Roadmap Whiteboard with Red Target Crosshair -->
  <g id="my-whiteboard">
    <!-- Easel legs -->
    <line x1="296" y1="470" x2="274" y2="548" stroke="#17191E" stroke-width="10" stroke-linecap="round"/>
    <line x1="446" y1="470" x2="466" y2="548" stroke="#17191E" stroke-width="10" stroke-linecap="round"/>
    <line x1="370" y1="466" x2="370" y2="546" stroke="#17191E" stroke-width="9" stroke-linecap="round"/>

    <g transform="rotate(-3 372 410)">
      <rect x="268" y="344" width="212" height="128" rx="4" fill="#FAF8F2" stroke="#17191E" stroke-width="8"/>
      <!-- Sticky sprint cards -->
      <rect x="286" y="366" width="32" height="24" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>
      <rect x="328" y="366" width="32" height="24" fill="#F1EEE6" stroke="#17191E" stroke-width="3.5"/>
      <rect x="286" y="402" width="32" height="24" fill="#FF6A24" stroke="#17191E" stroke-width="3.5"/>
      <rect x="328" y="402" width="32" height="24" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>
      <path d="M286 442 H360" stroke="#17191E" stroke-width="5" stroke-linecap="round"/>
      <!-- Target Crosshair -->
      <g transform="translate(422, 408)">
        <circle cx="0" cy="0" r="38" fill="none" stroke="#C94D2B" stroke-width="5.5"/>
        <circle cx="0" cy="0" r="24" fill="none" stroke="#C94D2B" stroke-width="4.5"/>
        <circle cx="0" cy="0" r="10" fill="#FF6A24" stroke="#C94D2B" stroke-width="3.5"/>
        <line x1="-46" y1="0" x2="46" y2="0" stroke="#C94D2B" stroke-width="4"/>
        <line x1="0" y1="-46" x2="0" y2="46" stroke="#C94D2B" stroke-width="4"/>
      </g>
    </g>
  </g>

  <!-- Right Supply Crates & Signal Rack -->
  <g id="my-crates">
    <rect x="492" y="460" width="76" height="84" fill="#5D6472" stroke="#17191E" stroke-width="7"/>
    <path d="M492 486 H568 M492 512 H568" stroke="#17191E" stroke-width="5"/>
    <rect x="506" y="428" width="48" height="32" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Concrete Mission Platform -->
  <g id="my-base">
    <rect x="56" y="544" width="528" height="34" rx="4" fill="#687080" stroke="#17191E" stroke-width="8"/>
    <line x1="164" y1="544" x2="164" y2="578" stroke="#17191E" stroke-width="5"/>
    <line x1="476" y1="544" x2="476" y2="578" stroke="#17191E" stroke-width="5"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 03. THE GARAGE — Engineering OS
    // =========================================================================
    {
      id: 'district-03-garage',
      name: '03 The Garage (Engineering OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/garage/garage.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/garage.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/garage.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 03 The Garage (Engineering OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>03 The Garage — Engineering OS</title>
  <desc>Gabled industrial engineering garage bay with Signal Orange roof beams, hazard lintel, conduit pipework, hanging lamps, tool racks, and boxy Signal Orange 4x4 build rig.</desc>
  <defs>
    <pattern id="gr-hazard" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <rect width="13" height="26" fill="#D9F04A"/>
      <rect x="13" width="13" height="26" fill="#17191E"/>
    </pattern>
  </defs>

  <!-- Roof Chimney & Industrial Frame -->
  <rect x="492" y="158" width="44" height="68" fill="#5D6472" stroke="#17191E" stroke-width="7"/>
  <rect x="484" y="148" width="60" height="18" fill="#81858D" stroke="#17191E" stroke-width="6"/>

  <!-- Main Garage Body -->
  <g id="gr-shell">
    <path d="M96 276 L320 166 L544 276 V546 H96 Z" fill="#464D5B" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <!-- Gabled Signal Orange Roof Beams -->
    <path d="M58 268 L320 140 L582 268 L564 304 L320 184 L76 304 Z" fill="#FF6A24" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <!-- Gable Vent Window -->
    <rect x="292" y="218" width="56" height="26" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>

    <!-- Hazard Beam above Garage Bay -->
    <rect x="148" y="286" width="344" height="28" fill="url(#gr-hazard)" stroke="#17191E" stroke-width="6"/>

    <!-- Open Dark Bay Interior -->
    <rect x="150" y="314" width="340" height="232" fill="#20232A" stroke="#17191E" stroke-width="8"/>
  </g>

  <!-- Overhead Hanging Bay Lamps -->
  <g id="gr-lamps">
    <line x1="226" y1="314" x2="226" y2="344" stroke="#17191E" stroke-width="6"/>
    <path d="M188 366 Q226 326 264 366 Z" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <ellipse cx="226" cy="368" rx="30" ry="8" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>

    <line x1="426" y1="314" x2="426" y2="344" stroke="#17191E" stroke-width="6"/>
    <path d="M388 366 Q426 326 464 366 Z" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <ellipse cx="426" cy="368" rx="30" ry="8" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Interior Tool Shelving & Red Cabinet -->
  <g id="gr-tools">
    <rect x="166" y="392" width="74" height="148" fill="#2E333F" stroke="#17191E" stroke-width="5"/>
    <line x1="166" y1="432" x2="240" y2="432" stroke="#81858D" stroke-width="5"/>
    <line x1="166" y1="472" x2="240" y2="472" stroke="#81858D" stroke-width="5"/>
    <rect x="178" y="408" width="22" height="20" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <rect x="206" y="412" width="20" height="16" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    <rect x="172" y="476" width="64" height="68" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <line x1="184" y1="496" x2="224" y2="496" stroke="#17191E" stroke-width="4"/>
    <line x1="184" y1="516" x2="224" y2="516" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Iconic Boxy Signal Orange 4x4 Rig -->
  <g id="gr-truck" transform="translate(362, 466)">
    <!-- Roof Lightbar -->
    <rect x="-44" y="-86" width="88" height="14" rx="4" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <!-- Cabin -->
    <path d="M-70 -26 L-50 -74 H56 L78 -26 Z" fill="#F1EEE6" stroke="#17191E" stroke-width="7" stroke-linejoin="round"/>
    <path d="M-54 -34 L-40 -64 H46 L60 -34 Z" fill="#2A303B" stroke="#17191E" stroke-width="5"/>
    <!-- Main Chassis -->
    <rect x="-106" y="-26" width="212" height="68" rx="10" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
    <!-- Front Grill & Headlights -->
    <rect x="-94" y="-8" width="24" height="22" rx="3" fill="#FFF3B0" stroke="#17191E" stroke-width="5"/>
    <rect x="-60" y="-8" width="76" height="24" rx="3" fill="#17191E"/>
    <path d="M-50 4 H6 M-50 -2 H6 M-50 10 H6" stroke="#81858D" stroke-width="3.5"/>
    <rect x="26" y="-8" width="24" height="22" rx="3" fill="#FFF3B0" stroke="#17191E" stroke-width="5"/>
    <!-- Bumper -->
    <rect x="-112" y="28" width="224" height="18" rx="4" fill="#81858D" stroke="#17191E" stroke-width="6"/>
    <!-- Heavy Off-Road Tires -->
    <rect x="-92" y="42" width="44" height="36" rx="8" fill="#17191E" stroke="#F1EEE6" stroke-width="4"/>
    <rect x="46" y="42" width="44" height="36" rx="8" fill="#17191E" stroke="#F1EEE6" stroke-width="4"/>
  </g>

  <!-- Left Exterior Orange Conduit Pipes -->
  <g id="gr-pipes">
    <path d="M72 478 V364 H116 V306" fill="none" stroke="#17191E" stroke-width="26" stroke-linejoin="round"/>
    <path d="M72 478 V364 H116 V306" fill="none" stroke="#FF6A24" stroke-width="14" stroke-linejoin="round"/>
  </g>

  <!-- Concrete Slab Foundation -->
  <rect x="52" y="544" width="536" height="32" rx="4" fill="#6F7685" stroke="#17191E" stroke-width="8"/>
</svg>`,
    },

    // =========================================================================
    // 04. THE CREW DISTRICT — Agent OS
    // =========================================================================
    {
      id: 'district-04-crew-district',
      name: '04 The Crew District (Agent OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/crew-district/crew-district.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/crew-district.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/crew-district.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 04 The Crew District (Agent OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>04 The Crew District — Agent OS</title>
  <desc>Stepped multi-story punk-zine agent quarters with warm brick towers, rooftop satellite dish, ivy balconies, Signal Orange awning with string lights, and glowing CRT crew sign.</desc>

  <!-- Right Side Rust Exhaust Pipe -->
  <path d="M518 286 H564 V468" fill="none" stroke="#17191E" stroke-width="28" stroke-linejoin="round"/>
  <path d="M518 286 H564 V468" fill="none" stroke="#FF6A24" stroke-width="14" stroke-linejoin="round"/>

  <!-- Rooftop Satellite & Antenna -->
  <g transform="translate(278, 168) rotate(-22)">
    <ellipse cx="0" cy="0" rx="40" ry="18" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>
    <line x1="0" y1="0" x2="0" y2="-24" stroke="#17191E" stroke-width="5"/>
    <circle cx="0" cy="-26" r="5" fill="#FF6A24" stroke="#17191E" stroke-width="3"/>
  </g>
  <line x1="398" y1="158" x2="398" y2="108" stroke="#17191E" stroke-width="7"/>
  <circle cx="398" cy="104" r="7" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>

  <!-- Upper Tower Block -->
  <g id="cd-upper-tower">
    <rect x="336" y="156" width="128" height="148" fill="#9E565D" stroke="#17191E" stroke-width="8"/>
    <rect x="326" y="148" width="148" height="20" fill="#5D6472" stroke="#17191E" stroke-width="6"/>
    <rect x="358" y="190" width="32" height="36" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <rect x="408" y="190" width="32" height="36" fill="#FAF8F2" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Mid-Left & Mid-Right Stepped Blocks -->
  <g id="cd-mid-blocks">
    <rect x="166" y="218" width="186" height="328" fill="#7D4951" stroke="#17191E" stroke-width="8"/>
    <rect x="156" y="206" width="204" height="22" fill="#5D6472" stroke="#17191E" stroke-width="6"/>
    <rect x="348" y="270" width="180" height="276" fill="#8C5159" stroke="#17191E" stroke-width="8"/>
    <rect x="340" y="258" width="196" height="20" fill="#5D6472" stroke="#17191E" stroke-width="6"/>

    <!-- Glowing Acid-Yellow & Warm Windows -->
    <rect x="192" y="248" width="58" height="44" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <rect x="270" y="248" width="58" height="44" fill="#FFD35C" stroke="#17191E" stroke-width="5"/>
    <rect x="372" y="302" width="44" height="44" fill="#FAF8F2" stroke="#17191E" stroke-width="5"/>
    <rect x="438" y="302" width="60" height="44" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>

    <!-- CRT Bot Billboard Sign on Mid-Left Facade -->
    <rect x="186" y="318" width="144" height="72" rx="6" fill="#17191E" stroke="#F1EEE6" stroke-width="5"/>
    <rect x="198" y="330" width="120" height="48" rx="4" fill="#20232A" stroke="#FF6A24" stroke-width="4"/>
    <circle cx="236" cy="350" r="5" fill="#D9F04A"/>
    <circle cx="280" cy="350" r="5" fill="#D9F04A"/>
    <path d="M242 364 Q258 374 274 364" stroke="#D9F04A" stroke-width="4.5" stroke-linecap="round" fill="none"/>

    <!-- Lower Glowing Street Windows -->
    <rect x="374" y="424" width="56" height="62" fill="#FFD35C" stroke="#17191E" stroke-width="5"/>
    <rect x="448" y="438" width="52" height="106" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <rect x="460" y="454" width="28" height="36" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Hanging Green Ivy & Rooftop Foliage -->
  <g id="cd-foliage" fill="#A9C938" stroke="#17191E" stroke-width="4.5">
    <circle cx="152" cy="244" r="18"/>
    <circle cx="172" cy="232" r="15"/>
    <circle cx="338" cy="404" r="16"/>
    <circle cx="362" cy="412" r="18"/>
    <circle cx="386" cy="402" r="14"/>
  </g>

  <!-- Left Street-Level Signal Orange Awning & Cafe String Lights -->
  <g id="cd-awning">
    <path d="M62 436 L192 384 L318 416 L202 454 Z" fill="#FF6A24" stroke="#17191E" stroke-width="7" stroke-linejoin="round"/>
    <line x1="88" y1="444" x2="88" y2="546" stroke="#17191E" stroke-width="7"/>
    <line x1="204" y1="454" x2="204" y2="546" stroke="#17191E" stroke-width="7"/>
    <path d="M92 452 Q148 482 204 460" stroke="#17191E" stroke-width="4" fill="none"/>
    <circle cx="118" cy="466" r="7" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>
    <circle cx="148" cy="472" r="7" fill="#FFF3B0" stroke="#17191E" stroke-width="3.5"/>
    <circle cx="178" cy="466" r="7" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>
    <!-- Street Table -->
    <rect x="114" y="512" width="68" height="12" fill="#F1EEE6" stroke="#17191E" stroke-width="5"/>
    <line x1="148" y1="524" x2="148" y2="546" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Sidewalk Base -->
  <rect x="52" y="544" width="536" height="32" rx="4" fill="#6F7685" stroke="#17191E" stroke-width="8"/>
</svg>`,
    },

    // =========================================================================
    // 05. THE WORKSHOP — Coding Studio
    // =========================================================================
    {
      id: 'district-05-workshop',
      name: '05 The Workshop (Coding Studio)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/workshop/workshop.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/workshop.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/workshop.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 05 The Workshop (Coding Studio)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>05 The Workshop — Coding Studio</title>
  <desc>Underground industrial coding workshop with ribbed Signal Orange awning, hanging yellow lamp, large glowing code display, workstation monitors, and orange tool cabinets.</desc>
  <defs>
    <pattern id="ws-hazard" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <rect width="11" height="22" fill="#D9F04A"/>
      <rect x="11" width="11" height="22" fill="#17191E"/>
    </pattern>
  </defs>

  <!-- Roof Vent -->
  <rect x="434" y="166" width="84" height="32" fill="url(#ws-hazard)" stroke="#17191E" stroke-width="7"/>

  <!-- Main Workshop Box -->
  <g id="ws-shell">
    <rect x="112" y="264" width="424" height="282" fill="#3B414E" stroke="#17191E" stroke-width="8"/>
    <!-- Ribbed Sloped Signal Orange Roof Awning -->
    <path d="M62 288 L112 204 L516 196 L576 268 L62 288 Z" fill="#FF6A24" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <path d="M174 203 L144 284 M254 201 L234 281 M338 199 L328 278 M424 198 L424 274" stroke="#17191E" stroke-width="5"/>
    <!-- Interior Studio Bay -->
    <rect x="138" y="294" width="372" height="252" fill="#20232A" stroke="#17191E" stroke-width="7"/>
  </g>

  <!-- Hanging Workshop Lamp -->
  <g id="ws-lamp">
    <line x1="322" y1="294" x2="322" y2="314" stroke="#17191E" stroke-width="6"/>
    <path d="M276 338 Q322 296 368 338 Z" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
    <ellipse cx="322" cy="340" rx="34" ry="8" fill="#FAF8F2" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Giant </> Coding Display + Left Terminal Display -->
  <g id="ws-screens">
    <!-- Secondary Code Board Left -->
    <rect x="164" y="348" width="118" height="92" rx="6" fill="#17191E" stroke="#81858D" stroke-width="5"/>
    <path d="M180 370 H252 M180 388 H236 M180 406 H262 M180 424 H222" stroke="#D9F04A" stroke-width="5" stroke-linecap="round"/>

    <!-- Primary </> Monitor Right -->
    <rect x="298" y="346" width="184" height="114" rx="8" fill="#17191E" stroke="#F1EEE6" stroke-width="6"/>
    <path d="M358 380 L330 404 L358 428 M422 380 L450 404 L422 428 M400 374 L380 434" stroke="#FF6A24" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  </g>

  <!-- Coding Desk, Desktop PC & Tool Drawers -->
  <g id="ws-desk">
    <rect x="148" y="474" width="352" height="16" fill="#81858D" stroke="#17191E" stroke-width="5"/>
    <!-- Left Orange Tool Chest -->
    <rect x="64" y="454" width="66" height="92" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
    <line x1="76" y1="482" x2="118" y2="482" stroke="#17191E" stroke-width="5"/>
    <line x1="76" y1="506" x2="118" y2="506" stroke="#17191E" stroke-width="5"/>
    <line x1="76" y1="530" x2="118" y2="530" stroke="#17191E" stroke-width="5"/>
    <!-- Small Desk Monitor -->
    <rect x="158" y="424" width="66" height="44" rx="4" fill="#F1EEE6" stroke="#17191E" stroke-width="5"/>
    <rect x="166" y="432" width="50" height="28" fill="#28313E"/>
    <!-- Under-desk hazard cabinet -->
    <rect x="416" y="490" width="84" height="54" fill="url(#ws-hazard)" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Right Side Conduit Pipe -->
  <path d="M536 376 H574 V506" fill="none" stroke="#17191E" stroke-width="26" stroke-linejoin="round"/>
  <path d="M536 376 H574 V506" fill="none" stroke="#FF6A24" stroke-width="14" stroke-linejoin="round"/>

  <!-- Workshop Floor Base -->
  <rect x="52" y="544" width="536" height="32" rx="4" fill="#6F7685" stroke="#17191E" stroke-width="8"/>
</svg>`,
    },

    // =========================================================================
    // 06. THE CIRCUIT LAB — Automation OS
    // =========================================================================
    {
      id: 'district-06-circuit-lab',
      name: '06 The Circuit Lab (Automation OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/circuit-lab/circuit-lab.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/circuit-lab.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/circuit-lab.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 06 The Circuit Lab (Automation OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>06 The Circuit Lab — Automation OS</title>
  <desc>Experimental automation reactor dome brimming with glowing Acid Yellow fluid, curved transfer conduits, flanking containment silos, and hazard entrance ramp.</desc>
  <defs>
    <radialGradient id="cl-vat" cx="50%" cy="46%" r="54%">
      <stop offset="0%" stop-color="#F6FF9E"/>
      <stop offset="52%" stop-color="#D9F04A"/>
      <stop offset="100%" stop-color="#769419"/>
    </radialGradient>
    <pattern id="cl-hazard" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <rect width="12" height="24" fill="#D9F04A"/>
      <rect x="12" width="12" height="24" fill="#17191E"/>
    </pattern>
  </defs>

  <!-- Curved Lime-Yellow Transfer Pipes to Side Silos -->
  <g id="cl-pipes">
    <path d="M210 242 C142 204 114 236 114 316" fill="none" stroke="#17191E" stroke-width="30" stroke-linecap="round"/>
    <path d="M210 242 C142 204 114 236 114 316" fill="none" stroke="#D9F04A" stroke-width="16" stroke-linecap="round"/>
    <path d="M430 242 C498 204 526 236 526 316" fill="none" stroke="#17191E" stroke-width="30" stroke-linecap="round"/>
    <path d="M430 242 C498 204 526 236 526 316" fill="none" stroke="#D9F04A" stroke-width="16" stroke-linecap="round"/>
  </g>

  <!-- Flanking Containment Silos -->
  <g id="cl-silos">
    <rect x="74" y="312" width="84" height="232" rx="18" fill="#525866" stroke="#17191E" stroke-width="8"/>
    <rect x="92" y="352" width="48" height="106" rx="8" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
    <rect x="482" y="312" width="84" height="232" rx="18" fill="#525866" stroke="#17191E" stroke-width="8"/>
    <rect x="500" y="352" width="48" height="106" rx="8" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Central Geodesic Acid-Yellow Reactor Dome -->
  <g id="cl-dome">
    <path d="M168 416 V348 C168 242 232 192 320 192 C408 192 472 242 472 348 V416 Z"
      fill="url(#cl-vat)" stroke="#17191E" stroke-width="8"/>
    <!-- Bubbling plasma shapes inside glass -->
    <circle cx="272" cy="318" r="26" fill="#FAF8F2" opacity="0.58"/>
    <circle cx="328" cy="296" r="34" fill="#FAF8F2" opacity="0.5"/>
    <circle cx="378" cy="342" r="22" fill="#FAF8F2" opacity="0.56"/>
    <circle cx="294" cy="364" r="18" fill="#FAF8F2" opacity="0.48"/>
    <!-- Dome Steel Ribs -->
    <path d="M244 212 Q220 310 226 416 M320 192 V416 M396 212 Q420 310 414 416" stroke="#17191E" stroke-width="6" fill="none"/>
    <path d="M174 316 Q320 294 466 316" stroke="#17191E" stroke-width="5.5" fill="none"/>

    <!-- Heavy Riveted Pressure Cap -->
    <rect x="242" y="164" width="156" height="44" rx="10" fill="#687080" stroke="#17191E" stroke-width="8"/>
    <rect x="266" y="128" width="108" height="42" rx="10" fill="#81858D" stroke="#17191E" stroke-width="8"/>
    <ellipse cx="320" cy="128" rx="46" ry="14" fill="#525866" stroke="#17191E" stroke-width="7"/>
  </g>

  <!-- Industrial Masonry Base + Hazard Ramp -->
  <g id="cl-base">
    <rect x="128" y="408" width="384" height="32" rx="6" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="138" y="440" width="364" height="106" fill="#464D5B" stroke="#17191E" stroke-width="8"/>
    <!-- Glowing Gauges & Doors -->
    <rect x="176" y="466" width="34" height="48" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <rect x="234" y="466" width="34" height="48" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <rect x="294" y="460" width="52" height="62" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <rect x="372" y="466" width="34" height="48" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <rect x="430" y="466" width="34" height="48" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>

    <!-- Concrete Plinth & Hazard Ramp -->
    <rect x="52" y="544" width="536" height="32" rx="4" fill="#6F7685" stroke="#17191E" stroke-width="8"/>
    <path d="M224 522 H416 L444 576 H196 Z" fill="url(#cl-hazard)" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 07. THE SIGNAL TOWER — AI Hub
    // =========================================================================
    {
      id: 'district-07-signal-tower',
      name: '07 The Signal Tower (AI Hub)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/signal-tower/signal-tower.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/signal-tower.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/signal-tower.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 07 The Signal Tower (AI Hub)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>07 The Signal Tower — AI Hub</title>
  <desc>Tapered Signal Orange steel broadcast spire with concentric Acid Yellow radio transmission rings, dual parabolic relay dishes, and flanked equipment bunkers.</desc>

  <!-- Triple Concentric Acid-Yellow Transmission Waves -->
  <g id="st-waves">
    <ellipse cx="320" cy="144" rx="228" ry="68" fill="none" stroke="#D9F04A" stroke-width="7"/>
    <ellipse cx="320" cy="144" rx="164" ry="48" fill="none" stroke="#D9F04A" stroke-width="6"/>
    <ellipse cx="320" cy="144" rx="102" ry="28" fill="none" stroke="#D9F04A" stroke-width="5.5"/>
  </g>

  <!-- Beacon Mast & Tip -->
  <g id="st-spire">
    <line x1="320" y1="210" x2="320" y2="82" stroke="#17191E" stroke-width="14" stroke-linecap="round"/>
    <line x1="320" y1="210" x2="320" y2="82" stroke="#FF6A24" stroke-width="6" stroke-linecap="round"/>
    <circle cx="320" cy="76" r="14" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Steel Lattice Broadcast Tower -->
  <g id="st-lattice">
    <!-- Outer Tapered Orange Struts -->
    <path d="M214 544 L290 212 H350 L426 544" fill="none" stroke="#17191E" stroke-width="24" stroke-linejoin="round"/>
    <path d="M214 544 L290 212 H350 L426 544" fill="none" stroke="#FF6A24" stroke-width="12" stroke-linejoin="round"/>

    <!-- Cross Bracing -->
    <path d="M278 278 H362 M260 356 H380 M240 434 H400" stroke="#17191E" stroke-width="14"/>
    <path d="M278 278 H362 M260 356 H380 M240 434 H400" stroke="#FF6A24" stroke-width="6"/>
    <path d="M286 226 L360 278 M354 226 L280 278 M278 278 L378 356 M362 278 L262 356 M260 356 L398 434 M380 356 L242 434"
      stroke="#17191E" stroke-width="8"/>
    <path d="M286 226 L360 278 M354 226 L280 278 M278 278 L378 356 M362 278 L262 356 M260 356 L398 434 M380 356 L242 434"
      stroke="#F1EEE6" stroke-width="3"/>

    <!-- Observation Decks -->
    <rect x="266" y="206" width="108" height="22" rx="4" fill="#81858D" stroke="#17191E" stroke-width="6"/>
    <rect x="234" y="348" width="172" height="24" rx="4" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Dual Parabolic Relay Dishes -->
  <g id="st-dishes">
    <g transform="translate(222, 314) rotate(-42)">
      <ellipse cx="0" cy="0" rx="46" ry="20" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>
      <line x1="0" y1="0" x2="0" y2="-28" stroke="#17191E" stroke-width="5"/>
      <circle cx="0" cy="-30" r="5" fill="#FF6A24" stroke="#17191E" stroke-width="3"/>
    </g>
    <g transform="translate(422, 366) rotate(42)">
      <ellipse cx="0" cy="0" rx="42" ry="18" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>
      <line x1="0" y1="0" x2="0" y2="-26" stroke="#17191E" stroke-width="5"/>
      <circle cx="0" cy="-28" r="5" fill="#FF6A24" stroke="#17191E" stroke-width="3"/>
    </g>
  </g>

  <!-- Base Control Bunkers & Glowing Console Windows -->
  <g id="st-base-buildings">
    <rect x="86" y="458" width="144" height="88" fill="#464D5B" stroke="#17191E" stroke-width="7"/>
    <rect x="410" y="468" width="144" height="78" fill="#464D5B" stroke="#17191E" stroke-width="7"/>
    <rect x="256" y="446" width="128" height="100" fill="#5D6472" stroke="#17191E" stroke-width="7"/>

    <rect x="110" y="484" width="44" height="32" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <rect x="278" y="472" width="84" height="44" fill="#FFD35C" stroke="#17191E" stroke-width="5"/>
    <line x1="320" y1="472" x2="320" y2="516" stroke="#17191E" stroke-width="5"/>
    <rect x="448" y="492" width="68" height="28" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Concrete Foundation -->
  <rect x="52" y="544" width="536" height="32" rx="4" fill="#6F7685" stroke="#17191E" stroke-width="8"/>
</svg>`,
    },

    // =========================================================================
    // 08. THE ARCHIVE — Knowledge OS
    // =========================================================================
    {
      id: 'district-08-archive',
      name: '08 The Archive (Knowledge OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/archive/archive.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/archive.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/archive.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 08 The Archive (Knowledge OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>08 The Archive — Knowledge OS</title>
  <desc>Monumental vaulted golden-glass underground library dome with curved iron lattice ribs, glowing multi-story bookshelves, chimneys, hanging vines, and arched portal entrance.</desc>
  <defs>
    <radialGradient id="ar-dome-glow" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#FFF4B8"/>
      <stop offset="58%" stop-color="#FFBB45"/>
      <stop offset="100%" stop-color="#D96B27"/>
    </radialGradient>
  </defs>

  <!-- Flanking Chimneys & Finial Spire -->
  <g id="ar-spires">
    <rect x="134" y="218" width="44" height="128" fill="#4E5563" stroke="#17191E" stroke-width="7"/>
    <rect x="148" y="236" width="16" height="26" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    <rect x="466" y="246" width="38" height="110" fill="#4E5563" stroke="#17191E" stroke-width="7"/>
    <line x1="320" y1="158" x2="320" y2="96" stroke="#17191E" stroke-width="8"/>
    <path d="M304 114 H336" stroke="#FF6A24" stroke-width="7" stroke-linecap="round"/>
    <circle cx="320" cy="92" r="9" fill="#FF6A24" stroke="#17191E" stroke-width="4.5"/>
  </g>

  <!-- Monumental Golden-Glass Vaulted Library Dome -->
  <g id="ar-dome">
    <path d="M148 334 C148 206 218 152 320 152 C422 152 492 206 492 334 Z"
      fill="url(#ar-dome-glow)" stroke="#17191E" stroke-width="8"/>
    <!-- Iron Lattice Ribs -->
    <path d="M222 174 Q194 252 198 334 M272 158 Q260 248 262 334 M320 152 V334 M368 158 Q380 248 378 334 M418 174 Q446 252 442 334"
      stroke="#17191E" stroke-width="5.5" fill="none"/>
    <path d="M162 246 Q320 226 478 246 M152 294 Q320 278 488 294" stroke="#17191E" stroke-width="5.5" fill="none"/>
  </g>

  <!-- Mid-Level Curved Gallery & Illuminated Bookshelves -->
  <g id="ar-gallery">
    <path d="M98 334 H542 L554 548 H86 Z" fill="#4C5361" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <rect x="86" y="324" width="468" height="24" rx="5" fill="#81858D" stroke="#17191E" stroke-width="7"/>

    <!-- Illuminated Shelf Windows -->
    <rect x="116" y="366" width="90" height="72" rx="4" fill="#FFD35C" stroke="#17191E" stroke-width="6"/>
    <rect x="224" y="366" width="192" height="72" rx="4" fill="#FFF1A8" stroke="#17191E" stroke-width="6"/>
    <rect x="434" y="366" width="90" height="72" rx="4" fill="#FFD35C" stroke="#17191E" stroke-width="6"/>

    <!-- Bookshelf Spines inside Windows -->
    <path d="M116 402 H206 M224 402 H416 M434 402 H524" stroke="#17191E" stroke-width="5"/>
    <g fill="#C94D2B" stroke="#17191E" stroke-width="2.5">
      <rect x="236" y="374" width="14" height="26"/><rect x="256" y="378" width="12" height="22"/>
      <rect x="282" y="374" width="16" height="26"/><rect x="314" y="376" width="14" height="24"/>
      <rect x="348" y="374" width="14" height="26"/><rect x="378" y="378" width="16" height="22"/>
      <rect x="242" y="408" width="16" height="26"/><rect x="274" y="410" width="14" height="24"/>
      <rect x="308" y="408" width="16" height="26"/><rect x="352" y="410" width="14" height="24"/>
    </g>

    <!-- Grand Arched Archive Door -->
    <path d="M242 548 V502 C242 464 276 446 320 446 C364 446 398 464 398 502 V548 Z" fill="#20232A" stroke="#17191E" stroke-width="8"/>
    <path d="M258 548 V504 C258 476 284 462 320 462 C356 462 382 476 382 504 V548 Z" fill="#FFD35C" stroke="#17191E" stroke-width="5"/>
    <line x1="300" y1="466" x2="300" y2="548" stroke="#17191E" stroke-width="5"/>
    <line x1="340" y1="466" x2="340" y2="548" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Hanging Foliage Vines -->
  <g id="ar-vines" fill="#A9C938" stroke="#17191E" stroke-width="4.5">
    <circle cx="102" cy="366" r="16"/><circle cx="122" cy="354" r="14"/>
    <circle cx="484" cy="454" r="16"/><circle cx="512" cy="460" r="18"/><circle cx="536" cy="450" r="14"/>
  </g>

  <!-- Foundation Steps -->
  <rect x="52" y="544" width="536" height="32" rx="4" fill="#6F7685" stroke="#17191E" stroke-width="8"/>
  <path d="M242 544 H398 L416 584 H224 Z" fill="#81858D" stroke="#17191E" stroke-width="7"/>
</svg>`,
    },

    // =========================================================================
    // 09. THE PORTAL GATE — Integration OS
    // =========================================================================
    {
      id: 'district-09-portal-gate',
      name: '09 The Portal Gate (Integration OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/portal-gate/portal-gate.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/portal-gate.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/portal-gate.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 09 The Portal Gate (Integration OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>09 The Portal Gate — Integration OS</title>
  <desc>Monumental carved stone gateway arch with glowing recessed keystone lamps, swirling Signal Orange portal vortex, CRAFT crown and infinity banners, Acid Yellow lanterns, and stone steps.</desc>
  <defs>
    <radialGradient id="pg-vortex" cx="50%" cy="50%" r="52%">
      <stop offset="0%" stop-color="#FAF8F2"/>
      <stop offset="32%" stop-color="#FFD478"/>
      <stop offset="70%" stop-color="#FF6A24"/>
      <stop offset="100%" stop-color="#C94D2B"/>
    </radialGradient>
    <clipPath id="pg-inner-clip">
      <circle cx="320" cy="368" r="134"/>
    </clipPath>
  </defs>

  <!-- Monumental Carved Stone Archway -->
  <g id="pg-arch">
    <path d="M94 548 V364 C94 226 192 138 320 138 C448 138 546 226 546 364 V548 H448 V368 C448 292 394 234 320 234 C246 234 192 292 192 368 V548 Z"
      fill="#6A7180" stroke="#17191E" stroke-width="9" stroke-linejoin="round"/>

    <!-- Radial Stone Block Grooves -->
    <g stroke="#17191E" stroke-width="6">
      <line x1="320" y1="138" x2="320" y2="234" transform="rotate(-70 320 368)"/>
      <line x1="320" y1="138" x2="320" y2="234" transform="rotate(-48 320 368)"/>
      <line x1="320" y1="138" x2="320" y2="234" transform="rotate(-24 320 368)"/>
      <line x1="320" y1="138" x2="320" y2="234" transform="rotate(0 320 368)"/>
      <line x1="320" y1="138" x2="320" y2="234" transform="rotate(24 320 368)"/>
      <line x1="320" y1="138" x2="320" y2="234" transform="rotate(48 320 368)"/>
      <line x1="320" y1="138" x2="320" y2="234" transform="rotate(70 320 368)"/>
    </g>

    <!-- Recessed Glowing Keystone Windows -->
    <g fill="#FF6A24" stroke="#17191E" stroke-width="5">
      <rect x="308" y="168" width="24" height="30" rx="3" transform="rotate(-58 320 368)"/>
      <rect x="308" y="168" width="24" height="30" rx="3" transform="rotate(-36 320 368)"/>
      <rect x="308" y="168" width="24" height="30" rx="3" transform="rotate(-12 320 368)"/>
      <rect x="308" y="168" width="24" height="30" rx="3" transform="rotate(12 320 368)"/>
      <rect x="308" y="168" width="24" height="30" rx="3" transform="rotate(36 320 368)"/>
      <rect x="308" y="168" width="24" height="30" rx="3" transform="rotate(58 320 368)"/>
    </g>
  </g>

  <!-- Glowing Swirling Energy Portal Vortex -->
  <g id="pg-energy" clip-path="url(#pg-inner-clip)">
    <circle cx="320" cy="368" r="136" fill="url(#pg-vortex)"/>
    <path d="M320 262 C386 262 430 314 420 380 C410 438 354 472 296 460 C244 450 214 398 228 346 C242 302 288 286 332 302 C366 314 378 352 358 382 C340 406 306 406 292 388"
      fill="none" stroke="#FAF8F2" stroke-width="11" stroke-linecap="round"/>
    <path d="M320 484 C244 476 196 416 208 338 C218 272 282 232 356 248"
      fill="none" stroke="#D9F04A" stroke-width="6.5" stroke-linecap="round" opacity="0.82"/>
  </g>
  <circle cx="320" cy="368" r="134" fill="none" stroke="#17191E" stroke-width="8"/>

  <!-- Left CRAFT Crown Banner & Right Infinity Banner -->
  <g id="pg-banners">
    <g transform="translate(88, 318)">
      <path d="M0 0 H82 V142 L41 118 L0 142 Z" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
      <path d="M18 76 L24 44 L36 60 L41 38 L46 60 L58 44 L64 76 Z" fill="#FAF8F2"/>
    </g>
    <g transform="translate(470, 318)">
      <path d="M0 0 H82 V142 L41 118 L0 142 Z" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
      <path d="M18 62 C18 48 34 48 41 62 C48 76 64 76 64 62 C64 48 48 48 41 62 C34 76 18 76 18 62 Z"
        fill="none" stroke="#FAF8F2" stroke-width="6.5"/>
    </g>
  </g>

  <!-- Flanking Acid-Yellow Stone Lanterns -->
  <g id="pg-lanterns">
    <g transform="translate(178, 434)">
      <rect x="-18" y="34" width="36" height="78" fill="#464D5B" stroke="#17191E" stroke-width="6"/>
      <rect x="-14" y="0" width="28" height="34" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
      <polygon points="-22,0 22,0 0,-18" fill="#17191E"/>
    </g>
    <g transform="translate(462, 434)">
      <rect x="-18" y="34" width="36" height="78" fill="#464D5B" stroke="#17191E" stroke-width="6"/>
      <rect x="-14" y="0" width="28" height="34" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
      <polygon points="-22,0 22,0 0,-18" fill="#17191E"/>
    </g>
  </g>

  <!-- Ascending Stone Staircase & Foundation -->
  <g id="pg-stairs">
    <rect x="52" y="544" width="536" height="32" rx="4" fill="#525866" stroke="#17191E" stroke-width="8"/>
    <path d="M214 486 H426 L462 580 H178 Z" fill="#81858D" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <line x1="204" y1="509" x2="436" y2="509" stroke="#17191E" stroke-width="5.5"/>
    <line x1="194" y1="532" x2="446" y2="532" stroke="#17191E" stroke-width="5.5"/>
    <line x1="186" y1="556" x2="454" y2="556" stroke="#17191E" stroke-width="5.5"/>
  </g>
</svg>`,
    },
  ];
}
