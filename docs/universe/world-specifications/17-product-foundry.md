# World 17 — The Product Foundry

> **World ID:** `world-17` · **Slug:** `product-foundry` · **Continent:** Continent II — The Business · **Functional Domain:** Product OS

---

## Core Specification

- **World ID:** `world-17`
- **World Name:** The Product Foundry
- **Continent:** Continent II — The Business
- **Functional Domain:** Product OS
- **Planned Route:** `/world/product-foundry`
- **SVG Namespace Prefix:** `pf-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Decide what to build and why—synthesizing research, feedback, and strategic hypotheses into clear product specs, prioritized roadmaps, and design handoffs.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Product discovery, user interviews, feedback synthesis, and opportunity trees
- Product strategy, bet prioritization, and outcome-based product roadmaps
- Structured product specifications (PRDs), prototypes, and design handoff packages
- Product experimentation hypotheses and feature adoption reviews

### Owned Business Entities
- `ProductInitiative`
- `UserResearchNote`
- `FeedbackCluster`
- `ProductSpec`
- `PrioritizationScore`
- `ProductExperiment`

### Core Operations
- Synthesize user research
- Cluster customer feedback
- Prioritize product bets
- Author PRDs & handoff specs
- Review experiment outcomes

### Supporting Capabilities
- Direct feedback ingestion from Service Quarter
- Experiment metric telemetry from Observatory
- One-click delivery handoff to Mission Yard

### Data Dependencies & Relationships
- **Data Dependencies:** R&D prototypes from The Research Lab; Customer feedback from The Service Quarter; Usage metrics from The Observatory
- **Inbound Relationships:** The Research Lab (validated technical prototypes); The Service Quarter (customer pain points & requests); The Observatory (product usage & experiment telemetry); The Exchange (lost-deal feature gaps)
- **Outbound Relationships:** The Mission Yard (approved specs & initiatives for sprint delivery); The Market Square (upcoming launch briefs); The Commerce Harbor (new product catalog entries)
- **Shared Nexus Services:** Memory Layer, Universal Search, Event System, Agent Runtime, Workflow Foundation

### Explicit Exclusions
- Does NOT manage day-to-day engineering sprint tasks, bug queues, or velocity cycles (owned by The Mission Yard)
- Does NOT conduct fundamental scientific/deep-tech R&D simulations (owned by The Research Lab)
- Does NOT host active source code editors or Git repos (owned by The Workshop & Garage)

### Overlap Risk & Mitigation
Risk of overlapping with Mission Yard (roadmap/specs vs execution sprints) and Research Lab (product discovery vs deep R&D). Boundary: Research Lab proves technical feasibility, Product Foundry defines customer value & product specs, Mission Yard executes delivery.

---

## Visual & Architectural Specification

- **Visual Identity:** An expressive foundry studio with a towering brick-and-glass skylight drafting loft, glowing amber blueprint projection table, molten-orange idea forge chimney, and pinned prototype boards.
- **Architectural Silhouette:** Tall asymmetrical studio loft with angled north-light sawtooth skylight, prominent conical foundry flue chimney, and cantilevered glass blueprint bay.
- **Primary Building Type:** Skylit Industrial Drafting Loft & Idea Foundry
- **Architectural Language:** Bauhaus industrial design studio meets fiery creative forge—tall paned drafting windows, Bone Paper pinup walls, glowing orange forge accents, and crisp drafting grids.
- **Structural Characteristics:** Sloped steel-mullioned north skylight, brick foundry chimney with glowing cap, cantilevered blueprint observation bay, exterior prototype crane arm.
- **Main Building:** The Drafting Foundry Loft where raw research is smelted into crisp specs and prototypes.
- **Signature Landmark:** The Tall Cantilevered Glass Blueprint Bay & Glowing Conical Foundry Flue
- **Entrance Design:** Double-height studio steel doors opening beside an illuminated exterior roadmap storyboard vitrine.
- **Signage:** Drafting-grid sign "17 THE PRODUCT FOUNDRY" with Signal Orange "PRODUCT OS" tape and compass/anvil mark.

### Supporting Buildings
- User Interview Listening Booth
- Prototype Blueprint Vault
- Experiment Telemetry Deck

### Environmental Props
- Glowing blueprint drafting table
- Conical foundry chimney
- Roadmap pinup vitrine
- Prototype jib arm
- Blueprint grid panels

### Ambient Storytelling Details
- Visible illuminated wireframe sketches glowing inside the glass loft
- Warm ember glow at the foundry flue
- Pinned Bone Paper user-flow cards

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Drafting-grid steel catwalk with directional floor stencils heading directly toward Continent I Mission Yard.
- **Midground (Layers 03–05):** The skylit Foundry Loft, cantilevered blueprint bay, glowing conical chimney, and storyboard vitrine.
- **Background (Layers 01–02):** Central Nexus transit bridge linking directly west to Mission Yard and north to Research Lab.
- **Lighting Characteristics:** Crisp luminous Bone Paper drafting-table glow paired with warm Signal Orange forge highlights from the chimney flue.
- **Visual Focal Point:** The cantilevered illuminated glass blueprint bay displaying glowing wireframes beneath the angled skylight.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **02 The Mission Yard** (`mission-yard`, Continent I — The Core)
- **13 The Market Square** (`market-square`, Continent II — The Business)
- **26 The Research Lab** (`research-lab`, Continent III — The Frontier)
- **18 The Town Square** (`town-square`, Continent II — The Business)

### Infrastructure Connections
- Spec Handoff Bridge across Nexus to Mission Yard
- Launch Walkway to Market Square
- Prototype Shuttle from Research Lab
- Plaza Path to Town Square

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/patterns/mechanical-grid.svg`

### Important Visual Assets
- `product-foundry-loft.svg`
- `pattern-mechanical-grid.svg`
- `arched-window.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Glass Blueprint Bay (Specs & PRDs)
- Storyboard Vitrine (Product Roadmap)
- Interview Booth (Research & Feedback)

### Asset Dependencies
- New standalone product-foundry.svg district illustration (Prompt 03)
- Existing mechanical-grid pattern

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
