# World 06 — The Circuit Lab

> **World ID:** `world-06` · **Slug:** `circuit-lab` · **Continent:** Continent I — The Core · **Functional Domain:** Automation OS

---

## Core Specification

- **World ID:** `world-06`
- **World Name:** The Circuit Lab
- **Continent:** Continent I — The Core
- **Functional Domain:** Automation OS
- **Planned Route:** `/world/circuit-lab`
- **SVG Namespace Prefix:** `cl-*`
- **Current Production Status:** `standalone-svg-ready`
- **Primary Purpose:** Design, test, govern, and monitor event-driven multi-world automations and orchestration flows.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Visual workflow graph builder and reusable automation blueprints
- Cross-world event triggers, conditional branching, and action nodes
- Human approval checkpoints inside automated pipelines
- Execution history, retry queues, and dead-letter inspection

### Owned Business Entities
- `WorkflowDefinition`
- `TriggerRule`
- `ActionNode`
- `WorkflowExecution`
- `RetryJob`

### Core Operations
- Author visual workflows
- Bind Nexus events to triggers
- Dry-run automations
- Inspect execution traces
- Replay failed runs

### Supporting Capabilities
- Workflow pack templates from Bazaar
- Scheduled cron orchestrations
- Webhook trigger intake via Portal Gate

### Data Dependencies & Relationships
- **Data Dependencies:** Domain events from The Nexus Event System; External connectors from The Portal Gate; Agent steps from The Crew District
- **Inbound Relationships:** The Portal Gate (incoming webhooks); The Crew District (agent-triggered flows); The Signal Tower (AI classification nodes); All 27 Worlds (domain events via Nexus)
- **Outbound Relationships:** All 27 Worlds (automated state actions via Nexus); The Observatory (automation efficiency metrics); The Guardian Citadel (policy violation alerts)
- **Shared Nexus Services:** Workflow Foundation, Event System, Agent Runtime, Audit & Observability

### Explicit Exclusions
- Does NOT replace the low-level Nexus Event Bus (Circuit Lab is the authoring & orchestration UI/domain on top of Nexus)
- Does NOT store external OAuth credentials or third-party API connectors (owned by The Portal Gate)
- Does NOT run Git CI/CD unit-test builds (owned by The Garage)

### Overlap Risk & Mitigation
Risk of overlapping with Nexus Workflow Foundation and Portal Gate. Boundary: Nexus supplies shared runtime contracts/event transport, Portal Gate manages external connector auth, Circuit Lab owns business workflow definitions and execution visibility.

---

## Visual & Architectural Specification

- **Visual Identity:** A luminous mad-science industrial bio-reactor dome glowing with Acid Yellow energy, flanked by curved pressurized conduits, side cylinders, and a hazard-striped ramp.
- **Architectural Silhouette:** Wide bulbous translucent Acid Yellow glass dome anchored by heavy dark steel ribs, twin flanking vertical pressure vessels, and curved overhead pipes.
- **Primary Building Type:** Pressurized Bio-Reactor Automation Dome
- **Architectural Language:** Retro-futuristic industrial laboratory blending mad-scientist glass pressure chambers with crisp PCB trace geometry and heavy hazard-striped foundations.
- **Structural Characteristics:** Ribbed hemispherical glass chamber, top pressure valve cap, curved neon-yellow transfer pipes, fortified octagonal base plinth.
- **Main Building:** The Acid-Yellow Reactor Rotunda where event triggers bubble into synchronized cross-world actions.
- **Signature Landmark:** The Glowing Acid Yellow Ribbed Glass Reactor Dome & Curved Twin Conduits
- **Entrance Design:** Reinforced concrete ramp striped with Acid Yellow/Graphite Ink hazard bands leading to twin armored lab doors.
- **Signage:** Bold plate "06 THE CIRCUIT LAB" with "AUTOMATION OS" orange label and flask/circuit glyph.

### Supporting Buildings
- Left Pressure Condenser Tank
- Right Relay Cylinder
- Breaker Switch Vault

### Environmental Props
- Curved pressurized conduits
- Hazard-striped entry ramp
- Glowing level gauges
- External valve wheels
- PCB trace floor grates

### Ambient Storytelling Details
- Rising translucent bubbles inside the glowing Acid Yellow reactor core
- Pulsing side tank meters
- Subtle steam wisps

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Bolted steel catwalk with glowing pressure gauges and overhead cable bundles.
- **Midground (Layers 03–05):** The luminous Acid Yellow glass dome, flanking pressure silos, curved pipes, and hazard ramp.
- **Background (Layers 01–02):** Signal Tower lattice rising directly behind and Headquarters ridge across the upper chasm.
- **Lighting Characteristics:** Distinctive luminous Acid Yellow (#D9F04A) core emission casting crisp rim light onto Graphite Ink steel ribs.
- **Visual Focal Point:** The glowing bubbling Acid Yellow glass reactor chamber at the exact center of the silhouette.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **07 The Signal Tower** (`signal-tower`, Continent I — The Core)
- **05 The Workshop** (`workshop`, Continent I — The Core)
- **01 The Headquarters** (`headquarters`, Continent I — The Core)
- **22 The Operations Plant** (`operations-plant`, Continent III — The Frontier)

### Infrastructure Connections
- High-Voltage Conduit from Signal Tower
- Pipe Bridge to Headquarters
- Trigger Chute down to Workshop
- Industrial Tunnel to Operations Plant

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/districts/circuit-lab/circuit-lab.svg`
- `public/assets/illustrations/districts/circuit-lab.png`
- `src/assets/icons/destinations/circuit-lab.svg`

### Important Visual Assets
- `circuit-lab.svg`
- `conduit-pipe.svg`
- `gear-machine.svg`
- `pattern-circuit-trace.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Main Reactor Chamber (Workflow Canvas)
- Left Pressure Tank (Triggers)
- Hazard Gate (Execution History)

### Asset Dependencies
- Existing Prompt 02 standalone circuit-lab.svg and circuit-trace pattern

### Future Production Requirements
- Compose animated bubbling reactor and circuit floor depth scene for Prompt 03
