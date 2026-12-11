import type { SvgAssetSpec } from './branding';

export function buildCharacterAndEnvAssets(): SvgAssetSpec[] {
  const assets: SvgAssetSpec[] = [];

  // =========================================================================
  // 5 ORIGINAL CRAFT VECTOR CHARACTERS (512x512 -> 1024x1024 transparent PNG)
  // =========================================================================
  assets.push({
    id: 'char-rocksoul',
    name: 'Rocksoul (The Operator)',
    category: 'illustrations-characters',
    srcRelPath: 'src/assets/illustrations/characters/rocksoul.svg',
    publicSvgRelPath: 'public/assets/illustrations/characters/rocksoul.svg',
    publicPngRelPath: 'public/assets/illustrations/characters/rocksoul.png',
    pngWidth: 1024,
    pngHeight: 1024,
    viewBox: '0 0 512 512',
    intendedUse: 'CRAFT lead operator mascot character with brass goggles and crown sleeve patch',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <title>Rocksoul — The Operator</title>
  <desc>Original CRAFT operator character with spiky magenta-coral hair, industrial brass goggles, cheek bandage, and dark jacket carrying the CRAFT crown patch.</desc>
  <!-- Spiky Hair Silhouette Back -->
  <path d="M104 282 L68 232 L114 210 L86 154 L148 148 L162 96 L232 112 L292 84 L334 128 L394 124 L378 182 L426 218 L384 264 L416 324 L344 332 L134 332 Z"
    fill="#E85A8F" stroke="#17191E" stroke-width="10" stroke-linejoin="round"/>
  <!-- Jacket & Shoulders -->
  <path d="M112 468 L142 332 H370 L402 468 Z" fill="#20232A" stroke="#17191E" stroke-width="10" stroke-linejoin="round"/>
  <path d="M174 332 L256 392 L338 332" fill="#FF6A24" stroke="#17191E" stroke-width="9" stroke-linejoin="round"/>
  <!-- Shoulder Crown Patch -->
  <rect x="132" y="380" width="58" height="48" rx="6" fill="#F1EEE6" stroke="#17191E" stroke-width="6"/>
  <path d="M142 416 L146 392 L156 404 L161 388 L166 404 L176 392 L180 416 Z" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>
  <!-- Face -->
  <path d="M168 206 C168 156 344 156 344 206 V278 C344 328 298 354 256 354 C214 354 168 328 168 278 Z"
    fill="#F7DEC8" stroke="#17191E" stroke-width="10"/>
  <!-- Bangs -->
  <path d="M152 214 L194 176 L210 232 L256 172 L278 236 L326 176 L356 226 L342 152 L170 152 Z"
    fill="#F26A9C" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/>
  <!-- Brass Industrial Goggles -->
  <rect x="148" y="114" width="216" height="62" rx="18" fill="#5D6472" stroke="#17191E" stroke-width="9"/>
  <circle cx="206" cy="145" r="32" fill="#20232A" stroke="#17191E" stroke-width="8"/>
  <circle cx="206" cy="145" r="20" fill="#81858D" stroke="#FAF8F2" stroke-width="4"/>
  <circle cx="306" cy="145" r="32" fill="#20232A" stroke="#17191E" stroke-width="8"/>
  <circle cx="306" cy="145" r="20" fill="#81858D" stroke="#FAF8F2" stroke-width="4"/>
  <!-- Confident Eyes, Bandage, Smirk -->
  <path d="M196 254 H232" stroke="#17191E" stroke-width="9" stroke-linecap="round"/>
  <circle cx="216" cy="268" r="10" fill="#17191E"/>
  <path d="M280 254 H316" stroke="#17191E" stroke-width="9" stroke-linecap="round"/>
  <circle cx="298" cy="268" r="10" fill="#17191E"/>
  <rect x="184" y="294" width="38" height="16" rx="4" transform="rotate(-14 203 302)" fill="#FAF8F2" stroke="#17191E" stroke-width="4.5"/>
  <path d="M236 312 Q264 326 292 308" stroke="#17191E" stroke-width="7" stroke-linecap="round" fill="none"/>
</svg>`,
  });

  assets.push({
    id: 'char-muthenroshi',
    name: 'Muthenroshi (The Mentor)',
    category: 'illustrations-characters',
    srcRelPath: 'src/assets/illustrations/characters/muthenroshi.svg',
    publicSvgRelPath: 'public/assets/illustrations/characters/muthenroshi.svg',
    publicPngRelPath: 'public/assets/illustrations/characters/muthenroshi.png',
    pngWidth: 1024,
    pngHeight: 1024,
    viewBox: '0 0 512 512',
    intendedUse: 'CRAFT veteran engineering mentor character with goggles and white beard',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <title>Muthenroshi — The Mentor</title>
  <desc>Veteran CRAFT engineering mentor with knitted beanie, round workshop spectacles, sweeping white beard, and Signal Orange jacket.</desc>
  <!-- Jacket -->
  <path d="M104 468 L138 338 H374 L408 468 Z" fill="#FF6A24" stroke="#17191E" stroke-width="10" stroke-linejoin="round"/>
  <path d="M202 342 H310 V468 H202 Z" fill="#20232A" stroke="#17191E" stroke-width="8"/>
  <!-- Knit Beanie -->
  <path d="M154 208 C154 114 358 114 358 208 Z" fill="#464D5B" stroke="#17191E" stroke-width="10"/>
  <rect x="142" y="184" width="228" height="36" rx="14" fill="#81858D" stroke="#17191E" stroke-width="8"/>
  <!-- Head & Full White Beard -->
  <rect x="172" y="214" width="168" height="128" rx="44" fill="#F2D2B6" stroke="#17191E" stroke-width="9"/>
  <path d="M158 286 C158 378 214 416 256 416 C298 416 354 378 354 286 C322 308 294 294 256 294 C218 294 190 308 158 286 Z"
    fill="#FAF8F2" stroke="#17191E" stroke-width="10" stroke-linejoin="round"/>
  <!-- Round Glasses -->
  <circle cx="216" cy="256" r="28" fill="#FAF8F2" stroke="#17191E" stroke-width="8"/>
  <circle cx="296" cy="256" r="28" fill="#FAF8F2" stroke="#17191E" stroke-width="8"/>
  <line x1="244" y1="256" x2="268" y2="256" stroke="#17191E" stroke-width="8"/>
  <circle cx="218" cy="256" r="8" fill="#17191E"/>
  <circle cx="294" cy="256" r="8" fill="#17191E"/>
  <!-- Mustache -->
  <path d="M214 304 Q256 286 298 304" stroke="#17191E" stroke-width="7" stroke-linecap="round"/>
</svg>`,
  });

  assets.push({
    id: 'char-craft-bot',
    name: 'Craft-Bot (The Assistant)',
    category: 'illustrations-characters',
    srcRelPath: 'src/assets/illustrations/characters/craft-bot.svg',
    publicSvgRelPath: 'public/assets/illustrations/characters/craft-bot.svg',
    publicPngRelPath: 'public/assets/illustrations/characters/craft-bot.png',
    pngWidth: 1024,
    pngHeight: 1024,
    viewBox: '0 0 512 512',
    intendedUse: 'CRAFT AI agent mascot with CRT visor, Acid Yellow expression, and orange crown',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <title>Craft-Bot — The Assistant</title>
  <desc>Friendly CRAFT autonomous agent bot with CRT monitor head, glowing Acid Yellow eyes, mini Signal Orange crown, and industrial chassis.</desc>
  <!-- Mini Crown on Head -->
  <path d="M196 144 L208 88 L240 116 L256 76 L272 116 L304 88 L316 144 Z"
    fill="#FF6A24" stroke="#17191E" stroke-width="9" stroke-linejoin="miter"/>
  <!-- Side Ear Pods -->
  <rect x="86" y="204" width="38" height="72" rx="12" fill="#81858D" stroke="#17191E" stroke-width="9"/>
  <rect x="388" y="204" width="38" height="72" rx="12" fill="#81858D" stroke="#17191E" stroke-width="9"/>
  <!-- CRT Head -->
  <rect x="116" y="138" width="280" height="202" rx="34" fill="#F1EEE6" stroke="#17191E" stroke-width="11"/>
  <rect x="148" y="170" width="216" height="138" rx="20" fill="#17191E" stroke="#FF6A24" stroke-width="6"/>
  <!-- Acid Yellow Expressive Face -->
  <rect x="192" y="214" width="26" height="36" rx="12" fill="#D9F04A"/>
  <rect x="294" y="214" width="26" height="36" rx="12" fill="#D9F04A"/>
  <path d="M224 274 Q256 296 288 274" stroke="#D9F04A" stroke-width="8" stroke-linecap="round" fill="none"/>
  <!-- Body Chassis -->
  <rect x="164" y="352" width="184" height="114" rx="24" fill="#F1EEE6" stroke="#17191E" stroke-width="10"/>
  <rect x="206" y="382" width="100" height="58" rx="10" fill="#20232A" stroke="#17191E" stroke-width="6"/>
  <path d="M228 424 L234 398 L248 412 L256 394 L264 412 L278 398 L284 424 Z" fill="#FF6A24"/>
</svg>`,
  });

  assets.push({
    id: 'char-craft-cat',
    name: 'Craft-Cat (The Observer)',
    category: 'illustrations-characters',
    srcRelPath: 'src/assets/illustrations/characters/craft-cat.svg',
    publicSvgRelPath: 'public/assets/illustrations/characters/craft-cat.svg',
    publicPngRelPath: 'public/assets/illustrations/characters/craft-cat.png',
    pngWidth: 1024,
    pngHeight: 1024,
    viewBox: '0 0 512 512',
    intendedUse: 'CRAFT black cat observer mascot found across roofs, archives, and portal gates',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <title>Craft-Cat — The Observer</title>
  <desc>Sleek Graphite Ink CRAFT studio cat with glowing Acid Yellow eyes, curled tail, and floating orange crown emblem.</desc>
  <!-- Floating Crown Accent -->
  <path d="M308 118 L322 68 L350 96 L368 58 L384 96 L412 68 L424 118 Z"
    fill="#FF6A24" stroke="#17191E" stroke-width="8" stroke-linejoin="miter"/>
  <!-- Curled Tail -->
  <path d="M342 426 C428 426 446 332 396 312 C366 300 356 332 378 346"
    stroke="#17191E" stroke-width="32" stroke-linecap="round" fill="none"/>
  <path d="M342 426 C428 426 446 332 396 312 C366 300 356 332 378 346"
    stroke="#252932" stroke-width="18" stroke-linecap="round" fill="none"/>
  <!-- Sitting Body -->
  <ellipse cx="248" cy="378" rx="92" ry="88" fill="#17191E" stroke="#F1EEE6" stroke-width="6"/>
  <!-- Head & Ears -->
  <path d="M148 228 L162 122 L222 178 H274 L334 122 L348 228 C348 286 304 316 248 316 C192 316 148 286 148 228 Z"
    fill="#17191E" stroke="#F1EEE6" stroke-width="6" stroke-linejoin="round"/>
  <path d="M174 196 L180 152 L212 184 Z M322 196 L316 152 L284 184 Z" fill="#C94D2B"/>
  <!-- Bright Acid Yellow Eyes -->
  <circle cx="206" cy="238" r="24" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
  <ellipse cx="206" cy="238" rx="7" ry="16" fill="#17191E"/>
  <circle cx="290" cy="238" r="24" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
  <ellipse cx="290" cy="238" rx="7" ry="16" fill="#17191E"/>
  <!-- Nose & Whiskers -->
  <polygon points="238,268 258,268 248,280" fill="#FF6A24"/>
  <path d="M108 256 H162 M112 276 H162 M334 256 H388 M334 276 H384" stroke="#F1EEE6" stroke-width="6" stroke-linecap="round"/>
  <!-- Collar & Crown Tag -->
  <path d="M188 320 Q248 342 308 320" stroke="#FF6A24" stroke-width="14" stroke-linecap="round"/>
  <circle cx="248" cy="342" r="14" fill="#D9F04A" stroke="#17191E" stroke-width="5"/>
</svg>`,
  });

  assets.push({
    id: 'char-rocks-mascot',
    name: 'Rocks (The Mascot)',
    category: 'illustrations-characters',
    srcRelPath: 'src/assets/illustrations/characters/rocks-mascot.svg',
    publicSvgRelPath: 'public/assets/illustrations/characters/rocks-mascot.svg',
    publicPngRelPath: 'public/assets/illustrations/characters/rocks-mascot.png',
    pngWidth: 1024,
    pngHeight: 1024,
    viewBox: '0 0 512 512',
    intendedUse: 'Energetic CRAFT builder mascot for onboarding, empty states, and zine stickers',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <title>Rocks — The Mascot</title>
  <desc>Energetic CRAFT workshop apprentice mascot in Signal Orange hoodie with spiked ink hair and floating crown spark.</desc>
  <!-- Floating Orange Crown Spark -->
  <path d="M294 114 L306 72 L332 96 L346 64 L360 96 L386 72 L396 114 Z" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
  <!-- Hoodie -->
  <path d="M132 468 L164 338 H348 L380 468 Z" fill="#FF6A24" stroke="#17191E" stroke-width="10" stroke-linejoin="round"/>
  <path d="M206 340 L256 384 L306 340" stroke="#17191E" stroke-width="8" fill="#FAF8F2"/>
  <!-- Spiked Hair -->
  <path d="M148 242 L134 176 L186 172 L208 118 L260 156 L308 124 L328 176 L376 184 L356 248 Z"
    fill="#17191E" stroke="#17191E" stroke-width="10" stroke-linejoin="round"/>
  <!-- Face -->
  <circle cx="256" cy="254" r="88" fill="#F7DEC8" stroke="#17191E" stroke-width="10"/>
  <path d="M174 220 L214 186 L246 218 L286 184 L336 222 L322 162 L188 162 Z" fill="#17191E"/>
  <!-- Big Cheerful Eyes & Grin -->
  <circle cx="222" cy="258" r="14" fill="#17191E"/>
  <circle cx="218" cy="254" r="5" fill="#FAF8F2"/>
  <circle cx="290" cy="258" r="14" fill="#17191E"/>
  <circle cx="286" cy="254" r="5" fill="#FAF8F2"/>
  <path d="M226 294 Q256 322 286 294 Z" fill="#FAF8F2" stroke="#17191E" stroke-width="6"/>
</svg>`,
  });

  // =========================================================================
  // 16 REUSABLE ENVIRONMENTAL & MECHANICAL WORLD PROPS
  // =========================================================================
  const envSpecs: Array<{ slug: string; name: string; desc: string; body: string }> = [
    {
      slug: 'bridge-arch',
      name: 'Stone Viaduct Bridge',
      desc: 'Modular arched stone viaduct connecting CRAFT districts across gorges.',
      body: `<path d="M16 116 H304 V232 H260 A46 46 0 0 0 168 232 H152 A46 46 0 0 0 60 232 H16 Z" fill="#5D6472" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/><rect x="12" y="96" width="296" height="24" fill="#81858D" stroke="#17191E" stroke-width="7"/><line x1="20" y1="90" x2="300" y2="90" stroke="#D9F04A" stroke-width="5"/>`,
    },
    {
      slug: 'road-segment',
      name: 'Industrial Walkway Road',
      desc: 'Elevated steel-and-stone walkway segment with dashed Acid Yellow centerline.',
      body: `<path d="M18 196 L92 124 H302 L228 196 Z" fill="#3E4452" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/><path d="M18 196 H228 V224 H18 Z" fill="#20232A" stroke="#17191E" stroke-width="7"/><line x1="76" y1="160" x2="246" y2="160" stroke="#D9F04A" stroke-width="7" stroke-dasharray="22 14"/>`,
    },
    {
      slug: 'stone-stairs',
      name: 'Industrial Steel & Stone Stairs',
      desc: 'Modular ascending staircase with Signal Orange handrail.',
      body: `<path d="M52 252 H268 V96 H216 V136 H164 V176 H112 V216 H52 Z" fill="#687080" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/><path d="M56 176 L236 64 M98 150 V214 M168 106 V174 M236 64 V134" stroke="#FF6A24" stroke-width="9" stroke-linecap="round"/>`,
    },
    {
      slug: 'platform-deck',
      name: 'Cantilevered Platform Deck',
      desc: 'Riveted industrial metal platform deck with diagonal truss supports.',
      body: `<rect x="26" y="102" width="268" height="34" rx="4" fill="#5D6472" stroke="#17191E" stroke-width="8"/><path d="M46 136 V246 M274 136 V246 M46 136 L146 218 M274 136 L174 218" stroke="#17191E" stroke-width="10"/><rect x="34" y="110" width="252" height="10" fill="#FF6A24"/>`,
    },
    {
      slug: 'industrial-railing',
      name: 'Safety Hazard Railing',
      desc: 'Modular industrial safety barricade with yellow-black caution bar.',
      body: `<rect x="32" y="114" width="256" height="44" rx="4" fill="#D9F04A" stroke="#17191E" stroke-width="8"/><path d="M62 114 L94 158 M114 114 L146 158 M166 114 L198 158 M218 114 L250 158" stroke="#17191E" stroke-width="16"/><rect x="52" y="158" width="20" height="86" fill="#464D5B" stroke="#17191E" stroke-width="7"/><rect x="248" y="158" width="20" height="86" fill="#464D5B" stroke="#17191E" stroke-width="7"/><rect x="38" y="236" width="48" height="14" fill="#20232A" stroke="#17191E" stroke-width="6"/><rect x="234" y="236" width="48" height="14" fill="#20232A" stroke="#17191E" stroke-width="6"/>`,
    },
    {
      slug: 'street-lamp',
      name: 'Underground Street Lantern',
      desc: 'Iron post street lamp glowing with Acid Yellow glass.',
      body: `<rect x="148" y="112" width="24" height="164" fill="#3E4452" stroke="#17191E" stroke-width="7"/><rect x="128" y="264" width="64" height="22" rx="4" fill="#5D6472" stroke="#17191E" stroke-width="7"/><rect x="132" y="64" width="56" height="52" rx="6" fill="#D9F04A" stroke="#17191E" stroke-width="7"/><polygon points="118,64 202,64 160,34" fill="#FF6A24" stroke="#17191E" stroke-width="7" stroke-linejoin="round"/>`,
    },
    {
      slug: 'signal-light',
      name: 'District Signal Beacon',
      desc: 'Three-lamp industrial traffic and status signal light.',
      body: `<rect x="116" y="40" width="88" height="206" rx="14" fill="#20232A" stroke="#17191E" stroke-width="8"/><circle cx="160" cy="88" r="22" fill="#C94D2B" stroke="#17191E" stroke-width="6"/><circle cx="160" cy="144" r="22" fill="#FF6A24" stroke="#17191E" stroke-width="6"/><circle cx="160" cy="200" r="22" fill="#D9F04A" stroke="#17191E" stroke-width="6"/><rect x="148" y="246" width="24" height="44" fill="#5D6472" stroke="#17191E" stroke-width="7"/>`,
    },
    {
      slug: 'conduit-pipe',
      name: 'Riveted Orange Conduit Pipe',
      desc: 'Modular industrial bent conduit pipe with bolted flange couplings.',
      body: `<path d="M52 224 H188 V92 H268" fill="none" stroke="#17191E" stroke-width="48" stroke-linejoin="round"/><path d="M52 224 H188 V92 H268" fill="none" stroke="#FF6A24" stroke-width="30" stroke-linejoin="round"/><rect x="94" y="192" width="18" height="64" rx="4" fill="#81858D" stroke="#17191E" stroke-width="6"/><rect x="156" y="138" width="64" height="18" rx="4" fill="#81858D" stroke="#17191E" stroke-width="6"/>`,
    },
    {
      slug: 'overhead-cable',
      name: 'Suspended Power Cable & Pole',
      desc: 'Industrial utility pole carrying catenary power and signal cables.',
      body: `<rect x="148" y="48" width="24" height="232" fill="#5D6472" stroke="#17191E" stroke-width="7"/><rect x="92" y="78" width="136" height="16" fill="#464D5B" stroke="#17191E" stroke-width="6"/><path d="M16 116 Q88 154 114 94 M206 94 Q256 154 304 116" stroke="#17191E" stroke-width="6" fill="none"/><circle cx="114" cy="74" r="7" fill="#D9F04A" stroke="#17191E" stroke-width="4"/><circle cx="206" cy="74" r="7" fill="#FF6A24" stroke="#17191E" stroke-width="4"/>`,
    },
    {
      slug: 'dish-antenna',
      name: 'Parabolic Relay Dish',
      desc: 'Standalone ground-mounted satellite relay dish.',
      body: `<rect x="132" y="218" width="56" height="58" fill="#5D6472" stroke="#17191E" stroke-width="7"/><g transform="translate(160, 146) rotate(-28)"><ellipse cx="0" cy="0" rx="86" ry="38" fill="#F1EEE6" stroke="#17191E" stroke-width="8"/><ellipse cx="0" cy="-4" rx="60" ry="24" fill="#D5D0C3" stroke="#17191E" stroke-width="4"/><line x1="0" y1="0" x2="0" y2="-48" stroke="#17191E" stroke-width="6"/><circle cx="0" cy="-52" r="10" fill="#FF6A24" stroke="#17191E" stroke-width="4.5"/></g>`,
    },
    {
      slug: 'gear-machine',
      name: 'Ventilation Turbine Box',
      desc: 'Industrial wall-mounted exhaust turbine fan housing.',
      body: `<rect x="56" y="56" width="208" height="208" rx="14" fill="#5D6472" stroke="#17191E" stroke-width="8"/><circle cx="160" cy="160" r="76" fill="#20232A" stroke="#17191E" stroke-width="7"/><path d="M160 92 L182 146 L228 160 L174 182 L160 228 L138 174 L92 160 L146 138 Z" fill="#81858D" stroke="#17191E" stroke-width="6"/><circle cx="160" cy="160" r="22" fill="#FF6A24" stroke="#17191E" stroke-width="6"/>`,
    },
    {
      slug: 'crown-banner',
      name: 'Hanging CRAFT Crown Banner',
      desc: 'Vertical Signal Orange notched tapestry banner carrying the Warm White crown.',
      body: `<rect x="76" y="34" width="168" height="16" rx="4" fill="#464D5B" stroke="#17191E" stroke-width="6"/><path d="M96 50 H224 V266 L160 224 L96 266 Z" fill="#FF6A24" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/><path d="M124 166 L132 114 L152 138 L160 104 L168 138 L188 114 L196 166 Z" fill="#FAF8F2" stroke="#17191E" stroke-width="5"/>`,
    },
    {
      slug: 'crown-flag',
      name: 'Rooftop CRAFT Flag',
      desc: 'Wind-swept rooftop Signal Orange flag with crown emblem.',
      body: `<line x1="88" y1="40" x2="88" y2="284" stroke="#17191E" stroke-width="10" stroke-linecap="round"/><circle cx="88" cy="36" r="10" fill="#D9F04A" stroke="#17191E" stroke-width="5"/><path d="M94 56 Q174 40 256 68 L238 156 Q172 134 94 152 Z" fill="#FF6A24" stroke="#17191E" stroke-width="8" stroke-linejoin="round"/><path d="M138 124 L144 92 L160 108 L168 86 L176 108 L192 92 L198 124 Z" fill="#FAF8F2"/>`,
    },
    {
      slug: 'vault-door',
      name: 'Armored District Vault Door',
      desc: 'Heavy riveted industrial steel entry door with glowing status window.',
      body: `<rect x="78" y="38" width="164" height="246" rx="14" fill="#464D5B" stroke="#17191E" stroke-width="8"/><rect x="102" y="64" width="116" height="194" rx="6" fill="#5D6472" stroke="#17191E" stroke-width="6"/><rect x="122" y="88" width="76" height="44" rx="4" fill="#D9F04A" stroke="#17191E" stroke-width="6"/><circle cx="192" cy="176" r="14" fill="#FF6A24" stroke="#17191E" stroke-width="5"/>`,
    },
    {
      slug: 'arched-window',
      name: 'Illuminated Arched Factory Window',
      desc: 'Warm glowing arched industrial mullion window.',
      body: `<path d="M74 268 V140 C74 78 112 48 160 48 C208 48 246 78 246 140 V268 Z" fill="#FFD35C" stroke="#17191E" stroke-width="9"/><path d="M126 58 V268 M160 48 V268 M194 58 V268 M74 144 H246 M74 206 H246" stroke="#17191E" stroke-width="7"/>`,
    },
    {
      slug: 'crate-stack',
      name: 'Shipping Crates & Drum Stack',
      desc: 'Wood-and-steel cargo crate paired with Signal Orange industrial oil drum.',
      body: `<rect x="44" y="132" width="132" height="132" fill="#C9884B" stroke="#17191E" stroke-width="8"/><path d="M44 132 L176 264 M176 132 L44 264" stroke="#17191E" stroke-width="7"/><rect x="64" y="152" width="92" height="92" fill="none" stroke="#17191E" stroke-width="6"/><rect x="192" y="114" width="84" height="150" rx="10" fill="#FF6A24" stroke="#17191E" stroke-width="8"/><line x1="192" y1="158" x2="276" y2="158" stroke="#17191E" stroke-width="6"/><line x1="192" y1="216" x2="276" y2="216" stroke="#17191E" stroke-width="6"/>`,
    },
  ];

  for (const env of envSpecs) {
    assets.push({
      id: `env-${env.slug}`,
      name: env.name,
      category: 'illustrations-environmental',
      srcRelPath: `src/assets/illustrations/environmental/${env.slug}.svg`,
      publicSvgRelPath: `public/assets/illustrations/environmental/${env.slug}.svg`,
      publicPngRelPath: `public/assets/illustrations/environmental/${env.slug}.png`,
      pngWidth: 1024,
      pngHeight: 1024,
      viewBox: '0 0 320 320',
      intendedUse: env.desc,
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" fill="none">
  <title>${env.name.replace(/&/g, '&amp;')}</title>
  <desc>${env.desc.replace(/&/g, '&amp;')}</desc>
  ${env.body}
</svg>`,
    });
  }

  return assets;
}
