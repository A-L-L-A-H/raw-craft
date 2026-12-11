# CRAFT — Illustration & World Asset Guidelines

Visual Reference Sheet: `public/assets/previews/destination-asset-sheet.png`

---

## 1. Visual Reconstruction Philosophy

Every architectural landmark, world character, and environmental prop in CRAFT is authored as an **independent, editable modular SVG vector asset**—never blindly cropped from raster sprite sheets or embedded as uneditable bitmaps.

The nine-district architectural reference sheet (`public/assets/aistudio/image_49fb0bd7.png`) informs silhouette, roof geometry, lighting mood, and proportional storytelling, while each production file is cleanly reconstructed with crisp closed vector paths, consistent ink outlines, and unique prefixed `<defs>` IDs.

## 2. Standalone District Illustrations (9 Assets)

- **Source Location**: `src/assets/illustrations/districts/<slug>/<slug>.svg` (`viewBox="0 0 640 640"`)
- **Transparent PNG Exports**: `public/assets/illustrations/districts/<slug>.png` (`1600×1600` transparent RGBA)
- **Unique `<defs>` Prefixes**: Each district uses a strict 2-letter namespace (`hq-*`, `my-*`, `gr-*`, `cd-*`, `ws-*`, `cl-*`, `st-*`, `ar-*`, `pg-*`) so multiple districts can be mounted inline inside the same DOM document without gradient or clip-path ID collisions.

| # | Slug | Landmark Archetype | Signature Visual Cue |
| --- | --- | --- | --- |
| 01 | `headquarters` | Circular Domed Citadel | Signal Orange ribbed dome, rooftop comms dish, twin crown banners |
| 02 | `mission-yard` | Open-Air Command Canopy | Sweeping orange tent, string lights, target board easel, field desks |
| 03 | `garage` | Heavy Build Hangar | Open hazard-striped bay, overhead lamps, Signal Orange utility rig |
| 04 | `crew-district` | Multi-Tier Agent Quarter | Stepped industrial blocks, Acid Yellow monitors, rooftop dish, cafe awning |
| 05 | `workshop` | Creative Coding Shack | Angled corrugated orange roof, glowing `</>` screen, side exhaust pipe |
| 06 | `circuit-lab` | Bio-Reactor Automation Dome | Luminous Acid Yellow glass chamber, pressurized conduits, hazard ramp |
| 07 | `signal-tower` | Radio Broadcast Spire | Orange steel lattice tower, parabolic dishes, concentric Acid Yellow rings |
| 08 | `archive` | Golden Glass Rotunda | Luminous arched library dome, illuminated bookshelves, stone colonnade |
| 09 | `portal-gate` | Stone Vortex Gateway Arch | Heavy segmented keystone arch, swirling orange-gold vortex, crown & infinity banners |

## 3. Original CRAFT Character & Mascot Pack (5 Assets)

- **Source Location**: `src/assets/illustrations/characters/<slug>.svg` (`viewBox="0 0 512 512"`)
- **Transparent PNG Exports**: `public/assets/illustrations/characters/<slug>.png` (`1024×1024`)

1. **`rocksoul`** — *The Operator*: Pink-haired punk creative lead wearing industrial goggles, cheek bandage, and crown jacket badge.
2. **`muthenroshi`** — *The Mentor*: Seasoned workshop architect with round specs, skullcap, white beard, and Signal Orange collar.
3. **`rocks-mascot`** — *The Mascot*: Energetic young CRAFT builder with bold expressive eyes and floating crown emblem.
4. **`craft-bot`** — *AI Assistant*: Friendly boxy monitor-head robot with glowing Acid Yellow eyes and crown crest.
5. **`craft-cat`** — *Night Observer*: Sleek Graphite Ink workshop cat with glowing Acid Yellow eyes and orange collar tag.

## 4. Reusable Environmental & Mechanical Props (16 Assets)

- **Source Location**: `src/assets/illustrations/environmental/<slug>.svg` (`viewBox="0 0 320 320"`)
- **Transparent PNG Exports**: `public/assets/illustrations/environmental/<slug>.png` (`1024×1024`)

Props are grouped to compose future World Home updates, district transitions, and empty-state dioramas:
- **Pathways & Architecture**: `bridge-arch`, `road-segment`, `stone-stairs`, `platform-deck`, `industrial-railing`, `vault-door`, `arched-window`
- **Lighting & Telemetry**: `street-lamp`, `signal-light`, `dish-antenna`, `overhead-cable`
- **Industrial Machinery & Decor**: `conduit-pipe`, `gear-machine`, `crown-banner`, `crown-flag`, `crate-stack`

## 5. Stroke & Shading Consistency Rules

- **Primary Silhouette Outline**: `#17191E` Graphite Ink (`6px–10px` on `640×640` district canvas; `7px–9px` on `320×320` prop canvas).
- **Warm Interior Glow**: Use vertical linear gradients from `#FFF2B2` → `#FFD35C` → `#FF9A3C` for habitable windows and portals.
- **High-Energy Automation/AI Glow**: Reserve `#D9F04A` Acid Yellow for Circuit Lab reactors, Signal Tower radio arcs, and active agent displays.
- **Transparency**: Every standalone district, character, and prop SVG/PNG MUST ship with a fully transparent canvas so it layers cleanly onto any sky, cliff, dark charcoal, or Bone Paper surface.
