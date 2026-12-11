# World 04 — The Crew District

> **World ID:** `world-04` · **Slug:** `crew-district` · **Continent:** Continent I — The Core · **Functional Domain:** Agent OS

---

## Core Specification

- **World ID:** `world-04`
- **World Name:** The Crew District
- **Continent:** Continent I — The Core
- **Functional Domain:** Agent OS
- **Planned Route:** `/world/crew-district`
- **SVG Namespace Prefix:** `cd-*`
- **Current Production Status:** `standalone-svg-ready`
- **Primary Purpose:** Manage the AI agent workforce—its directory, team structure, permissions, run lifecycle, human approvals, schedules, and spending guardrails.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Agent directory, roles, capabilities, and crew org charts
- Agent task assignments, schedules, and supervised execution runs
- Human-in-the-loop approval queues and permission scoping
- Per-agent token budgets and operational safety limits
- Human-agent collaboration rituals and shift handoffs

### Owned Business Entities
- `AgentProfile`
- `AgentCrew`
- `AgentAssignment`
- `AgentRun`
- `ApprovalRequest`
- `AgentSchedule`

### Core Operations
- Register & configure agents
- Organize agent crews
- Approve sensitive actions
- Inspect live run traces
- Set agent budgets

### Supporting Capabilities
- Crew performance summaries
- Escalation handoffs to Town Square
- Skill binding from Archive

### Data Dependencies & Relationships
- **Data Dependencies:** Model endpoints from The Signal Tower; Skills & SOPs from The Archive; Execution runtime from The Nexus Agent Runtime
- **Inbound Relationships:** The Mission Yard (delegated tasks); The Headquarters (agent budget envelopes); The Archive (agent skills & memory); The Bazaar (installed agent packs)
- **Outbound Relationships:** The Signal Tower (inference requests); The Workshop (coding agent sessions); The Circuit Lab (triggered workflow runs); The Observatory (agent telemetry)
- **Shared Nexus Services:** Agent Runtime, Memory Layer, Identity Core, Event System, Audit & Observability

### Explicit Exclusions
- Does NOT manage human employee payroll, leave, or HR records (owned by The People Commons)
- Does NOT configure upstream LLM vendor keys or fallback routing rules (owned by The Signal Tower)
- Does NOT design visual multi-step automation graphs (owned by The Circuit Lab)

### Overlap Risk & Mitigation
Risk of colliding with Signal Tower (agents vs models) and People Commons (AI workforce vs human HR). Boundary: Crew District strictly governs AI worker personas, crews, runs, and approvals.

---

## Visual & Architectural Specification

- **Visual Identity:** A lively stacked vertical residential-industrial quarter with warm string-lit street cafe awning, Acid Yellow robot monitor windows, rooftop foliage, and satellite relays.
- **Architectural Silhouette:** Asymmetric multi-story stepped tenement blocks clad in warm rust-plum masonry with hanging street awning, rooftop dish, and trailing greenery.
- **Primary Building Type:** Stepped Multi-Tier Residential-Industrial Quarter
- **Architectural Language:** Cozy cyberpunk-zine loft quarter balancing inhabited warmth (cafe awnings, ivy, warm windows) with technical character (smiling terminal windows, external pipes).
- **Structural Characteristics:** Three interlocking staggered block heights, exposed right orange conduit pipe, cantilevered corrugated awning, recessed glowing bot-face window.
- **Main Building:** The Crew Loft Block featuring the smiling monitor screen facade, operator cafe terrace, and upper dispatch balconies.
- **Signature Landmark:** The Glowing Smiling Bot-Monitor Facade & String-Lit Operator Cafe Awning
- **Entrance Design:** Street-level orange awning arcade illuminated by hanging bulbs where human operators and Craft-Bots gather.
- **Signage:** Layered zine signboard "04 THE CREW DISTRICT" with "AGENT OS" tag and stylized monitor-face emblem.

### Supporting Buildings
- Approval Kiosk Booth
- Shift Briefing Porch
- Agent Charging Alcove

### Environmental Props
- String-lit street awning
- Rooftop satellite dish
- Hanging rooftop ivy
- External vertical pipe
- Craft-Bot & Rocksoul characters

### Ambient Storytelling Details
- Friendly Acid Yellow display eyes blinking in the lower console window
- Warm cafe lantern light
- Foliage cascading off concrete ledges

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Wrought-iron terrace balcony with Rocksoul and Craft-Cat overlooking the Portal Gate approach.
- **Midground (Layers 03–05):** Stepped Crew Loft facades, orange cafe awning, glowing console windows, and narrow alleys climbing toward The Workshop.
- **Background (Layers 01–02):** Workshop overhang above, Circuit Lab green glow in the mid-distance, and industrial cliff walls.
- **Lighting Characteristics:** Cozy amber interior windows and warm cafe string bulbs contrasted with crisp Acid Yellow (#D9F04A) agent terminal screens.
- **Visual Focal Point:** The smiling Acid Yellow monitor window above the warm string-lit Signal Orange street awning.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **05 The Workshop** (`workshop`, Continent I — The Core)
- **09 The Portal Gate** (`portal-gate`, Continent I — The Core)
- **06 The Circuit Lab** (`circuit-lab`, Continent I — The Core)
- **12 The People Commons** (`people-commons`, Continent II — The Business)

### Infrastructure Connections
- Stairway Climb to Workshop
- Stone Walk to Portal Gate
- Underground People Shuttle toward People Commons
- Signal Line to Signal Tower

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/districts/crew-district/crew-district.svg`
- `public/assets/illustrations/districts/crew-district.png`
- `src/assets/icons/destinations/crew-district.svg`
- `src/assets/illustrations/characters/craft-bot.svg`

### Important Visual Assets
- `crew-district.svg`
- `craft-bot.svg`
- `rocksoul.svg`
- `craft-cat.svg`
- `street-lamp.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Bot-Monitor Screen (Live Runs)
- Cafe Terrace (Crew Roster)
- Approval Kiosk (Pending Approvals)

### Asset Dependencies
- Existing Prompt 02 standalone crew-district.svg and 5 character SVGs

### Future Production Requirements
- Compose lively multi-character street-level diorama for Prompt 03
