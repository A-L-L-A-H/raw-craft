# World 92 — The Contract Chambers

> **World ID:** `world-92` · **Slug:** `contract-chambers` · **Continent:** III — The Frontier · **Functional Domain:** Contract Lifecycle Management (CLM)

---

## Core Specification

- **World ID:** `world-92`
- **World Name:** The Contract Chambers
- **Continent:** III — The Frontier
- **Functional Domain:** Contract Lifecycle Management (CLM)
- **Enterprise Discipline:** Contract Lifecycle Management
- **Parent World:** `legal-hall`
- **Planned Route:** `/world/contract-chambers`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Legal drafting chambers managing MSA/DPA templates, clause fallback libraries, counterparty redlines, e-signatures, and renewal obligations.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Standardize approved clause playbooks and contract templates
- Coordinate redline negotiation turns with Exchange and Procurement
- Track executed obligations, auto-renewal windows, and liability caps

### Owned Business Entities
- `ContractAgreement`
- `ClausePlaybook`
- `RedlineTurn`
- `ObligationReminder`

### Core Operations
- Standardize approved clause playbooks and contract templates
- Coordinate redline negotiation turns with Exchange and Procurement
- Track executed obligations, auto-renewal windows, and liability caps

### Supporting Capabilities
- document-storage
- audit-governance
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** document-storage, audit-governance, notifications-inbox
- **Inbound Relationships:** `legal-hall`, `privacy-court`, `deal-desk`, `procurement-quay`
- **Outbound Relationships:** `legal-hall`, `privacy-court`, `deal-desk`, `procurement-quay`
- **Shared Nexus Services:** document-storage, audit-governance, notifications-inbox

### Explicit Exclusions
- Quote line-item pricing math (53 Deal Desk)
- Board corporate resolutions (29 Boardroom)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Contract Chambers strictly to ContractAgreement, ClausePlaybook, RedlineTurn, ObligationReminder and leaving Quote line-item pricing math (53 Deal Desk) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.contract_chambers`
- **Table:** `bellum_contract_chambers`
- **Primary Record:** `ContractAgreement`
- **Secondary Record:** `ClausePlaybook`
- **Reference Label:** Billing Reference
- **Accountable Owner Label:** Billing Owner
- **Measure Label:** Billed Amount (USD) (currency)
- **Advance Action:** Advance Billing
- **Resolution Action:** Mark Billed

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Contract Lifecycle Management
- `WF-H` — WF-H · Contract Lifecycle Management
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`
- `H`

### Declared Views
- `bellum-contract_chambers-ledger` — ContractAgreement Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `legal-hall`
- **93 The Privacy Court** (`privacy-court`, III — The Frontier)
- **53 The Deal Desk** (`deal-desk`, II — The Business)
- **72 The Procurement Quay** (`procurement-quay`, II — The Business)

### Reference Ecosystems
- Ironclad
- DocuSign CLM
- Icertis

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ContractAgreement workspace
- ClausePlaybook workspace
- RedlineTurn workspace
- ObligationReminder workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
