# World 79 — The Metric Atlas

> **World ID:** `world-79` · **Slug:** `metric-atlas` · **Continent:** III — The Frontier · **Functional Domain:** Business Intelligence & Semantic KPIs

---

## Core Specification

- **World ID:** `world-79`
- **World Name:** The Metric Atlas
- **Continent:** III — The Frontier
- **Functional Domain:** Business Intelligence & Semantic KPIs
- **Enterprise Discipline:** Business Intelligence (BI) & Semantic Layer
- **Parent World:** `observatory`
- **Planned Route:** `/world/metric-atlas`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Governed semantic layer certifying canonical KPI definitions, executive dashboards, and self-serve cross-continent analytics.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Define single-source-of-truth metric formulas (ARR, OTIF, MTTR, NRR)
- Serve interactive BI dashboards and scheduled executive reports
- Prevent conflicting metric definitions across business units

### Owned Business Entities
- `SemanticMetric`
- `BiDashboard`
- `QueryExplore`
- `ScheduledReport`

### Core Operations
- Define single-source-of-truth metric formulas (ARR, OTIF, MTTR, NRR)
- Serve interactive BI dashboards and scheduled executive reports
- Prevent conflicting metric definitions across business units

### Supporting Capabilities
- analytics-telemetry
- identity-access
- search-indexing

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, identity-access, search-indexing
- **Inbound Relationships:** `observatory`, `data-lakehouse`, `forecast-dome`, `attribution-yard`
- **Outbound Relationships:** `observatory`, `data-lakehouse`, `forecast-dome`, `attribution-yard`
- **Shared Nexus Services:** analytics-telemetry, identity-access, search-indexing

### Explicit Exclusions
- Raw pipeline ingestion jobs (78 Data Lakehouse)
- Predictive ML scenario engines (80 Forecast Dome)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Metric Atlas strictly to SemanticMetric, BiDashboard, QueryExplore, ScheduledReport and leaving Raw pipeline ingestion jobs (78 Data Lakehouse) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.metric_atlas`
- **Table:** `bellum_metric_atlas`
- **Primary Record:** `SemanticMetric`
- **Secondary Record:** `BiDashboard`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-I` — WF-I · Business Intelligence (BI) & Semantic Layer
- `Closed` — Closed

### Workflow Codes
- `B`
- `I`

### Declared Views
- `bellum-metric_atlas-ledger` — SemanticMetric Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `observatory`
- **78 The Data Lakehouse** (`data-lakehouse`, III — The Frontier)
- **80 The Forecast Dome** (`forecast-dome`, III — The Frontier)
- **65 The Attribution Yard** (`attribution-yard`, II — The Business)

### Reference Ecosystems
- Looker
- Power BI
- Apache Superset

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- SemanticMetric workspace
- BiDashboard workspace
- QueryExplore workspace
- ScheduledReport workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
