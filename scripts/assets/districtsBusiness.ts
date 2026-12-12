import type { SvgAssetSpec } from './branding';

/**
 * Continent II — The Business (Worlds 10–18)
 * Nine standalone, modular, high-detail CRAFT architectural SVG masters (640x640)
 * strictly prefixed with unique IDs (ex, tr, pc, ms, ch, sq, sy, pf, ts)
 * adhering to the CRAFT 8-color palette & comic-ink linework discipline.
 */
export function buildBusinessDistrictAssets(): SvgAssetSpec[] {
  return [
    // =========================================================================
    // 10. THE EXCHANGE — CRM & Sales OS (prefix: ex)
    // =========================================================================
    {
      id: 'district-10-exchange',
      name: '10 The Exchange (CRM & Sales OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/exchange/exchange.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/exchange.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/exchange.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 10 The Exchange (CRM & Sales OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>10 The Exchange — CRM &amp; Sales OS</title>
  <desc>Vaulted industrial trading floor hall with twin asymmetric Signal Orange bell turrets, glowing arched trading windows, and cantilevered Acid Yellow deal ticker marquee.</desc>
  <defs>
    <linearGradient id="ex-roof" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FF8142"/>
      <stop offset="55%" stop-color="#FF6A24"/>
      <stop offset="100%" stop-color="#C94D2B"/>
    </linearGradient>
    <linearGradient id="ex-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF4B8"/>
      <stop offset="60%" stop-color="#FFC952"/>
      <stop offset="100%" stop-color="#FF8A33"/>
    </linearGradient>
    <linearGradient id="ex-wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#5D6472"/>
      <stop offset="100%" stop-color="#313642"/>
    </linearGradient>
  </defs>

  <!-- Twin Bell & Clock Turrets -->
  <g id="ex-turrets">
    <!-- Left Tall Clock Turret -->
    <rect x="116" y="164" width="84" height="236" rx="4" fill="url(#ex-wall)" stroke="#17191E" stroke-width="7"/>
    <path d="M108 166 L158 106 L208 166 Z" fill="url(#ex-roof)" stroke="#17191E" stroke-width="7" stroke-linejoin="round"/>
    <line x1="158" y1="106" x2="158" y2="74" stroke="#17191E" stroke-width="6" stroke-linecap="round"/>
    <circle cx="158" cy="70" r="8" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <circle cx="158" cy="216" r="24" fill="#F1EEE6" stroke="#17191E" stroke-width="5.5"/>
    <path d="M158 216 V202 M158 216 L170 222" stroke="#17191E" stroke-width="4" stroke-linecap="round"/>
    <rect x="136" y="262" width="44" height="58" rx="6" fill="url(#ex-glow)" stroke="#17191E" stroke-width="5"/>

    <!-- Right Shorter Bell Turret -->
    <rect x="448" y="198" width="76" height="202" rx="4" fill="url(#ex-wall)" stroke="#17191E" stroke-width="7"/>
    <path d="M440 200 L486 146 L532 200 Z" fill="url(#ex-roof)" stroke="#17191E" stroke-width="7" stroke-linejoin="round"/>
    <line x1="486" y1="146" x2="486" y2="118" stroke="#17191E" stroke-width="6" stroke-linecap="round"/>
    <circle cx="486" cy="114" r="7" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    <!-- Hanging brass bell inside turret arch -->
    <path d="M466 254 V230 C466 218 506 218 506 230 V254 Z" fill="#17191E"/>
    <path d="M475 248 L480 230 H492 L497 248 Z" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>
  </g>

  <!-- Vaulted Central Trading Pavilion -->
  <g id="ex-vault">
    <path d="M196 258 C196 176 252 148 322 148 C392 148 448 176 448 258 Z" fill="url(#ex-roof)" stroke="#17191E" stroke-width="8"/>
    <path d="M250 164 V258 M322 148 V258 M394 164 V258" stroke="#17191E" stroke-width="5"/>
    <rect x="184" y="254" width="276" height="264" fill="url(#ex-wall)" stroke="#17191E" stroke-width="8"/>
    <!-- Three tall arched glowing trading hall windows -->
    <path d="M210 410 V310 C210 290 264 290 264 310 V410 Z" fill="url(#ex-glow)" stroke="#17191E" stroke-width="6"/>
    <path d="M294 410 V298 C294 276 350 276 350 298 V410 Z" fill="url(#ex-glow)" stroke="#17191E" stroke-width="6"/>
    <path d="M380 410 V310 C380 290 434 290 434 310 V410 Z" fill="url(#ex-glow)" stroke="#17191E" stroke-width="6"/>
    <line x1="237" y1="296" x2="237" y2="410" stroke="#17191E" stroke-width="4"/>
    <line x1="322" y1="282" x2="322" y2="410" stroke="#17191E" stroke-width="4"/>
    <line x1="407" y1="296" x2="407" y2="410" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Cantilevered Acid Yellow & Signal Orange Deal Ticker Marquee -->
  <g id="ex-ticker">
    <rect x="86" y="408" width="468" height="58" rx="8" fill="#17191E" stroke="#17191E" stroke-width="8"/>
    <rect x="96" y="418" width="448" height="38" rx="4" fill="#20232A" stroke="#FF6A24" stroke-width="3.5"/>
    <!-- Upward trend ticker polyline -->
    <polyline points="118,444 152,434 180,440 218,424 252,430 292,422" stroke="#D9F04A" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="318" y="427" width="58" height="18" rx="3" fill="#FF6A24"/>
    <rect x="390" y="427" width="66" height="18" rx="3" fill="#D9F04A"/>
    <rect x="470" y="427" width="56" height="18" rx="3" fill="#F1EEE6"/>
  </g>

  <!-- Grand Entrance & Plinth -->
  <g id="ex-base">
    <rect x="108" y="466" width="424" height="68" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <path d="M276 534 V490 C276 474 368 474 368 490 V534 Z" fill="url(#ex-glow)" stroke="#17191E" stroke-width="6"/>
    <line x1="322" y1="478" x2="322" y2="534" stroke="#17191E" stroke-width="5"/>
    <rect x="74" y="532" width="492" height="24" rx="5" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="54" y="554" width="532" height="20" rx="4" fill="#464D5B" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 11. THE TREASURY — Finance OS (prefix: tr)
    // =========================================================================
    {
      id: 'district-11-treasury',
      name: '11 The Treasury (Finance OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/treasury/treasury.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/treasury.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/treasury.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 11 The Treasury (Finance OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>11 The Treasury — Finance OS</title>
  <desc>Monolithic armored granite-and-iron fortress bank anchored by deep fluted stone piers, brass clerestory slits, and a giant circular spoked steel vault wheel door.</desc>
  <defs>
    <linearGradient id="tr-stone" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#767D8B"/>
      <stop offset="100%" stop-color="#3C424F"/>
    </linearGradient>
    <linearGradient id="tr-vault" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F1EEE6"/>
      <stop offset="50%" stop-color="#81858D"/>
      <stop offset="100%" stop-color="#3C424F"/>
    </linearGradient>
    <linearGradient id="tr-gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF3AD"/>
      <stop offset="100%" stop-color="#FF9A3C"/>
    </linearGradient>
  </defs>

  <!-- Stepped Armored Parapet Crown -->
  <g id="tr-crown">
    <path d="M132 168 L164 128 H476 L508 168 Z" fill="#C94D2B" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <rect x="216" y="102" width="208" height="32" rx="4" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <rect x="242" y="112" width="156" height="12" rx="2" fill="#FF6A24"/>
    <rect x="104" y="168" width="432" height="34" rx="4" fill="#81858D" stroke="#17191E" stroke-width="7"/>
  </g>

  <!-- Trapezoidal Granite Fortress Body with Fluted Piers -->
  <g id="tr-body">
    <path d="M114 202 H526 L552 536 H88 Z" fill="url(#tr-stone)" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <!-- Vertical fluted stone buttress piers -->
    <rect x="128" y="202" width="46" height="334" fill="#525866" stroke="#17191E" stroke-width="6"/>
    <rect x="192" y="202" width="38" height="334" fill="#464C59" stroke="#17191E" stroke-width="6"/>
    <rect x="410" y="202" width="38" height="334" fill="#464C59" stroke="#17191E" stroke-width="6"/>
    <rect x="466" y="202" width="46" height="334" fill="#525866" stroke="#17191E" stroke-width="6"/>
    <!-- Brass-amber clerestory slits -->
    <rect x="144" y="242" width="14" height="68" rx="3" fill="url(#tr-gold)" stroke="#17191E" stroke-width="4"/>
    <rect x="144" y="340" width="14" height="68" rx="3" fill="url(#tr-gold)" stroke="#17191E" stroke-width="4"/>
    <rect x="482" y="242" width="14" height="68" rx="3" fill="url(#tr-gold)" stroke="#17191E" stroke-width="4"/>
    <rect x="482" y="340" width="14" height="68" rx="3" fill="url(#tr-gold)" stroke="#17191E" stroke-width="4"/>
    <!-- Upper Ledger Slit Windows -->
    <rect x="246" y="226" width="148" height="32" rx="4" fill="#17191E" stroke="#17191E" stroke-width="5"/>
    <rect x="256" y="234" width="28" height="16" fill="url(#tr-gold)"/>
    <rect x="294" y="234" width="52" height="16" fill="url(#tr-gold)"/>
    <rect x="356" y="234" width="28" height="16" fill="url(#tr-gold)"/>
  </g>

  <!-- Giant Circular Spoked Steel Vault Door -->
  <g id="tr-vault-door">
    <circle cx="320" cy="402" r="118" fill="#20232A" stroke="#17191E" stroke-width="9"/>
    <circle cx="320" cy="402" r="96" fill="url(#tr-vault)" stroke="#17191E" stroke-width="7"/>
    <circle cx="320" cy="402" r="74" fill="#20232A" stroke="#FF6A24" stroke-width="5"/>
    <!-- Locking bolts around ring -->
    <circle cx="320" cy="316" r="6" fill="#D9F04A" stroke="#17191E" stroke-width="3"/>
    <circle cx="406" cy="402" r="6" fill="#D9F04A" stroke="#17191E" stroke-width="3"/>
    <circle cx="320" cy="488" r="6" fill="#D9F04A" stroke="#17191E" stroke-width="3"/>
    <circle cx="234" cy="402" r="6" fill="#D9F04A" stroke="#17191E" stroke-width="3"/>
    <!-- Spoked Wheel -->
    <line x1="320" y1="340" x2="320" y2="464" stroke="#FF6A24" stroke-width="11" stroke-linecap="round"/>
    <line x1="258" y1="402" x2="382" y2="402" stroke="#FF6A24" stroke-width="11" stroke-linecap="round"/>
    <line x1="276" y1="358" x2="364" y2="446" stroke="#F1EEE6" stroke-width="7" stroke-linecap="round"/>
    <line x1="364" y1="358" x2="276" y2="446" stroke="#F1EEE6" stroke-width="7" stroke-linecap="round"/>
    <circle cx="320" cy="402" r="24" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <circle cx="320" cy="402" r="8" fill="#FAF8F2"/>
  </g>

  <!-- Stepped Granite Plinth -->
  <g id="tr-plinth">
    <rect x="64" y="534" width="512" height="22" rx="4" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="44" y="556" width="552" height="20" rx="4" fill="#3C424F" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 12. THE PEOPLE COMMONS — HR & Workforce OS (prefix: pc)
    // =========================================================================
    {
      id: 'district-12-people-commons',
      name: '12 The People Commons (HR & Workforce OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/people-commons/people-commons.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/people-commons.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/people-commons.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 12 The People Commons (HR & Workforce OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>12 The People Commons — HR &amp; Workforce OS</title>
  <desc>Inviting terraced brick-and-timber courtyard neighborhood with warm gabled pavilions, arched colonnade walkway, illuminated rooftop community garden, and welcoming lanterns.</desc>
  <defs>
    <linearGradient id="pc-brick" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#D96846"/>
      <stop offset="100%" stop-color="#9A3E27"/>
    </linearGradient>
    <linearGradient id="pc-warm" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BD"/>
      <stop offset="100%" stop-color="#FFAA40"/>
    </linearGradient>
  </defs>

  <!-- Rooftop Community Garden Foliage & Pergola -->
  <g id="pc-garden">
    <path d="M180 232 C176 184 232 162 266 190 C288 152 356 152 380 188 C416 168 462 192 456 232 Z" fill="#90B93E" stroke="#17191E" stroke-width="7"/>
    <path d="M214 228 C218 198 258 188 278 206 C300 182 344 182 364 206 C388 192 422 204 424 228 Z" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <rect x="200" y="222" width="240" height="24" rx="4" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Left Gabled Pavilion -->
  <g id="pc-left-wing">
    <path d="M84 260 L158 192 L232 260 Z" fill="#FF6A24" stroke="#17191E" stroke-width="7" stroke-linejoin="round"/>
    <rect x="96" y="260" width="124" height="274" fill="url(#pc-brick)" stroke="#17191E" stroke-width="7"/>
    <rect x="118" y="286" width="34" height="44" rx="4" fill="url(#pc-warm)" stroke="#17191E" stroke-width="5"/>
    <rect x="166" y="286" width="34" height="44" rx="4" fill="url(#pc-warm)" stroke="#17191E" stroke-width="5"/>
    <rect x="118" y="356" width="82" height="46" rx="4" fill="url(#pc-warm)" stroke="#17191E" stroke-width="5"/>
    <line x1="159" y1="356" x2="159" y2="402" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Right Gabled Pavilion -->
  <g id="pc-right-wing">
    <path d="M408 260 L482 192 L556 260 Z" fill="#FF6A24" stroke="#17191E" stroke-width="7" stroke-linejoin="round"/>
    <rect x="420" y="260" width="124" height="274" fill="url(#pc-brick)" stroke="#17191E" stroke-width="7"/>
    <rect x="440" y="286" width="34" height="44" rx="4" fill="url(#pc-warm)" stroke="#17191E" stroke-width="5"/>
    <rect x="488" y="286" width="34" height="44" rx="4" fill="url(#pc-warm)" stroke="#17191E" stroke-width="5"/>
    <rect x="440" y="356" width="82" height="46" rx="4" fill="url(#pc-warm)" stroke="#17191E" stroke-width="5"/>
    <line x1="481" y1="356" x2="481" y2="402" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Central Terraced Courtyard & Arched Colonnade -->
  <g id="pc-courtyard">
    <rect x="218" y="244" width="204" height="290" fill="#464D5B" stroke="#17191E" stroke-width="7"/>
    <!-- String Lights over courtyard -->
    <path d="M222 288 Q320 326 418 288" stroke="#17191E" stroke-width="4" fill="none"/>
    <circle cx="256" cy="300" r="7" fill="#D9F04A" stroke="#17191E" stroke-width="3"/>
    <circle cx="298" cy="308" r="7" fill="#FFF5BD" stroke="#17191E" stroke-width="3"/>
    <circle cx="342" cy="308" r="7" fill="#FF6A24" stroke="#17191E" stroke-width="3"/>
    <circle cx="384" cy="300" r="7" fill="#D9F04A" stroke="#17191E" stroke-width="3"/>
    <!-- Welcoming Recruitment / People Board -->
    <rect x="252" y="334" width="136" height="62" rx="6" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>
    <circle cx="284" cy="364" r="12" fill="#FF6A24" stroke="#17191E" stroke-width="3.5"/>
    <circle cx="320" cy="364" r="12" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>
    <circle cx="356" cy="364" r="12" fill="#C94D2B" stroke="#17191E" stroke-width="3.5"/>
    <!-- Three-Arch Ground Colonnade -->
    <path d="M116 534 V464 C116 442 184 442 184 464 V534 Z" fill="url(#pc-warm)" stroke="#17191E" stroke-width="6"/>
    <path d="M242 534 V452 C242 426 398 426 398 452 V534 Z" fill="url(#pc-warm)" stroke="#17191E" stroke-width="7"/>
    <path d="M456 534 V464 C456 442 524 442 524 464 V534 Z" fill="url(#pc-warm)" stroke="#17191E" stroke-width="6"/>
    <line x1="320" y1="432" x2="320" y2="534" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Courtyard Steps -->
  <g id="pc-base">
    <rect x="70" y="532" width="500" height="24" rx="4" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="52" y="556" width="536" height="18" rx="4" fill="#3C424F" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 13. THE MARKET SQUARE — Marketing & Growth OS (prefix: ms)
    // =========================================================================
    {
      id: 'district-13-market-square',
      name: '13 The Market Square (Marketing & Growth OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/market-square/market-square.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/market-square.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/market-square.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 13 The Market Square (Marketing & Growth OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>13 The Market Square — Marketing &amp; Growth OS</title>
  <desc>Electric punk-zine broadcast plaza crowned by triple cantilevered campaign billboards, rooftop megaphone broadcast horns, and glowing Acid Yellow zine kiosks.</desc>
  <defs>
    <linearGradient id="ms-wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#4A505E"/>
      <stop offset="100%" stop-color="#20232A"/>
    </linearGradient>
    <linearGradient id="ms-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BA"/>
      <stop offset="100%" stop-color="#FF9B38"/>
    </linearGradient>
  </defs>

  <!-- Rooftop Steel Truss & Twin Bullhorn Megaphone Masts -->
  <g id="ms-truss">
    <line x1="176" y1="286" x2="176" y2="112" stroke="#17191E" stroke-width="10"/>
    <line x1="464" y1="286" x2="464" y2="124" stroke="#17191E" stroke-width="10"/>
    <line x1="176" y1="286" x2="464" y2="148" stroke="#17191E" stroke-width="6"/>
    <line x1="464" y1="286" x2="176" y2="148" stroke="#17191E" stroke-width="6"/>
    <!-- Left Bullhorn Megaphone -->
    <path d="M168 124 L112 96 L112 152 L168 124 Z" fill="#FF6A24" stroke="#17191E" stroke-width="6" stroke-linejoin="round"/>
    <path d="M92 104 Q78 124 92 144" stroke="#D9F04A" stroke-width="5" stroke-linecap="round"/>
    <!-- Right Bullhorn Megaphone -->
    <path d="M472 136 L528 108 L528 164 L472 136 Z" fill="#D9F04A" stroke="#17191E" stroke-width="6" stroke-linejoin="round"/>
    <path d="M548 116 Q562 136 548 156" stroke="#FF6A24" stroke-width="5" stroke-linecap="round"/>
  </g>

  <!-- Triple Cantilevered Punk-Zine Campaign Billboards -->
  <g id="ms-billboards">
    <!-- Top Tilted Signal Orange Billboard -->
    <g transform="rotate(-3.5 320 170)">
      <rect x="136" y="122" width="368" height="92" rx="6" fill="#FF6A24" stroke="#17191E" stroke-width="8"/>
      <rect x="154" y="138" width="128" height="60" rx="3" fill="#17191E"/>
      <polygon points="178,184 198,150 218,172 242,148 264,184" fill="#D9F04A"/>
      <rect x="302" y="144" width="180" height="20" rx="3" fill="#FAF8F2"/>
      <rect x="302" y="174" width="132" height="16" rx="3" fill="#17191E"/>
    </g>
    <!-- Mid Bone Paper Poster Board -->
    <g transform="rotate(2.2 310 266)">
      <rect x="108" y="226" width="388" height="76" rx="6" fill="#F1EEE6" stroke="#17191E" stroke-width="8"/>
      <rect x="128" y="242" width="150" height="44" rx="4" fill="#C94D2B" stroke="#17191E" stroke-width="4"/>
      <circle cx="332" cy="264" r="20" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
      <rect x="372" y="248" width="104" height="14" rx="3" fill="#17191E"/>
      <rect x="372" y="270" width="76" height="12" rx="3" fill="#FF6A24"/>
    </g>
  </g>

  <!-- Media Studio Base & Glowing Zine Kiosks -->
  <g id="ms-studio">
    <rect x="116" y="308" width="408" height="226" rx="6" fill="url(#ms-wall)" stroke="#17191E" stroke-width="8"/>
    <!-- Acid Yellow Neon-Ink Trim Band -->
    <rect x="104" y="314" width="432" height="18" rx="3" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <!-- Studio Glass Broadcast Windows -->
    <rect x="142" y="352" width="166" height="92" rx="6" fill="url(#ms-glow)" stroke="#17191E" stroke-width="6"/>
    <path d="M164 422 L198 386 L226 406 L278 368" stroke="#17191E" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Right Stacked Poster Kiosk -->
    <rect x="332" y="352" width="166" height="92" rx="6" fill="#17191E" stroke="#17191E" stroke-width="6"/>
    <rect x="346" y="366" width="64" height="64" rx="4" fill="#FF6A24"/>
    <rect x="422" y="366" width="62" height="28" rx="3" fill="#D9F04A"/>
    <rect x="422" y="402" width="62" height="28" rx="3" fill="#F1EEE6"/>
    <!-- Street Entry -->
    <rect x="260" y="462" width="120" height="72" rx="4" fill="url(#ms-glow)" stroke="#17191E" stroke-width="6"/>
    <line x1="320" y1="462" x2="320" y2="534" stroke="#17191E" stroke-width="5"/>
  </g>

  <g id="ms-base">
    <rect x="68" y="532" width="504" height="24" rx="5" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="48" y="556" width="544" height="18" rx="4" fill="#3B404D" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 14. THE COMMERCE HARBOR — Commerce OS (PILOT #2 HERO — prefix: ch)
    // =========================================================================
    {
      id: 'district-14-commerce-harbor',
      name: '14 The Commerce Harbor (Commerce OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/commerce-harbor/commerce-harbor.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/commerce-harbor.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/commerce-harbor.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Hero standalone architectural illustration for Pilot #2 — 14 The Commerce Harbor (Commerce OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>14 The Commerce Harbor — Commerce OS</title>
  <desc>Hero waterfront trade pier featuring corrugated Signal Orange storefront arcades, striped awnings, moored freight barge on shimmering harbor water, lighthouse beacon, and a soaring dockside gantry crane.</desc>
  <defs>
    <linearGradient id="ch-crane" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FF8446"/>
      <stop offset="55%" stop-color="#FF6A24"/>
      <stop offset="100%" stop-color="#C94D2B"/>
    </linearGradient>
    <linearGradient id="ch-shopglow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF6C0"/>
      <stop offset="55%" stop-color="#FFD056"/>
      <stop offset="100%" stop-color="#FF9736"/>
    </linearGradient>
    <linearGradient id="ch-water" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#202633"/>
      <stop offset="100%" stop-color="#12151B"/>
    </linearGradient>
  </defs>

  <!-- Soaring Signal Orange Dockside Gantry Crane -->
  <g id="ch-gantry-crane">
    <!-- Angled lattice crane boom reaching right-to-left over harbor -->
    <polygon points="440,204 114,92 126,120 434,244" fill="url(#ch-crane)" stroke="#17191E" stroke-width="7" stroke-linejoin="round"/>
    <line x1="210" y1="126" x2="226" y2="160" stroke="#17191E" stroke-width="5"/>
    <line x1="292" y1="154" x2="310" y2="194" stroke="#17191E" stroke-width="5"/>
    <line x1="366" y1="180" x2="384" y2="224" stroke="#17191E" stroke-width="5"/>
    <!-- Vertical crane pylon tower -->
    <path d="M402 452 L426 170 H474 L498 452 Z" fill="url(#ch-crane)" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <line x1="418" y1="246" x2="482" y2="246" stroke="#17191E" stroke-width="6"/>
    <line x1="412" y1="322" x2="488" y2="322" stroke="#17191E" stroke-width="6"/>
    <line x1="422" y1="246" x2="486" y2="322" stroke="#17191E" stroke-width="5"/>
    <line x1="478" y1="246" x2="414" y2="322" stroke="#17191E" stroke-width="5"/>
    <!-- Crane operator cab -->
    <rect x="386" y="182" width="114" height="54" rx="6" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <rect x="400" y="194" width="54" height="28" rx="3" fill="url(#ch-shopglow)" stroke="#17191E" stroke-width="4"/>
    <circle cx="450" cy="148" r="10" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <!-- Suspended Cargo Crate on Cable -->
    <line x1="176" y1="126" x2="176" y2="222" stroke="#17191E" stroke-width="5"/>
    <rect x="140" y="220" width="72" height="44" rx="4" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
    <line x1="140" y1="242" x2="212" y2="242" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Harbor Lighthouse Beacon (Right) -->
  <g id="ch-lighthouse">
    <path d="M518 452 L530 278 H566 L578 452 Z" fill="#F1EEE6" stroke="#17191E" stroke-width="7"/>
    <rect x="524" y="330" width="48" height="26" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    <rect x="520" y="392" width="56" height="26" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
    <rect x="524" y="250" width="48" height="28" rx="4" fill="url(#ch-shopglow)" stroke="#17191E" stroke-width="5"/>
    <path d="M520 250 L548 224 L576 250 Z" fill="#C94D2B" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Waterfront Storefront Arcade -->
  <g id="ch-arcade">
    <!-- Corrugated sloped roof -->
    <path d="M74 304 L112 266 H422 L434 304 Z" fill="url(#ch-crane)" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <rect x="86" y="304" width="336" height="156" fill="#3D4352" stroke="#17191E" stroke-width="8"/>
    <!-- Striped Market Awnings -->
    <path d="M74 344 L96 312 H428 L442 344 Z" fill="#FF6A24" stroke="#17191E" stroke-width="6" stroke-linejoin="round"/>
    <path d="M124 312 L114 344 H146 L154 312 Z" fill="#FAF8F2" stroke="#17191E" stroke-width="3.5"/>
    <path d="M196 312 L190 344 H222 L226 312 Z" fill="#FAF8F2" stroke="#17191E" stroke-width="3.5"/>
    <path d="M270 312 L268 344 H300 L300 312 Z" fill="#FAF8F2" stroke="#17191E" stroke-width="3.5"/>
    <path d="M346 312 L348 344 H380 L376 312 Z" fill="#FAF8F2" stroke="#17191E" stroke-width="3.5"/>
    <!-- Three Warm Glowing Storefront Windows & POS Counter -->
    <rect x="106" y="358" width="84" height="74" rx="5" fill="url(#ch-shopglow)" stroke="#17191E" stroke-width="6"/>
    <rect x="208" y="358" width="96" height="98" rx="5" fill="url(#ch-shopglow)" stroke="#17191E" stroke-width="6"/>
    <line x1="256" y1="358" x2="256" y2="456" stroke="#17191E" stroke-width="5"/>
    <rect x="322" y="358" width="80" height="74" rx="5" fill="url(#ch-shopglow)" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Stone Quay Pier & Shimmering Harbor Water + Moored Freight Barge -->
  <g id="ch-waterfront">
    <rect x="54" y="454" width="532" height="28" rx="4" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <!-- Pier pilings -->
    <rect x="84" y="482" width="22" height="36" fill="#464D5B" stroke="#17191E" stroke-width="5"/>
    <rect x="242" y="482" width="22" height="36" fill="#464D5B" stroke="#17191E" stroke-width="5"/>
    <rect x="424" y="482" width="22" height="36" fill="#464D5B" stroke="#17191E" stroke-width="5"/>
    <rect x="536" y="482" width="22" height="36" fill="#464D5B" stroke="#17191E" stroke-width="5"/>
    <!-- Water Basin -->
    <rect x="48" y="504" width="544" height="74" rx="10" fill="url(#ch-water)" stroke="#17191E" stroke-width="7"/>
    <!-- Golden Water Reflection Shimmer Bars -->
    <rect x="114" y="520" width="76" height="8" rx="4" fill="#FFD056" opacity="0.85"/>
    <rect x="218" y="522" width="92" height="8" rx="4" fill="#FF9736" opacity="0.8"/>
    <rect x="140" y="542" width="54" height="7" rx="3.5" fill="#FF6A24" opacity="0.7"/>
    <rect x="242" y="544" width="66" height="7" rx="3.5" fill="#D9F04A" opacity="0.65"/>
    <!-- Moored Freight Barge (Right Foreground) -->
    <path d="M352 518 H530 L512 554 H370 Z" fill="#C94D2B" stroke="#17191E" stroke-width="6" stroke-linejoin="round"/>
    <rect x="378" y="490" width="54" height="28" rx="3" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>
    <rect x="438" y="494" width="44" height="24" rx="3" fill="#F1EEE6" stroke="#17191E" stroke-width="5"/>
    <rect x="486" y="482" width="28" height="36" rx="3" fill="#20232A" stroke="#17191E" stroke-width="5"/>
    <rect x="492" y="490" width="16" height="12" fill="#D9F04A"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 15. THE SERVICE QUARTER — Customer Service OS (prefix: sq)
    // =========================================================================
    {
      id: 'district-15-service-quarter',
      name: '15 The Service Quarter (Customer Service OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/service-quarter/service-quarter.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/service-quarter.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/service-quarter.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 15 The Service Quarter (Customer Service OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>15 The Service Quarter — Customer Service OS</title>
  <desc>Warm rounded-corner civic dispatch and care station with curved Signal Orange visor awnings, glowing concierge windows, and a rooftop circular SLA beacon clock.</desc>
  <defs>
    <linearGradient id="sq-wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#606775"/>
      <stop offset="100%" stop-color="#343A47"/>
    </linearGradient>
    <linearGradient id="sq-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BD"/>
      <stop offset="100%" stop-color="#FFA03B"/>
    </linearGradient>
  </defs>

  <!-- Rooftop Circular SLA Beacon Clock -->
  <g id="sq-beacon">
    <rect x="296" y="198" width="48" height="46" fill="#464D5B" stroke="#17191E" stroke-width="7"/>
    <circle cx="320" cy="146" r="64" fill="#20232A" stroke="#17191E" stroke-width="8"/>
    <circle cx="320" cy="146" r="48" fill="#F1EEE6" stroke="#FF6A24" stroke-width="6"/>
    <path d="M320 104 A42 42 0 1 1 284 166" stroke="#D9F04A" stroke-width="8" stroke-linecap="round"/>
    <line x1="320" y1="146" x2="320" y2="116" stroke="#17191E" stroke-width="6" stroke-linecap="round"/>
    <line x1="320" y1="146" x2="346" y2="156" stroke="#FF6A24" stroke-width="5" stroke-linecap="round"/>
    <circle cx="320" cy="146" r="7" fill="#17191E"/>
  </g>

  <!-- Rounded-Corner Two-Story Civic Care Hub -->
  <g id="sq-body">
    <rect x="116" y="242" width="408" height="292" rx="44" fill="url(#sq-wall)" stroke="#17191E" stroke-width="8"/>
    <!-- Sweeping Horizontal Signal Orange Visor Awnings -->
    <rect x="86" y="244" width="468" height="32" rx="16" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
    <rect x="82" y="384" width="476" height="26" rx="13" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
    <!-- Upper Concierge Panoramic Glass -->
    <rect x="148" y="294" width="344" height="72" rx="18" fill="url(#sq-glow)" stroke="#17191E" stroke-width="6"/>
    <line x1="234" y1="294" x2="234" y2="366" stroke="#17191E" stroke-width="5"/>
    <line x1="320" y1="294" x2="320" y2="366" stroke="#17191E" stroke-width="5"/>
    <line x1="406" y1="294" x2="406" y2="366" stroke="#17191E" stroke-width="5"/>
    <!-- Ground Dispatch Bays & Care Entry -->
    <rect x="144" y="428" width="96" height="106" rx="10" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <rect x="158" y="444" width="68" height="44" rx="5" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
    <rect x="262" y="428" width="116" height="106" rx="10" fill="url(#sq-glow)" stroke="#17191E" stroke-width="6"/>
    <line x1="320" y1="428" x2="320" y2="534" stroke="#17191E" stroke-width="5"/>
    <rect x="400" y="428" width="96" height="106" rx="10" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <rect x="414" y="444" width="68" height="44" rx="5" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
  </g>

  <g id="sq-base">
    <rect x="64" y="532" width="512" height="24" rx="8" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="48" y="556" width="544" height="18" rx="6" fill="#3B404D" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 16. THE SUPPLY YARD — Supply Chain OS (prefix: sy)
    // =========================================================================
    {
      id: 'district-16-supply-yard',
      name: '16 The Supply Yard (Supply Chain OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/supply-yard/supply-yard.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/supply-yard.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/supply-yard.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 16 The Supply Yard (Supply Chain OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>16 The Supply Yard — Supply Chain OS</title>
  <desc>Intermodal rail freight warehouse with sawtooth steel roofs, stacked Signal Orange and Rust shipping containers, and a tall overhead straddle rail gantry crane.</desc>
  <defs>
    <linearGradient id="sy-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF4B8"/>
      <stop offset="100%" stop-color="#FF9A3C"/>
    </linearGradient>
  </defs>

  <!-- Overhead Straddle Rail Crane -->
  <g id="sy-straddle-crane">
    <rect x="78" y="128" width="484" height="36" rx="5" fill="#FF6A24" stroke="#17191E" stroke-width="8"/>
    <path d="M116 128 L142 164 M168 128 L194 164 M220 128 L246 164 M394 128 L420 164 M446 128 L472 164 M498 128 L524 164" stroke="#17191E" stroke-width="6"/>
    <!-- Left & Right Gantry Legs -->
    <path d="M104 164 L82 534 H116 L136 164 Z" fill="#C94D2B" stroke="#17191E" stroke-width="7"/>
    <path d="M536 164 L558 534 H524 L504 164 Z" fill="#C94D2B" stroke="#17191E" stroke-width="7"/>
    <!-- Hoist Trolley & Container Spread -->
    <rect x="274" y="164" width="92" height="34" rx="4" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <rect x="290" y="172" width="60" height="16" rx="2" fill="#D9F04A"/>
    <line x1="296" y1="198" x2="296" y2="254" stroke="#17191E" stroke-width="5"/>
    <line x1="344" y1="198" x2="344" y2="254" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Sawtooth Freight Warehouse (Background) -->
  <g id="sy-warehouse">
    <polygon points="134,316 134,242 254,316 254,242 374,316 374,242 494,316 494,458 134,458" fill="#464D5B" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <rect x="160" y="336" width="96" height="44" rx="4" fill="url(#sy-glow)" stroke="#17191E" stroke-width="5"/>
    <rect x="276" y="336" width="96" height="44" rx="4" fill="url(#sy-glow)" stroke="#17191E" stroke-width="5"/>
    <rect x="392" y="336" width="80" height="44" rx="4" fill="url(#sy-glow)" stroke="#17191E" stroke-width="5"/>
  </g>

  <!-- Stacked Intermodal Shipping Containers -->
  <g id="sy-containers">
    <!-- Bottom Left Signal Orange Container -->
    <rect x="134" y="454" width="176" height="80" rx="4" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
    <line x1="162" y1="454" x2="162" y2="534" stroke="#17191E" stroke-width="4"/>
    <line x1="190" y1="454" x2="190" y2="534" stroke="#17191E" stroke-width="4"/>
    <line x1="218" y1="454" x2="218" y2="534" stroke="#17191E" stroke-width="4"/>
    <line x1="246" y1="454" x2="246" y2="534" stroke="#17191E" stroke-width="4"/>
    <line x1="274" y1="454" x2="274" y2="534" stroke="#17191E" stroke-width="4"/>

    <!-- Bottom Right Slate Container -->
    <rect x="328" y="454" width="176" height="80" rx="4" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <rect x="348" y="472" width="60" height="22" rx="3" fill="#D9F04A"/>
    <line x1="428" y1="454" x2="428" y2="534" stroke="#81858D" stroke-width="4"/>
    <line x1="456" y1="454" x2="456" y2="534" stroke="#81858D" stroke-width="4"/>
    <line x1="484" y1="454" x2="484" y2="534" stroke="#81858D" stroke-width="4"/>

    <!-- Top Stacked Rust Container -->
    <rect x="234" y="378" width="172" height="76" rx="4" fill="#C94D2B" stroke="#17191E" stroke-width="7"/>
    <line x1="264" y1="378" x2="264" y2="454" stroke="#17191E" stroke-width="4"/>
    <line x1="294" y1="378" x2="294" y2="454" stroke="#17191E" stroke-width="4"/>
    <line x1="324" y1="378" x2="324" y2="454" stroke="#17191E" stroke-width="4"/>
    <line x1="354" y1="378" x2="354" y2="454" stroke="#17191E" stroke-width="4"/>
    <line x1="384" y1="378" x2="384" y2="454" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Freight Rail Bed -->
  <g id="sy-rails">
    <rect x="52" y="532" width="536" height="22" rx="4" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="44" y="554" width="552" height="20" rx="4" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <rect x="96" y="560" width="448" height="8" rx="3" fill="#D9F04A"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 17. THE PRODUCT FOUNDRY — Product OS (prefix: pf)
    // =========================================================================
    {
      id: 'district-17-product-foundry',
      name: '17 The Product Foundry (Product OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/product-foundry/product-foundry.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/product-foundry.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/product-foundry.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 17 The Product Foundry (Product OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>17 The Product Foundry — Product OS</title>
  <desc>Expressive drafting studio loft with angled sawtooth north-light skylight, glowing conical Signal Orange idea-forge flue chimney, and cantilevered glass blueprint projection bay.</desc>
  <defs>
    <linearGradient id="pf-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BA"/>
      <stop offset="60%" stop-color="#FFCA4B"/>
      <stop offset="100%" stop-color="#FF882E"/>
    </linearGradient>
    <linearGradient id="pf-flue" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FF6A24"/>
      <stop offset="100%" stop-color="#C94D2B"/>
    </linearGradient>
  </defs>

  <!-- Conical Idea-Forge Flue Chimney -->
  <g id="pf-flue-chimney">
    <path d="M424 316 L448 108 H496 L520 316 Z" fill="url(#pf-flue)" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <rect x="438" y="96" width="68" height="22" rx="5" fill="#20232A" stroke="#17191E" stroke-width="6"/>
    <circle cx="472" cy="72" r="14" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
    <circle cx="500" cy="54" r="9" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
  </g>

  <!-- Angled Sawtooth North-Light Skylight Loft -->
  <g id="pf-loft">
    <path d="M112 284 L182 162 L396 240 L424 284 Z" fill="#FF6A24" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <!-- Skylight glazing -->
    <polygon points="184,180 374,248 184,264" fill="url(#pf-glow)" stroke="#17191E" stroke-width="6"/>
    <line x1="244" y1="202" x2="244" y2="258" stroke="#17191E" stroke-width="4"/>
    <line x1="306" y1="224" x2="306" y2="254" stroke="#17191E" stroke-width="4"/>
    <!-- Main Brick & Steel Studio Body -->
    <rect x="112" y="280" width="408" height="254" fill="#464D5B" stroke="#17191E" stroke-width="8"/>
  </g>

  <!-- Cantilevered Glass Blueprint Projection Bay -->
  <g id="pf-blueprint-bay">
    <rect x="74" y="316" width="276" height="128" rx="8" fill="#20232A" stroke="#17191E" stroke-width="8"/>
    <rect x="90" y="332" width="244" height="96" rx="4" fill="#17191E" stroke="#D9F04A" stroke-width="4"/>
    <!-- Wireframe Blueprint Grid + Product Spec Schematic -->
    <path d="M130 332 V428 M170 332 V428 M210 332 V428 M250 332 V428 M290 332 V428 M90 364 H334 M90 396 H334" stroke="#343A47" stroke-width="2"/>
    <rect x="110" y="348" width="94" height="62" rx="4" fill="none" stroke="#D9F04A" stroke-width="4"/>
    <circle cx="268" cy="378" r="24" fill="none" stroke="#FF6A24" stroke-width="5"/>
    <line x1="204" y1="378" x2="244" y2="378" stroke="#FAF8F2" stroke-width="4"/>

    <!-- Right Pinned Prototype Wall & Studio Doors -->
    <rect x="376" y="324" width="118" height="98" rx="5" fill="url(#pf-glow)" stroke="#17191E" stroke-width="6"/>
    <rect x="394" y="342" width="36" height="28" rx="2" fill="#FAF8F2" stroke="#17191E" stroke-width="3.5"/>
    <rect x="440" y="342" width="36" height="28" rx="2" fill="#FF6A24" stroke="#17191E" stroke-width="3.5"/>
    <rect x="394" y="380" width="82" height="26" rx="2" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>

    <rect x="268" y="458" width="112" height="76" rx="4" fill="url(#pf-glow)" stroke="#17191E" stroke-width="6"/>
    <line x1="324" y1="458" x2="324" y2="534" stroke="#17191E" stroke-width="5"/>
  </g>

  <g id="pf-base">
    <rect x="64" y="532" width="512" height="24" rx="4" fill="#81858D" stroke="#17191E" stroke-width="7"/>
    <rect x="48" y="556" width="544" height="18" rx="4" fill="#363B47" stroke="#17191E" stroke-width="7"/>
  </g>
</svg>`,
    },

    // =========================================================================
    // 18. THE TOWN SQUARE — Communication OS (prefix: ts)
    // =========================================================================
    {
      id: 'district-18-town-square',
      name: '18 The Town Square (Communication OS)',
      category: 'illustrations-districts',
      srcRelPath: 'src/assets/illustrations/districts/town-square/town-square.svg',
      publicSvgRelPath: 'public/assets/illustrations/districts/town-square.svg',
      publicPngRelPath: 'public/assets/illustrations/districts/town-square.png',
      pngWidth: 1600,
      pngHeight: 1600,
      viewBox: '0 0 640 640',
      intendedUse: 'Standalone architectural illustration for 18 The Town Square (Communication OS)',
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" fill="none">
  <title>18 The Town Square — Communication OS</title>
  <desc>Circular civic amphitheater plaza anchored by an illuminated octagonal clock-and-broadcast spire pavilion, warm community notice boards, and radial lantern garlands.</desc>
  <defs>
    <linearGradient id="ts-roof" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FF8142"/>
      <stop offset="100%" stop-color="#C94D2B"/>
    </linearGradient>
    <linearGradient id="ts-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFF5BD"/>
      <stop offset="100%" stop-color="#FF9C38"/>
    </linearGradient>
  </defs>

  <!-- Central Octagonal Clock & Broadcast Spire Pavilion -->
  <g id="ts-spire">
    <line x1="320" y1="74" x2="320" y2="128" stroke="#17191E" stroke-width="8" stroke-linecap="round"/>
    <circle cx="320" cy="70" r="10" fill="#D9F04A" stroke="#17191E" stroke-width="4.5"/>
    <path d="M236 226 L320 116 L404 226 Z" fill="url(#ts-roof)" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
    <rect x="252" y="224" width="136" height="170" fill="#464D5B" stroke="#17191E" stroke-width="8"/>
    <!-- Civic Clock Face -->
    <circle cx="320" cy="278" r="34" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>
    <path d="M320 278 V258 M320 278 L336 286" stroke="#FF6A24" stroke-width="5" stroke-linecap="round"/>
    <!-- Warm Broadcast Arch -->
    <path d="M276 394 V348 C276 326 364 326 364 348 V394 Z" fill="url(#ts-glow)" stroke="#17191E" stroke-width="6"/>
  </g>

  <!-- Radial Lantern Garlands Stretching to Side Kiosks -->
  <g id="ts-garlands">
    <path d="M252 248 Q166 296 106 334" stroke="#17191E" stroke-width="4.5" fill="none"/>
    <path d="M388 248 Q474 296 534 334" stroke="#17191E" stroke-width="4.5" fill="none"/>
    <circle cx="204" cy="278" r="8" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>
    <circle cx="154" cy="306" r="8" fill="#FF6A24" stroke="#17191E" stroke-width="3.5"/>
    <circle cx="436" cy="278" r="8" fill="#D9F04A" stroke="#17191E" stroke-width="3.5"/>
    <circle cx="486" cy="306" r="8" fill="#FF6A24" stroke="#17191E" stroke-width="3.5"/>
  </g>

  <!-- Left & Right Curved Community Notice Walls & Cafe Kiosks -->
  <g id="ts-kiosks">
    <path d="M74 360 L98 332 H202 L214 360 Z" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <rect x="86" y="360" width="118" height="122" rx="6" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <rect x="102" y="378" width="86" height="62" rx="4" fill="#F1EEE6" stroke="#17191E" stroke-width="4.5"/>
    <rect x="114" y="392" width="62" height="10" rx="2" fill="#FF6A24"/>
    <rect x="114" y="410" width="44" height="10" rx="2" fill="#17191E"/>

    <path d="M426 360 L438 332 H542 L566 360 Z" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>
    <rect x="436" y="360" width="118" height="122" rx="6" fill="#20232A" stroke="#17191E" stroke-width="7"/>
    <rect x="452" y="378" width="86" height="62" rx="4" fill="url(#ts-glow)" stroke="#17191E" stroke-width="4.5"/>
  </g>

  <!-- Stepped Circular Amphitheater Plaza -->
  <g id="ts-amphitheater">
    <ellipse cx="320" cy="492" rx="258" ry="56" fill="#525866" stroke="#17191E" stroke-width="8"/>
    <ellipse cx="320" cy="482" rx="212" ry="42" fill="#81858D" stroke="#17191E" stroke-width="6"/>
    <ellipse cx="320" cy="474" rx="146" ry="26" fill="#F1EEE6" stroke="#17191E" stroke-width="5"/>
    <ellipse cx="320" cy="474" rx="58" ry="12" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>
  </g>
</svg>`,
    },
  ];
}
