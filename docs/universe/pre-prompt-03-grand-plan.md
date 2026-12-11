# CRAFT — Pre-Prompt 03 Deep Audit, Creative Brainstorm & Execution Grand Plan

> **Status:** Pre-Prompt 03 Alignment Gate (Auditing Prompt 01 App + Prompt 02 Asset System + Prompt 02.5 27-World Universe Architecture)
> **Objective:** Eliminate technical/design drift, close architectural gaps, lock high-leverage creative differentiators, and establish a disciplined, wave-based Grand Plan before entering **Prompt 03 (Living World Visual Production & Interactive Environment)**.

---

## 1. Comprehensive Repository & Architecture Audit (What Exists vs. What Drifted)

### A. What Is Already Strong (Do Not Break)
1. **Working Full-Stack Foundation (Prompt 01)**: React 19 + TypeScript + Vite 8 + TanStack Router + TanStack Query + Express + native `node:sqlite` (`data/craft.sqlite`) running cleanly on port 3000 with 15/15 passing tests.
2. **Production Brand & Vector Library (Prompt 02)**: 261 manifest entries (`165` editable SVGs in `src/assets/`, `94` PNG exports in `public/assets/`, `2` multi-size `favicon.ico`, `5` QA-verified preview sheets).
3. **Complete 27-World Universe Blueprint (Prompt 02.5)**: 3 Continents, 27 individualized World specs (`docs/universe/world-specifications/01..27.md`), separate 10-capability Nexus model (`isWorld: false`), 10 cross-world workflows (`A–J`), 10 Industry Packs, `docs/universe/world-registry.json`, and 7 visually inspected SVG/PNG schematic maps.

### B. Concrete Issues, Gaps & Missed Items Found in Code Inspection

| Severity | Finding | Exact Location | Why It Matters Before Prompt 03 |
| --- | --- | --- | --- |
| **CRITICAL** | **Prompt 01 UI is disconnected from Prompt 02 SVGs & Prompt 02.5 Registry** | `src/app/world/scenes/CraftWorldScene.tsx`, `WorldDistrictBuildings.tsx`, `src/app/world/destinations.ts` | The live app still renders Prompt 01 inline SVGs and hardcoded 9-district metadata instead of consuming Prompt 02 vector assets and a single unified 27-world registry module. |
| **CRITICAL** | **Domain & Naming Drift between `destinations.ts` and `world-registry.json`** | `src/app/world/destinations.ts` vs `docs/universe/world-registry.json` | `destinations.ts` still labels `03 The Garage` as **"Build OS"** (standardized to **"Engineering OS"** in Prompt 02.5) and still assigns **"People"** to `01 Headquarters` (moved to `12 People Commons` in Prompt 02.5). |
| **HIGH** | **Raster Reference Attachment Still Hardcoded in Live UI** | `src/app/world/overlays/WorldAtlasOverlay.tsx:95` | Atlas modal still renders `/assets/aistudio/image_962984cc.png` (an input reference poster) instead of CRAFT's own vector Universe/Continent map assets. |
| **HIGH** | **Typography & Token Drift** | `index.html`, `src/index.css` vs `docs/design/typography.md` | Prompt 02 standardized **Bricolage Grotesque + Inter + Space Grotesk + JetBrains Mono**, while `index.html` and `src/index.css` still load **Plus Jakarta Sans** without Inter/Space Grotesk. |
| **HIGH** | **Backend & DB Not Yet 27-World / Nexus-Aware** | `src/server/db.ts`, `server.ts`, `migrations/001_init.sql` | `getMeta()` hardcodes `destinationsCount: 9`; `POST /api/work-items` does not validate `destinationSlug` against the 27 valid world slugs; no workspace **Industry Pack / Active Worlds** state or **Nexus Event Pulse** table exists yet. |
| **HIGH** | **Raw Technical Status Badge on Illustrated World Canvas** | `src/app/world/scenes/CraftWorldScene.tsx:238,312` | `"API Connected"` / `"Offline"` telemetry text sits directly on the illustrated desktop/mobile World home screen—clashing with CRAFT's immersive world immersion rule. Move health telemetry exclusively inside `SystemProfileDrawer` and `09 Portal Gate`. |
| **MEDIUM** | **Keyboard & Navigation Hierarchy Incomplete for 3 Continents** | `src/App.tsx:173-208` | Shortcuts `1–9` jump only within Core; missing `Shift+1/2/3` continent switch, missing universal `Esc` zoom-out (`L3 → L2 → L1 → L0`), and missing Industry Pack filtering in `WorldAtlasOverlay`. |
| **MEDIUM** | **Prompt 02 Characters Unused in App** | `src/assets/illustrations/characters/*` | All 5 original characters (`Rocksoul`, `Muthenroshi`, `Rocks`, `Craft-Bot`, `Craft-Cat`) exist as clean SVGs/PNGs but do not yet appear in foreground storytelling, Atlas, or Crew District. |
| **MEDIUM** | **Raw Prompt Upload File Inside `public/assets/aistudio/`** | `public/assets/aistudio/Paste_December_12__2026_-_5_25AM_973a1b67` | Temporary pasted prompt text file sits inside `public/`, causing Vite to ship it in production `dist/`. Must be cleaned up or excluded during Pre-Prompt 03 hygiene pass. |
| **MEDIUM** | **Visual Depth Gap Between Standalone Icons & Graphic-Novel Dioramas** | `src/assets/illustrations/districts/*` | Prompt 02 standalone buildings (`640×640`) are crisp modular icons, but Prompt 03 hero scenes need a shared **Comic-Ink & Lighting SVG Kit** (halftone shadow masks, warm amber window glow ramps, atmospheric cliff/water depth, cross-hatch shading) so 7-layer scenes rival the poster's graphic-novel richness. |
| **LOW** | **Non-Git Workspace Environment** | Workspace root | `.git` is not initialized in this container; Prompt 03 must proceed in strictly validated, testable waves so regressions are caught immediately by automated tests and headless browser checks. |

---

## 2. Deep Insights & High-Leverage Creative Ideas

### Insight 1 — Solve the "27-World Overwhelm Problem" with **Progressive Universe Disclosure**
- Showing 27 active modules on Day 1 feels intimidating like legacy ERP software.
- **Creative Solution**: Every Workspace activates an **Industry Pack** (e.g., *Software & Technology*, *Retail & Commerce*, *Manufacturing*).
  - **Active Worlds** glow warmly (Signal Orange roofs, warm amber windows, subtle ambient life, interactive wing hotspots).
  - **Dormant / Unactivated Worlds** remain visible on the map as atmospheric **Graphite Blueprint Silhouettes** with a subtle stamped `"ACTIVATE WORLD"` interaction—giving teams a grand, unified horizon without cluttering their daily workspace.

### Insight 2 — Make *"MAKE WORK MOVE."* Literally Visible via **Living Transit Pulses**
- When a real action occurs in SQLite (e.g., creating a Work Item in Mission Yard, triggering an Agent Run in Crew District, or simulating a Commerce Harbor order), a crisp **Signal Orange / Acid Yellow light-packet pulse** travels visibly along the connecting bridge, tunnel, or viaduct between Worlds.
- This turns CRAFT's 10 Cross-World Workflows (`A–J`) from abstract diagrams into a tactile, living nervous system.

### Insight 3 — **Interactive "Workflow Trace Mode"** Inside World Atlas (`M`)
- Add a **Workflow Lens (`A–J`)** inside the 27-World Atlas modal alongside the 3 Continent tabs (`I Core`, `II Business`, `III Frontier`).
- Selecting *"B · Lead to Revenue"* dims unrelated worlds and illuminates the exact 6-world chain (`Market Square → Exchange → Legal Hall → Commerce Harbor → Treasury → Observatory`) with step numbers and exchanged data labels.

### Insight 4 — **Fast-Path vs. Explorer Dual Ergonomics** (Zero Friction for Power Users)
- Visual worlds fail if they slow down daily work.
- **Explorer Path**: `L0 Universe → L1 Continent → L2 World Hero (with interactive building wings) → L3 Focused Workspace`.
- **Power-User Path**: `⌘K` (instant teleport across all 27 Worlds + live entities), `1–9` (instant jump inside active Continent), `Shift+1/2/3` (instant Continent switch), and **Direct Wing Entry** (clicking a specific wing hotspot on L2 jumps straight into that operational view inside L3).

### Insight 5 — **Diegetic Character Presence** (Zero Generic AI Chatbots)
- Bring Prompt 02's original mascots into the world organically:
  - **Craft-Cat** perched quietly on foreground Layer 06 stone parapets (subtle tail/ear twitch on hover).
  - **Rocksoul** hosting the *Industry Pack Selector* & *World Atlas* charter guide.
  - **Craft-Bot** anchored at *Crew District* and *Nexus Approval Inbox* badges.
  - **Muthenroshi** framing *Archive* / *Academy* documentation headers.

### Insight 6 — **Shared "Riot-Ink & Amber-Light" SVG Composition Kit**
- Create a single shared SVG `<defs>` library (`src/design/illustration/CraftSceneDefs.tsx`) providing:
  - Multi-stop warm amber interior window glow gradients,
  - Graphic-novel halftone shadow patterns (`ink-halftone-sm`, `ink-halftone-lg`),
  - Deep cavern twilight sky & maritime harbor water reflection bars,
  - Standardized outer-contour (`3.2px` `#17191E`) vs. interior-detail (`1.6px`) stroke discipline.
- Guarantees that Continent I (subterranean cliffs), Continent II (lantern-lit mercantile harbor), and Continent III (high-altitude science & governance ridge) look unmistakably part of **one handcrafted universe**.

### Insight 7 — **Dynamic Workspace Tempo & Focus Mode**
- Subtle ambient energy adapts to real workspace state (calm drift vs. active build/agent pulse) paired with a one-click **Focus / Stillness Toggle** (respecting `prefers-reduced-motion`) that freezes all scene motion for deep work.

---

## 3. Master Grand Plan Before & Through Prompt 03

### Phase 0 — Pre-Prompt 03 Hygiene & Single-Source Alignment (Quick Hardening Sprint — 1 Session)
> *Goal: Eliminate all drift between Prompt 01, 02, and 02.5 before drawing a single new scene.*

1. **Single-Source Universe Registry Module (`src/app/world/universeRegistry.ts`)**:
   - Load/export typed 3-Continent, 27-World, 10-Nexus, 10-Workflow, and 10-Industry-Pack data directly aligned with `docs/universe/world-registry.json`.
   - Fix `03 The Garage` (`Engineering OS`), remove `People` from `01 Headquarters`, and keep backward-compatible helpers for existing `destinations.test.ts`.
2. **Typography & Token Sync**:
   - Load `Inter` & `Space Grotesk` alongside `Bricolage Grotesque` & `JetBrains Mono` in `index.html` and sync `@theme` in `src/index.css` with `docs/design/typography.md`.
3. **Clean UI & Asset Hygiene**:
   - Remove raw `"API Connected"` text from `CraftWorldScene.tsx` canvas (keep health telemetry exclusively inside `SystemProfileDrawer` and `09 Portal Gate`).
   - Replace hardcoded `/assets/aistudio/image_962984cc.png` in `WorldAtlasOverlay.tsx` with CRAFT's own vector Universe/Continent map preview.
   - Remove temp file `public/assets/aistudio/Paste_December_12__2026_-_5_25AM_973a1b67` from public assets.
4. **Backend 27-World & Industry Pack Readiness (`migrations/002_universe_nexus.sql`)**:
   - Add `workspace_settings` (`industry_pack_slug`, `enabled_worlds_json`, `motion_mode`) and `nexus_events` (durable cross-world event pulse log).
   - Validate `destinationSlug` against all 27 canonical world slugs in `server.ts` / `db.ts`.
   - Update `/api/meta` to report `continentsCount: 3`, `worldsCount: 27`, `nexusCapabilitiesCount: 10`.

---

### Phase 1 — Prompt 03 Wave 0: The Two-Pilot Visual Benchmark + L0 Universe Shell
> *Goal: Prove maximum architectural & environmental diversity AND 60fps 7-layer depth before bulk production.*

1. **Shared Scene Engine & Comic-Ink SVG Kit (`src/app/world/engine/`)**:
   - Build `SevenLayerSceneCanvas` (layers `01`–`06` decoupled from Layer `07` ARIA `<button>` hotspots, subtle parallax, zero transform-collision wrapper pattern, responsive desktop 16:10 + mobile recomposed diorama).
   - Build `CraftSceneDefs` (shared comic halftone, cross-hatch, amber window glow, water reflection bars).
2. **L0 Universe Overview (`UniverseScene.tsx`)**:
   - Full-viewport illustrated 3-Continent panorama centered around **Central Plaza / The Nexus** with 3 clickable Continent portals, Industry Pack active-vs-dormant silhouettes, and live Nexus transit pulses.
3. **Pilot World #1 — `01 The Headquarters` (Subterranean Citadel Benchmark)**:
   - Upgrade Prompt 02 `headquarters.svg` into a full 7-layer hero exterior (`L2`) with interactive Layer 07 wing hotspots (*Org Structure*, *Strategic Goals*, *Operating Budgets*, *Policies*) and seamless drop into L3 Workspace.
4. **Pilot World #2 — `14 The Commerce Harbor` (Maritime Waterfront Benchmark)**:
   - Author standalone `src/assets/illustrations/districts/commerce-harbor/commerce-harbor.svg` (`640×640`, prefix `ch-*`), `1600×1600` PNG, 3 destination icons (`primary`, `active`, `mono`), waterfront prop kit (gantry crane, dock pilings, cargo barge), and full 7-layer waterfront scene proving harmony with `01 Headquarters`.
5. **Hard Visual QA Gate #1 (Headless Browser)**:
   - Inspect L0 Universe, Pilot #1, and Pilot #2 at `1440×900` and `390×844` in Chromium, checking silhouette readability, zero overlap, keyboard navigation (`Tab`, `1–9`, `Shift+1/2/3`, `⌘K`, `M`, `Esc`), and `prefers-reduced-motion`.

---

### Phase 2 — Prompt 03 Wave 1: Continent I (The Core · Worlds 01–09) Living Upgrade
> *Goal: Upgrade the existing 9-district home into a true 7-layer `CoreContinentScene` powered by Prompt 02 vector masters.*

- Replace Prompt 01 inline buildings in `CraftWorldScene` with Prompt 02's 9 modular standalone SVGs (`01`–`09`) mounted onto a rich 7-layer subterranean mesa (Sky Bridge east exit, Great Waterfall, Portal Gate south threshold, Rocksoul & Craft-Cat foreground framing).
- Upgrade `WorldAtlasOverlay` (`M`) to full **3-Continent / 27-World Atlas** with **Workflow Trace Mode (A–J)** and **Industry Pack Filter**.
- Upgrade `CommandPalette` (`⌘K`) to search all 27 Worlds, 10 Workflows, and live SQLite work items.

---

### Phase 3 — Prompt 03 Wave 2 & Wave 3: Continent II (Business · 10–18) & Continent III (Frontier · 19–27)
> *Goal: Complete the remaining 17 standalone World illustrations, 51 destination icons, and both Continent scenes in disciplined batches.*

- **Wave 2 (Continent II — The Business)**:
  - Author reusable Business prop kit (ticker marquee, vault wheel, courtyard pergola, billboard gantry, straddle container crane, clock pavilion).
  - Produce remaining 8 standalone SVGs (`10`, `11`, `12`, `13`, `15`, `16`, `17`, `18`) + `1600×1600` PNGs + 24 destination icons + `BusinessContinentScene.tsx`.
- **Wave 3 (Continent III — The Frontier)**:
  - Author reusable Frontier prop kit (split-shutter dome, octagonal steel rampart, slatted server monoliths, twin factory smokestacks, neoclassical Bone Paper columns, geodesic sphere, square clock campanile, horizon beacon pylons).
  - Produce 9 standalone SVGs (`19`–`27`) + `1600×1600` PNGs + 27 destination icons + `FrontierContinentScene.tsx`.
- Extend `scripts/build-craft-assets.ts`, `manifest.json`, preview sheets (Continent I, II, III contact sheets), and `scripts/validate-assets.test.ts` after each wave.

---

### Phase 4 — Prompt 03 Wave 4: Living Inter-Continent Transit, Polish & Prompt 04 Readiness
> *Goal: Unite all 3 Continents into one fluid, responsive, production-grade Creative Operating Universe.*

- Connect inter-continent transit portals (clicking Sky Bridge in Core transitions smoothly into Business; clicking Signal Pier or Freight Viaduct transitions into Frontier).
- Wire **Living Transit Pulses** driven by real SQLite `nexus_events`.
- Full automated verification gate (`npm run test`, `npm run lint`, `npm run build`, plus headless Chromium screenshots across L0, L1×3, Pilot L2×2, Atlas, Command Palette, and Mobile `390×844`).
- Ready for **Prompt 04+** (deep operational workspaces inside priority Worlds backed by real Nexus contracts).
