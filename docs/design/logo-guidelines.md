# CRAFT — Logo & App Icon Guidelines

Visual Reference Sheet: `public/assets/previews/branding-preview.png`

---

## 1. Logo Architecture

The CRAFT logo system combines two pure-vector geometric elements authored with zero runtime font dependencies:

1. **The Jagged CRAFT Crown**: Three sharp industrial peaks anchored by a heavy horizontal base bar (`#FF6A24` fill with `#17191E` ink stroke in primary full-color form).
2. **The CRAFT Wordmark**: Custom bold angled grotesk letterforms (`C-R-A-F-T`) engineered as closed SVG `<path>` primitives so brand typography renders identically across browsers, OS renderers, and print pipelines.
3. **Tagline Strip (Primary & Stacked lockups)**: Tilted Signal Orange (`#FF6A24`) zine ribbon carrying `MAKE WORK MOVE.` in Graphite Ink (`#17191E`).

## 2. Official Logo Variations

All editable SVG masters live in `src/assets/branding/logos/` and `src/assets/branding/symbols/`; optimized SVGs and transparent high-resolution PNG exports live in `public/assets/branding/`.

| Variant | Master SVG | Transparent PNG Export | Recommended Use |
| --- | --- | --- | --- |
| **Primary Horizontal** | `src/assets/branding/logos/craft-logo-primary.svg` | `public/assets/branding/craft-logo-primary.png` (2048px) | Hero headers, splash screens, dark presentation covers |
| **Compact Horizontal** | `src/assets/branding/logos/craft-logo-compact.svg` | `public/assets/branding/craft-logo-compact.png` (2048px) | Floating world controls, compact toolbars, top stamps |
| **Stacked Vertical** | `src/assets/branding/logos/craft-logo-stacked.svg` | `public/assets/branding/craft-logo-stacked.png` (1600px) | Square cards, posters, social avatars, auth gates |
| **Dark Surface Badge** | `src/assets/branding/logos/craft-logo-dark.svg` | `public/assets/branding/craft-logo-dark.png` (2048px) | Framed dark container lockup for embeds & decks |
| **Light Surface Badge** | `src/assets/branding/logos/craft-logo-light.svg` | `public/assets/branding/craft-logo-light.png` (2048px) | Bone Paper / light editorial documents and light mode UI |
| **Monochrome Black** | `src/assets/branding/logos/craft-logo-mono-black.svg` | `public/assets/branding/craft-logo-mono-black.png` (2048px) | Single-ink print, light paper watermarks, invoices |
| **Monochrome White** | `src/assets/branding/logos/craft-logo-mono-white.svg` | `public/assets/branding/craft-logo-mono-white.png` (2048px) | Dark overlays, photography watermarks, dark stickers |
| **Wordmark Only** | `src/assets/branding/logos/craft-logo-wordmark.svg` | `public/assets/branding/craft-logo-wordmark.png` (2048px) | Editorial mastheads when the crown appears elsewhere |
| **Symbol Only** | `src/assets/branding/logos/craft-logo-symbol.svg` | `public/assets/branding/craft-logo-symbol.png` (1024px) | Compact stamps, avatars, loading marks |
| **Small App Stamp** | `src/assets/branding/logos/craft-logo-app-small.svg` | `public/assets/branding/craft-logo-app-small.png` (512px) | Tight icon buttons, mobile docks, tiny workspace badges |

### Supporting Brand Symbols

- `src/assets/branding/symbols/craft-crown-mark.svg` — Standalone crown symbol mark.
- `src/assets/branding/symbols/craft-crown-framed.svg` — Signal Orange framed square crown tile.
- `src/assets/branding/symbols/craft-portal-ring.svg` — Circular gateway ring emblem for transitions & portals.

## 3. App Icon & Favicon System

Master SVG: `src/assets/branding/app-icons/craft-app-icon-master.svg` (`public/assets/branding/craft-app-icon-master.svg`)

Raster PNG Export Ladder (all transparent rounded-squircle frames):
- `public/assets/branding/app-icon-1024.png` (1024×1024 — Store / HiDPI master)
- `public/assets/branding/app-icon-512.png` (512×512 — PWA / Desktop launcher)
- `public/assets/branding/app-icon-256.png` (256×256 — OS Dock / High-DPI desktop)
- `public/assets/branding/app-icon-128.png` (128×128 — Browser extension / Touch tile)
- `public/assets/branding/app-icon-64.png` (64×64 — Retina favicon / Taskbar)
- `public/assets/branding/app-icon-32.png` (32×32 — Standard browser tab)
- `public/assets/branding/app-icon-16.png` (16×16 — Legacy bookmark / compact tab)

Multi-size ICO bundles:
- `public/favicon.ico` (16×16, 32×32, 64×64 embedded)
- `public/assets/branding/favicon.ico` (identical archival copy)

## 4. Clear Space, Minimum Size & Misuse Rules

- **Minimum Clear Space**: Maintain an unobstructed perimeter equal to at least **1× the height of the CRAFT Crown** (`0.5×` for compact toolbar stamps).
- **Minimum Display Width**:
  - Primary Horizontal (with tagline): `140px` digital / `36mm` print.
  - Compact Horizontal (no tagline): `88px` digital.
  - Symbol / App Icon: `16px` digital.
- **Do Not**:
  - Stretch, skew, or alter the aspect ratio of the crown or wordmark.
  - Recolor the Signal Orange crown into arbitrary neon gradients or unapproved blues/purples.
  - Place the dark-theme white wordmark on Bone Paper (`#F1EEE6`) or Warm White (`#FAF8F2`) surfaces.
  - Substitute generic system fonts for the vector CRAFT wordmark.
