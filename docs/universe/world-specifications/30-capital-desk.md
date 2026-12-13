# World 30 — The Capital Desk

> **World ID:** `world-30` · **Slug:** `capital-desk` · **Continent:** I — The Core · **Functional Domain:** Investor Relations & M&A

---

## Core Specification

- **World ID:** `world-30`
- **World Name:** The Capital Desk
- **Continent:** I — The Core
- **Functional Domain:** Investor Relations & M&A
- **Enterprise Discipline:** Corporate Finance & Ownership Governance
- **Parent World:** `headquarters`
- **Planned Route:** `/world/capital-desk`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Ownership and strategic capital office governing cap tables, investor updates, financing rounds, and M&A integration checklists.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Govern cap table ownership, equity classes, and dilution scenarios
- Publish investor communications and controlled data rooms
- Track M&A diligence checklists and post-merger integration milestones

### Owned Business Entities
- `CapTableLedger`
- `InvestorUpdate`
- `FundingRound`
- `DiligenceRoom`

### Core Operations
- Govern cap table ownership, equity classes, and dilution scenarios
- Publish investor communications and controlled data rooms
- Track M&A diligence checklists and post-merger integration milestones

### Supporting Capabilities
- identity-access
- audit-governance
- document-storage

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, document-storage
- **Inbound Relationships:** `headquarters`, `boardroom`, `treasury`, `legal-hall`
- **Outbound Relationships:** `headquarters`, `boardroom`, `treasury`, `legal-hall`
- **Shared Nexus Services:** identity-access, audit-governance, document-storage

### Explicit Exclusions
- Employee payroll equity withholding (61 Payroll Mint)
- Daily AP/AR invoicing (56 Billing Mint)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Capital Desk strictly to CapTableLedger, InvestorUpdate, FundingRound, DiligenceRoom and leaving Employee payroll equity withholding (61 Payroll Mint) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.capital_desk`
- **Table:** `bellum_capital_desk`
- **Primary Record:** `CapTableLedger`
- **Secondary Record:** `InvestorUpdate`
- **Reference Label:** Journal / Entry Ref
- **Accountable Owner Label:** Controller
- **Measure Label:** Amount (USD) (currency)
- **Advance Action:** Advance Close
- **Resolution Action:** Mark Settled

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `H`

### Declared Views
- `bellum-capital_desk-ledger` — CapTableLedger Ledger (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `headquarters`
- **29 The Boardroom** (`boardroom`, I — The Core)
- `treasury`
- `legal-hall`

### Reference Ecosystems
- Carta
- Datasite
- SAP Treasury

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- CapTableLedger workspace
- InvestorUpdate workspace
- FundingRound workspace
- DiligenceRoom workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
