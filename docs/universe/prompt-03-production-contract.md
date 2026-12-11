# CRAFT — Prompt 03 Visual Production Contract & Handoff

> **Purpose**: Authoritative technical and creative handoff governing **Prompt 03 (Living World Visual Production & Interactive Environment)**. Prompt 03 consumes the architecture, 27 specifications, and schematics established in Prompt 02.5 without reinventing domains, palettes, or geography.

---

## 1. Pilot Production Targets (Mandatory First Validation Gate)

Before producing all remaining Worlds in bulk, Prompt 03 MUST execute and visually verify **two contrasting Pilot Worlds** to prove CRAFT's visual language handles maximum architectural diversity:

### Pilot Target #1 — `01 The Headquarters` (Continent I · The Core)
- **Why**: Establishes the canonical underground-citadel hero standard—ribbed Signal Orange dome, glowing amber clerestory windows, twin crown banners, viaduct bridges, and 7-layer subterranean cavern depth.
- **Starting Assets Available**: `src/assets/illustrations/districts/headquarters/headquarters.svg`, `public/assets/illustrations/districts/headquarters.png`, `src/assets/icons/destinations/headquarters*.svg`, shared banners/lamps/stairs.
- **Pilot Deliverable**: Upgrade standalone building into a complete 7-layer interactive World scene + integrate into Continent I (`CoreContinentScene`) with Layer 07 accessible wing hotspots (Org Chart, Goals, Budgets, Policies).

### Pilot Target #2 — `14 The Commerce Harbor` (Continent II · The Business)
- **Why**: Tests a **substantially different architectural & environmental identity**—open waterfront quay, dark-ink harbor water with golden window reflections, timber dock pilings, striped storefront arcades, moored freight barge, and a soaring Signal Orange dockside gantry crane.
- **Starting Assets Available**: `docs/universe/world-specifications/14-commerce-harbor.md`, shared `crate-stack.svg`, `street-lamp.svg`, `warning-strip.svg`.
- **Pilot Deliverable**: Create standalone `src/assets/illustrations/districts/commerce-harbor/commerce-harbor.svg` (`640×640`, prefix `ch-*`), `1600×1600` transparent PNG, 3 destination icon variants (`primary`, `active`, `mono`), plus full 7-layer waterfront scene proving palette harmony alongside `01 The Headquarters`.

---

## 2. Recommended Phased Production Order (After Pilots Pass QA)

| Wave | Scope | Deliverables |
| --- | --- | --- |
| **Wave 0 (Pilots)** | `01 Headquarters` + `14 Commerce Harbor` + Universe L0 Panorama Shell | Proves 7-layer composition, Layer 07 ARIA overlays, and subterranean-vs-waterfront visual diversity |
| **Wave 1 (Continent I Polish)** | Worlds `02`–`09` (already have Prompt 02 standalone SVGs) | Mount all 9 Core standalone SVGs into full 7-layer `CoreContinentScene` with Sky Bridge, Waterfall, and Portal Gate transitions |
| **Wave 2 (Continent II Core)** | `10 Exchange`, `11 Treasury`, `12 People Commons`, `13 Market Square`, `15 Service Quarter`, `16 Supply Yard`, `17 Product Foundry`, `18 Town Square` | Author 8 new standalone SVGs (`640×640`), `1600×1600` PNGs, 24 destination icon SVGs, and compose `BusinessContinentScene` |
| **Wave 3 (Continent III Frontier)** | Worlds `19`–`27` (`Observatory` through `Network`) | Author 9 new standalone SVGs (`640×640`), `1600×1600` PNGs, 27 destination icon SVGs, and compose `FrontierContinentScene` |
| **Wave 4 (Landmarks & Transit)** | 12 Environmental Landmarks + Interactive 3-Continent Atlas | Wire smooth Universe ↔ Continent ↔ World transitions and Industry Pack visibility toggles |

---

## 3. Missing Assets & Shared Props Required in Prompt 03

### Missing District & Icon Production Assets
- **18 Standalone District Illustrations** (`Worlds 10–27`): `src/assets/illustrations/districts/<slug>/<slug>.svg` + `public/assets/illustrations/districts/<slug>.png` (`1600×1600`).
- **54 Destination Icon SVGs + 18 PNGs** (`Worlds 10–27` × `primary`, `active`, `mono`).
- **27-World Updated Preview Sheets**: Extend `public/assets/previews/destination-asset-sheet.png` and `icon-preview-sheet.png` (or add Continent II & III sheets) as each wave completes.

### Missing Reusable Continent Props
- **Business Continent Props**: Waterfront dock gantry crane, timber mooring pilings, moored cargo barge, hanging ticker marquee, civic clock pavilion, cantilevered zine billboard frame, intermodal shipping containers.
- **Frontier Continent Props**: Split-shutter observatory cupola, fluted neoclassical Bone Paper column, server monolith louver rack, industrial cooling turbine, twin banded factory smokestacks, geodesic test sphere, slender square clock campanile, horizon beacon pylon.
- **Landmark Modules**: Central Plaza Nexus inlay, Great Waterfall multi-tier cascade, Sky Bridge suspension span, Freight Viaduct truss, Outer Gate twin pylons.

---

## 4. Visual QA Criteria (Hard Gates for Prompt 03)

Every Pilot and Wave deliverable in Prompt 03 must pass all 8 gates:
1. **Black-Silhouette Distinctness**: Every World is instantly recognizable as a solid `#17191E` silhouette.
2. **Palette Fidelity**: Strict adherence to the 8 official CRAFT tokens (zero off-brand neon rainbows or blurry drop-shadow slop).
3. **7-Layer Depth Integrity**: Clear foreground/midground/background separation with `pointer-events: none` on foreground framing and real ARIA controls strictly on Layer 07.
4. **Zero `<defs>` ID Collisions**: Every SVG strictly uses its assigned 2-letter `svgPrefix` from `docs/universe/world-registry.json`, validated by `scripts/validate-assets.test.ts`.
5. **Responsive Legibility**: Desktop (`1440×900`) and Mobile (`390×844`) viewports show zero clipped district labels, zero overlapping controls, and zero horizontal scroll.
6. **Manifest & Test Sync**: Every newly added SVG/PNG is indexed in `src/assets/manifest.json` + `public/assets/manifest.json` and passes `npm run test`, `npm run lint`, and `npm run build`.
7. **Transform Animation Hygiene**: CSS animations operate only on nested inner `<g>` wrappers—never on positioned `<g transform="translate(...)">` nodes.
8. **Honest Browser Inspection**: Every Continent scene and Pilot World is visually captured and reviewed in headless Chromium before sign-off.

---

## 5. Open Creative Decisions Deferred Intentionally to Prompt 03

1. **Camera Zoom Mechanics**: Whether moving from Universe (L0) → Continent (L1) → World (L2) uses smooth CSS `transform` camera zooms on layered SVGs or animated cross-dissolve route transitions with shared landmark anchors (decide during Pilot Wave 0 based on 60fps performance without GPU acceleration).
2. **Unactivated World Visual Treatment**: Whether inactive Industry Pack Worlds appear dimmed in monochrome Graphite/Steel with an "Activate World" stamp or hidden behind atmospheric mist on the Universe map.
3. **Ambient Motion Density**: Exact count of simultaneously animated SVG elements per Continent scene (recommend capping at 6–8 subtle GPU-friendly opacity/bob loops per Continent to stay snappy on software-rendered browsers).
4. **Harbor Water Rendering Style**: Whether Commerce Harbor's water reflections use stepped horizontal comic-ink amber reflection bars (recommended for pure vector crispness) or subtle animated wave lines.
