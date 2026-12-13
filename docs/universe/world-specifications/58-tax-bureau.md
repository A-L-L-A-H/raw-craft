# World 58 — The Tax Bureau

> **World ID:** `world-58` · **Slug:** `tax-bureau` · **Continent:** II — The Business · **Functional Domain:** Tax Compliance & Fixed Assets

---

## Core Specification

- **World ID:** `world-58`
- **World Name:** The Tax Bureau
- **Continent:** II — The Business
- **Functional Domain:** Tax Compliance & Fixed Assets
- **Enterprise Discipline:** Tax Engine & Fixed Asset Accounting
- **Parent World:** `treasury`
- **Planned Route:** `/world/tax-bureau`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Regulatory tax office managing multi-jurisdiction VAT/GST/sales tax calculation, depreciation schedules, and statutory filing packets.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Calculate indirect tax nexus rules across global jurisdictions
- Maintain fixed asset registers and monthly depreciation schedules
- Compile audit-ready statutory tax returns and exemption certificates

### Owned Business Entities
- `TaxJurisdiction`
- `TaxReturn`
- `FixedAsset`
- `DepreciationSchedule`

### Core Operations
- Calculate indirect tax nexus rules across global jurisdictions
- Maintain fixed asset registers and monthly depreciation schedules
- Compile audit-ready statutory tax returns and exemption certificates

### Supporting Capabilities
- audit-governance
- document-storage
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** audit-governance, document-storage, event-bus
- **Inbound Relationships:** `treasury`, `general-ledger`, `legal-hall`, `commerce-harbor`
- **Outbound Relationships:** `treasury`, `general-ledger`, `legal-hall`, `commerce-harbor`
- **Shared Nexus Services:** audit-governance, document-storage, event-bus

### Explicit Exclusions
- Privacy DSAR legal filings (93 Privacy Court)
- Physical equipment repair (90 Maintenance Bay)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Tax Bureau strictly to TaxJurisdiction, TaxReturn, FixedAsset, DepreciationSchedule and leaving Privacy DSAR legal filings (93 Privacy Court) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.tax_bureau`
- **Table:** `bellum_tax_bureau`
- **Primary Record:** `TaxJurisdiction`
- **Secondary Record:** `TaxReturn`
- **Reference Label:** Payroll Run Ref
- **Accountable Owner Label:** Payroll Owner
- **Measure Label:** Gross Amount (USD) (currency)
- **Advance Action:** Advance Cycle
- **Resolution Action:** Mark Paid

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Tax Engine & Fixed Asset Accounting
- `WF-H` — WF-H · Tax Engine & Fixed Asset Accounting
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`
- `H`

### Declared Views
- `bellum-tax_bureau-ledger` — TaxJurisdiction Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `treasury`
- **55 The General Ledger** (`general-ledger`, II — The Business)
- `legal-hall`
- `commerce-harbor`

### Reference Ecosystems
- Avalara
- Vertex
- SAP Asset Accounting

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- TaxJurisdiction workspace
- TaxReturn workspace
- FixedAsset workspace
- DepreciationSchedule workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
