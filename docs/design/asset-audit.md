# CRAFT — Repository Visual Asset Audit (Phase A)

**Date**: 2026-12-11  
**Scope**: Audit of Prompt 01 foundation prior to Prompt 02 Brand Identity & Vector Asset System production.

---

## 1. Current Asset Inventory

### Embedded Reference Artwork (`public/assets/aistudio/`)
Five high-resolution raster reference sheets are present in `public/assets/aistudio/`:
- `image_962984cc.png` — CRAFT vertical graphic-novel world poster (Prompt 01 north star).
- `image_a9a79601.png` — Brand Identity & Complete Asset System overview reference.
- `image_0f75d489.png` — Brand Identity & Asset System sheet (logo variations, 9 district icons, core icons, characters, textures, wide world panorama).
- `image_c7f6a726.png` — Brand Identity v2.0 sheet (logo set, 24px application icon grid, character expressions, stickers, environment assets, export spec).
- `image_49fb0bd7.png` — Nine-district architectural reference sprite sheet (`3×3` grid on Graphite Ink `#17191E`).

Per Prompt 02 rules, these raster attachments are treated strictly as **visual direction references**—never blindly cropped or served as finished vector production assets.

### Existing Code-Inline SVG & Styling (`src/`)
- `src/design/tokens/craftTokens.ts` — Defines the 8 official CRAFT hex colors and brand copy constants (`CRAFT`, `MAKE WORK MOVE.`).
- `src/index.css` — Tailwind v4 `@theme` color/font tokens, halftone CSS utilities, offset ink shadows, and `prefers-reduced-motion` rules.
- `src/design/illustration/CraftBrandMarks.tsx` — Inline React SVG components (`CraftCrownMark`, 4 small agent avatar glyphs, 9 compact `64×64` district vignettes).
- `src/app/world/scenes/WorldSkyAndTerrain.tsx` & `WorldDistrictBuildings.tsx` — Inline JSX SVG layers rendering the Prompt 01 interactive `1440×900` World Home.
- Third-party UI icons currently depend on `lucide-react` inside floating controls and drawers.

---

## 2. Existing Visual Identity Assessment

### Usable & Aligned
- Official 8-color CRAFT palette (`#17191E`, `#20232A`, `#F1EEE6`, `#FAF8F2`, `#FF6A24`, `#C94D2B`, `#D9F04A`, `#81858D`) is already faithfully encoded and clean of any non-CRAFT branding.
- Typography stack (`Bricolage Grotesque`, `Plus Jakarta Sans`, `JetBrains Mono`) is configured in `index.html` and `src/index.css`.
- World Home, nine routes, Command Palette, World Atlas, Quick Create, Inbox, and SQLite API (`/api/health`, `/api/meta`) are functional and verified.

### Missing Asset Categories (Gaps to Close in Prompt 02)
1. **Standalone Brand Logo System**: No standalone editable SVG master files for all 10 logo variations (horizontal, compact, symbol, wordmark, stacked, light, dark, monochrome black/white, small app mark), nor transparent PNG export pack.
2. **App Icon & Favicon Suite**: Missing master SVG app icon, `1024`→`16` PNG icon ladder, and `favicon.ico`.
3. **Standalone CRAFT Icon Family**: Missing individual `24×24` SVG files for the 9 destinations (primary/compact/mono) and the full 62-icon core application set across Navigation, Company, Work, Build, Agents, Automation, AI, Knowledge, Administration, and Controls.
4. **Independent Nine-District Illustration Files**: Prompt 01 buildings exist only inline inside one combined JSX scene; each district needs an independently maintainable master SVG (`src/assets/illustrations/districts/<slug>/`) and high-resolution (`1600px`) transparent PNG export reconstructed from the `image_49fb0bd7.png` silhouettes.
5. **Characters, Environmental Props, Textures, Patterns, Signage**: No standalone SVG/PNG library for CRAFT mascots, industrial props, tileable textures, patterns, or punk-zine signage/stickers.
6. **Asset Pipeline, Manifest & Visual QA**: No JSON asset manifest, no SVGO validation pipeline, no PNG rendering scripts, and no visual preview sheets (`branding-preview.png`, `icon-preview-sheet.png`, `destination-asset-sheet.png`, `texture-preview-sheet.png`, `full-brand-overview.png`).

---

## 3. Existing Technical Infrastructure

- **Runtime**: Node `v22.23.5`, TypeScript, Vite 8, React 19, Tailwind CSS v4.
- **System CLI Tools**: ImageMagick `convert` is available for `.ico` multi-size favicon assembly and raster inspection; `git` is not initialized in this workspace root (no `.git` directory).
- **Added Dev Dependencies (Justified)**:
  - `@resvg/resvg-js` — Native Rust-backed SVG-to-PNG renderer for crisp transparent raster exports at 16px–2400px with zero headless-browser flakiness.
  - `svgo` — Industry-standard SVG validation and optimization pass preserving clean editable source masters.

---

## 4. Recommended Asset Architecture & Prompt 02 Plan

Adapted cleanly to the repository's actual Vite root (`src/` and `public/`):
- **Editable SVG Masters**: `src/assets/{branding,icons,illustrations,textures,patterns,signage}/`
- **Production PNG Exports & Preview Sheets**: `public/assets/{branding,icons,illustrations,textures,previews}/` + `public/favicon.ico`
- **Machine-Readable Manifest**: `src/assets/manifest.json` and `public/assets/manifest.json`
- **Build & QA Scripts**: `scripts/build-craft-assets.ts` + `scripts/validate-assets.test.ts`
- **Documentation Suite**: `docs/design/*.md` (10 focused guides covering brand, logo, icons, illustrations, typography, colors, catalog, manifest, and export pipeline).

All existing Prompt 01 routes, SQLite backend, and World Home remain untouched and fully functional.
