import type { SvgAssetSpec } from './branding';
import { craftCrownPaths, craftWordmarkPaths } from './branding';

function deterministicDots(count: number, seed: number, color: string, maxR: number, opacity: number): string {
  let s = seed;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = Math.round(next() * 512);
    const y = Math.round(next() * 512);
    const r = (0.6 + next() * maxR).toFixed(2);
    parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" fill-opacity="${opacity}"/>`);
  }
  return parts.join('');
}

export function buildResourcePackAssets(): SvgAssetSpec[] {
  const assets: SvgAssetSpec[] = [];

  // =========================================================================
  // 10 TILEABLE TEXTURES (512x512 -> 1024x1024 PNG)
  // =========================================================================
  const textures: Array<{
    folder: 'paper' | 'halftone' | 'grain' | 'industrial';
    slug: string;
    name: string;
    theme: 'dark' | 'light' | 'both';
    desc: string;
    body: string;
  }> = [
    {
      folder: 'paper',
      slug: 'rough-paper',
      name: 'Rough Bone Paper Texture',
      theme: 'light',
      desc: 'Seamless tactile Bone Paper fiber texture for zine workspace sheets.',
      body: `<rect width="512" height="512" fill="#F1EEE6"/>
        ${deterministicDots(420, 101, '#17191E', 1.4, 0.08)}
        ${deterministicDots(260, 202, '#C94D2B', 1.1, 0.05)}
        ${deterministicDots(220, 303, '#FAF8F2', 2.2, 0.45)}`,
    },
    {
      folder: 'paper',
      slug: 'torn-paper',
      name: 'Torn Paper Edge Strip',
      theme: 'both',
      desc: 'Rough torn Warm White paper edge strip for zine tape dividers and banners.',
      body: `<rect width="512" height="512" fill="#17191E"/>
        <path d="M0 156 L36 144 L78 162 L124 142 L176 158 L228 140 L276 160 L334 144 L388 162 L442 142 L512 154 V358 L466 372 L412 350 L362 368 L308 352 L254 374 L196 352 L144 370 L88 350 L38 368 L0 356 Z"
          fill="#F1EEE6" stroke="#17191E" stroke-width="5"/>
        ${deterministicDots(240, 404, '#17191E', 1.3, 0.08)}`,
    },
    {
      folder: 'halftone',
      slug: 'halftone-fine',
      name: 'Fine Halftone Dot Screen',
      theme: 'both',
      desc: 'Seamless fine comic print halftone screen on Graphite Ink.',
      body: `<defs><pattern id="tx-ht-fine" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.8" fill="#F1EEE6" fill-opacity="0.28"/><circle cx="9" cy="9" r="1.8" fill="#F1EEE6" fill-opacity="0.28"/></pattern></defs>
        <rect width="512" height="512" fill="#17191E"/><rect width="512" height="512" fill="url(#tx-ht-fine)"/>`,
    },
    {
      folder: 'halftone',
      slug: 'halftone-coarse',
      name: 'Coarse Signal Orange Halftone',
      theme: 'both',
      desc: 'Bold punk-zine coarse halftone dot print in Signal Orange and Graphite Ink.',
      body: `<defs><pattern id="tx-ht-coarse" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="5.2" fill="#17191E" fill-opacity="0.45"/><circle cx="18" cy="18" r="5.2" fill="#17191E" fill-opacity="0.45"/></pattern></defs>
        <rect width="512" height="512" fill="#FF6A24"/><rect width="512" height="512" fill="url(#tx-ht-coarse)"/>`,
    },
    {
      folder: 'grain',
      slug: 'photocopy-grain',
      name: 'Photocopy Zine Grain',
      theme: 'dark',
      desc: 'Controlled underground photocopy toner noise grain on Deep Charcoal.',
      body: `<rect width="512" height="512" fill="#20232A"/>
        ${deterministicDots(700, 505, '#FAF8F2', 1.5, 0.14)}
        ${deterministicDots(400, 606, '#17191E', 2.0, 0.45)}`,
    },
    {
      folder: 'grain',
      slug: 'ink-noise',
      name: 'Ink Splatter & Print Noise',
      theme: 'light',
      desc: 'Organic black ink micro-speckle texture on Warm White.',
      body: `<rect width="512" height="512" fill="#FAF8F2"/>
        ${deterministicDots(520, 707, '#17191E', 1.8, 0.22)}
        ${deterministicDots(65, 808, '#FF6A24', 3.4, 0.28)}`,
    },
    {
      folder: 'industrial',
      slug: 'concrete-surface',
      name: 'Brutalist Concrete Surface',
      theme: 'both',
      desc: 'Matte Steel Grey architectural concrete texture with subtle aggregate pitting.',
      body: `<rect width="512" height="512" fill="#81858D"/>
        ${deterministicDots(500, 909, '#17191E', 2.0, 0.18)}
        ${deterministicDots(340, 1010, '#F1EEE6', 1.7, 0.16)}
        <path d="M0 170 H512 M0 342 H512" stroke="#17191E" stroke-opacity="0.22" stroke-width="2"/>`,
    },
    {
      folder: 'industrial',
      slug: 'industrial-plate',
      name: 'Riveted Steel Plate Texture',
      theme: 'dark',
      desc: 'Seamed dark workshop metal panel with corner rivet grid.',
      body: `<defs><pattern id="tx-ind-plate" width="128" height="128" patternUnits="userSpaceOnUse">
        <rect width="128" height="128" fill="#2A2F3A" stroke="#17191E" stroke-width="4"/>
        <circle cx="14" cy="14" r="4" fill="#81858D" stroke="#17191E" stroke-width="2"/>
        <circle cx="114" cy="14" r="4" fill="#81858D" stroke="#17191E" stroke-width="2"/>
        <circle cx="14" cy="114" r="4" fill="#81858D" stroke="#17191E" stroke-width="2"/>
        <circle cx="114" cy="114" r="4" fill="#81858D" stroke="#17191E" stroke-width="2"/>
      </pattern></defs><rect width="512" height="512" fill="url(#tx-ind-plate)"/>`,
    },
    {
      folder: 'industrial',
      slug: 'subtle-scratches',
      name: 'Subtle Print Scratches',
      theme: 'dark',
      desc: 'Delicate distressed workshop print lines on Graphite Ink.',
      body: `<rect width="512" height="512" fill="#17191E"/>
        <g stroke="#F1EEE6" stroke-opacity="0.18" stroke-linecap="round">
          <line x1="24" y1="68" x2="188" y2="54" stroke-width="1.5"/>
          <line x1="286" y1="124" x2="464" y2="142" stroke-width="1.2"/>
          <line x1="68" y1="264" x2="294" y2="250" stroke-width="1.4"/>
          <line x1="188" y1="398" x2="442" y2="378" stroke-width="1.6"/>
          <line x1="34" y1="454" x2="178" y2="472" stroke-width="1.2"/>
        </g>
        ${deterministicDots(260, 1111, '#F1EEE6', 1.1, 0.14)}`,
    },
    {
      folder: 'industrial',
      slug: 'print-registration',
      name: 'Zine Print Registration Marks',
      theme: 'light',
      desc: 'Offset risograph registration grid and corner crop marks on Bone Paper.',
      body: `<defs><pattern id="tx-reg" width="128" height="128" patternUnits="userSpaceOnUse">
        <circle cx="64" cy="64" r="12" fill="none" stroke="#17191E" stroke-width="1.5" stroke-opacity="0.28"/>
        <line x1="44" y1="64" x2="84" y2="64" stroke="#FF6A24" stroke-width="1.5" stroke-opacity="0.45"/>
        <line x1="64" y1="44" x2="64" y2="84" stroke="#FF6A24" stroke-width="1.5" stroke-opacity="0.45"/>
      </pattern></defs><rect width="512" height="512" fill="#F1EEE6"/><rect width="512" height="512" fill="url(#tx-reg)"/>`,
    },
  ];

  for (const t of textures) {
    assets.push({
      id: `texture-${t.slug}`,
      name: t.name,
      category: `textures-${t.folder}`,
      srcRelPath: `src/assets/textures/${t.folder}/${t.slug}.svg`,
      publicSvgRelPath: `public/assets/textures/${t.slug}.svg`,
      publicPngRelPath: `public/assets/textures/${t.slug}.png`,
      pngWidth: 1024,
      pngHeight: 1024,
      viewBox: '0 0 512 512',
      intendedUse: t.desc,
      themeCompatibility: t.theme,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <title>${t.name.replace(/&/g, '&amp;')}</title>
  <desc>${t.desc.replace(/&/g, '&amp;')}</desc>
  ${t.body}
</svg>`,
    });
  }

  // =========================================================================
  // 8 TILEABLE PATTERNS (512x512 -> 1024x1024 PNG)
  // =========================================================================
  const patterns: Array<{ slug: string; name: string; desc: string; body: string }> = [
    {
      slug: 'diagonal-stripes',
      name: 'Diagonal Signal Orange Stripes',
      desc: '45-degree industrial Signal Orange and Graphite Ink stripe pattern.',
      body: `<defs><pattern id="pt-diag" width="48" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="24" height="48" fill="#FF6A24"/><rect x="24" width="24" height="48" fill="#17191E"/></pattern></defs><rect width="512" height="512" fill="url(#pt-diag)"/>`,
    },
    {
      slug: 'warning-hazard',
      name: 'Acid Yellow Warning Hazard Pattern',
      desc: 'High-visibility workshop hazard diagonal band pattern.',
      body: `<defs><pattern id="pt-warn" width="48" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="24" height="48" fill="#D9F04A"/><rect x="24" width="24" height="48" fill="#17191E"/></pattern></defs><rect width="512" height="512" fill="url(#pt-warn)"/>`,
    },
    {
      slug: 'signal-waves',
      name: 'Signal Tower Radio Waves Pattern',
      desc: 'Repeating concentric broadcast arcs in Acid Yellow on Deep Charcoal.',
      body: `<defs><pattern id="pt-wave" width="128" height="128" patternUnits="userSpaceOnUse"><circle cx="64" cy="64" r="54" fill="none" stroke="#D9F04A" stroke-width="2.5" stroke-opacity="0.5"/><circle cx="64" cy="64" r="34" fill="none" stroke="#FF6A24" stroke-width="2.5" stroke-opacity="0.65"/><circle cx="64" cy="64" r="14" fill="none" stroke="#FAF8F2" stroke-width="2"/></pattern></defs><rect width="512" height="512" fill="#20232A"/><rect width="512" height="512" fill="url(#pt-wave)"/>`,
    },
    {
      slug: 'mechanical-grid',
      name: 'Technical Blueprint Grid',
      desc: 'Precision architectural drafting grid on Graphite Ink.',
      body: `<defs><pattern id="pt-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#81858D" stroke-opacity="0.28" stroke-width="1.2"/></pattern><pattern id="pt-grid-major" width="128" height="128" patternUnits="userSpaceOnUse"><rect width="128" height="128" fill="url(#pt-grid)"/><path d="M128 0H0V128" fill="none" stroke="#F1EEE6" stroke-opacity="0.22" stroke-width="2"/></pattern></defs><rect width="512" height="512" fill="#17191E"/><rect width="512" height="512" fill="url(#pt-grid-major)"/>`,
    },
    {
      slug: 'geometric-repeat',
      name: 'CRAFT Crown Chevron Repeat',
      desc: 'Subtle architectural zigzag repeat derived from the CRAFT crown geometry.',
      body: `<defs><pattern id="pt-geo" width="64" height="48" patternUnits="userSpaceOnUse"><path d="M0 36 L16 12 L32 28 L48 12 L64 36" fill="none" stroke="#FF6A24" stroke-width="3.5" stroke-opacity="0.6"/></pattern></defs><rect width="512" height="512" fill="#17191E"/><rect width="512" height="512" fill="url(#pt-geo)"/>`,
    },
    {
      slug: 'dotted-matrix',
      name: 'Precision Plus & Dot Matrix',
      desc: 'Clean technical crosshair matrix for coding and telemetry backgrounds.',
      body: `<defs><pattern id="pt-dot" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M16 12V20M12 16H20" stroke="#F1EEE6" stroke-opacity="0.32" stroke-width="1.6"/></pattern></defs><rect width="512" height="512" fill="#20232A"/><rect width="512" height="512" fill="url(#pt-dot)"/>`,
    },
    {
      slug: 'structural-lines',
      name: 'Architectural Crosshatch Lines',
      desc: 'Ink comic diagonal structural linework on Bone Paper.',
      body: `<defs><pattern id="pt-lines" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="24" stroke="#17191E" stroke-opacity="0.22" stroke-width="2.5"/></pattern></defs><rect width="512" height="512" fill="#F1EEE6"/><rect width="512" height="512" fill="url(#pt-lines)"/>`,
    },
    {
      slug: 'circuit-trace',
      name: 'Circuit Lab PCB Trace Pattern',
      desc: 'Automation schematic trace lines and nodes in Acid Yellow on Graphite Ink.',
      body: `<defs><pattern id="pt-circuit" width="128" height="128" patternUnits="userSpaceOnUse">
        <path d="M16 16 H56 L76 36 H112 M16 88 H44 L64 68 H112 M56 16 V48" fill="none" stroke="#D9F04A" stroke-opacity="0.55" stroke-width="2.5"/>
        <circle cx="16" cy="16" r="4.5" fill="#FF6A24"/><circle cx="112" cy="36" r="4.5" fill="#D9F04A"/>
        <circle cx="16" cy="88" r="4.5" fill="#D9F04A"/><circle cx="112" cy="68" r="4.5" fill="#FF6A24"/>
      </pattern></defs><rect width="512" height="512" fill="#17191E"/><rect width="512" height="512" fill="url(#pt-circuit)"/>`,
    },
  ];

  for (const p of patterns) {
    assets.push({
      id: `pattern-${p.slug}`,
      name: p.name,
      category: 'patterns',
      srcRelPath: `src/assets/patterns/${p.slug}.svg`,
      publicSvgRelPath: `public/assets/textures/pattern-${p.slug}.svg`,
      publicPngRelPath: `public/assets/textures/pattern-${p.slug}.png`,
      pngWidth: 1024,
      pngHeight: 1024,
      viewBox: '0 0 512 512',
      intendedUse: p.desc,
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <title>${p.name.replace(/&/g, '&amp;')}</title>
  <desc>${p.desc.replace(/&/g, '&amp;')}</desc>
  ${p.body}
</svg>`,
    });
  }

  // =========================================================================
  // 12 GRAPHIC ELEMENTS & SIGNAGE PACK
  // =========================================================================
  const signage: Array<{ slug: string; name: string; desc: string; viewBox: string; body: string }> = [
    {
      slug: 'orange-banner',
      name: 'Torn Signal Orange Banner',
      desc: 'Ripped punk-zine Signal Orange ribbon for headings and callouts.',
      viewBox: '0 0 420 120',
      body: `<path d="M12 24 L408 12 L396 96 L4 108 L18 66 Z" fill="#FF6A24" stroke="#17191E" stroke-width="6" stroke-linejoin="miter"/>`,
    },
    {
      slug: 'directional-arrow',
      name: 'Industrial Directional Arrow',
      desc: 'Bold stepped industrial navigation arrow in Signal Orange.',
      viewBox: '0 0 240 120',
      body: `<path d="M18 44 H144 V18 L222 60 L144 102 V76 H18 Z" fill="#FF6A24" stroke="#17191E" stroke-width="7" stroke-linejoin="miter"/>`,
    },
    {
      slug: 'hand-drawn-arrow',
      name: 'Curved Zine Callout Arrow',
      desc: 'Expressive curved hand-inked callout arrow for annotations.',
      viewBox: '0 0 240 140',
      body: `<path d="M22 114 Q86 30 198 52" fill="none" stroke="#FF6A24" stroke-width="14" stroke-linecap="round"/><path d="M168 24 L214 54 L166 84" fill="none" stroke="#FF6A24" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>`,
    },
    {
      slug: 'zine-label',
      name: 'Cut-Paper Zine Label Tape',
      desc: 'Tilted Warm White tape strip with Graphite Ink border.',
      viewBox: '0 0 360 100',
      body: `<g transform="rotate(-1.8 180 50)"><rect x="14" y="18" width="332" height="64" fill="#FAF8F2" stroke="#17191E" stroke-width="6"/><rect x="22" y="26" width="12" height="48" fill="#FF6A24"/></g>`,
    },
    {
      slug: 'number-badge',
      name: 'District Number Stamp (01-09)',
      desc: 'Square ink-offset district index stamp.',
      viewBox: '0 0 120 120',
      body: `<rect x="18" y="18" width="88" height="88" fill="#17191E"/><rect x="10" y="10" width="88" height="88" fill="#D9F04A" stroke="#17191E" stroke-width="6"/><text x="54" y="70" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="40">01</text>`,
    },
    {
      slug: 'section-divider',
      name: 'Industrial Section Divider',
      desc: 'Horizontal ink rule with Signal Orange notch and Acid Yellow accent.',
      viewBox: '0 0 480 40',
      body: `<line x1="8" y1="20" x2="472" y2="20" stroke="#17191E" stroke-width="5"/><rect x="8" y="10" width="64" height="20" fill="#FF6A24" stroke="#17191E" stroke-width="4"/><rect x="80" y="10" width="20" height="20" fill="#D9F04A" stroke="#17191E" stroke-width="4"/>`,
    },
    {
      slug: 'warning-strip',
      name: 'Hazard Warning Tape Strip',
      desc: 'Horizontal industrial caution border strip.',
      viewBox: '0 0 480 64',
      body: `<defs><pattern id="sg-warn" width="32" height="32" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="16" height="32" fill="#D9F04A"/><rect x="16" width="16" height="32" fill="#17191E"/></pattern></defs><rect x="6" y="6" width="468" height="52" fill="url(#sg-warn)" stroke="#17191E" stroke-width="6"/>`,
    },
    {
      slug: 'industrial-sticker',
      name: 'CRAFT Die-Cut Sticker',
      desc: 'Die-cut white-bordered CRAFT sticker mark for posters and workspaces.',
      viewBox: '0 0 360 150',
      body: `<g transform="rotate(-3 180 75)"><rect x="18" y="18" width="324" height="114" rx="18" fill="#FAF8F2" stroke="#17191E" stroke-width="8"/><rect x="30" y="30" width="300" height="90" rx="10" fill="#17191E"/><g transform="translate(56, 40) scale(0.58)">${craftWordmarkPaths('#FAF8F2')}</g></g>`,
    },
    {
      slug: 'crown-stamp',
      name: 'Jagged Crown Graphic Mark',
      desc: 'Standalone graphic crown sticker in Acid Yellow and Graphite Ink.',
      viewBox: '0 0 160 130',
      body: `<g transform="translate(18, 18)">${craftCrownPaths('#D9F04A', '#17191E', 8)}</g>`,
    },
    {
      slug: 'portal-ring-emblem',
      name: 'Portal Gateway Graphic Ring',
      desc: 'Concentric dashed portal ring mark for transitions and loading emblems.',
      viewBox: '0 0 180 180',
      body: `<circle cx="90" cy="90" r="72" fill="none" stroke="#FF6A24" stroke-width="10"/><circle cx="90" cy="90" r="54" fill="none" stroke="#17191E" stroke-width="5" stroke-dasharray="16 10"/><circle cx="90" cy="90" r="34" fill="#D9F04A" stroke="#17191E" stroke-width="6"/>`,
    },
    {
      slug: 'destination-plate',
      name: 'World Destination Sign Plate',
      desc: 'Two-tier Graphite Ink and Signal Orange cut-paper destination signpost frame.',
      viewBox: '0 0 360 140',
      body: `<g transform="rotate(-1.6 180 70)"><rect x="20" y="18" width="318" height="62" fill="#17191E" stroke="#FAF8F2" stroke-width="4"/><rect x="44" y="76" width="188" height="38" fill="#FF6A24" stroke="#17191E" stroke-width="4"/><text x="42" y="59" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="800" font-size="24">01</text><text x="86" y="59" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="800" font-size="24">HEADQUARTERS</text><text x="60" y="102" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="18">COMPANY OS</text></g>`,
    },
    {
      slug: 'decorative-marks',
      name: 'Punk Zine Spark & Cross Marks',
      desc: 'Small lightning bolt, registration cross, and infinity glyph accents.',
      viewBox: '0 0 320 120',
      body: `<path d="M56 16 L28 66 H58 L46 108 L88 52 H58 Z" fill="#D9F04A" stroke="#17191E" stroke-width="6" stroke-linejoin="round"/><path d="M132 34 L188 90 M188 34 L132 90" stroke="#FF6A24" stroke-width="14" stroke-linecap="square"/><path d="M226 62 C226 42 254 42 266 62 C278 82 304 82 304 62 C304 42 278 42 266 62 C254 82 226 82 226 62 Z" fill="none" stroke="#FF6A24" stroke-width="10"/>`,
    },
  ];

  for (const s of signage) {
    assets.push({
      id: `signage-${s.slug}`,
      name: s.name,
      category: 'signage',
      srcRelPath: `src/assets/signage/${s.slug}.svg`,
      publicSvgRelPath: `public/assets/branding/signage-${s.slug}.svg`,
      publicPngRelPath: `public/assets/branding/signage-${s.slug}.png`,
      pngWidth: 1024,
      viewBox: s.viewBox,
      intendedUse: s.desc,
      themeCompatibility: 'both',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${s.viewBox}" fill="none">
  <title>${s.name.replace(/&/g, '&amp;')}</title>
  <desc>${s.desc.replace(/&/g, '&amp;')}</desc>
  ${s.body}
</svg>`,
    });
  }

  return assets;
}
