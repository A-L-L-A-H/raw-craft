# World 02 — The Mission Yard

> **World ID:** `world-02` · **Slug:** `mission-yard` · **Continent:** Continent I — The Core · **Functional Domain:** Work OS

---

## Core Specification

- **World ID:** `world-02`
- **World Name:** The Mission Yard
- **Continent:** Continent I — The Core
- **Functional Domain:** Work OS
- **Planned Route:** `/world/mission-yard`
- **SVG Namespace Prefix:** `my-*`
- **Current Production Status:** `standalone-svg-ready`
- **Primary Purpose:** Execute and coordinate cross-functional delivery work by turning goals and product specs into tracked projects, tasks, issues, and cycles.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Project portfolios, delivery milestones, and sprint cycles
- Task boards, issue queues, triage, and workload allocation
- Execution roadmaps and team delivery calendars
- Human-and-agent work assignment handoffs
- Dependency tracking and blocker escalation

### Owned Business Entities
- `Project`
- `Task`
- `Issue`
- `Cycle`
- `Milestone`
- `DeliveryCalendarEvent`

### Core Operations
- Create & prioritize tasks
- Run delivery cycles
- Track milestone burnup
- Assign work to humans or agents
- Resolve blockers

### Supporting Capabilities
- Cross-world linked issue tracking
- Automated status updates from Git/CI
- Workload heatmaps

### Data Dependencies & Relationships
- **Data Dependencies:** Product specs from The Product Foundry; PR & build statuses from The Garage; Agent run outputs from The Crew District
- **Inbound Relationships:** The Headquarters (strategic goals); The Product Foundry (approved specs); The Service Quarter (escalated bug tickets); The Crew District (agent work completions)
- **Outbound Relationships:** The Workshop (coding task sessions); The Garage (release milestones); The Crew District (delegated agent tasks); The Observatory (delivery velocity metrics)
- **Shared Nexus Services:** Universal Search, Event System, Workflow Foundation, Agent Runtime, Notification Foundation

### Explicit Exclusions
- Does NOT host source code repositories or CI builds (owned by The Garage)
- Does NOT own early customer discovery or product strategy research (owned by The Product Foundry)
- Does NOT manage customer support SLA queues (owned by The Service Quarter)

### Overlap Risk & Mitigation
Risk of colliding with Product Foundry on roadmaps. Mitigated by letting Product Foundry own discovery, prioritization, and specs while Mission Yard owns execution roadmaps, cycles, tasks, and delivery tracking.

---

## Visual & Architectural Specification

- **Visual Identity:** An energetic open-air industrial command yard covered by a sweeping Signal Orange tension canopy strung with warm bulbs around a giant tactical target easel.
- **Architectural Silhouette:** Wide peaked tensioned tent awning stretched over steel trusses with tall rear crown mast, open workbenches, and oversized tilted planning board.
- **Primary Building Type:** Open-Air Tensioned Command Pavilion
- **Architectural Language:** Expeditionary punk-industrial field command combining canvas tension roofs, steel scaffolding, and oversized analog-meets-digital tactical boards.
- **Structural Characteristics:** Guy-wired steel center pole, draped Signal Orange awning, open-sided timber/steel planning platform, exposed cable trays.
- **Main Building:** The Tactical Canopy Yard housing the master target board, dispatch desks, and cycle clock wall.
- **Signature Landmark:** The Sweeping Signal Orange Canopy & Giant Red-Orange Target Planning Easel
- **Entrance Design:** Open stepped stone deck welcoming traffic from Headquarters viaduct and Garage ramp with overhead string lights.
- **Signage:** Bold cut-paper board "02 THE MISSION YARD" paired with "WORK OS" Signal Orange strip and bullseye target insignia.

### Supporting Buildings
- Dispatch Crate Shack
- Triage Chalkboard Alcove
- Cycle Bell Tower

### Environmental Props
- Festival string bulbs
- Tactical target easel
- Dual field monitors
- Cargo supply crates
- Tall rear crown flag

### Ambient Storytelling Details
- Pinned zine sticky notes on the planning board
- Swinging warm work lamps
- Crew figures pointing at milestone charts

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Steel guardrail deck with bolted tool chests and directional paint stencils.
- **Midground (Layers 03–05):** The sweeping orange tent canopy, tactical easel, dispatch terminals, and concrete retaining deck.
- **Background (Layers 01–02):** Headquarters citadel walls rising above to the northwest and Archive cliffs rising to the northeast.
- **Lighting Characteristics:** Warm hanging festoon bulbs casting pools of amber light across Bone Paper planning boards against dark slate shadows.
- **Visual Focal Point:** The illuminated Bone Paper tactical target board centered under the orange canopy.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **01 The Headquarters** (`headquarters`, Continent I — The Core)
- **03 The Garage** (`garage`, Continent I — The Core)
- **08 The Archive** (`archive`, Continent I — The Core)
- **17 The Product Foundry** (`product-foundry`, Continent II — The Business)

### Infrastructure Connections
- Stone Viaduct from Headquarters
- Heavy Ramp down to Garage
- Transit Tunnel toward Product Foundry
- Bridge toward Portal Gate

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/districts/mission-yard/mission-yard.svg`
- `public/assets/illustrations/districts/mission-yard.png`
- `src/assets/icons/destinations/mission-yard.svg`

### Important Visual Assets
- `mission-yard.svg`
- `crate-stack.svg`
- `crown-flag.svg`
- `platform-deck.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Tactical Target Easel (Sprint Board)
- Dispatch Terminals (Issue Triage)
- Cycle Mast (Roadmap Timeline)

### Asset Dependencies
- Existing Prompt 02 standalone mission-yard.svg
- Shared platform deck and crate props

### Future Production Requirements
- Compose full 7-layer open-air yard scene with interactive board regions for Prompt 03
