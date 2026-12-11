# CRAFT — Asset Export & Pipeline Guide

---

## 1. Automated Asset Pipeline

All CRAFT vector masters, transparent PNG exports, multi-size favicons, preview sheets, and manifests are generated reproducibly by a single TypeScript pipeline:

```bash
# Rebuild all SVGs, PNGs, favicon.ico, preview sheets, manifests, and asset-catalog.md
npm run assets:build

# Run automated SVG, PNG header/dimension, ICO, and manifest integrity tests
npm run assets:test
```

### Pipeline Architecture (`scripts/`)

| Module | Responsibility |
| --- | --- |
| `scripts/assets/branding.ts` | 10 logo SVGs, 3 brand symbols, `craft-app-icon-master.svg`, pure-path wordmark & crown helpers |
| `scripts/assets/icons.ts` | 27 destination icon SVGs (9 × primary/active/mono) and 64 core application icons across 10 categories |
| `scripts/assets/districts.ts` | 9 standalone architectural district illustrations (`640×640` SVG → `1600×1600` transparent PNG) |
| `scripts/assets/worldExtras.ts` | 5 original CRAFT characters (`512×512` → `1024×1024` PNG) + 16 environmental props (`320×320` → `1024×1024` PNG) |
| `scripts/assets/resources.ts` | 10 tileable surface textures, 8 seamless graphic patterns, and 12 punk-zine signage/sticker elements |
| `scripts/assets/previewSheets.ts` | Composes all 5 high-resolution visual QA preview sheets (`2048px–2400px` wide) |
| `scripts/build-craft-assets.ts` | Orchestrates SVGO optimization, `@resvg/resvg-js` rasterization, ImageMagick `favicon.ico` bundling, manifests, and catalog generation |
| `scripts/validate-assets.test.ts` | Automated `node:test` verification suite |

## 2. Export Quality Standards

| Asset Family | Master Format | PNG Resolution | Background |
| --- | --- | --- | --- |
| **Horizontal / Wordmark Logos** | Editable SVG | `2048px` wide | Transparent (except dark/light framed badges) |
| **Stacked Logo** | Editable SVG | `1600px` wide | Transparent |
| **Symbol / Framed Badges** | Editable SVG | `1024px` square | Transparent |
| **App Icon Ladder** | Editable SVG | `1024`, `512`, `256`, `128`, `64`, `32`, `16` px | Transparent squircle |
| **Favicon Bundle** | Multi-size ICO | `16×16` + `32×32` + `64×64` | Transparent |
| **Destination Icons** | Editable SVG | `256×256` px | Transparent tile |
| **District Illustrations (×9)** | Editable SVG (`640×640`) | `1600×1600` px | Transparent RGBA |
| **Characters (×5)** | Editable SVG (`512×512`) | `1024×1024` px | Transparent RGBA |
| **Environmental Props (×16)** | Editable SVG (`320×320`) | `1024×1024` px | Transparent RGBA |
| **Textures (×10) & Patterns (×8)** | Editable SVG (`512×512`) | `1024×1024` px | Seamless tile |
| **Signage & Stickers (×12)** | Editable SVG | `1024px` wide | Transparent RGBA |
| **QA Preview Sheets (×5)** | Composed SVG → PNG | `2048px–2400px` wide | `#17191E` Graphite Ink editorial board |

## 3. Tooling Dependencies

Added to `devDependencies` solely for deterministic build-time asset generation and verification (zero runtime bundle impact):
- **`@resvg/resvg-js`**: Fast Rust-backed SVG-to-PNG rasterizer producing crisp anti-aliased transparent PNGs with deterministic font loading.
- **`svgo`**: Strict XML parser and SVG optimizer preserving `viewBox`, `<title>`, `<desc>`, and unique `<defs>` IDs on published public SVGs.
- **ImageMagick `convert`** (system binary): Combines `16px`, `32px`, and `64px` app icon PNGs into standard multi-resolution `favicon.ico`.

## 4. Editing & Extending Assets

1. Edit or add a vector specification in the corresponding `scripts/assets/*.ts` module (using a unique `<defs>` ID prefix for any gradient or pattern, and XML-escaping `&` in titles/descriptions).
2. Run `npm run assets:build` to regenerate SVG masters, optimized public SVGs, PNG exports, preview sheets, manifests, and `docs/design/asset-catalog.md`.
3. Visually inspect the affected sheet(s) in `public/assets/previews/*.png`.
4. Run `npm run assets:test` and `npm run lint` to verify zero broken paths, invalid XML, dimension mismatches, or TypeScript regressions.
