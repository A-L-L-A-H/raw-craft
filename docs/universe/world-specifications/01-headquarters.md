# World 01 — The Headquarters

> **World ID:** `world-01` · **Slug:** `headquarters` · **Continent:** Continent I — The Core · **Functional Domain:** Company OS

---

## Core Specification

- **World ID:** `world-01`
- **World Name:** The Headquarters
- **Continent:** Continent I — The Core
- **Functional Domain:** Company OS
- **Planned Route:** `/world/headquarters`
- **SVG Namespace Prefix:** `hq-*`
- **Current Production Status:** `pilot-foundation-ready`
- **Primary Purpose:** Serve as the sovereign organizational center where company structure, executive priorities, team topologies, and top-level operating budgets are defined.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Organization hierarchy and business-unit structure
- Team charters and executive leadership alignment
- Company-wide OKRs, strategic goals, and quarterly planning
- Top-level operating budget envelopes and allocation targets
- Corporate governance policies and workspace-level announcements

### Owned Business Entities
- `Organization`
- `BusinessUnit`
- `Team`
- `StrategicGoal`
- `BudgetEnvelope`
- `CompanyPolicy`

### Core Operations
- Structure org units
- Assign team charters
- Set strategic objectives
- Approve budget ceilings
- Publish operating policies

### Supporting Capabilities
- Executive command snapshots
- Cross-continent strategic rollups
- Board review packets

### Data Dependencies & Relationships
- **Data Dependencies:** Financial actuals from The Treasury; Headcount rosters from The People Commons; KPI telemetry from The Observatory
- **Inbound Relationships:** The Observatory (executive metrics); The Treasury (budget actuals); The People Commons (staffing updates); The Mission Yard (milestone progress)
- **Outbound Relationships:** The Mission Yard (strategic goals); The People Commons (approved headcount); The Treasury (budget targets); The Crew District (agent budget caps)
- **Shared Nexus Services:** Identity Core, Event System, Universal Search, Audit & Observability, Notification Foundation

### Explicit Exclusions
- Does NOT manage individual payroll, recruitment, or HR leave records (owned by The People Commons)
- Does NOT book accounting journals or pay invoices (owned by The Treasury)
- Does NOT manage sprint tasks or issue boards (owned by The Mission Yard)

### Overlap Risk & Mitigation
Risk of overlapping with People Commons (teams vs HRIS) and Treasury (budget envelopes vs ledger). Mitigated by scoping Headquarters strictly to structural units, strategic targets, and spending ceilings.

---

## Visual & Architectural Specification

- **Visual Identity:** An underground domed creative citadel crowned with a Signal Orange ribbed cupola, rooftop telemetry dish, and twin hanging CRAFT crown banners.
- **Architectural Silhouette:** Broad stepped circular fortress rising to a central hemispherical Signal Orange dome with asymmetric rooftop satellite dish and flanking flag masts.
- **Primary Building Type:** Domed Circular Command Citadel
- **Architectural Language:** Monumental industrial-editorial rotunda with heavy Graphite Ink buttresses and glowing warm interior clerestory windows.
- **Structural Characteristics:** Two concentric drum tiers, ribbed steel dome ribs, sloped stone retaining wall, broad monumental entry stairs.
- **Main Building:** The Central Citadel Dome housing the executive war room, team alignment atrium, and upper signal gallery.
- **Signature Landmark:** The Signal Orange Ribbed Citadel Dome & Asymmetric Parabolic Dish
- **Entrance Design:** Wide arched golden-lit portal framed by twin Signal Orange CRAFT crown banners and stepped slate approach stairs.
- **Signage:** Tilted Graphite Ink & Bone Paper district plate "01 THE HEADQUARTERS" with Signal Orange "COMPANY OS" ribbon and woven vertical crown flags.

### Supporting Buildings
- East Policy Annex
- West Budget Vault Wing
- Command Plaza Terrace

### Environmental Props
- Twin vertical crown banners
- Rooftop parabolic dish
- Beacon antenna masts
- Industrial plaza railings
- Warm entry bollards

### Ambient Storytelling Details
- Silhouetted coordinators inside glowing clerestory windows
- Gentle pennant drift
- Warm interior atrium radiance

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Cut stone parapet edge, glowing industrial lamp posts, and stepped approach leading from Central Plaza.
- **Midground (Layers 03–05):** The Citadel fortress walls, grand arched entrance, flanking banners, and connecting stone viaducts to Mission Yard and Archive.
- **Background (Layers 01–02):** Deep cavern ceiling struts, distant mountain silhouettes, soft warm halo behind the dome, and suspended dirigible traffic.
- **Lighting Characteristics:** Warm amber-gold interior luminance (#FFD35C) contrasting sharply against Graphite Ink steel (#17191E) and Signal Orange dome highlights.
- **Visual Focal Point:** The illuminated arched grand entrance directly beneath the Signal Orange ribbed dome.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **02 The Mission Yard** (`mission-yard`, Continent I — The Core)
- **08 The Archive** (`archive`, Continent I — The Core)
- **07 The Signal Tower** (`signal-tower`, Continent I — The Core)
- **06 The Circuit Lab** (`circuit-lab`, Continent I — The Core)

### Infrastructure Connections
- Central Stone Viaduct to Mission Yard
- High Arch Bridge to Archive
- Overhead Conduit to Signal Tower
- Grand Ramp to Central Plaza

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/districts/headquarters/headquarters.svg`
- `public/assets/illustrations/districts/headquarters.png`
- `src/assets/icons/destinations/headquarters.svg`

### Important Visual Assets
- `headquarters-dome-citadel.svg`
- `crown-banner.svg`
- `dish-antenna.svg`
- `stone-stairs.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Grand Command Arch (Org Chart)
- Upper Dome Gallery (Strategic Goals)
- Budget Wing (Allocations)
- Policy Banner Wall

### Asset Dependencies
- Existing Prompt 02 standalone headquarters.svg (640x640)
- Shared viaduct bridge & lamp props
- Night sky & cavern depth backdrop

### Future Production Requirements
- Expand standalone icon-scale building into full 7-layer hero citadel scene as Prompt 03 Pilot World #1
- Add interactive hover layers for Org, Goals, and Budgets
