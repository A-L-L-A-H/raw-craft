# CRAFT — Typography System

Visual Reference: `public/assets/previews/branding-preview.png` & `public/assets/previews/full-brand-overview.png`

---

## 1. Typeface Architecture

CRAFT pairs an expressive grotesk display face with a crisp human-readable UI sans and a sharp technical monospace. All fonts are open-source and served via Google Fonts in `index.html` (with clean local fallbacks for offline raster builds).

| Role | Primary Family | Fallback Stack | License | Weights Used |
| --- | --- | --- | --- | --- |
| **Display / World Headlines** | **Bricolage Grotesque** | `DejaVu Sans, system-ui, sans-serif` | SIL Open Font License 1.1 | `500`, `700`, `800` |
| **Interface / UI Body** | **Plus Jakarta Sans** (or **Inter**) | `DejaVu Sans, -apple-system, sans-serif` | SIL Open Font License 1.1 | `400`, `500`, `600`, `700` |
| **Code / Slugs / Technical Meta** | **JetBrains Mono** | `ui-monospace, SFMono-Regular, monospace` | SIL Open Font License 1.1 | `400`, `500`, `600`, `700`, `800` |
| **Brand Wordmark ("CRAFT")** | **Custom Vector Paths** | Zero runtime font dependency (`<path>` geometry) | Proprietary CRAFT | Fixed display weight |

> **Honest Pipeline Note**: In offline headless PNG preview rendering via `@resvg/resvg-js`, system-installed **DejaVu Sans** and **JetBrains Mono** TTF files (`/usr/share/fonts/truetype/`) are embedded so preview sheets never fall back to missing glyphs, while the live web application loads **Bricolage Grotesque**, **Plus Jakarta Sans**, and **JetBrains Mono** via Google Fonts.

## 2. Type Scale & Hierarchy

| Token | Font Family | Size | Line Height | Weight | Tracking | Usage |
| --- | --- | --- | --- | --- | --- | --- |
| `display-hero` | Bricolage Grotesque | `36px–48px` | `1.05` | `800` | `-0.03em` | World overlays, district hero banners |
| `heading-1` | Bricolage Grotesque | `26px–30px` | `1.15` | `800` | `-0.02em` | Destination workspace titles |
| `heading-2` | Bricolage Grotesque | `20px–22px` | `1.20` | `700` | `-0.015em` | Section headers, modal titles |
| `heading-3` | Plus Jakarta Sans | `16px–17px` | `1.30` | `700` | `-0.01em` | Card titles, drawer sub-sections |
| `body-base` | Plus Jakarta Sans | `14px–15px` | `1.50` | `400–500` | `0` | Primary paragraphs, descriptions |
| `body-compact` | Plus Jakarta Sans | `13px` | `1.40` | `500` | `0` | List items, dense operational rows |
| `mono-label` | JetBrains Mono | `11px–12px` | `1.30` | `600–700` | `+0.06em` | District indices (`01`–`09`), OS tags, shortcut hints |
| `mono-code` | JetBrains Mono | `12.5px–13.5px` | `1.55` | `400–500` | `0` | Code snippets, API endpoints, terminal streams |

## 3. Punctuation & Casing Conventions

- **Tagline**: Always uppercase with period — `MAKE WORK MOVE.`
- **District Indices**: Always zero-padded two-digit monospace — `01` through `09`.
- **OS Domain Stamps**: Concise title or uppercase monospace — `COMPANY OS`, `WORK OS`, `BUILD OS`, `AGENT OS`, `CODING STUDIO`, `AUTOMATION OS`, `AI HUB`, `KNOWLEDGE OS`, `INTEGRATION OS`.
- **Tabular Figures**: Enable `font-variant-numeric: tabular-nums` on all counters, timestamps, budgets, and token metrics.
