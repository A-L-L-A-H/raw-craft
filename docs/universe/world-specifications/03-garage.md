# World 03 — The Garage

> **World ID:** `world-03` · **Slug:** `garage` · **Continent:** Continent I — The Core · **Functional Domain:** Engineering OS

---

## Core Specification

- **World ID:** `world-03`
- **World Name:** The Garage
- **Continent:** Continent I — The Core
- **Functional Domain:** Engineering OS
- **Planned Route:** `/world/garage`
- **SVG Namespace Prefix:** `gr-*`
- **Current Production Status:** `standalone-svg-ready`
- **Primary Purpose:** Own source control, automated verification pipelines, build artifacts, and software release engineering.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Git repositories, branches, tags, and code review pull requests
- CI/CD pipeline orchestration, automated test runners, and build logs
- Release packaging, semantic versioning, and deployment triggers
- Engineering quality gates, static analysis, and code ownership rules

### Owned Business Entities
- `Repository`
- `Branch`
- `PullRequest`
- `PipelineRun`
- `BuildArtifact`
- `Release`

### Core Operations
- Review & merge PRs
- Execute CI/CD pipelines
- Promote release artifacts
- Enforce branch protection

### Supporting Capabilities
- Commit graph inspection
- Flaky test diagnostics
- Artifact provenance attestations

### Data Dependencies & Relationships
- **Data Dependencies:** Active code diffs from The Workshop; Deployment environments from The Cloudworks; Task references from The Mission Yard
- **Inbound Relationships:** The Workshop (pushed commits & branches); The Mission Yard (linked issues); The Crew District (agent-authored PRs)
- **Outbound Relationships:** The Cloudworks (release artifacts to deploy); The Mission Yard (PR/build status updates); The Observatory (DORA engineering metrics)
- **Shared Nexus Services:** Identity Core, Event System, Workflow Foundation, Audit & Observability, Data Foundation

### Explicit Exclusions
- Does NOT host interactive code editors or live terminal workspaces (owned by The Workshop)
- Does NOT provision cloud servers, Kubernetes clusters, or DNS hosting (owned by The Cloudworks)
- Does NOT manage physical factory manufacturing orders (owned by The Operations Plant)

### Overlap Risk & Mitigation
Risk of blurring with Workshop (coding vs repo/CI) and Cloudworks (release artifact vs production runtime). Boundary: Workshop writes code, Garage versions/tests/packages releases, Cloudworks runs production infrastructure.

---

## Visual & Architectural Specification

- **Visual Identity:** An open-bay heavy mechanical garage with a pitched Signal Orange roof, yellow-black hazard lintel, glowing overhead shop lamps, and an orange utility rig parked inside.
- **Architectural Silhouette:** Wide gabled steel hangar with exposed side exhaust conduit, deep open rectangular bay, and rooftop exhaust chimney.
- **Primary Building Type:** Pitched-Roof Industrial Engineering Bay
- **Architectural Language:** Grease-and-steel mechanic workshop reimagined for software build pipelines with riveted trusses, hazard chevrons, and warm halogen work bays.
- **Structural Characteristics:** Gabled corrugated orange steel roof, heavy concrete sidewalls, exposed left orange pipe manifold, recessed open bay interior.
- **Main Building:** The Heavy Build Hangar housing the Git chassis rig, tool racks, and overhead gantry hoist.
- **Signature Landmark:** The Hazard-Striped Open Hangar Bay & Parked Signal Orange Utility Rig
- **Entrance Design:** Full-width open roll-up bay framed with Acid Yellow/Graphite Ink caution chevrons and reinforced concrete apron.
- **Signage:** Stenciled industrial plate "03 THE GARAGE" with "ENGINEERING OS" orange tape and wrench/branch markings.

### Supporting Buildings
- CI Runner Exhaust Annex
- Artifact Shipping Bay
- Tool Calibration Locker

### Environmental Props
- Orange build rig
- Red rolling tool cabinets
- Twin hanging shop lamps
- Curved exhaust conduit
- Steel work shelves

### Ambient Storytelling Details
- Glowing amber headlamp reflections on concrete floor
- Overhead crane hooks
- Subtle steam vent from roof stack

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Concrete oil-stained service apron, hazard bollards, and steel rail track leading toward Cloudworks.
- **Midground (Layers 03–05):** The gabled orange hangar, open bay interior, parked build vehicle, and right utility wall.
- **Background (Layers 01–02):** Waterfall ravine edge, Mission Yard terrace above, and elevated freight line heading toward Continent III Cloudworks.
- **Lighting Characteristics:** Focused downward cones of warm halogen bay lighting illuminating the orange rig against shadowy workshop walls.
- **Visual Focal Point:** The Signal Orange utility rig centered beneath the glowing twin bay lamps and hazard lintel.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **02 The Mission Yard** (`mission-yard`, Continent I — The Core)
- **09 The Portal Gate** (`portal-gate`, Continent I — The Core)
- **21 The Cloudworks** (`cloudworks`, Continent III — The Frontier)
- **05 The Workshop** (`workshop`, Continent I — The Core)

### Infrastructure Connections
- Heavy Ramp from Mission Yard
- Underground Commit Rail from Workshop
- Sky Conduit to Cloudworks
- Stone Path to Portal Gate

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/districts/garage/garage.svg`
- `public/assets/illustrations/districts/garage.png`
- `src/assets/icons/destinations/garage.svg`

### Important Visual Assets
- `garage.svg`
- `conduit-pipe.svg`
- `crate-stack.svg`
- `warning-strip.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Open Build Bay (Active Pipelines)
- Tool Rack Wall (Repo List)
- Shipping Apron (Releases)

### Asset Dependencies
- Existing Prompt 02 standalone garage.svg
- Hazard stripe pattern & conduit props

### Future Production Requirements
- Extend hangar with exterior pipeline gantry and animated bay lights for Prompt 03
