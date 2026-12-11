# CRAFT — Worldbuilding Art Direction (Complete 27-World Universe)

Visual References:
- `public/assets/previews/full-brand-overview.png`
- `public/assets/previews/destination-asset-sheet.png`
- `public/assets/aistudio/image_962984cc.png` (Original World Poster)
- `public/assets/aistudio/image_49fb0bd7.png` (9-District Silhouette Study)

---

## 1. Unified Visual DNA

Every single World from `01 The Headquarters` to `27 The Network` MUST visibly belong to the same illustrated universe:

> **RIOT GRUNGE × PUNK ZINE × INDUSTRIAL CARTOON × UNDERGROUND FANTASY × FUNKY × ELEGANT VECTOR ART × CREATIVE TECHNOLOGY**

**Golden Rule**: Achieve architectural diversity through **silhouette, building archetype, terrain context, and focal landmarks**—NEVER by throwing away the CRAFT palette or introducing random off-brand neon rainbows.

## 2. Palette Governance Across 27 Worlds

All 27 Worlds share the 8 official CRAFT tokens (`docs/design/color-system.md`):

| Token | Hex | Universe-Wide Environmental Role |
| --- | --- | --- |
| **Graphite Ink** | `#17191E` | Universal silhouette ink outline, subterranean cavern shadow, deep harbor water, night sky base |
| **Deep Charcoal** | `#20232A` | Structural masonry, slate walls, industrial roofs, foreground rock cliffs |
| **Bone Paper** | `#F1EEE6` | Classical columns (`23 Legal Hall`), billboards (`13 Market Square`), planning boards (`02 Mission Yard`), zine signage |
| **Warm White** | `#FAF8F2` | High-contrast lettering, glowing core centers, waterfall foam highlights |
| **Signal Orange** | `#FF6A24` | Signature focal roofs, domes, gantry cranes, banners, portal vortexes, transit bridges |
| **Rust** | `#C94D2B` | Secondary industrial brickwork, container walls, warm shaded undersides, heavy smokestacks |
| **Acid Yellow** | `#D9F04A` | High-energy telemetry, reactors (`06`), radio arcs (`07`), calibration rings (`19`), security seals (`20`), hazard stripes |
| **Steel Grey** | `#81858D` | Concrete plinths, structural trusses, staircases, railway ties, secondary piping |

### Subtle Continent Atmospheric Variations (Within Palette)
- **Continent I (The Core)**: Deeper Graphite Ink subterranean contrast + rich Signal Orange and golden-amber hearth windows.
- **Continent II (The Business)**: Slightly warmer civic Bone Paper & Rust masonry presence + shimmering golden reflections over dark-ink Commerce Harbor water.
- **Continent III (The Frontier)**: Crisper cool-slate contrast + sharper Acid Yellow scientific calibration lines, LED strips, and starlit horizon framing.

## 3. Perspective, Scale & Line-Weight Standards

- **Perspective**: Elevated **three-quarter frontal architectural elevation** (subtle 2.5D depth with grounded plinths and clean receding rooflines—matching `image_49fb0bd7.png` and Prompt 02's 9 district SVGs). Avoid extreme fisheye distortion or harsh top-down orthographic flatness.
- **Building Scale Consistency**:
  - Hero Worlds fit cleanly inside a `640×640` standalone vector master frame with `40px` breathing margin and grounded horizontal base plinth at `y ≈ 560` so neighboring buildings align smoothly onto continent terraces.
  - Tall vertical spires (`07 Signal Tower`, `21 Cloudworks`, `25 Academy` campanile) earn height by slender proportions rather than bloated base footprints.
- **Line Weights** (on `640×640` canvas):
  - Outer primary building silhouette: `7px–9px` Graphite Ink (`#17191E`), `stroke-linejoin="round"` or crisp miter on sharp roof peaks.
  - Secondary structural seams, window mullions, pipes: `4px–5px`.
  - Fine graphic detail, brickwork joints, telemetry lines: `2px–3px`.

## 4. Silhouette Diversity Rule (Zero Architectural Clones)

Before approving any World illustration in Prompt 03, run the **Black-Silhouette Test**: fill the building pure `#17191E` against `#F1EEE6`. Every World must remain immediately identifiable by outline alone:
- Dome citadel (`01`) ≠ Tensioned tent (`02`) ≠ Pitched bay garage (`03`) ≠ Stepped loft (`04`) ≠ Slanted shack (`05`) ≠ Bulbous reactor (`06`) ≠ Lattice spire (`07`) ≠ Glass rotunda (`08`) ≠ Stone vortex arch (`09`).
- Vaulted ticker hall (`10`) ≠ Trapezoidal vault (`11`) ≠ Courtyard gables (`12`) ≠ Cantilevered billboards (`13`) ≠ Pier arcade + gantry crane (`14`) ≠ Rounded visor station (`15`) ≠ Sawtooth warehouse + straddle crane (`16`) ≠ Skylit drafting loft + flue (`17`) ≠ Octagonal clock pavilion (`18`).
- Split telescope dome (`19`) ≠ Chamfered fortress bastion (`20`) ≠ Triple server monoliths (`21`) ≠ Twin-smokestack gear factory (`22`) ≠ Six-column pediment hall (`23`) ≠ Modular night-market pods (`24`) ≠ Stepped lecture hall + square campanile (`25`) ≠ Suspended geodesic sphere + coils (`26`) ≠ Radial pier globe hub (`27`).

## 5. Lighting, Shadow, Texture & Character Conventions

- **Lighting Hierarchy**: Every World has **one primary light focal point** (golden dome, neon reactor, crane spotlights, ticker marquee, telescope slit, portal vortex) and restrained secondary window warmth. Never light every pixel equally.
- **Shadow Treatment**: Hard graphic comic-ink cel shadows (1–2 crisp stepped tonal planes), never muddy airbrush blurs.
- **Halftone & Paper Grain**: Apply Prompt 02 tileable halftone and paper textures (`src/assets/textures/`) subtly to large cliff fills, sky backdrops, and billboard placards—never over small UI text.
- **Environmental Signage**: Every World wears a crisp tilted two-tier district signpost (`01`–`27` monospace index + World Name on Graphite Ink + OS Domain on Signal Orange tape) only on Layer 07 or a toggleable sign layer so the raw building artwork remains clean for reuse.
- **Character Placement**: Populate plazas, awnings, and steps sparingly with small silhouetted figures and CRAFT's 5 original characters (`Rocksoul`, `Muthenroshi`, `Rocks`, `Craft-Bot`, `Craft-Cat`) to convey human-and-agent scale without cluttering architecture.
