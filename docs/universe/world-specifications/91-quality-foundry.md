# World 91 — The Quality Foundry

> **World ID:** `world-91` · **Slug:** `quality-foundry` · **Continent:** III — The Frontier · **Functional Domain:** Industrial Quality Management (QMS)

---

## Core Specification

- **World ID:** `world-91`
- **World Name:** The Quality Foundry
- **Continent:** III — The Frontier
- **Functional Domain:** Industrial Quality Management (QMS)
- **Enterprise Discipline:** Quality Management System (QMS / CAPA)
- **Parent World:** `operations-plant`
- **Planned Route:** `/world/quality-foundry`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Inspection foundry conducting incoming/in-process batch inspections, Non-Conformance Reports (NCR), and formal CAPA root-cause closures.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Run statistical batch inspections on raw materials and finished goods
- Quarantine non-conforming lots and issue formal NCR/CAPA investigations
- Maintain ISO 9001 / FDA manufacturing quality certificates

### Owned Business Entities
- `QualityCheck`
- `NonConformanceReport`
- `CapaAction`
- `BatchCertificate`

### Core Operations
- Run statistical batch inspections on raw materials and finished goods
- Quarantine non-conforming lots and issue formal NCR/CAPA investigations
- Maintain ISO 9001 / FDA manufacturing quality certificates

### Supporting Capabilities
- audit-governance
- document-storage
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** audit-governance, document-storage, event-bus
- **Inbound Relationships:** `operations-plant`, `production-floor`, `plm-forge`, `warehouse-grid`
- **Outbound Relationships:** `operations-plant`, `production-floor`, `plm-forge`, `warehouse-grid`
- **Shared Nexus Services:** audit-governance, document-storage, event-bus

### Explicit Exclusions
- Software automated CI testing (35 Test Bench)
- SOC2 IT security audits (83 Risk Bastion)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Quality Foundry strictly to QualityCheck, NonConformanceReport, CapaAction, BatchCertificate and leaving Software automated CI testing (35 Test Bench) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.quality_foundry`
- **Table:** `bellum_quality_foundry`
- **Primary Record:** `QualityCheck`
- **Secondary Record:** `NonConformanceReport`
- **Reference Label:** Record Ref
- **Accountable Owner Label:** Accountable Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Resolved

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-H` — WF-H · Quality Management System (QMS / CAPA)
- `Closed` — Closed

### Workflow Codes
- `C`
- `H`

### Declared Views
- `bellum-quality_foundry-ledger` — QualityCheck Ledger (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `operations-plant`
- **89 The Production Floor** (`production-floor`, III — The Frontier)
- **76 The PLM Forge** (`plm-forge`, II — The Business)
- **73 The Warehouse Grid** (`warehouse-grid`, II — The Business)

### Reference Ecosystems
- MasterControl
- SAP QM
- Odoo Quality

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- QualityCheck workspace
- NonConformanceReport workspace
- CapaAction workspace
- BatchCertificate workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
