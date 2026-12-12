# CRAFT — Prompt 03 Implementation Audit

> **Phase:** Wave 0 — Baseline & Integration Audit  
> **Authority:** Actual files on disk inside this repository (`docs/universe/world-registry.json`, `src/`, `public/`, `scripts/`, `packages/`, `apps/server/`).

---

## 1. Existing Implementation Inventory

| Capability | Current User-Facing Behavior | Source File(s) | Data / Asset Dependency | Test Coverage | Known Gaps |
| --- | --- | --- | --- | --- | --- |
| **Universe Home (`/` & `/universe`)** | 7-layer 1600×960 SVG panorama showing 3 continents, 27 worlds, Central Plaza / Nexus emblem, live SQLite Nexus pulse arcs, Industry Pack switcher, and WF A–F tracer. | `src/app/world/scenes/UniverseScene.tsx`, `UniverseWorkflowLayer.tsx`, `UniverseHoverCard.tsx` | `world-registry.json`, `public/assets/illustrations/districts/*.svg`, `/api/nexus/events`, `/api/work-items` | `validate-universe.test.ts`, `destinations.test.ts` | No camera zoom/pan controls; sky & mesas read flat compared to graphic-novel depth target; Nexus is a flat concentric circle rather than an architectural spire with viaduct corridors; Layer 06 lacks foreground protagonist & railing framing; only 6 of 10 workflows exposed in bottom tracer bar. |
| **3 Continent Scenes (`/universe/$continentId`)** | 7-layer scenes for `the-core`, `the-business`, `the-frontier` with 9 buildings, neighbor dotted lines, and inter-continent bridge buttons. | `src/app/world/scenes/ContinentScene.tsx`, `ContinentForegroundProps.tsx` | `world-registry.json`, `public/assets/illustrations/districts/*.svg`, `environmental/*.svg`, `characters/*.svg` | `validate-universe.test.ts`, `validate-contracts.test.ts` | No camera zoom/pan controls; transit connections are thin dashed lines rather than structural viaducts/rail/ridge spines; missing named geographic landmark callouts & props (e.g., Commercial Boulevard, Freight Rail Spur, Governance Ridge Walk, Server Bridges). |
| **7-Layer Scene Engine** | Aspect-locked 5:3 container-query stage synchronizing SVG Layers 01–06 with HTML Layer 07 hotspots. | `src/app/world/engine/SevenLayerSceneCanvas.tsx`, `src/design/illustration/CraftSceneDefs.tsx` | Native SVG + CSS | Implicit via UI | Lacks integrated pan/zoom camera state, focal zoom targets, zoom HUD controls (`+`, `-`, `Reset`), and unit-tested pure camera boundary math. |
| **L2 World Arrival & Pilots (`01 Headquarters`, `14 Commerce Harbor`)** | `WorldHeroBanner.tsx` exists with bespoke Pilot A & Pilot B SVGs and wing hotspots, **but `DestinationFrame.tsx` currently bypasses it**, rendering only a small 192px icon box in a 312px side column. | `src/features/shared/DestinationFrame.tsx`, `src/app/world/scenes/WorldHeroBanner.tsx`, `src/features/addons/WorldAddonRenderer.tsx` | `public/assets/illustrations/districts/*.svg`, `characters/*.svg`, `craftKernel` | `validate-contracts.test.ts` | `WorldHeroBanner` is disconnected from `DestinationFrame`, depriving Pilot A (`headquarters`) and Pilot B (`commerce-harbor`) of their full 7-layer L2 exterior environments and interactive architectural wing hotspots. |
| **Primary Navigation Shell** | `FloatingWorldControls.tsx` currently renders a **68px permanent left sidebar** on desktop (`md:pl-[68px]`) plus mobile bottom dock. | `src/app/world/navigation/FloatingWorldControls.tsx`, `src/App.tsx` | `workspaces`, `currentUser`, `notifications`, `@craft/theme`, `@craft/sfx` | `layoutEngine.test.ts` | Conflicts with Prompt 03 §13 ("Avoid introducing a conventional permanent left sidebar as the primary navigation. Keep existing floating controls and spatial interface DNA") and obscures edge-to-edge universe panorama framing. |
| **World Atlas (`M`)** | Modal showing continent tabs, Workflow A–J tracer, 27-world cards, and 10 Industry Packs. | `src/app/world/overlays/WorldAtlasOverlay.tsx` | `world-registry.json` | `destinations.test.ts` | Missing live World Search input; does not display CRAFT's own 7 vector maps (`docs/design/universe/*.svg`); lacks World relationship inspection inside Atlas. |
| **Command Palette (`⌘K`) & Overlays** | Global search across 27 worlds, continents, workflows, work items, and actions; Nexus Inspector drawer, Quick Create, Inbox, System Profile. | `CommandPalette.tsx`, `NexusInspectorDrawer.tsx`, `UtilityOverlays.tsx`, `useShellShortcuts.ts` | Live SQLite APIs (`/api/work-items`, `/api/nexus/events`, `/api/notifications`, `/api/health`, `/api/meta`) | `destinations.test.ts`, `validate-contracts.test.ts`, `db.test.ts` | Functional and tested; must be preserved without regression. |
| **Backend & Monorepo** | Express + native SQLite (`node:sqlite`) Auto-Sync ORM with all 27 world add-ons, Auth (`scrypt`), and Rust/Loco.rs route-parity scaffold. | `server.ts`, `src/server/*`, `packages/*`, `apps/server/*` | `data/craft.sqlite` | `db.test.ts` (6/6), `validate-contracts.test.ts` (7/7) | Fully operational; preserve untouched except where contract-safe. |

---

## 2. Actual Verified Asset Inventory (Recounted on Disk)

- **Standalone World Master SVGs (`public/assets/illustrations/districts/*.svg`):** **27 / 27** present (Worlds `01`–`27`).
- **Standalone World PNG Exports (`public/assets/illustrations/districts/*.png`):** **27 / 27** present (`1600×1600` transparent PNGs).
- **Destination Icons (`src/assets/icons/destinations/*.svg`):** **81** present (27 Worlds × 3 variants: primary, active, mono).
- **Character Vectors (`public/assets/illustrations/characters/*.svg`):** **5** present (`rocksoul`, `muthenroshi`, `rocks-mascot`, `craft-bot`, `craft-cat`).
- **Environmental Props (`public/assets/illustrations/environmental/*.svg`):** **16** present (each with `.png` export).
- **Preview Sheets (`public/assets/previews/*.png`):** **7** present.
- **Schematic Vector Universe Maps (`docs/design/universe/*.svg`):** **7** present (`universe-map`, `the-core-map`, `the-business-map`, `the-frontier-map`, `nexus-architecture`, `transit-network-map`, `world-relationships`), each with matching `.png`.
- **Manifest Defect Discovered & Repaired in Wave 0:**
  - `src/assets/manifest.json` listed **371** entries, of which **7** core icon files (`src/assets/icons/build/{repository,branch,pull-request,terminal,code,build,release}.svg`) were missing on disk because `.gitignore` contained an unanchored `build/` rule that excluded `icons/build/`.
  - **Fix applied:** Anchored `/build/` in `.gitignore`, regenerated the 7 missing `icons/build/*.svg` pairs from `scripts/assets/icons.ts`, and mirrored `docs/design/universe/*.svg` to `public/assets/universe-maps/` for Vite production serving.

---

## 3. Existing Functionality That Must Be Preserved

1. **SSOT Registry**: 3 Continents, 27 Worlds, 10 Nexus capabilities (strictly separate from the 27 Worlds), 12 landmarks, 10 workflows (A–J), 10 Industry Packs (`docs/universe/world-registry.json`).
2. **Official 8-Color Palette & Typography**: `#17191E`, `#20232A`, `#F1EEE6`, `#FAF8F2`, `#FF6A24`, `#C94D2B`, `#D9F04A`, `#81858D`; `Bricolage Grotesque`, `Inter`, `Space Grotesk`, `JetBrains Mono`.
3. **Routes & Shell Capabilities**: `/`, `/universe`, `/universe/$continentId`, `/world/$slug`, `/dashboard` (Broadsheet Dispatch), `/profile`, `/settings`, `/auth`; Command Palette (`⌘K`), World Atlas (`M`), Nexus Inspector (`N`), Quick Create, Inbox, System Profile, Focus Mode, Theme & SFX toggles, Companion World Split Dock.
4. **Live SQLite Persistence**: Work items, workspace settings, Industry Pack activation, add-on toggles, Nexus events, notifications, auth sessions, and Rust/Loco.rs route parity.

---

## 4. Critical Integration Gaps & Technical Risks

1. **Permanent Sidebar Conflict**: Left 68px sidebar contradicts Prompt 03 §13 and compresses horizontal canvas framing. → **Fix:** Replace with crisp floating top spatial HUD plates on desktop + compact mobile bottom dock, restoring full `100vw × 100dvh` living panorama.
2. **Disconnected L2 Pilot Environments**: `WorldHeroBanner.tsx` is not mounted inside `DestinationFrame.tsx`, leaving Pilot A (`01 Headquarters`) and Pilot B (`14 Commerce Harbor`) without their full 7-layer exterior scenes. → **Fix:** Integrate an expandable L2 7-Layer Arrival Diorama directly into `DestinationFrame` (with Pilot A & Pilot B upgraded to full architectural specifications + wing hotspots + smooth transition into L3 Broadsheet Workspace).
3. **Missing Camera Engine**: `SevenLayerSceneCanvas` has static framing only. → **Fix:** Build a pure, unit-tested `cameraEngine.ts` (zoom/pan/bounds/focal presets) integrated directly into `SevenLayerSceneCanvas` with mouse-wheel zoom, drag-to-pan, keyboard/button zoom controls (`+`, `-`, `Reset`), Focus Mode & `prefers-reduced-motion` safety.
4. **Atlas Vector Maps & Search**: `WorldAtlasOverlay.tsx` lacks a search input and does not render CRAFT's 7 vector schematic maps. → **Fix:** Add live World search, interactive 7-map Vector Blueprint viewer (loading `public/assets/universe-maps/*.svg`), and neighbor relationship chips.
5. **Visual Depth & Scene Cohesion**: `UniverseScene.tsx` and `ContinentScene.tsx` need stronger graphic-novel horizon depth, tiered basalt mesas, cascading waterfalls, structural viaduct corridors (not floating lines), towering Nexus Spire hub, foreground framing silhouette (`pointer-events-none`), and progressive detail rendering.
6. **Non-Git Workspace Note**: No `.git` metadata exists in this container environment; change control is tracked via clean, minimal diffs and full automated + visual browser verification.

---

## 5. Baseline Verification Results (Wave 0)

| Command | Baseline Result (Before Wave 0 Fix) | Post-Wave 0 Fix |
| --- | --- | --- |
| `npm run assets:test` | **FAIL (2/4)** — missing 7 `icons/build/*.svg` due to `.gitignore` | **PASS (4/4)** |
| `npm run universe:test` | **PASS (5/5)** | **PASS (5/5)** |
| `npm run contracts:test` | **PASS (7/7)** | **PASS (7/7)** |
| `npm test` (unit + db + layout) | **PASS (11/11)** | **PASS (11/11)** |
| `npm run lint` (`tsc --noEmit`) | **PASS** | **PASS** |

---

## 6. Planned Implementation Order

1. **Wave 1 — Floating Spatial HUD, Pure Camera Engine & Two Pilot Worlds (`01 Headquarters` & `14 Commerce Harbor`)**: Restore unobstructed floating HUD plates, add pure unit-tested camera zoom/pan to `SevenLayerSceneCanvas`, and mount upgraded 7-layer Pilot A & Pilot B L2 arrival dioramas in `DestinationFrame`.
2. **Wave 2 — L0 Universe Overview Elevation**: Upgrade `UniverseScene` with golden-dusk mountain depth, tiered rocky mesas, waterfalls, airship, towering Central Nexus Spire & solid Signal Orange energy viaducts, foreground industrial railing + Rocksoul silhouette (`pointer-events-none`), all 10 workflows (A–J) traceable, and live SQLite event pulses.
3. **Wave 3 — Three Complete Continent Scenes**: Enrich Core (`01–09`), Business (`10–18`), and Frontier (`19–27`) with continent-authentic terrain strata, structural transit spines, geographic landmarks, environmental props, and camera focal inspection.
4. **Wave 4–6 — True Vector World Atlas & Responsive Polish**: Upgrade `WorldAtlasOverlay` with live search, interactive 7-map Vector Blueprint viewer, Industry Pack filter, Workflow A–J tracer, and responsive tablet/mobile verification.
5. **Wave 7 — Automated Validation & Browser Visual QA**: Expand unit tests (camera bounds, 27-world coverage, 7-layer integrity, workflow routing), run full `npm run verify`, and visually inspect every desktop & mobile screen in headless Chromium via `playwright-cli`.
