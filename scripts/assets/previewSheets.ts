import { CORE_ICON_DEFS, DESTINATION_DEFS } from './icons';
import { craftCrownPaths, craftWordmarkPaths } from './branding';

export interface PreviewSheetSpec {
  id: string;
  name: string;
  fileName: string;
  width: number;
  height: number;
  intendedUse: string;
  svg: string;
}

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sectionHeader(x: number, y: number, w: number, tag: string, title: string, accent = '#FF6A24'): string {
  const pillW = Math.min(w, Math.max(280, title.length * 13.5 + 88));
  return `<g transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="${w}" height="44" rx="6" fill="#20232A" stroke="#343844" stroke-width="1.5"/>
    <path d="M0 6 Q0 0 6 0 L${pillW} 0 L${pillW - 14} 44 L6 44 Q0 44 0 38 Z" fill="${accent}"/>
    <text x="16" y="28" fill="#17191E" font-family="JetBrains Mono, DejaVu Sans, monospace" font-weight="800" font-size="17">${escXml(tag)}</text>
    <text x="56" y="28" fill="#17191E" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="18" letter-spacing="1">${escXml(title)}</text>
  </g>`;
}

function sheetFrame(w: number, h: number, subtitle: string, badge: string): string {
  return `<rect x="0" y="0" width="${w}" height="${h}" fill="#17191E"/>
  <rect x="18" y="18" width="${w - 36}" height="${h - 36}" rx="14" fill="#17191E" stroke="#F1EEE6" stroke-width="4"/>
  <rect x="28" y="28" width="${w - 56}" height="${h - 56}" rx="10" fill="none" stroke="#2D313B" stroke-width="1.5"/>
  <!-- Top Brand Header Strip -->
  <rect x="44" y="44" width="${w - 88}" height="104" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  <path d="M44 54 Q44 44 54 44 L440 44 L416 148 L54 148 Q44 148 44 138 Z" fill="#FF6A24"/>
  <g transform="translate(64, 62) scale(0.72)">
    ${craftCrownPaths('#17191E', '#FAF8F2', 5)}
  </g>
  <g transform="translate(162, 62) scale(0.56)">
    ${craftWordmarkPaths('#17191E')}
  </g>
  <text x="456" y="92" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="30" letter-spacing="1.2">${escXml(subtitle)}</text>
  <text x="456" y="124" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-weight="500" font-size="16">MAKE WORK MOVE.  ·  ONE WORKSPACE. HUMANS AND AGENTS. ONE DELIVERY SYSTEM.</text>
  <rect x="${w - 280}" y="70" width="212" height="50" rx="6" fill="#D9F04A" stroke="#17191E" stroke-width="2.5"/>
  <text x="${w - 174}" y="101" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="17">${escXml(badge)}</text>`;
}

function imgTag(dataUri: string | undefined, x: number, y: number, w: number, h: number): string {
  if (!dataUri) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#2A2E38" stroke="#C94D2B" stroke-width="2"/>`;
  }
  return `<image href="${dataUri}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
}

export interface PreviewBuildInput {
  pngMap: Map<string, string>; // key: asset id or custom key -> data:image/png;base64,...
  totalSvgCount: number;
  totalPngCount: number;
}

export function buildPreviewSheets(input: PreviewBuildInput): PreviewSheetSpec[] {
  const { pngMap, totalSvgCount, totalPngCount } = input;
  const sheets: PreviewSheetSpec[] = [];

  // =========================================================================
  // 1. BRANDING PREVIEW SHEET (2048 x 1620)
  // =========================================================================
  {
    const W = 2048;
    const H = 1620;
    const palette = [
      { name: 'Graphite Ink', hex: '#17191E', role: 'Primary Void / Ink', text: '#FAF8F2' },
      { name: 'Deep Charcoal', hex: '#20232A', role: 'Elevated Panel', text: '#FAF8F2' },
      { name: 'Bone Paper', hex: '#F1EEE6', role: 'Editorial Surface', text: '#17191E' },
      { name: 'Warm White', hex: '#FAF8F2', role: 'Primary Light Ink', text: '#17191E' },
      { name: 'Signal Orange', hex: '#FF6A24', role: 'Signature Primary', text: '#17191E' },
      { name: 'Rust', hex: '#C94D2B', role: 'Secondary Structural', text: '#FAF8F2' },
      { name: 'Acid Yellow', hex: '#D9F04A', role: 'High-Vis Active Accent', text: '#17191E' },
      { name: 'Steel Grey', hex: '#81858D', role: 'Muted Technical Copy', text: '#17191E' },
    ];

    const logoCards = [
      { id: 'brand-logo-primary', label: '01 · PRIMARY HORIZONTAL', bg: '#17191E', border: '#343844', x: 44, y: 230, w: 624, h: 248, pad: 24 },
      { id: 'brand-logo-compact', label: '02 · COMPACT LOCKUP', bg: '#20232A', border: '#343844', x: 692, y: 230, w: 624, h: 248, pad: 34 },
      { id: 'brand-logo-stacked', label: '03 · STACKED VERTICAL', bg: '#17191E', border: '#343844', x: 1340, y: 230, w: 664, h: 248, pad: 18 },

      { id: 'brand-logo-dark', label: '04 · DARK SURFACE BADGE', bg: '#262A34', border: '#343844', x: 44, y: 500, w: 472, h: 224, pad: 22 },
      { id: 'brand-logo-light', label: '05 · LIGHT PAPER BADGE', bg: '#F1EEE6', border: '#D4CFC3', x: 540, y: 500, w: 472, h: 224, pad: 22, darkLabel: true },
      { id: 'brand-logo-mono-black', label: '06 · MONOCHROME BLACK', bg: '#FAF8F2', border: '#D4CFC3', x: 1036, y: 500, w: 472, h: 224, pad: 28, darkLabel: true },
      { id: 'brand-logo-mono-white', label: '07 · MONOCHROME WHITE', bg: '#17191E', border: '#343844', x: 1532, y: 500, w: 472, h: 224, pad: 28 },

      { id: 'brand-logo-wordmark', label: '08 · WORDMARK ONLY', bg: '#20232A', border: '#343844', x: 44, y: 748, w: 500, h: 204, pad: 28 },
      { id: 'brand-logo-symbol', label: '09 · CROWN SYMBOL', bg: '#20232A', border: '#343844', x: 568, y: 748, w: 320, h: 204, pad: 24 },
      { id: 'brand-logo-app-small', label: '10 · SMALL APP STAMP', bg: '#20232A', border: '#343844', x: 912, y: 748, w: 320, h: 204, pad: 28 },
      { id: 'brand-symbol-crown-framed', label: '11 · FRAMED CROWN BADGE', bg: '#20232A', border: '#343844', x: 1256, y: 748, w: 360, h: 204, pad: 24 },
      { id: 'brand-symbol-portal-ring', label: '12 · PORTAL GATEWAY RING', bg: '#20232A', border: '#343844', x: 1640, y: 748, w: 364, h: 204, pad: 24 },
    ];

    const appLadder = [
      { size: 1024, box: 170, x: 64 },
      { size: 512, box: 132, x: 266 },
      { size: 256, box: 104, x: 428 },
      { size: 128, box: 84, x: 560 },
      { size: 64, box: 64, x: 672 },
      { size: 32, box: 44, x: 764 },
      { size: 16, box: 28, x: 836 },
    ];

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  ${sheetFrame(W, H, 'BRAND IDENTITY & LOGO SYSTEM', 'PREVIEW 01 / 05')}
  ${sectionHeader(44, 170, W - 88, '01', 'LOGO LOCKUPS, MONOCHROME VARIANTS & BRAND SYMBOLS')}
  ${logoCards
    .map(
      (c) => `<g>
    <rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="10" fill="${c.bg}" stroke="${c.border}" stroke-width="2"/>
    ${imgTag(pngMap.get(c.id), c.x + c.pad, c.y + 18, c.w - c.pad * 2, c.h - 56)}
    <text x="${c.x + 16}" y="${c.y + c.h - 14}" fill="${c.darkLabel ? '#20232A' : '#A5A9B3'}" font-family="JetBrains Mono, monospace" font-weight="700" font-size="13">${escXml(c.label)}</text>
  </g>`,
    )
    .join('\n')}

  <!-- App Icon Ladder & Browser Tab Preview -->
  ${sectionHeader(44, 982, 1140, '02', 'APP ICON EXPORT LADDER (1024PX TO 16PX + FAVICON.ICO)')}
  <rect x="44" y="1040" width="1140" height="248" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  ${appLadder
    .map(
      (item) => `<g>
    ${imgTag(pngMap.get(`app-icon-${item.size}`), item.x, 1236 - item.box, item.box, item.box)}
    <text x="${item.x + item.box / 2}" y="1266" text-anchor="middle" fill="#F1EEE6" font-family="JetBrains Mono, monospace" font-weight="700" font-size="13">${item.size}px</text>
  </g>`,
    )
    .join('\n')}
  <!-- Browser Tab Mockup -->
  <g transform="translate(888, 1084)">
    <rect x="0" y="0" width="276" height="154" rx="8" fill="#17191E" stroke="#343844" stroke-width="2"/>
    <rect x="12" y="14" width="252" height="44" rx="6" fill="#262A34" stroke="#FF6A24" stroke-width="1.5"/>
    ${imgTag(pngMap.get('app-icon-64'), 20, 22, 28, 28)}
    <text x="56" y="41" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="12.5">CRAFT — Make Work Move.</text>
    <text x="16" y="92" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="700" font-size="13">FAVICON.ICO READY</text>
    <text x="16" y="114" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="12">16×16 · 32×32 · 64×64</text>
    <text x="16" y="136" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="12">+ SVG Master Tab Icon</text>
  </g>

  <!-- Clear Space & Usage Rules Box -->
  ${sectionHeader(1208, 982, 796, '03', 'CLEAR SPACE & TYPOGRAPHIC LOCKUP')}
  <rect x="1208" y="1040" width="796" height="248" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  <rect x="1236" y="1068" width="352" height="192" rx="8" fill="#17191E" stroke="#D9F04A" stroke-width="2" stroke-dasharray="8 6"/>
  ${imgTag(pngMap.get('brand-logo-compact'), 1266, 1110, 292, 106)}
  <text x="1412" y="1090" text-anchor="middle" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="700" font-size="12">MIN CLEAR SPACE = 1× CROWN HEIGHT</text>
  <text x="1616" y="1092" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="22">Bricolage Grotesque</text>
  <text x="1616" y="1116" fill="#FF6A24" font-family="JetBrains Mono, monospace" font-size="13">Display / World Headlines (700–800)</text>
  <text x="1616" y="1156" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="600" font-size="20">Plus Jakarta Sans / Inter</text>
  <text x="1616" y="1180" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">Primary UI &amp; Body Copy (400–700)</text>
  <text x="1616" y="1220" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="700" font-size="18">JetBrains Mono</text>
  <text x="1616" y="1244" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">Technical Metadata, Code &amp; Badges</text>

  <!-- Official Palette Strip -->
  ${sectionHeader(44, 1318, W - 88, '04', 'OFFICIAL CRAFT COLOR TOKENS (DESIGN SYSTEM PALETTE)')}
  <g transform="translate(44, 1378)">
    ${palette
      .map((p, idx) => {
        const cw = 230;
        const gap = 17;
        const x = idx * (cw + gap);
        return `<g transform="translate(${x}, 0)">
      <rect x="0" y="0" width="${cw}" height="176" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
      <rect x="12" y="12" width="${cw - 24}" height="86" rx="6" fill="${p.hex}" stroke="#3B404E" stroke-width="1.5"/>
      <text x="24" y="62" fill="${p.text}" font-family="JetBrains Mono, monospace" font-weight="800" font-size="18">${p.hex}</text>
      <text x="14" y="124" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="16">${escXml(p.name)}</text>
      <text x="14" y="148" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="12">${escXml(p.role)}</text>
    </g>`;
      })
      .join('\n')}
  </g>
</svg>`;

    sheets.push({
      id: 'preview-branding',
      name: 'Branding Preview Sheet',
      fileName: 'branding-preview.png',
      width: W,
      height: H,
      intendedUse: 'Visual quality-control catalog of all CRAFT logo lockups, brand symbols, app icon ladder, and palette tokens',
      svg,
    });
  }

  // =========================================================================
  // 2. ICON PREVIEW SHEET (2048 x 1960)
  // =========================================================================
  {
    const W = 2048;
    const H = 1960;

    // Group core icons by category
    const categoriesOrder = [
      { key: 'navigation', label: 'NAVIGATION' },
      { key: 'company', label: 'COMPANY OS' },
      { key: 'work', label: 'WORK OS' },
      { key: 'build', label: 'BUILD OS' },
      { key: 'agents', label: 'AGENT OS' },
      { key: 'automation', label: 'AUTOMATION' },
      { key: 'ai', label: 'AI HUB' },
      { key: 'knowledge', label: 'KNOWLEDGE' },
      { key: 'administration', label: 'ADMIN' },
      { key: 'controls', label: 'UI CONTROLS' },
    ];

    // Layout Continent I (The Core) 9 Destination Icons across 1 full-width 9-column row showing Primary, Active, and Mono variants!
    const destTileW = 208;
    const destGap = 11;
    const destRowXml = DESTINATION_DEFS.slice(0, 9).map((d, i) => {
      const x = 44 + i * (destTileW + destGap);
      const y = 232;
      return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="${destTileW}" height="246" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
        <text x="14" y="28" fill="#FF6A24" font-family="JetBrains Mono, monospace" font-weight="800" font-size="15">${d.number}</text>
        <text x="44" y="28" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="13">${escXml(d.name.replace('The ', '').toUpperCase())}</text>
        <!-- Primary Tile -->
        <g transform="translate(22, 46) scale(2.15)">
          <rect x="2" y="2" width="28" height="28" rx="6" fill="#FF6A24" stroke="#17191E" stroke-width="2.2"/>
          <g transform="translate(4, 4)" color="#17191E" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" fill="none">
            ${d.glyphPaths}
          </g>
        </g>
        <!-- Active Tile -->
        <g transform="translate(116, 46) scale(2.15)">
          <rect x="2" y="2" width="28" height="28" rx="6" fill="#17191E" stroke="#D9F04A" stroke-width="2.2"/>
          <g transform="translate(4, 4)" color="#D9F04A" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" fill="none">
            ${d.glyphPaths}
          </g>
        </g>
        <!-- Monochrome on Dark + Light swatches -->
        <rect x="16" y="132" width="84" height="62" rx="6" fill="#17191E" stroke="#343844" stroke-width="1.5"/>
        <g transform="translate(40, 145) scale(1.5)" color="#FAF8F2" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none">
          ${d.glyphPaths}
        </g>
        <rect x="108" y="132" width="84" height="62" rx="6" fill="#F1EEE6" stroke="#D4CFC3" stroke-width="1.5"/>
        <g transform="translate(132, 145) scale(1.5)" color="#17191E" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none">
          ${d.glyphPaths}
        </g>
        <text x="${destTileW / 2}" y="220" text-anchor="middle" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="11">${escXml(d.osLabel.toUpperCase())}</text>
      </g>`;
    }).join('\n');

    // Render all 64 Core Application Icons in a clean 8-column x 8-row grid with category badge pills
    const gridCols = 8;
    const cellW = 232;
    const cellH = 148;
    const cellGapX = 14;
    const cellGapY = 14;
    const catColors: Record<string, string> = {
      navigation: '#FF6A24',
      company: '#D9F04A',
      work: '#FF6A24',
      build: '#C94D2B',
      agents: '#D9F04A',
      automation: '#D9F04A',
      ai: '#FF6A24',
      knowledge: '#F1EEE6',
      administration: '#81858D',
      controls: '#F1EEE6',
    };

    const coreGridXml = CORE_ICON_DEFS.map((icon, idx) => {
      const col = idx % gridCols;
      const row = Math.floor(idx / gridCols);
      const x = 44 + col * (cellW + cellGapX);
      const y = 576 + row * (cellH + cellGapY);
      const catTag = categoriesOrder.find((c) => c.key === icon.category)?.label ?? icon.category.toUpperCase();
      const accent = catColors[icon.category] ?? '#FF6A24';
      return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="${cellW}" height="${cellH}" rx="10" fill="#20232A" stroke="#343844" stroke-width="1.5"/>
        <rect x="12" y="12" width="106" height="22" rx="4" fill="#17191E" stroke="#2F3440" stroke-width="1"/>
        <circle cx="24" cy="23" r="3.5" fill="${accent}"/>
        <text x="34" y="27" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-weight="700" font-size="10">${escXml(catTag)}</text>
        <!-- Dark swatch icon -->
        <rect x="16" y="44" width="96" height="62" rx="8" fill="#17191E" stroke="#343844" stroke-width="1.5"/>
        <g transform="translate(46, 57) scale(1.5)" color="#FAF8F2" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none">
          ${icon.paths}
        </g>
        <!-- Light swatch icon -->
        <rect x="120" y="44" width="96" height="62" rx="8" fill="#F1EEE6" stroke="#D4CFC3" stroke-width="1.5"/>
        <g transform="translate(150, 57) scale(1.5)" color="#17191E" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none">
          ${icon.paths}
        </g>
        <text x="14" y="132" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="12.5">${escXml(icon.name)}</text>
        <text x="${cellW - 14}" y="132" text-anchor="end" fill="#81858D" font-family="JetBrains Mono, monospace" font-size="10">${escXml(icon.slug)}</text>
      </g>`;
    }).join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  ${sheetFrame(W, H, 'COMPLETE VECTOR ICON SYSTEM (91 SVGS)', 'PREVIEW 02 / 05')}
  ${sectionHeader(44, 170, W - 88, '01', 'NINE DESTINATION ICONS — PRIMARY · ACTIVE · MONO (27 SVGS)')}
  ${destRowXml}
  ${sectionHeader(44, 512, W - 88, '02', 'CORE APPLICATION ICON SET — 24×24 GRID · 1.85PX STROKE · CURRENTCOLOR (64 SVGS)')}
  ${coreGridXml}
  <text x="${W / 2}" y="${H - 44}" text-anchor="middle" fill="#81858D" font-family="JetBrains Mono, monospace" font-size="14">ALL ICONS CONSTRUCTED ON CONSISTENT 24×24 COORDINATE GRID · STROKE-WIDTH 1.85PX · ROUND CAPS &amp; JOINS · DARK &amp; LIGHT THEME VERIFIED</text>
</svg>`;

    sheets.push({
      id: 'preview-icons',
      name: 'Icon Preview Sheet',
      fileName: 'icon-preview-sheet.png',
      width: W,
      height: H,
      intendedUse: 'Visual catalog of all 27 CRAFT destination icon variants and 64 core application icons on dark and light surfaces',
      svg,
    });
  }

  // =========================================================================
  // 3. DESTINATION & WORLD ASSET SHEET (2400 x 2320)
  // =========================================================================
  {
    const W = 2400;
    const H = 2320;
    const districts = [
      { id: 'district-01-headquarters', num: '01', name: 'THE HEADQUARTERS', os: 'Company OS · Dome Citadel' },
      { id: 'district-02-mission-yard', num: '02', name: 'THE MISSION YARD', os: 'Work OS · Command Canopy' },
      { id: 'district-03-garage', num: '03', name: 'THE GARAGE', os: 'Engineering OS · Heavy Workshop Bay' },
      { id: 'district-04-crew-district', num: '04', name: 'THE CREW DISTRICT', os: 'Agent OS · Multi-Tier Quarter' },
      { id: 'district-05-workshop', num: '05', name: 'THE WORKSHOP', os: 'Coding Studio · Dev Shack' },
      { id: 'district-06-circuit-lab', num: '06', name: 'THE CIRCUIT LAB', os: 'Automation OS · Bio-Reactor Dome' },
      { id: 'district-07-signal-tower', num: '07', name: 'THE SIGNAL TOWER', os: 'AI Hub · Radio Broadcast Spire' },
      { id: 'district-08-archive', num: '08', name: 'THE ARCHIVE', os: 'Knowledge OS · Golden Glass Rotunda' },
      { id: 'district-09-portal-gate', num: '09', name: 'THE PORTAL GATE', os: 'Integration OS · Stone Vortex Arch' },
    ];

    const cardW = 754;
    const cardH = 440;
    const gap = 25;
    const districtCardsXml = districts
      .map((d, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const x = 44 + col * (cardW + gap);
        const y = 230 + row * (cardH + gap);
        return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="${cardW}" height="${cardH}" rx="12" fill="#20232A" stroke="#343844" stroke-width="2"/>
        <rect x="14" y="14" width="${cardW - 28}" height="354" rx="8" fill="#17191E" stroke="#2D313B" stroke-width="1.5"/>
        ${imgTag(pngMap.get(d.id), 14 + (cardW - 28 - 348) / 2, 17, 348, 348)}
        <rect x="16" y="376" width="52" height="44" rx="6" fill="#FF6A24"/>
        <text x="42" y="406" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="22">${d.num}</text>
        <text x="82" y="397" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="20">${escXml(d.name)}</text>
        <text x="82" y="418" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">${escXml(d.os)}</text>
        <text x="${cardW - 20}" y="405" text-anchor="end" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="700" font-size="12">SVG + 1600PX PNG</text>
      </g>`;
      })
      .join('\n');

    const characters = [
      { id: 'char-rocksoul', name: 'ROCKSOUL', role: 'The Operator' },
      { id: 'char-muthenroshi', name: 'MUTHENROSHI', role: 'The Mentor' },
      { id: 'char-rocks-mascot', name: 'ROCKS', role: 'The Mascot' },
      { id: 'char-craft-bot', name: 'CRAFT-BOT', role: 'AI Assistant' },
      { id: 'char-craft-cat', name: 'CRAFT-CAT', role: 'Night Observer' },
    ];

    const charW = 446;
    const charGap = 20;
    const charXml = characters
      .map((c, idx) => {
        const x = 44 + idx * (charW + charGap);
        const y = 1682;
        return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="${charW}" height="248" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
        <rect x="14" y="14" width="206" height="220" rx="8" fill="#17191E" stroke="#2D313B" stroke-width="1.5"/>
        ${imgTag(pngMap.get(c.id), 24, 24, 186, 186)}
        <text x="236" y="88" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="22">${escXml(c.name)}</text>
        <text x="236" y="116" fill="#FF6A24" font-family="JetBrains Mono, monospace" font-weight="700" font-size="14">${escXml(c.role)}</text>
        <text x="236" y="156" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="12">SVG MASTER</text>
        <text x="236" y="176" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-size="12">1024×1024 PNG</text>
      </g>`;
      })
      .join('\n');

    const envProps = [
      { id: 'env-bridge-arch', label: 'Bridge Arch' },
      { id: 'env-street-lamp', label: 'Street Lamp' },
      { id: 'env-dish-antenna', label: 'Dish Antenna' },
      { id: 'env-conduit-pipe', label: 'Conduit Pipe' },
      { id: 'env-gear-machine', label: 'Gear Machine' },
      { id: 'env-crown-banner', label: 'Crown Banner' },
      { id: 'env-vault-door', label: 'Vault Door' },
      { id: 'env-crate-stack', label: 'Crate Stack' },
      { id: 'env-signal-light', label: 'Signal Light' },
      { id: 'env-stone-stairs', label: 'Stone Stairs' },
    ];
    const propW = 219;
    const propGap = 13.5;
    const propXml = envProps
      .map((p, idx) => {
        const x = 44 + idx * (propW + propGap);
        const y = 2010;
        return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="${propW}" height="240" rx="10" fill="#20232A" stroke="#343844" stroke-width="1.5"/>
        <rect x="12" y="12" width="${propW - 24}" height="176" rx="6" fill="#17191E" stroke="#2D313B" stroke-width="1.2"/>
        ${imgTag(pngMap.get(p.id), 24, 24, propW - 48, 152)}
        <text x="${propW / 2}" y="218" text-anchor="middle" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-weight="700" font-size="13">${escXml(p.label)}</text>
      </g>`;
      })
      .join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  ${sheetFrame(W, H, 'CRAFT WORLD — DISTRICTS, CHARACTERS & PROPS', 'PREVIEW 03 / 05')}
  ${sectionHeader(44, 170, W - 88, '01', 'NINE STANDALONE ARCHITECTURAL DISTRICT ILLUSTRATIONS (640×640 SVG · 1600×1600 PNG)')}
  ${districtCardsXml}
  ${sectionHeader(44, 1622, W - 88, '02', 'ORIGINAL CRAFT CHARACTER & MASCOT PACK (5 VECTOR CHARACTERS)')}
  ${charXml}
  ${sectionHeader(44, 1950, W - 88, '03', 'REUSABLE ENVIRONMENTAL & MECHANICAL PROPS (10 OF 16 SHOWN · 1024×1024 PNG)')}
  ${propXml}
</svg>`;

    sheets.push({
      id: 'preview-destinations',
      name: 'Destination & World Asset Sheet',
      fileName: 'destination-asset-sheet.png',
      width: W,
      height: H,
      intendedUse: 'Visual gallery of all 9 standalone CRAFT district buildings, 5 characters, and reusable environmental props',
      svg,
    });
  }

  // =========================================================================
  // 4. TEXTURE, PATTERN & SIGNAGE PREVIEW SHEET (2048 x 1920)
  // =========================================================================
  {
    const W = 2048;
    const H = 1920;
    const textures = [
      { id: 'texture-rough-paper', label: 'Rough Paper', cat: 'PAPER' },
      { id: 'texture-torn-paper', label: 'Torn Paper', cat: 'PAPER' },
      { id: 'texture-halftone-fine', label: 'Halftone Fine', cat: 'HALFTONE' },
      { id: 'texture-halftone-coarse', label: 'Halftone Coarse', cat: 'HALFTONE' },
      { id: 'texture-photocopy-grain', label: 'Photocopy Grain', cat: 'GRAIN' },
      { id: 'texture-ink-noise', label: 'Ink Noise', cat: 'GRAIN' },
      { id: 'texture-concrete-surface', label: 'Concrete Surface', cat: 'INDUSTRIAL' },
      { id: 'texture-industrial-plate', label: 'Industrial Plate', cat: 'INDUSTRIAL' },
      { id: 'texture-subtle-scratches', label: 'Subtle Scratches', cat: 'INDUSTRIAL' },
      { id: 'texture-print-registration', label: 'Print Registration', cat: 'PRINT' },
    ];

    const texW = 376;
    const texH = 236;
    const texGap = 20;
    const texXml = textures
      .map((t, idx) => {
        const col = idx % 5;
        const row = Math.floor(idx / 5);
        const x = 44 + col * (texW + texGap);
        const y = 232 + row * (texH + texGap);
        return `<g transform="translate(${x}, ${y})">
        <defs><clipPath id="clip-tex-${idx}"><rect x="14" y="14" width="${texW - 28}" height="166" rx="4"/></clipPath></defs>
        <rect x="0" y="0" width="${texW}" height="${texH}" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
        <g clip-path="url(#clip-tex-${idx})">
          <image href="${pngMap.get(t.id) ?? ''}" x="14" y="14" width="${texW - 28}" height="166" preserveAspectRatio="xMidYMid slice"/>
        </g>
        <rect x="14" y="14" width="${texW - 28}" height="166" rx="4" fill="none" stroke="#343844" stroke-width="1.5"/>
        <text x="16" y="212" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="15">${escXml(t.label)}</text>
        <text x="${texW - 16}" y="212" text-anchor="end" fill="#FF6A24" font-family="JetBrains Mono, monospace" font-weight="700" font-size="12">${t.cat}</text>
      </g>`;
      })
      .join('\n');

    const patterns = [
      { id: 'pattern-diagonal-stripes', label: 'Diagonal Stripes' },
      { id: 'pattern-warning-hazard', label: 'Warning Hazard' },
      { id: 'pattern-signal-waves', label: 'Signal Waves' },
      { id: 'pattern-mechanical-grid', label: 'Mechanical Grid' },
      { id: 'pattern-geometric-repeat', label: 'Crown Chevron' },
      { id: 'pattern-dotted-matrix', label: 'Plus &amp; Dot Matrix' },
      { id: 'pattern-structural-lines', label: 'Crosshatch Lines' },
      { id: 'pattern-circuit-trace', label: 'Circuit Trace' },
    ];
    const patW = 474;
    const patH = 216;
    const patGap = 21;
    const patXml = patterns
      .map((p, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const x = 44 + col * (patW + patGap);
        const y = 808 + row * (patH + patGap);
        return `<g transform="translate(${x}, ${y})">
        <defs><clipPath id="clip-pat-${idx}"><rect x="14" y="14" width="${patW - 28}" height="148" rx="4"/></clipPath></defs>
        <rect x="0" y="0" width="${patW}" height="${patH}" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
        <g clip-path="url(#clip-pat-${idx})">
          <image href="${pngMap.get(p.id) ?? ''}" x="14" y="14" width="${patW - 28}" height="148" preserveAspectRatio="xMidYMid slice"/>
        </g>
        <rect x="14" y="14" width="${patW - 28}" height="148" rx="4" fill="none" stroke="#343844" stroke-width="1.5"/>
        <text x="16" y="194" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="15">${p.label}</text>
        <text x="${patW - 16}" y="194" text-anchor="end" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-size="12">TILEABLE 1024PX</text>
      </g>`;
      })
      .join('\n');

    const signage = [
      { id: 'signage-orange-banner', label: 'Orange Banner' },
      { id: 'signage-directional-arrow', label: 'Direction Arrow' },
      { id: 'signage-hand-drawn-arrow', label: 'Curved Arrow' },
      { id: 'signage-zine-label', label: 'Zine Label Tape' },
      { id: 'signage-number-badge', label: 'Number Badge' },
      { id: 'signage-section-divider', label: 'Section Divider', lightBg: true },
      { id: 'signage-warning-strip', label: 'Warning Strip' },
      { id: 'signage-industrial-sticker', label: 'CRAFT Sticker' },
      { id: 'signage-crown-stamp', label: 'Crown Stamp' },
      { id: 'signage-portal-ring-emblem', label: 'Portal Ring' },
      { id: 'signage-destination-plate', label: 'District Plate' },
      { id: 'signage-decorative-marks', label: 'Zine Marks' },
    ];
    const signW = 310;
    const signH = 224;
    const signGap = 20;
    const signXml = signage
      .map((s, idx) => {
        const col = idx % 6;
        const row = Math.floor(idx / 6);
        const x = 44 + col * (signW + signGap);
        const y = 1356 + row * (signH + signGap);
        const stageFill = s.lightBg ? '#F1EEE6' : '#17191E';
        return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="${signW}" height="${signH}" rx="10" fill="#20232A" stroke="#343844" stroke-width="1.5"/>
        <rect x="12" y="12" width="${signW - 24}" height="156" rx="6" fill="${stageFill}" stroke="#2D313B" stroke-width="1.2"/>
        ${imgTag(pngMap.get(s.id), 22, 22, signW - 44, 136)}
        <text x="${signW / 2}" y="202" text-anchor="middle" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-weight="700" font-size="13">${escXml(s.label)}</text>
      </g>`;
      })
      .join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  ${sheetFrame(W, H, 'TEXTURES, TILEABLE PATTERNS & PUNK-ZINE SIGNAGE', 'PREVIEW 04 / 05')}
  ${sectionHeader(44, 170, W - 88, '01', 'TILEABLE SURFACE TEXTURES — PAPER · HALFTONE · GRAIN · INDUSTRIAL (10 ASSETS)')}
  ${texXml}
  ${sectionHeader(44, 748, W - 88, '02', 'SEAMLESS GRAPHIC PATTERNS — HAZARD · ZINE · BLUEPRINT · CIRCUIT (8 ASSETS)')}
  ${patXml}
  ${sectionHeader(44, 1296, W - 88, '03', 'PUNK-ZINE SIGNAGE, TAPE STRIPS & STICKER PACK (12 ASSETS)')}
  ${signXml}
</svg>`;

    sheets.push({
      id: 'preview-textures',
      name: 'Texture & Pattern Preview Sheet',
      fileName: 'texture-preview-sheet.png',
      width: W,
      height: H,
      intendedUse: 'Visual catalog of all 10 textures, 8 seamless patterns, and 12 punk-zine signage/sticker assets',
      svg,
    });
  }

  // =========================================================================
  // 5. FULL BRAND OVERVIEW EXECUTIVE SHEET (2400 x 1800)
  // =========================================================================
  {
    const W = 2400;
    const H = 1800;
    const districtsMini = [
      { id: 'district-01-headquarters', num: '01', name: 'Headquarters' },
      { id: 'district-02-mission-yard', num: '02', name: 'Mission Yard' },
      { id: 'district-03-garage', num: '03', name: 'The Garage' },
      { id: 'district-04-crew-district', num: '04', name: 'Crew District' },
      { id: 'district-05-workshop', num: '05', name: 'The Workshop' },
      { id: 'district-06-circuit-lab', num: '06', name: 'Circuit Lab' },
      { id: 'district-07-signal-tower', num: '07', name: 'Signal Tower' },
      { id: 'district-08-archive', num: '08', name: 'The Archive' },
      { id: 'district-09-portal-gate', num: '09', name: 'Portal Gate' },
    ];
    const paletteMini = [
      { hex: '#17191E', name: 'Graphite Ink', text: '#FAF8F2' },
      { hex: '#20232A', name: 'Charcoal', text: '#FAF8F2' },
      { hex: '#F1EEE6', name: 'Bone Paper', text: '#17191E' },
      { hex: '#FAF8F2', name: 'Warm White', text: '#17191E' },
      { hex: '#FF6A24', name: 'Signal Orange', text: '#17191E' },
      { hex: '#C94D2B', name: 'Rust', text: '#FAF8F2' },
      { hex: '#D9F04A', name: 'Acid Yellow', text: '#17191E' },
      { hex: '#81858D', name: 'Steel Grey', text: '#17191E' },
    ];

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  ${sheetFrame(W, H, 'CRAFT COMPLETE BRAND & VECTOR ASSET ECOSYSTEM', 'OVERVIEW 05 / 05')}

  <!-- ROW 1: Logos + App Icon + Color Tokens -->
  ${sectionHeader(44, 170, 1140, '01', 'LOGO SYSTEM & APP ICON SUITE')}
  <rect x="44" y="226" width="1140" height="314" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  <rect x="64" y="246" width="510" height="176" rx="8" fill="#17191E" stroke="#343844" stroke-width="1.5"/>
  ${imgTag(pngMap.get('brand-logo-primary'), 84, 260, 470, 148)}
  <rect x="594" y="246" width="276" height="176" rx="8" fill="#F1EEE6" stroke="#D4CFC3" stroke-width="1.5"/>
  ${imgTag(pngMap.get('brand-logo-light'), 610, 262, 244, 144)}
  <rect x="890" y="246" width="274" height="176" rx="8" fill="#17191E" stroke="#343844" stroke-width="1.5"/>
  ${imgTag(pngMap.get('app-icon-1024'), 952, 258, 150, 150)}
  <text x="64" y="454" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-weight="700" font-size="14">10 LOGO VARIATIONS · 3 BRAND SYMBOLS · 7 APP ICON PNG SIZES (1024→16PX) · FAVICON.ICO</text>
  <text x="64" y="482" fill="#A5A9B3" font-family="DejaVu Sans, sans-serif" font-size="15">Pure vector paths with zero external font dependency in the wordmark &amp; crown emblem.</text>
  <rect x="64" y="498" width="248" height="26" rx="4" fill="#FF6A24"/>
  <text x="188" y="516" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="12">RIOT GRUNGE × EDITORIAL</text>
  <rect x="326" y="498" width="242" height="26" rx="4" fill="#D9F04A"/>
  <text x="447" y="516" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="12">CONTROLLED CHAOS OS</text>

  ${sectionHeader(1208, 170, 1148, '02', 'COLOR TOKENS & TYPOGRAPHY HIERARCHY')}
  <rect x="1208" y="226" width="1148" height="314" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  ${paletteMini
    .map((p, i) => {
      const x = 1228 + i * 139;
      return `<g transform="translate(${x}, 246)">
      <rect x="0" y="0" width="128" height="86" rx="6" fill="${p.hex}" stroke="#3B404E" stroke-width="1.5"/>
      <text x="64" y="48" text-anchor="middle" fill="${p.text}" font-family="JetBrains Mono, monospace" font-weight="800" font-size="13">${p.hex}</text>
      <text x="64" y="108" text-anchor="middle" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="12">${escXml(p.name)}</text>
    </g>`;
    })
    .join('\n')}
  <line x1="1228" y1="376" x2="2336" y2="376" stroke="#343844" stroke-width="1.5"/>
  <text x="1228" y="424" fill="#FF6A24" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="38">Aa</text>
  <text x="1296" y="410" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="20">Bricolage Grotesque</text>
  <text x="1296" y="432" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">World Display &amp; Headlines</text>
  <text x="1604" y="424" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="600" font-size="38">Aa</text>
  <text x="1670" y="410" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="20">Plus Jakarta Sans / Inter</text>
  <text x="1670" y="432" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">Interface Copy &amp; Readability</text>
  <text x="2008" y="424" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="700" font-size="36">Aa</text>
  <text x="2074" y="410" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-weight="700" font-size="19">JetBrains Mono</text>
  <text x="2074" y="432" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">Code, Slugs &amp; Metadata</text>
  <rect x="1228" y="458" width="1108" height="62" rx="6" fill="#F1EEE6"/>
  <text x="1782" y="497" text-anchor="middle" fill="#17191E" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="20.5" letter-spacing="0.8">RIOT IN THE VISUALS. ORDER IN THE SYSTEM. FREEDOM IN THE WORKFLOW.</text>

  <!-- ROW 2: All 9 Standalone District Illustrations (3x3 compact gallery on left) + Characters & Icons on right -->
  ${sectionHeader(44, 566, 1480, '03', 'NINE STANDALONE ARCHITECTURAL DISTRICTS (MODULAR VECTOR MASTERS + 1600PX PNG)')}
  <rect x="44" y="622" width="1480" height="726" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  ${districtsMini
    .map((d, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cw = 468;
      const ch = 222;
      const x = 64 + col * (cw + 18);
      const y = 640 + row * (ch + 16);
      return `<g transform="translate(${x}, ${y})">
      <rect x="0" y="0" width="${cw}" height="${ch}" rx="8" fill="#17191E" stroke="#343844" stroke-width="1.5"/>
      ${imgTag(pngMap.get(d.id), 16, 12, 198, 198)}
      <rect x="230" y="44" width="44" height="32" rx="5" fill="#FF6A24"/>
      <text x="252" y="66" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="16">${d.num}</text>
      <text x="230" y="108" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="20">${escXml(d.name)}</text>
      <text x="230" y="136" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">Standalone SVG</text>
      <text x="230" y="158" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-size="13">1600×1600 PNG</text>
    </g>`;
    })
    .join('\n')}

  ${sectionHeader(1548, 566, 808, '04', 'CHARACTERS & DESTINATION ICONS')}
  <rect x="1548" y="622" width="808" height="398" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  ${[
    { id: 'char-rocksoul', name: 'ROCKSOUL' },
    { id: 'char-muthenroshi', name: 'MUTHENROSHI' },
    { id: 'char-rocks-mascot', name: 'ROCKS' },
    { id: 'char-craft-bot', name: 'CRAFT-BOT' },
    { id: 'char-craft-cat', name: 'CRAFT-CAT' },
  ]
    .map((c, idx) => {
      const cw = 148;
      const x = 1566 + idx * (cw + 8);
      return `<g transform="translate(${x}, 642)">
      <rect x="0" y="0" width="${cw}" height="186" rx="8" fill="#17191E" stroke="#343844" stroke-width="1.5"/>
      ${imgTag(pngMap.get(c.id), 14, 14, 120, 120)}
      <text x="${cw / 2}" y="164" text-anchor="middle" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-weight="700" font-size="12">${c.name}</text>
    </g>`;
    })
    .join('\n')}
  <!-- 9 Core Destination Icons row -->
  ${DESTINATION_DEFS.slice(0, 9).map((d, i) => {
    const x = 1566 + i * 86;
    return `<g transform="translate(${x}, 854)">
      <g transform="scale(2.3)">
        <rect x="2" y="2" width="28" height="28" rx="6" fill="#FF6A24" stroke="#17191E" stroke-width="2.2"/>
        <g transform="translate(4, 4)" color="#17191E" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" fill="none">
          ${d.glyphPaths}
        </g>
      </g>
      <text x="36" y="102" text-anchor="middle" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-weight="700" font-size="11">${d.number}</text>
    </g>`;
  }).join('\n')}
  <text x="1566" y="996" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="700" font-size="13">27 WORLD ICONS (×3 VARIANTS) + 64 CORE APPLICATION ICONS = 145 VECTOR ICONS</text>

  <!-- Sample Textures & Patterns + Asset Inventory Summary -->
  ${sectionHeader(1548, 1044, 808, '05', 'TEXTURES, PATTERNS & SIGNAGE')}
  <rect x="1548" y="1100" width="808" height="248" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  ${[
    { id: 'texture-rough-paper', label: 'Paper' },
    { id: 'texture-halftone-fine', label: 'Halftone' },
    { id: 'pattern-diagonal-stripes', label: 'Hazard' },
    { id: 'pattern-circuit-trace', label: 'Circuit' },
    { id: 'signage-industrial-sticker', label: 'Sticker' },
  ]
    .map((item, idx) => {
      const sw = 144;
      const x = 1568 + idx * (sw + 13);
      return `<g transform="translate(${x}, 1122)">
      <rect x="0" y="0" width="${sw}" height="168" rx="8" fill="#17191E" stroke="#343844" stroke-width="1.5"/>
      ${imgTag(pngMap.get(item.id), 12, 12, sw - 24, 118)}
      <text x="${sw / 2}" y="152" text-anchor="middle" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-weight="700" font-size="12">${item.label}</text>
    </g>`;
    })
    .join('\n')}
  <text x="1568" y="1324" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">10 TILEABLE TEXTURES · 8 SEAMLESS PATTERNS · 12 PUNK-ZINE SIGNAGE &amp; STICKERS</text>

  <!-- ROW 3: Production Pipeline & Inventory Footer -->
  ${sectionHeader(44, 1378, W - 88, '06', 'PRODUCTION ASSET INVENTORY & MANIFEST SUMMARY')}
  <rect x="44" y="1434" width="${W - 88}" height="294" rx="10" fill="#20232A" stroke="#343844" stroke-width="2"/>
  ${[
    { k: String(totalSvgCount), label: 'EDITABLE SVG MASTERS', sub: 'src/assets/** · SVGO verified', accent: '#FF6A24' },
    { k: String(totalPngCount), label: 'HIGH-RES PNG EXPORTS', sub: 'public/assets/** · Transparent', accent: '#D9F04A' },
    { k: '27', label: 'STANDALONE WORLDS', sub: '3 Continents · 1600×1600 PNG + SVG', accent: '#FF6A24' },
    { k: '145', label: 'ORIGINAL VECTOR ICONS', sub: '81 World + 64 Core App SVGs', accent: '#F1EEE6' },
    { k: '7', label: 'PREVIEW SHEETS', sub: '2048px–2400px QA Catalogs', accent: '#D9F04A' },
  ]
    .map((stat, idx) => {
      const sw = 432;
      const x = 66 + idx * (sw + 25);
      return `<g transform="translate(${x}, 1460)">
      <rect x="0" y="0" width="${sw}" height="184" rx="10" fill="#17191E" stroke="#343844" stroke-width="2"/>
      <text x="26" y="76" fill="${stat.accent}" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="60">${escXml(stat.k)}</text>
      <text x="26" y="122" fill="#FAF8F2" font-family="JetBrains Mono, monospace" font-weight="800" font-size="16">${escXml(stat.label)}</text>
      <text x="26" y="150" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">${escXml(stat.sub)}</text>
    </g>`;
    })
    .join('\n')}
  <text x="66" y="1696" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="14">MANIFEST: src/assets/manifest.json &amp; public/assets/manifest.json  ·  DOCS: docs/design/*.md  ·  FAVICON: public/favicon.ico  ·  TESTS: scripts/validate-assets.test.ts</text>
</svg>`;

    sheets.push({
      id: 'preview-full-overview',
      name: 'Full Brand Overview Sheet',
      fileName: 'full-brand-overview.png',
      width: W,
      height: H,
      intendedUse: 'Executive visual summary of the complete CRAFT 27-World brand identity, districts, icons, characters, textures, and production inventory',
      svg,
    });
  }

  // =========================================================================
  // 6 & 7. CONTINENT II (THE BUSINESS) & CONTINENT III (THE FRONTIER) SHEETS
  // =========================================================================
  const continentSheets = [
    {
      id: 'preview-business-worlds',
      name: 'Continent II — The Business Worlds Sheet',
      fileName: 'business-worlds-sheet.png',
      subtitle: 'CONTINENT II — THE BUSINESS (WORLDS 10–18)',
      badge: 'PREVIEW 06 / 07',
      headerTitle: 'NINE STANDALONE BUSINESS ARCHITECTURAL WORLDS (640×640 SVG · 1600×1600 PNG)',
      iconSliceStart: 9,
      worlds: [
        { id: 'district-10-exchange', num: '10', name: 'THE EXCHANGE', os: 'CRM & Sales OS · Trading Hall' },
        { id: 'district-11-treasury', num: '11', name: 'THE TREASURY', os: 'Finance OS · Vault Fortress' },
        { id: 'district-12-people-commons', num: '12', name: 'THE PEOPLE COMMONS', os: 'HR & Workforce OS · Courtyard' },
        { id: 'district-13-market-square', num: '13', name: 'THE MARKET SQUARE', os: 'Marketing OS · Punk-Zine Plaza' },
        { id: 'district-14-commerce-harbor', num: '14', name: 'THE COMMERCE HARBOR', os: 'Commerce OS · PILOT #2 HERO' },
        { id: 'district-15-service-quarter', num: '15', name: 'THE SERVICE QUARTER', os: 'Customer Service OS · Care Hub' },
        { id: 'district-16-supply-yard', num: '16', name: 'THE SUPPLY YARD', os: 'Supply Chain OS · Rail Gantry' },
        { id: 'district-17-product-foundry', num: '17', name: 'THE PRODUCT FOUNDRY', os: 'Product OS · Drafting Loft' },
        { id: 'district-18-town-square', num: '18', name: 'THE TOWN SQUARE', os: 'Communication OS · Clock Spire' },
      ],
    },
    {
      id: 'preview-frontier-worlds',
      name: 'Continent III — The Frontier Worlds Sheet',
      fileName: 'frontier-worlds-sheet.png',
      subtitle: 'CONTINENT III — THE FRONTIER (WORLDS 19–27)',
      badge: 'PREVIEW 07 / 07',
      headerTitle: 'NINE STANDALONE FRONTIER ARCHITECTURAL WORLDS (640×640 SVG · 1600×1600 PNG)',
      iconSliceStart: 18,
      worlds: [
        { id: 'district-19-observatory', num: '19', name: 'THE OBSERVATORY', os: 'Data & Intelligence OS · Split Dome' },
        { id: 'district-20-guardian-citadel', num: '20', name: 'THE GUARDIAN CITADEL', os: 'Security & Governance OS · Bastion' },
        { id: 'district-21-cloudworks', num: '21', name: 'THE CLOUDWORKS', os: 'Cloud & Infra OS · Server Monoliths' },
        { id: 'district-22-operations-plant', num: '22', name: 'THE OPERATIONS PLANT', os: 'Physical Ops OS · Twin-Stack Plant' },
        { id: 'district-23-legal-hall', num: '23', name: 'THE LEGAL HALL', os: 'Legal & Contract OS · 6-Column Hall' },
        { id: 'district-24-bazaar', num: '24', name: 'THE BAZAAR', os: 'Marketplace OS · Night Arcade' },
        { id: 'district-25-academy', num: '25', name: 'THE ACADEMY', os: 'Learning OS · Clock Campanile' },
        { id: 'district-26-research-lab', num: '26', name: 'THE RESEARCH LAB', os: 'R&D OS · Geodesic Sphere Lab' },
        { id: 'district-27-network', num: '27', name: 'THE NETWORK', os: 'Ecosystem OS · Horizon Hub' },
      ],
    },
  ];

  for (const cs of continentSheets) {
    const W = 2400;
    const H = 1920;
    const cardW = 754;
    const cardH = 440;
    const gap = 25;
    const cardsXml = cs.worlds
      .map((d, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const x = 44 + col * (cardW + gap);
        const y = 230 + row * (cardH + gap);
        return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="${cardW}" height="${cardH}" rx="12" fill="#20232A" stroke="#343844" stroke-width="2"/>
        <rect x="14" y="14" width="${cardW - 28}" height="354" rx="8" fill="#17191E" stroke="#2D313B" stroke-width="1.5"/>
        ${imgTag(pngMap.get(d.id), 14 + (cardW - 28 - 348) / 2, 17, 348, 348)}
        <rect x="16" y="376" width="52" height="44" rx="6" fill="#FF6A24"/>
        <text x="42" y="406" text-anchor="middle" fill="#17191E" font-family="JetBrains Mono, monospace" font-weight="800" font-size="22">${d.num}</text>
        <text x="82" y="397" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="20">${escXml(d.name)}</text>
        <text x="82" y="418" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="13">${escXml(d.os)}</text>
        <text x="${cardW - 20}" y="405" text-anchor="end" fill="#D9F04A" font-family="JetBrains Mono, monospace" font-weight="700" font-size="12">SVG + 1600PX PNG</text>
      </g>`;
      })
      .join('\n');

    const iconRowXml = DESTINATION_DEFS.slice(cs.iconSliceStart, cs.iconSliceStart + 9)
      .map((d, idx) => {
        const tw = 244;
        const tGap = 14;
        const x = 44 + idx * (tw + tGap);
        return `<g transform="translate(${x}, 1690)">
          <rect x="0" y="0" width="${tw}" height="176" rx="10" fill="#20232A" stroke="#343844" stroke-width="1.5"/>
          <g transform="translate(26, 22) scale(2.4)">
            <rect x="2" y="2" width="28" height="28" rx="6" fill="#FF6A24" stroke="#17191E" stroke-width="2.2"/>
            <g transform="translate(4, 4)" color="#17191E" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" fill="none">
              ${d.glyphPaths}
            </g>
          </g>
          <g transform="translate(132, 22) scale(2.4)">
            <rect x="2" y="2" width="28" height="28" rx="6" fill="#17191E" stroke="#D9F04A" stroke-width="2.2"/>
            <g transform="translate(4, 4)" color="#D9F04A" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" fill="none">
              ${d.glyphPaths}
            </g>
          </g>
          <text x="16" y="136" fill="#FF6A24" font-family="JetBrains Mono, monospace" font-weight="800" font-size="14">${d.number}</text>
          <text x="44" y="136" fill="#FAF8F2" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="13">${escXml(d.name.replace('The ', '').toUpperCase())}</text>
          <text x="16" y="158" fill="#A5A9B3" font-family="JetBrains Mono, monospace" font-size="11">${escXml(d.osLabel)}</text>
        </g>`;
      })
      .join('\n');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  ${sheetFrame(W, H, cs.subtitle, cs.badge)}
  ${sectionHeader(44, 170, W - 88, '01', cs.headerTitle)}
  ${cardsXml}
  ${sectionHeader(44, 1626, W - 88, '02', 'CONTINENT DESTINATION ICONS — PRIMARY & ACTIVE VARIANTS (27 SVGS + 9 PNGS)')}
  ${iconRowXml}
</svg>`;

    sheets.push({
      id: cs.id,
      name: cs.name,
      fileName: cs.fileName,
      width: W,
      height: H,
      intendedUse: `Visual quality-control gallery for ${cs.subtitle}`,
      svg,
    });
  }

  return sheets;
}
