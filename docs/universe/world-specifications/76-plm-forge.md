# World 76 — The PLM Forge

> **World ID:** `world-76` · **Slug:** `plm-forge` · **Continent:** II — The Business · **Functional Domain:** PLM, eBOM & Change Orders (ECO)

---

## Core Specification

- **World ID:** `world-76`
- **World Name:** The PLM Forge
- **Continent:** II — The Business
- **Functional Domain:** PLM, eBOM & Change Orders (ECO)
- **Enterprise Discipline:** Product Lifecycle Management (PLM)
- **Parent World:** `product-foundry`
- **Planned Route:** `/world/plm-forge`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Precision engineering-change forge governing master product specifications, Engineering Bills of Materials (eBOM), and formal ECO sign-offs.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Version Engineering BOMs (eBOM), CAD schematics, and component specs
- Route Engineering Change Orders (ECO) for cross-functional approval
- Publish approved revision handoffs to Production Floor mBOMs

### Owned Business Entities
- `EngineeringBom`
- `ChangeOrderEco`
- `SpecRevision`
- `ComplianceSheet`

### Core Operations
- Version Engineering BOMs (eBOM), CAD schematics, and component specs
- Route Engineering Change Orders (ECO) for cross-functional approval
- Publish approved revision handoffs to Production Floor mBOMs

### Supporting Capabilities
- document-storage
- audit-governance
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** document-storage, audit-governance, event-bus
- **Inbound Relationships:** `product-foundry`, `roadmap-loft`, `production-floor`, `quality-foundry`
- **Outbound Relationships:** `product-foundry`, `roadmap-loft`, `production-floor`, `quality-foundry`
- **Shared Nexus Services:** document-storage, audit-governance, event-bus

### Explicit Exclusions
- Shop-floor manufacturing mBOM runs (89 Production Floor)
- Software Git repositories (34 Repo Vault)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The PLM Forge strictly to EngineeringBom, ChangeOrderEco, SpecRevision, ComplianceSheet and leaving Shop-floor manufacturing mBOM runs (89 Production Floor) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.plm_forge`
- **Table:** `bellum_plm_forge`
- **Primary Record:** `EngineeringBom`
- **Secondary Record:** `ChangeOrderEco`
- **Reference Label:** Order / Shipment Ref
- **Accountable Owner Label:** Operations Lead
- **Measure Label:** Units / Amount (USD) (integer)
- **Advance Action:** Advance Flow
- **Resolution Action:** Mark Dispatched

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Product Lifecycle Management (PLM)
- `Closed` — Closed

### Workflow Codes
- `A`
- `C`

### Declared Views
- `bellum-plm_forge-ledger` — EngineeringBom Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `product-foundry`
- **75 The Roadmap Loft** (`roadmap-loft`, II — The Business)
- **89 The Production Floor** (`production-floor`, III — The Frontier)
- **91 The Quality Foundry** (`quality-foundry`, III — The Frontier)

### Reference Ecosystems
- PTC Windchill
- Siemens Teamcenter
- Odoo PLM

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- EngineeringBom workspace
- ChangeOrderEco workspace
- SpecRevision workspace
- ComplianceSheet workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
