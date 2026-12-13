# World 65 — The Attribution Yard

> **World ID:** `world-65` · **Slug:** `attribution-yard` · **Continent:** II — The Business · **Functional Domain:** Growth Analytics & Experimentation

---

## Core Specification

- **World ID:** `world-65`
- **World Name:** The Attribution Yard
- **Continent:** II — The Business
- **Functional Domain:** Growth Analytics & Experimentation
- **Enterprise Discipline:** Marketing Attribution & Conversion Optimization
- **Parent World:** `market-square`
- **Planned Route:** `/world/attribution-yard`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Measurement yard analyzing multi-touch funnel attribution, CAC/LTV cohorts, A/B landing experiments, and paid media efficiency.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Run multi-touch attribution models from first click to closed revenue
- Manage web/funnel A/B experiments and conversion diagnostics
- Optimize channel spend budgets alongside FP&A Vault

### Owned Business Entities
- `AttributionModel`
- `GrowthExperiment`
- `ChannelSpend`
- `FunnelCohort`

### Core Operations
- Run multi-touch attribution models from first click to closed revenue
- Manage web/funnel A/B experiments and conversion diagnostics
- Optimize channel spend budgets alongside FP&A Vault

### Supporting Capabilities
- analytics-telemetry
- event-bus
- search-indexing

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, event-bus, search-indexing
- **Inbound Relationships:** `market-square`, `campaign-stage`, `metric-atlas`, `lead-foundry`
- **Outbound Relationships:** `market-square`, `campaign-stage`, `metric-atlas`, `lead-foundry`
- **Shared Nexus Services:** analytics-telemetry, event-bus, search-indexing

### Explicit Exclusions
- Enterprise raw data lake ETL (78 Data Lakehouse)
- R&D scientific experiments (97 Experiment Chamber)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Attribution Yard strictly to AttributionModel, GrowthExperiment, ChannelSpend, FunnelCohort and leaving Enterprise raw data lake ETL (78 Data Lakehouse) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.attribution_yard`
- **Table:** `bellum_attribution_yard`
- **Primary Record:** `AttributionModel`
- **Secondary Record:** `GrowthExperiment`
- **Reference Label:** Agent / Model Spec Ref
- **Accountable Owner Label:** AI Operator
- **Measure Label:** Eval Score (%) (integer)
- **Advance Action:** Advance Gate
- **Resolution Action:** Promote Live

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `B`

### Declared Views
- `bellum-attribution_yard-ledger` — AttributionModel Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `market-square`
- **63 The Campaign Stage** (`campaign-stage`, II — The Business)
- **79 The Metric Atlas** (`metric-atlas`, III — The Frontier)
- **52 The Lead Foundry** (`lead-foundry`, II — The Business)

### Reference Ecosystems
- Amplitude
- Optimizely
- Mixpanel

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- AttributionModel workspace
- GrowthExperiment workspace
- ChannelSpend workspace
- FunnelCohort workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
