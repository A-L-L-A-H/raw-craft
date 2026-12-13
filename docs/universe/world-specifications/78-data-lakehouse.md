# World 78 — The Data Lakehouse

> **World ID:** `world-78` · **Slug:** `data-lakehouse` · **Continent:** III — The Frontier · **Functional Domain:** Data Engineering & Medallion Pipelines

---

## Core Specification

- **World ID:** `world-78`
- **World Name:** The Data Lakehouse
- **Continent:** III — The Frontier
- **Functional Domain:** Data Engineering & Medallion Pipelines
- **Enterprise Discipline:** Data Platform & Analytics Engineering
- **Parent World:** `observatory`
- **Planned Route:** `/world/data-lakehouse`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** High-capacity analytical reservoir running bronze/silver/gold transformations, streaming ingestion, and unified warehouse tables.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Ingest operational snapshots and Nexus events into analytical tables
- Orchestrate versioned SQL/dbt transformation pipelines
- Optimize warehouse partitioning, storage tiers, and query compute

### Owned Business Entities
- `DataPipeline`
- `WarehouseTable`
- `TransformationJob`
- `IngestionStream`

### Core Operations
- Ingest operational snapshots and Nexus events into analytical tables
- Orchestrate versioned SQL/dbt transformation pipelines
- Optimize warehouse partitioning, storage tiers, and query compute

### Supporting Capabilities
- analytics-telemetry
- event-bus
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, event-bus, audit-governance
- **Inbound Relationships:** `observatory`, `metric-atlas`, `lineage-lens`, `sync-conduit`
- **Outbound Relationships:** `observatory`, `metric-atlas`, `lineage-lens`, `sync-conduit`
- **Shared Nexus Services:** analytics-telemetry, event-bus, audit-governance

### Explicit Exclusions
- Transactional app API syncs (51 Sync Conduit)
- Raw VM/object block backups (86 Storage Vault)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Data Lakehouse strictly to DataPipeline, WarehouseTable, TransformationJob, IngestionStream and leaving Transactional app API syncs (51 Sync Conduit) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.data_lakehouse`
- **Table:** `bellum_data_lakehouse`
- **Primary Record:** `DataPipeline`
- **Secondary Record:** `WarehouseTable`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `I`

### Declared Views
- `bellum-data_lakehouse-ledger` — DataPipeline Ledger (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `observatory`
- **79 The Metric Atlas** (`metric-atlas`, III — The Frontier)
- **81 The Lineage Lens** (`lineage-lens`, III — The Frontier)
- **51 The Sync Conduit** (`sync-conduit`, I — The Core)

### Reference Ecosystems
- BigQuery
- Snowflake
- Databricks
- dbt

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- DataPipeline workspace
- WarehouseTable workspace
- TransformationJob workspace
- IngestionStream workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
