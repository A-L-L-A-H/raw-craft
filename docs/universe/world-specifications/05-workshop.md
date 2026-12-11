# World 05 — The Workshop

> **World ID:** `world-05` · **Slug:** `workshop` · **Continent:** Continent I — The Core · **Functional Domain:** Coding Studio

---

## Core Specification

- **World ID:** `world-05`
- **World Name:** The Workshop
- **Continent:** Continent I — The Core
- **Functional Domain:** Coding Studio
- **Planned Route:** `/world/workshop`
- **SVG Namespace Prefix:** `ws-*`
- **Current Production Status:** `standalone-svg-ready`
- **Primary Purpose:** Provide the focused interactive workspace where humans and coding agents write, debug, test, and review code in real time.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Interactive code editor, file tree explorer, and multi-tab workspaces
- Integrated shell terminals and ephemeral dev runtime sessions
- Inline diff inspection, local linting, and test execution
- Human-and-agent live coding session pairing

### Owned Business Entities
- `CodingWorkspace`
- `EditorSession`
- `TerminalSession`
- `LocalDiff`
- `DevSnapshot`

### Core Operations
- Edit source files
- Run terminal commands
- Inspect local diffs
- Pair with coding agents
- Push branch to Garage

### Supporting Capabilities
- Language server diagnostics
- Preview port forwarding
- Session replay

### Data Dependencies & Relationships
- **Data Dependencies:** Git repos from The Garage; Agent coding sessions from The Crew District; Model completions from The Signal Tower
- **Inbound Relationships:** The Mission Yard (assigned coding tasks); The Crew District (agent coding sessions); The Garage (checked-out branches)
- **Outbound Relationships:** The Garage (pushed commits & PRs); The Archive (generated technical docs); The Signal Tower (code-gen inference)
- **Shared Nexus Services:** Agent Runtime, Memory Layer, Universal Search, Event System

### Explicit Exclusions
- Does NOT act as the permanent Git host or production CI/CD server (owned by The Garage)
- Does NOT manage cloud hosting clusters (owned by The Cloudworks)
- Does NOT manage product discovery interviews or roadmaps (owned by The Product Foundry)

### Overlap Risk & Mitigation
Clear separation from Garage: Workshop is the active workbench (editor, terminal, ephemeral session); Garage is the authoritative repository, PR review gate, and CI/CD factory.

---

## Visual & Architectural Specification

- **Visual Identity:** An intimate industrial maker shack with a slanted corrugated Signal Orange roof, hanging hooded worklamp, and a giant glowing `</>` code monitor on the workbench.
- **Architectural Silhouette:** Low asymmetrical slanted-roof studio shack with open front bay, exposed side conduit pipe, and roof vent box.
- **Primary Building Type:** Slanted-Roof Industrial Coding Studio
- **Architectural Language:** Tactile maker-studio aesthetic with corrugated metal siding, heavy steel worktables, hazard-striped power unit, and crisp monospace screen glow.
- **Structural Characteristics:** Single-pitch corrugated Signal Orange roof, wide recessed studio bay, heavy timber-and-steel desk, exterior right exhaust pipe.
- **Main Building:** The Maker Coding Bay featuring the dual-screen workbench and oversized glowing `</>` display.
- **Signature Landmark:** The Oversized Glowing `</>` Code Display Under the Hanging Hooded Lamp
- **Entrance Design:** Open roll-front studio bay flanked by a stacked orange tool drawer unit and hazard-striped power box.
- **Signage:** Bold industrial plate "05 THE WORKSHOP" with Signal Orange "CODING STUDIO" strip and `</>` badge.

### Supporting Buildings
- Terminal Patch Panel
- Hardware Prototype Bench
- Coffee & Sketch Nook

### Environmental Props
- Oversized `</>` monitor
- Desktop terminal rig
- Hanging workshop dome lamp
- Orange tool drawers
- Side exhaust pipe

### Ambient Storytelling Details
- Code syntax bars glowing in Bone Paper and Acid Yellow
- Warm pool of desk lamp light
- Cables snaking into the floor grate

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Steel floor grates, coiled power cables, and iron stairs descending to Crew District.
- **Midground (Layers 03–05):** The slanted corrugated orange roof, open studio bay, glowing `</>` workbench, and right-side exhaust manifold.
- **Background (Layers 01–02):** Circuit Lab reactor pipes rising directly above and steep rocky workshop cliffs.
- **Lighting Characteristics:** Focused hooded overhead lamp casting warm highlights onto the workbench while the `</>` display radiates crisp Signal Orange and Acid Yellow telemetry.
- **Visual Focal Point:** The giant framed `</>` terminal screen glowing at the center of the open workshop bay.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **06 The Circuit Lab** (`circuit-lab`, Continent I — The Core)
- **04 The Crew District** (`crew-district`, Continent I — The Core)
- **03 The Garage** (`garage`, Continent I — The Core)
- **09 The Portal Gate** (`portal-gate`, Continent I — The Core)

### Infrastructure Connections
- Conduit Chute from Circuit Lab
- Iron Stairs down to Crew District
- Underground Commit Rail to Garage
- Walkway to Portal Gate

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/districts/workshop/workshop.svg`
- `public/assets/illustrations/districts/workshop.png`
- `src/assets/icons/destinations/workshop.svg`

### Important Visual Assets
- `workshop.svg`
- `conduit-pipe.svg`
- `arched-window.svg`
- `industrial-railing.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Main `</>` Screen (Code Editor)
- Left Terminal Rig (Shell Sessions)
- Tool Drawers (File Explorer)

### Asset Dependencies
- Existing Prompt 02 standalone workshop.svg

### Future Production Requirements
- Build interactive multi-pane coding bay composition for Prompt 03
