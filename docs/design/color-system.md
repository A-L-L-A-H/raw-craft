# CRAFT — Color System & Design Tokens

Visual Reference: `public/assets/previews/branding-preview.png` & `public/assets/previews/full-brand-overview.png`

---

## 1. Official CRAFT Core Palette

| Token Name | CSS Variable | Hex | RGB | Primary Role |
| --- | --- | --- | --- | --- |
| **Graphite Ink** | `--craft-ink` | `#17191E` | `23, 25, 30` | Primary dark void, SVG ink outlines, deep canvas background |
| **Deep Charcoal** | `--craft-charcoal` | `#20232A` | `32, 35, 42` | Elevated panels, modal surfaces, card containers |
| **Bone Paper** | `--craft-paper` | `#F1EEE6` | `241, 238, 230` | Light editorial surfaces, zine cards, high-contrast paper banners |
| **Warm White** | `--craft-white` | `#FAF8F2` | `250, 248, 242` | Primary light typography, wordmark fill on dark surfaces |
| **Signal Orange** | `--craft-orange` | `#FF6A24` | `255, 106, 36` | Signature brand primary, CTA buttons, crown fill, tagline strips |
| **Rust** | `--craft-rust` | `#C94D2B` | `201, 77, 43` | Secondary structural orange, shadow shading, industrial brickwork |
| **Acid Yellow** | `--craft-acid` | `#D9F04A` | `217, 240, 74` | High-visibility active states, focus rings, Circuit Lab & Signal Tower energy |
| **Steel Grey** | `--craft-steel` | `#81858D` | `129, 133, 141` | Secondary metadata, architectural steelwork, muted icons |

## 2. Supporting Illustration & Surface Tones

Used inside architectural district illustrations and dark-UI structural hairlines:
- **Structural Slate Border**: `#343844` / `#2D313B` — Crisp hairline strokes on dark panels.
- **Warm Window Gold**: `#FFF2B2` → `#FFD35C` → `#FF9A3C` — Habitable interior lighting across districts (`01` Headquarters, `08` Archive, `09` Portal Gate).
- **Industrial Concrete**: `#5B616E` / `#687080` — Foundations, stairs, and viaduct masonry.
- **Muted Light Copy**: `#A5A9B3` — Accessible secondary labels on `#17191E` and `#20232A` backgrounds.

## 3. Contrast & Accessibility Pairings

All primary UI foreground/background pairings meet WCAG AA (`>= 4.5:1` for normal text, `>= 3:1` for large/bold labels):

| Foreground | Background | Usage |
| --- | --- | --- |
| `#FAF8F2` (Warm White) | `#17191E` (Graphite Ink) | Primary dark-mode copy (`~16.4:1`) |
| `#F1EEE6` (Bone Paper) | `#20232A` (Deep Charcoal) | Panel body text (`~13.3:1`) |
| `#17191E` (Graphite Ink) | `#F1EEE6` (Bone Paper) | Light editorial surfaces & zine tapes (`~15.1:1`) |
| `#17191E` (Graphite Ink) | `#FF6A24` (Signal Orange) | Primary CTA labels, tagline ribbon, destination icon glyphs (`~6.9:1`) |
| `#17191E` (Graphite Ink) | `#D9F04A` (Acid Yellow) | Active pills, hazard strips, badge numbers (`~14.2:1`) |
| `#D9F04A` (Acid Yellow) | `#17191E` (Graphite Ink) | Active icon states, focus highlights, terminal accents (`~14.2:1`) |

## 4. Color Discipline Rules

- **Signature Orange Restraint**: Signal Orange (`#FF6A24`) is the brand anchor—reserve it for primary actions, brand stamps, and district focal roofs rather than flooding entire dark backgrounds.
- **Acid Yellow Precision**: Acid Yellow (`#D9F04A`) signals live focus, active selection, or automation energy; avoid placing white text directly on Acid Yellow (always pair with `#17191E` Graphite Ink).
- **No Generic Neon Slop**: Avoid unapproved cyan/magenta/purple gradients or blurred outer glows. Keep edges crisp with solid `#17191E` ink lines.
