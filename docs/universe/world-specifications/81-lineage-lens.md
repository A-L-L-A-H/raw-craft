# World 81 — The Lineage Lens

> **World ID:** `world-81` · **Slug:** `lineage-lens` · **Continent:** III — The Frontier · **Functional Domain:** Data Catalog, Lineage & Quality

---

## Core Specification

- **World ID:** `world-81`
- **World Name:** The Lineage Lens
- **Continent:** III — The Frontier
- **Functional Domain:** Data Catalog, Lineage & Quality
- **Enterprise Discipline:** Data Governance & Observability
- **Parent World:** `observatory`
- **Planned Route:** `/world/lineage-lens`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Optical catalog tracing column-level lineage, PII classification tags, freshness SLAs, and schema breaking-change alerts.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Map end-to-end table and column lineage from source World to BI report
- Enforce data quality contracts, null/volume checks, and freshness SLAs
- Tag sensitive PII/PCI columns for Guardian Citadel access policies

### Owned Business Entities
- `DataAsset`
- `LineageEdge`
- `QualityContract`
- `FreshnessAlert`

### Core Operations
- Map end-to-end table and column lineage from source World to BI report
- Enforce data quality contracts, null/volume checks, and freshness SLAs
- Tag sensitive PII/PCI columns for Guardian Citadel access policies

### Supporting Capabilities
- search-indexing
- audit-governance
- analytics-telemetry

### Data Dependencies & Relationships
- **Data Dependencies:** search-indexing, audit-governance, analytics-telemetry
- **Inbound Relationships:** `observatory`, `data-lakehouse`, `risk-bastion`, `privacy-court`
- **Outbound Relationships:** `observatory`, `data-lakehouse`, `risk-bastion`, `privacy-court`
- **Shared Nexus Services:** search-indexing, audit-governance, analytics-telemetry

### Explicit Exclusions
- Enterprise human SOP wikis (49 Wiki Commons)
- Legal GDPR DSAR execution (93 Privacy Court)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Lineage Lens strictly to DataAsset, LineageEdge, QualityContract, FreshnessAlert and leaving Enterprise human SOP wikis (49 Wiki Commons) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.lineage_lens`
- **Table:** `bellum_lineage_lens`
- **Primary Record:** `DataAsset`
- **Secondary Record:** `LineageEdge`
- **Reference Label:** Billing Reference
- **Accountable Owner Label:** Billing Owner
- **Measure Label:** Billed Amount (USD) (currency)
- **Advance Action:** Advance Billing
- **Resolution Action:** Mark Billed

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-I` — WF-I · Data Governance & Observability
- `Closed` — Closed

### Workflow Codes
- `H`
- `I`

### Declared Views
- `bellum-lineage_lens-ledger` — DataAsset Ledger (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `observatory`
- **78 The Data Lakehouse** (`data-lakehouse`, III — The Frontier)
- **83 The Risk Bastion** (`risk-bastion`, III — The Frontier)
- **93 The Privacy Court** (`privacy-court`, III — The Frontier)

### Reference Ecosystems
- OpenMetadata
- Monte Carlo
- Collibra

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- DataAsset workspace
- LineageEdge workspace
- QualityContract workspace
- FreshnessAlert workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
