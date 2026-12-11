# CRAFT — Vector Icon System Guidelines

Visual Reference Sheet: `public/assets/previews/icon-preview-sheet.png`

---

## 1. System Overview

The CRAFT icon system provides **91 original, production-ready SVG icons** built on a unified geometric grammar:

- **27 Destination Icons** (`src/assets/icons/destinations/`): All 9 CRAFT world districts, each delivered in 3 dedicated states:
  1. **Primary (`<slug>.svg` + `<slug>.png` 256×256)**: Signal Orange (`#FF6A24`) rounded square tile, `#17191E` ink border, `#17191E` glyph (`viewBox="0 0 32 32"`).
  2. **Active (`<slug>-active.svg`)**: Graphite Ink (`#17191E`) rounded square tile, Acid Yellow (`#D9F04A`) border and glyph for selected/focused navigation (`viewBox="0 0 32 32"`).
  3. **Monochrome (`<slug>-mono.svg`)**: Pure `currentColor` outline icon on a `24×24` grid for seamless embedding inside text rows, menus, and dark/light controls.
- **64 Core Application Icons** (`src/assets/icons/<category>/<slug>.svg` & `public/assets/icons/<category>/<slug>.svg`): Organized across 10 functional categories covering every CRAFT OS module.

## 2. Construction Specifications

| Rule | Standard |
| --- | --- |
| **Coordinate Grid** | `viewBox="0 0 24 24"` (Core & Mono Destination); `viewBox="0 0 32 32"` (Framed Destination Tiles) |
| **Safe Optical Frame** | `2px` inner padding (`20×20` live drawing area inside `24×24`) |
| **Stroke Weight** | `1.85px` (Core & Mono); `1.95px` (Destination Tile Glyph) |
| **Line Caps & Joins** | `stroke-linecap="round"` and `stroke-linejoin="round"` for tactile cartoon-industrial crispness |
| **Color Binding** | `fill="none"` + `stroke="currentColor"` on all core and monochrome icons |
| **Accessibility** | Every SVG includes `<title>` and `<desc>` metadata |

## 3. Nine Destination Icons

| # | District | OS Domain | Primary SVG | Active SVG | Mono SVG |
| --- | --- | --- | --- | --- | --- |
| 01 | The Headquarters | Company OS | `destinations/headquarters.svg` | `destinations/headquarters-active.svg` | `destinations/headquarters-mono.svg` |
| 02 | The Mission Yard | Work OS | `destinations/mission-yard.svg` | `destinations/mission-yard-active.svg` | `destinations/mission-yard-mono.svg` |
| 03 | The Garage | Build OS | `destinations/garage.svg` | `destinations/garage-active.svg` | `destinations/garage-mono.svg` |
| 04 | The Crew District | Agent OS | `destinations/crew-district.svg` | `destinations/crew-district-active.svg` | `destinations/crew-district-mono.svg` |
| 05 | The Workshop | Coding Studio | `destinations/workshop.svg` | `destinations/workshop-active.svg` | `destinations/workshop-mono.svg` |
| 06 | The Circuit Lab | Automation OS | `destinations/circuit-lab.svg` | `destinations/circuit-lab-active.svg` | `destinations/circuit-lab-mono.svg` |
| 07 | The Signal Tower | AI Hub | `destinations/signal-tower.svg` | `destinations/signal-tower-active.svg` | `destinations/signal-tower-mono.svg` |
| 08 | The Archive | Knowledge OS | `destinations/archive.svg` | `destinations/archive-active.svg` | `destinations/archive-mono.svg` |
| 09 | The Portal Gate | Integration OS | `destinations/portal-gate.svg` | `destinations/portal-gate-active.svg` | `destinations/portal-gate-mono.svg` |

## 4. Core Application Categories (64 Icons)

- **Navigation (8)**: `world`, `atlas`, `back`, `forward`, `search`, `command`, `home`, `workspace`
- **Company OS (5)**: `organization`, `people`, `team`, `budget`, `goals`
- **Work OS (6)**: `project`, `task`, `issue`, `calendar`, `roadmap`, `cycle`
- **Build OS (7)**: `repository`, `branch`, `pull-request`, `terminal`, `code`, `build`, `release`
- **Agent OS (6)**: `agent`, `crew`, `assignment`, `run`, `approval`, `schedule`
- **Automation OS (5)**: `workflow`, `trigger`, `action`, `connection`, `execution`
- **AI Hub (5)**: `provider`, `model`, `routing`, `token-usage`, `api`
- **Knowledge OS (5)**: `document`, `wiki`, `archive`, `memory`, `skills`
- **Administration (5)**: `settings`, `security`, `permissions`, `integration`, `webhook`
- **UI Controls (12)**: `plus`, `close`, `edit`, `delete`, `check`, `warning`, `info`, `notification`, `filter`, `sort`, `more`, `external-link`

## 5. Theme & Scaling Usage Rules

- Always inherit color via CSS (`text-[#FAF8F2]` on dark surfaces, `text-[#17191E]` on Bone Paper, `text-[#FF6A24]` or `text-[#D9F04A]` for active states) instead of hardcoding strokes on core icons.
- Render core UI icons at `16px`, `20px`, or `24px`; render framed destination icons at `24px`, `32px`, or `40px`.
- Never mix inconsistent stroke weights or unapproved third-party icon styles adjacent to CRAFT destination tiles.
