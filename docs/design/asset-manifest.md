# CRAFT — Asset Manifest Specification

**Master Manifest Paths**:
- Source copy (for build tooling & TypeScript imports): `src/assets/manifest.json`
- Runtime HTTP copy (served at `/assets/manifest.json`): `public/assets/manifest.json`
- Auto-generated human-readable catalog: `docs/design/asset-catalog.md`

---

## 1. Schema Definition

The manifest is regenerated deterministically on every run of `npm run assets:build` (`npx tsx scripts/build-craft-assets.ts`).

```json
{
  "brand": "CRAFT",
  "tagline": "MAKE WORK MOVE.",
  "vision": "One workspace. Humans and agents. One delivery system.",
  "version": "1.0.0",
  "generatedBy": "scripts/build-craft-assets.ts",
  "palette": { "...": "..." },
  "counts": {
    "total": 261,
    "svg": 165,
    "png": 94,
    "ico": 2
  },
  "assets": [
    {
      "id": "district-01-headquarters-png",
      "name": "01 The Headquarters — Company OS (PNG)",
      "category": "illustrations-districts",
      "filePath": "public/assets/illustrations/districts/headquarters.png",
      "format": "png",
      "width": 1600,
      "height": 1600,
      "intendedUse": "Standalone isometric/architectural district illustration (transparent PNG export)",
      "themeCompatibility": "both",
      "provenance": "Rendered from src/assets/illustrations/districts/headquarters/headquarters.svg via @resvg/resvg-js",
      "license": "Proprietary — CRAFT Standalone Brand"
    }
  ]
}
```

## 2. Field Contract

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Globally unique kebab-case identifier across all SVGs, PNGs, ICOs, and previews |
| `name` | `string` | Human-readable display title |
| `category` | `string` | Asset family (`branding-logos`, `branding-symbols`, `branding-app-icons`, `icons-*`, `illustrations-*`, `textures-*`, `patterns`, `signage`, `previews`) |
| `filePath` | `string` | Repository-relative POSIX path verified on disk by `scripts/validate-assets.test.ts` |
| `format` | `'svg' \| 'png' \| 'ico'` | File format |
| `width` / `height` | `number` | Verified pixel dimensions (parsed from PNG IHDR headers for PNGs; parsed from `viewBox` for SVGs) |
| `viewBox` | `string?` | Exact SVG coordinate space (`"0 0 W H"`), present on all SVG entries |
| `intendedUse` | `string` | Concise functional guidance for frontend and design consumers |
| `themeCompatibility` | `'dark' \| 'light' \| 'both'` | Approved surface polarity |
| `provenance` | `string` | Source generator or rasterization pipeline lineage |
| `license` | `string` | Licensing status for production governance |

## 3. Repository Asset Directory Map

```text
src/assets/
├── manifest.json                         # Master JSON manifest
├── branding/
│   ├── logos/                            # 10 editable logo SVG variations
│   ├── symbols/                          # 3 editable brand symbol SVGs
│   └── app-icons/                        # craft-app-icon-master.svg
├── icons/
│   ├── destinations/                     # 27 SVGs (9 districts × primary/active/mono)
│   ├── navigation/                       # 8 core icons
│   ├── company/                          # 5 core icons
│   ├── work/                             # 6 core icons
│   ├── build/                            # 7 core icons
│   ├── agents/                           # 6 core icons
│   ├── automation/                       # 5 core icons
│   ├── ai/                               # 5 core icons
│   ├── knowledge/                        # 5 core icons
│   ├── administration/                   # 5 core icons
│   └── controls/                         # 12 core icons
├── illustrations/
│   ├── districts/<slug>/<slug>.svg       # 9 standalone 640×640 architectural SVGs
│   ├── characters/                       # 5 standalone 512×512 character SVGs
│   └── environmental/                    # 16 reusable 320×320 prop SVGs
├── textures/                             # 10 tileable 512×512 surface SVGs (paper/halftone/grain/industrial)
├── patterns/                             # 8 seamless 512×512 graphic pattern SVGs
└── signage/                              # 12 punk-zine signage & sticker SVGs

public/
├── favicon.ico                           # Multi-size 16/32/64 browser favicon
└── assets/
    ├── manifest.json                     # Runtime HTTP asset manifest
    ├── branding/                         # Optimized SVGs, PNG logo exports, app-icon-16..1024.png, signage PNGs
    ├── icons/                            # Optimized public SVGs + 256px destination PNGs
    ├── illustrations/
    │   ├── districts/                    # 9 transparent 1600×1600 PNGs + optimized SVGs
    │   ├── characters/                   # 5 transparent 1024×1024 PNGs + optimized SVGs
    │   └── environmental/                # 16 transparent 1024×1024 PNGs + optimized SVGs
    ├── textures/                         # 18 tileable 1024×1024 PNGs + optimized SVGs (10 textures + 8 patterns)
    └── previews/                         # 5 high-res QA preview sheets (2048px–2400px)
```
