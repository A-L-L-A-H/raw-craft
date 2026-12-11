# CRAFT — Environment Design System, 7-Layer Depth & SVG Production Blueprint

---

## 1. Seven-Layer Scene Composition Contract

No Continent or World scene in Prompt 03 may be built as a flat cluster of disconnected floating cards. Every rendered scene obeys a strict **7-Layer Depth Stack** (`z-index` / SVG `<g>` order from farthest to closest):

| Layer | ID Convention | Contents | Parallax / Motion Budget |
| --- | --- | --- | --- |
| **Layer 01 — Far Background** | `layer-01-far-bg` | Night sky gradient, cavern roof struts, distant mountain silhouettes, moon/starfield, clouds, distant dirigibles | Slowest atmospheric drift (`0.15×` pan parallax); zero pointer events |
| **Layer 02 — Background Environment** | `layer-02-bg-env` | Secondary skyline silhouettes, distant towers, cliff strata, **The Great Waterfall**, harbor water horizon, non-functional background landmarks | Subtle depth shift (`0.35×` parallax); low contrast desaturated Charcoal/Ink |
| **Layer 03 — Main World Architecture** | `layer-03-architecture` | Standalone modular World buildings (`01`–`27`), primary entrances, focal domes/cranes/spires/arches | Primary focal plane (`1.0×`); crisp `#17191E` ink outlines & hero lighting |
| **Layer 04 — Infrastructure** | `layer-04-infrastructure` | Roads, stone viaducts, **The Sky Bridge**, **Freight Viaduct**, stairs, platforms, overhead cables, subterranean tunnel portals | Anchors buildings physically to terrain (`1.0×`); visually proves connectivity |
| **Layer 05 — Environmental Objects** | `layer-05-props` | Street lamps, signal lights, crates, gear assemblies, dish antennas, banners, small silhouettes & CRAFT characters | Tactical scale & life (`1.05×`); reusable symbols from `src/assets/illustrations/environmental/` |
| **Layer 06 — Foreground Framing** | `layer-06-foreground` | Close-up stone parapets, iron railings, foreground foliage, mooring pilings, rocky corners framing the viewport edges | Deep framing parallax (`1.2×`); darkened Graphite Ink silhouettes (`pointer-events: none`) |
| **Layer 07 — Interactive Overlay** | `layer-07-interactive` | Accessible `<button>` hotspots, district signposts, live status badges, hover focus rings, tooltip preview docks | React HTML/ARIA overlay strictly decoupled from illustrated artwork |

### Why Layer 07 Must Stay Decoupled From Layers 01–06
- Illustrated artwork remains 100% reusable across desktop, mobile, print posters, onboarding modals, and PNG exports without baked-in UI buttons.
- Accessible DOM buttons (`role="button"`, `aria-label`, keyboard `Tab`/`Enter`/`1-9` focus) stay crystal-clear for screen readers, automated Playwright tests, and crisp responsive text scaling regardless of SVG canvas zoom.

---

## 2. SVG & Vector Production Architecture

CRAFT stays **SVG-first** on the existing stack: **React 19 + TypeScript + Vite 8 + Native SVG + SVGO + `@resvg/resvg-js` + Tailwind CSS + Motion**.

### Architectural Mandate: Never Build One Monolithic 27-World SVG
- A single massive SVG containing all 27 detailed Worlds would become unmaintainable, slow to paint, and impossible to evolve independently.
- Instead, CRAFT uses **four composable tiers**:
  1. **Atomic Reusable Props & Textures** (`src/assets/illustrations/environmental/`, `src/assets/textures/`, `src/assets/signage/`) — shared building blocks imported across Worlds.
  2. **Standalone World Masters** (`src/assets/illustrations/districts/<slug>/<slug>.svg`, `viewBox="0 0 640 640"`) — each of the 27 Worlds is an independently editable, self-contained SVG with a unique 2-letter `<defs>` prefix (`hq-*` through `nw-*`, registered in `docs/universe/world-registry.json`).
  3. **Continent Scene Composers** (`src/app/world/scenes/continents/CoreContinentScene.tsx`, `BusinessContinentScene.tsx`, `FrontierContinentScene.tsx`) — mount their 9 modular World SVGs on top of Continent-specific Layers 01, 02, 04, 05, and 06.
  4. **Universe Overview Scene** (`src/app/world/scenes/UniverseScene.tsx`) — composes lightweight silhouette landmarks of the 3 Continents + Central Plaza + Nexus ring for L0 zooming without loading 27 full-detail interiors simultaneously.

### Naming, ViewBox & ID Hygiene Rules
- **Standalone District SVGs**: `viewBox="0 0 640 640"`, transparent background, `<title>` + `<desc>`, unique `svgPrefix` (`hq`, `my`, `gr`, `cd`, `ws`, `cl`, `st`, `ar`, `pg`, `ex`, `tr`, `pc`, `ms`, `ch`, `sq`, `sy`, `pf`, `ts`, `ob`, `gc`, `cw`, `op`, `lh`, `bz`, `ac`, `rl`, `nw`).
- **Destination Icons**: `viewBox="0 0 32 32"` (Primary & Active tiles) and `viewBox="0 0 24 24"` (Monochrome `currentColor` glyph).
- **Transform & Animation Safety** (lesson proven in Prompt 01): Never apply a CSS keyframe `transform` animation to the same `<g>` that carries an SVG `transform="translate(...)"` placement attribute—always nest an inner `<g className="craft-anim-...">` inside an outer positioning `<g transform="translate(...)">`.
- **Automated Export & Validation Pipeline**: Extend `scripts/build-craft-assets.ts` and `scripts/validate-assets.test.ts` as each new World batch lands in Prompt 03 so every new SVG is SVGO-validated, rasterized to `1600×1600` transparent PNG, indexed in `manifest.json`, and checked for zero `<defs>` ID collisions.
