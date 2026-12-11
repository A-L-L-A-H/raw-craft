export interface SvgAssetSpec {
  id: string;
  name: string;
  category: string;
  srcRelPath: string;
  publicSvgRelPath?: string;
  publicPngRelPath?: string;
  pngWidth?: number;
  pngHeight?: number;
  viewBox: string;
  intendedUse: string;
  themeCompatibility: 'dark' | 'light' | 'both';
  svg: string;
}

/**
 * Pure geometric vector paths for the CRAFT wordmark ("CRAFT")
 * Designed on a 420x104 coordinate space — bold angled punk-industrial grotesk,
 * zero external font dependencies, sharp at any scale.
 */
export function craftWordmarkPaths(fill: string, stroke?: string): string {
  const s = stroke ? ` stroke="${stroke}" stroke-width="4" stroke-linejoin="miter"` : '';
  return `<g fill="${fill}"${s}>
    <!-- C -->
    <path d="M18 18 L86 10 L82 32 L40 37 L34 72 L76 68 L72 90 L8 96 Z"/>
    <!-- R -->
    <path d="M98 12 L166 8 L178 24 L173 50 L153 60 L174 92 L145 94 L128 63 L118 64 L114 94 L88 96 Z M121 31 L119 46 L146 44 L151 37 L148 30 Z"/>
    <!-- A -->
    <path d="M214 8 L244 6 L266 90 L238 92 L233 74 L203 76 L195 94 L168 96 Z M220 32 L210 56 L229 55 Z"/>
    <!-- F -->
    <path d="M276 8 L344 4 L340 26 L300 29 L298 44 L332 42 L328 62 L295 65 L291 92 L266 94 Z"/>
    <!-- T -->
    <path d="M348 6 L422 2 L418 24 L394 26 L385 92 L359 94 L368 28 L344 30 Z"/>
  </g>`;
}

/**
 * Handcrafted vector paths for the jagged CRAFT Crown symbol (0..120 x 0..92).
 */
export function craftCrownPaths(fill: string, stroke: string, strokeWidth = 7): string {
  return `<g>
    <path d="M12 80 L22 18 L48 48 L62 10 L76 48 L102 18 L112 80 Z"
      fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="miter"/>
    <path d="M26 70 L98 70" stroke="${stroke}" stroke-width="${Math.max(4, strokeWidth - 2)}" stroke-linecap="square"/>
  </g>`;
}

/**
 * Torn Signal Orange tagline strip with crisp geometric vector caption ("MAKE WORK MOVE.").
 */
function craftTaglineStrip(bg = '#FF6A24', textFill = '#17191E', border = '#17191E'): string {
  return `<g transform="rotate(-1.8 210 18)">
    <path d="M4 4 L416 0 L410 34 L0 38 Z" fill="${bg}" stroke="${border}" stroke-width="3.5" stroke-linejoin="miter"/>
    <text x="208" y="25" text-anchor="middle" fill="${textFill}" font-family="DejaVu Sans, JetBrains Mono, sans-serif" font-weight="700" font-size="18.5" letter-spacing="3.5">MAKE WORK MOVE.</text>
  </g>`;
}

export function buildBrandingAssets(): SvgAssetSpec[] {
  const assets: SvgAssetSpec[] = [];

  // 1. Primary Horizontal Logo (Dark-optimized transparent master)
  assets.push({
    id: 'brand-logo-primary',
    name: 'CRAFT Primary Horizontal Logo',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-primary.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-primary.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-primary.png',
    pngWidth: 2048,
    viewBox: '0 0 640 200',
    intendedUse: 'Primary horizontal brand lockup for hero headers, splash screens, and dark surfaces',
    themeCompatibility: 'dark',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 200" fill="none">
  <title>CRAFT Primary Horizontal Logo</title>
  <desc>Official CRAFT jagged industrial crown emblem paired with bold CRAFT wordmark and MAKE WORK MOVE tagline ribbon.</desc>
  <g id="craft-crown-emblem" transform="translate(24, 34) scale(1.25)">
    ${craftCrownPaths('#FF6A24', '#17191E', 6.5)}
  </g>
  <g id="craft-wordmark" transform="translate(186, 22)">
    ${craftWordmarkPaths('#FAF8F2', '#17191E')}
  </g>
  <g id="craft-tagline" transform="translate(192, 132)">
    ${craftTaglineStrip('#FF6A24', '#17191E', '#17191E')}
  </g>
</svg>`,
  });

  // 2. Compact Logo (Crown + CRAFT without tagline for tight chrome)
  assets.push({
    id: 'brand-logo-compact',
    name: 'CRAFT Compact Logo',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-compact.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-compact.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-compact.png',
    pngWidth: 2048,
    viewBox: '0 0 560 132',
    intendedUse: 'Compact floating controls, navigation stamps, and constrained headers',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 132" fill="none">
  <title>CRAFT Compact Logo</title>
  <desc>Compact single-row CRAFT crown emblem and wordmark without tagline.</desc>
  <g id="craft-crown-compact" transform="translate(16, 22) scale(0.95)">
    ${craftCrownPaths('#FF6A24', '#17191E', 7)}
  </g>
  <g id="craft-wordmark-compact" transform="translate(140, 16) scale(0.96)">
    ${craftWordmarkPaths('#FAF8F2', '#17191E')}
  </g>
</svg>`,
  });

  // 3. Symbol-Only Logo
  assets.push({
    id: 'brand-logo-symbol',
    name: 'CRAFT Symbol Logo',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-symbol.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-symbol.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-symbol.png',
    pngWidth: 1024,
    viewBox: '0 0 160 160',
    intendedUse: 'Standalone brand mark for avatars, badges, watermarks, and square placements',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none">
  <title>CRAFT Symbol Logo</title>
  <desc>Standalone CRAFT jagged industrial crown symbol in Signal Orange and Graphite Ink.</desc>
  <g id="craft-symbol-only" transform="translate(16, 28) scale(1.04)">
    ${craftCrownPaths('#FF6A24', '#17191E', 7.5)}
  </g>
</svg>`,
  });

  // 4. Wordmark-Only Logo
  assets.push({
    id: 'brand-logo-wordmark',
    name: 'CRAFT Wordmark Logo',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-wordmark.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-wordmark.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-wordmark.png',
    pngWidth: 2048,
    viewBox: '0 0 460 124',
    intendedUse: 'Editorial wordmark lockup where symbol appears separately',
    themeCompatibility: 'dark',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 124" fill="none">
  <title>CRAFT Wordmark</title>
  <desc>Standalone geometric vector CRAFT wordmark.</desc>
  <g id="craft-wordmark-only" transform="translate(18, 12)">
    ${craftWordmarkPaths('#FAF8F2', '#17191E')}
  </g>
</svg>`,
  });

  // 5. Stacked Logo
  assets.push({
    id: 'brand-logo-stacked',
    name: 'CRAFT Stacked Logo',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-stacked.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-stacked.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-stacked.png',
    pngWidth: 1600,
    viewBox: '0 0 480 310',
    intendedUse: 'Centered posters, splash panels, vertical cards, and print zine covers',
    themeCompatibility: 'dark',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 310" fill="none">
  <title>CRAFT Stacked Logo</title>
  <desc>Vertically stacked CRAFT crown emblem, bold wordmark, and MAKE WORK MOVE ribbon.</desc>
  <g id="craft-stacked-crown" transform="translate(174, 16) scale(1.08)">
    ${craftCrownPaths('#FF6A24', '#17191E', 6.5)}
  </g>
  <g id="craft-stacked-wordmark" transform="translate(26, 122)">
    ${craftWordmarkPaths('#FAF8F2', '#17191E')}
  </g>
  <g id="craft-stacked-tagline" transform="translate(32, 236)">
    ${craftTaglineStrip('#FF6A24', '#17191E', '#17191E')}
  </g>
</svg>`,
  });

  // 6. Dark-Background Logo (Framed Dark Plate)
  assets.push({
    id: 'brand-logo-dark',
    name: 'CRAFT Dark Background Lockup',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-dark.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-dark.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-dark.png',
    pngWidth: 2048,
    viewBox: '0 0 680 232',
    intendedUse: 'Ready-to-place dark Graphite Ink brand lockup with Acid Yellow accent mark',
    themeCompatibility: 'dark',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 232" fill="none">
  <title>CRAFT Dark Background Logo</title>
  <desc>CRAFT primary lockup framed on a Graphite Ink plate with Signal Orange and Warm White contrast.</desc>
  <rect x="6" y="6" width="668" height="220" rx="14" fill="#17191E" stroke="#FF6A24" stroke-width="5"/>
  <rect x="18" y="18" width="644" height="196" rx="8" fill="#20232A" stroke="#FAF8F2" stroke-opacity="0.14" stroke-width="2"/>
  <g transform="translate(24, 16)">
    <g transform="translate(18, 34) scale(1.2)">
      ${craftCrownPaths('#FF6A24', '#17191E', 6.5)}
    </g>
    <g transform="translate(178, 22)">
      ${craftWordmarkPaths('#FAF8F2', '#17191E')}
    </g>
    <g transform="translate(184, 132)">
      ${craftTaglineStrip('#FF6A24', '#17191E', '#17191E')}
    </g>
  </g>
</svg>`,
  });

  // 7. Light-Background Logo (Bone Paper / Warm White Surfaces)
  assets.push({
    id: 'brand-logo-light',
    name: 'CRAFT Light Background Lockup',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-light.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-light.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-light.png',
    pngWidth: 2048,
    viewBox: '0 0 680 232',
    intendedUse: 'Bone Paper, Warm White, print documentation, and light UI surfaces',
    themeCompatibility: 'light',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 232" fill="none">
  <title>CRAFT Light Background Logo</title>
  <desc>CRAFT primary lockup on Bone Paper surface with Graphite Ink wordmark and Signal Orange accents.</desc>
  <rect x="6" y="6" width="668" height="220" rx="14" fill="#F1EEE6" stroke="#17191E" stroke-width="5"/>
  <g transform="translate(24, 16)">
    <g transform="translate(18, 34) scale(1.2)">
      ${craftCrownPaths('#FF6A24', '#17191E', 6.5)}
    </g>
    <g transform="translate(178, 22)">
      ${craftWordmarkPaths('#17191E')}
    </g>
    <g transform="translate(184, 132)">
      ${craftTaglineStrip('#FF6A24', '#17191E', '#17191E')}
    </g>
  </g>
</svg>`,
  });

  // 8. Monochrome Black Logo
  assets.push({
    id: 'brand-logo-mono-black',
    name: 'CRAFT Monochrome Black Logo',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-mono-black.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-mono-black.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-mono-black.png',
    pngWidth: 2048,
    viewBox: '0 0 560 132',
    intendedUse: 'Single-ink print, embossing, stamps, and light monochrome contexts',
    themeCompatibility: 'light',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 132" fill="none">
  <title>CRAFT Monochrome Black Logo</title>
  <desc>Single-color Graphite Ink CRAFT crown and wordmark.</desc>
  <g transform="translate(16, 22) scale(0.95)">
    ${craftCrownPaths('#17191E', '#17191E', 6)}
  </g>
  <g transform="translate(140, 16) scale(0.96)">
    ${craftWordmarkPaths('#17191E')}
  </g>
</svg>`,
  });

  // 9. Monochrome White Logo
  assets.push({
    id: 'brand-logo-mono-white',
    name: 'CRAFT Monochrome White Logo',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-mono-white.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-mono-white.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-mono-white.png',
    pngWidth: 2048,
    viewBox: '0 0 560 132',
    intendedUse: 'Single-color Warm White logo for dark photography or high-contrast overlays',
    themeCompatibility: 'dark',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 132" fill="none">
  <title>CRAFT Monochrome White Logo</title>
  <desc>Single-color Warm White CRAFT crown and wordmark.</desc>
  <g transform="translate(16, 22) scale(0.95)">
    ${craftCrownPaths('#FAF8F2', '#FAF8F2', 6)}
  </g>
  <g transform="translate(140, 16) scale(0.96)">
    ${craftWordmarkPaths('#FAF8F2')}
  </g>
</svg>`,
  });

  // 10. Small-Size Application Logo (Optimized for 16px-48px)
  assets.push({
    id: 'brand-logo-app-small',
    name: 'CRAFT Small Application Mark',
    category: 'branding-logos',
    srcRelPath: 'src/assets/branding/logos/craft-logo-app-small.svg',
    publicSvgRelPath: 'public/assets/branding/craft-logo-app-small.svg',
    publicPngRelPath: 'public/assets/branding/craft-logo-app-small.png',
    pngWidth: 512,
    viewBox: '0 0 64 64',
    intendedUse: 'High-legibility small application mark tuned for 16px-48px UI slots',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <title>CRAFT Small Application Mark</title>
  <desc>Simplified bold CRAFT crown mark engineered for crisp small-size legibility.</desc>
  <rect x="4" y="4" width="56" height="56" rx="12" fill="#17191E" stroke="#FF6A24" stroke-width="4"/>
  <path d="M14 46 L18 20 L28 31 L32 16 L36 31 L46 20 L50 46 Z" fill="#FF6A24" stroke="#FAF8F2" stroke-width="2.4" stroke-linejoin="miter"/>
</svg>`,
  });

  // Symbols Pack
  assets.push({
    id: 'brand-symbol-crown-mark',
    name: 'CRAFT Crown Mark',
    category: 'branding-symbols',
    srcRelPath: 'src/assets/branding/symbols/craft-crown-mark.svg',
    publicSvgRelPath: 'public/assets/branding/craft-crown-mark.svg',
    publicPngRelPath: 'public/assets/branding/craft-crown-mark.png',
    pngWidth: 1024,
    viewBox: '0 0 128 100',
    intendedUse: 'Core jagged crown symbol for flags, apparel patches, and UI badges',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 100" fill="none">
  <title>CRAFT Crown Mark</title>
  <desc>Signature CRAFT jagged crown emblem.</desc>
  <g transform="translate(2, 6)">
    ${craftCrownPaths('#FF6A24', '#17191E', 7)}
  </g>
</svg>`,
  });

  assets.push({
    id: 'brand-symbol-crown-framed',
    name: 'CRAFT Framed Crown Stamp',
    category: 'branding-symbols',
    srcRelPath: 'src/assets/branding/symbols/craft-crown-framed.svg',
    publicSvgRelPath: 'public/assets/branding/craft-crown-framed.svg',
    publicPngRelPath: 'public/assets/branding/craft-crown-framed.png',
    pngWidth: 1024,
    viewBox: '0 0 160 160',
    intendedUse: 'Orange square tile brand emblem for launcher icons and stickers',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none">
  <title>CRAFT Framed Crown Stamp</title>
  <desc>Signal Orange rounded industrial tile carrying the Warm White CRAFT crown.</desc>
  <rect x="8" y="8" width="144" height="144" rx="28" fill="#FF6A24" stroke="#17191E" stroke-width="7"/>
  <g transform="translate(18, 30) scale(1.02)">
    ${craftCrownPaths('#FAF8F2', '#17191E', 6.5)}
  </g>
</svg>`,
  });

  assets.push({
    id: 'brand-symbol-portal-ring',
    name: 'CRAFT Portal Ring Emblem',
    category: 'branding-symbols',
    srcRelPath: 'src/assets/branding/symbols/craft-portal-ring.svg',
    publicSvgRelPath: 'public/assets/branding/craft-portal-ring.svg',
    publicPngRelPath: 'public/assets/branding/craft-portal-ring.png',
    pngWidth: 1024,
    viewBox: '0 0 160 160',
    intendedUse: 'Secondary CRAFT gateway emblem representing connected humans, agents, and external systems',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none">
  <title>CRAFT Portal Ring Emblem</title>
  <desc>Industrial segmented portal ring framing the CRAFT crown mark.</desc>
  <circle cx="80" cy="80" r="68" fill="#17191E" stroke="#FF6A24" stroke-width="8"/>
  <circle cx="80" cy="80" r="54" stroke="#D9F04A" stroke-width="3" stroke-dasharray="14 8"/>
  <g transform="translate(36, 44) scale(0.72)">
    ${craftCrownPaths('#FF6A24', '#FAF8F2', 6)}
  </g>
</svg>`,
  });

  // Master App Icon (1024 -> 16 PNG export ladder + favicon.ico)
  assets.push({
    id: 'brand-app-icon-master',
    name: 'CRAFT Master App Icon',
    category: 'branding-app-icons',
    srcRelPath: 'src/assets/branding/app-icons/craft-app-icon-master.svg',
    publicSvgRelPath: 'public/assets/branding/craft-app-icon-master.svg',
    publicPngRelPath: 'public/assets/branding/app-icon-1024.png',
    pngWidth: 1024,
    pngHeight: 1024,
    viewBox: '0 0 512 512',
    intendedUse: 'Master application icon for desktop (Tauri 2), web favicon, PWA manifest, and OS docks',
    themeCompatibility: 'both',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <title>CRAFT Master Application Icon</title>
  <desc>Graphite Ink squircle tile with Signal Orange rim, subtle halftone corner depth, and oversized jagged CRAFT crown.</desc>
  <defs>
    <radialGradient id="craft-app-bg" cx="50%" cy="42%" r="65%">
      <stop offset="0%" stop-color="#282C35"/>
      <stop offset="100%" stop-color="#17191E"/>
    </radialGradient>
  </defs>
  <rect x="20" y="20" width="472" height="472" rx="104" fill="url(#craft-app-bg)" stroke="#FF6A24" stroke-width="24"/>
  <rect x="44" y="44" width="424" height="424" rx="82" stroke="#FAF8F2" stroke-opacity="0.12" stroke-width="6"/>
  <path d="M104 374 L132 152 L214 246 L256 116 L298 246 L380 152 L408 374 Z"
    fill="#FF6A24" stroke="#17191E" stroke-width="18" stroke-linejoin="miter"/>
  <path d="M144 336 H368" stroke="#17191E" stroke-width="16" stroke-linecap="square"/>
  <circle cx="256" cy="116" r="14" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>
</svg>`,
  });

  return assets;
}
