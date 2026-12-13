# World 75 — The Roadmap Loft

> **World ID:** `world-75` · **Slug:** `roadmap-loft` · **Continent:** II — The Business · **Functional Domain:** Product Discovery & Roadmapping

---

## Core Specification

- **World ID:** `world-75`
- **World Name:** The Roadmap Loft
- **Continent:** II — The Business
- **Functional Domain:** Product Discovery & Roadmapping
- **Enterprise Discipline:** Product Management & Discovery
- **Parent World:** `product-foundry`
- **Planned Route:** `/world/roadmap-loft`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Product strategy loft synthesizing customer insights, opportunity trees, PRDs, and outcome-driven release roadmaps.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Aggregate customer requests from Exchange and Service Quarter
- Prioritize product bets and author concise product requirement specs
- Align launch roadmaps with Sprint Yard and Campaign Stage

### Owned Business Entities
- `ProductInsight`
- `ProductSpec`
- `RoadmapTheme`
- `LaunchReadiness`

### Core Operations
- Aggregate customer requests from Exchange and Service Quarter
- Prioritize product bets and author concise product requirement specs
- Align launch roadmaps with Sprint Yard and Campaign Stage

### Supporting Capabilities
- search-indexing
- analytics-telemetry
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** search-indexing, analytics-telemetry, event-bus
- **Inbound Relationships:** `product-foundry`, `plm-forge`, `sprint-yard`, `campaign-stage`
- **Outbound Relationships:** `product-foundry`, `plm-forge`, `sprint-yard`, `campaign-stage`
- **Shared Nexus Services:** search-indexing, analytics-telemetry, event-bus

### Explicit Exclusions
- Engineering sprint task breakdown (31 Sprint Yard)
- Physical eBOM CAD revisions (76 PLM Forge)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Roadmap Loft strictly to ProductInsight, ProductSpec, RoadmapTheme, LaunchReadiness and leaving Engineering sprint task breakdown (31 Sprint Yard) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.roadmap_loft`
- **Table:** `bellum_roadmap_loft`
- **Primary Record:** `ProductInsight`
- **Secondary Record:** `ProductSpec`
- **Reference Label:** Objective / Pillar Ref
- **Accountable Owner Label:** Executive Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Ratified

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `A`

### Declared Views
- `bellum-roadmap_loft-ledger` — ProductInsight Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `product-foundry`
- **76 The PLM Forge** (`plm-forge`, II — The Business)
- **31 The Sprint Yard** (`sprint-yard`, I — The Core)
- **63 The Campaign Stage** (`campaign-stage`, II — The Business)

### Reference Ecosystems
- Productboard
- Atlassian Jira Product Discovery
- Aha!

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ProductInsight workspace
- ProductSpec workspace
- RoadmapTheme workspace
- LaunchReadiness workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
