# World 53 — The Deal Desk

> **World ID:** `world-53` · **Slug:** `deal-desk` · **Continent:** II — The Business · **Functional Domain:** CPQ, Quoting & Renewals

---

## Core Specification

- **World ID:** `world-53`
- **World Name:** The Deal Desk
- **Continent:** II — The Business
- **Functional Domain:** CPQ, Quoting & Renewals
- **Enterprise Discipline:** Configure-Price-Quote (CPQ) & Deal Governance
- **Parent World:** `exchange`
- **Planned Route:** `/world/deal-desk`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Commercial structuring desk handling complex product bundling, discount approvals, order forms, and multi-year renewal expansions.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Configure multi-product quotes with validated tier pricing and bundles
- Route non-standard discounts for finance and legal sign-off
- Hand off signed order payloads cleanly to Billing Mint and Order Wharf

### Owned Business Entities
- `QuoteDocument`
- `PriceBook`
- `DiscountApproval`
- `RenewalSchedule`

### Core Operations
- Configure multi-product quotes with validated tier pricing and bundles
- Route non-standard discounts for finance and legal sign-off
- Hand off signed order payloads cleanly to Billing Mint and Order Wharf

### Supporting Capabilities
- audit-governance
- document-storage
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** audit-governance, document-storage, event-bus
- **Inbound Relationships:** `exchange`, `lead-foundry`, `revenue-ledger`, `contract-chambers`, `billing-mint`
- **Outbound Relationships:** `exchange`, `lead-foundry`, `revenue-ledger`, `contract-chambers`, `billing-mint`
- **Shared Nexus Services:** audit-governance, document-storage, event-bus

### Explicit Exclusions
- General Ledger revenue posting (55 General Ledger)
- Legal redline templates (92 Contract Chambers)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Deal Desk strictly to QuoteDocument, PriceBook, DiscountApproval, RenewalSchedule and leaving General Ledger revenue posting (55 General Ledger) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.deal_desk`
- **Table:** `bellum_deal_desk`
- **Primary Record:** `QuoteDocument`
- **Secondary Record:** `PriceBook`
- **Reference Label:** Billing Reference
- **Accountable Owner Label:** Billing Owner
- **Measure Label:** Billed Amount (USD) (currency)
- **Advance Action:** Advance Billing
- **Resolution Action:** Mark Billed

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `B`

### Declared Views
- `bellum-deal_desk-ledger` — QuoteDocument Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `exchange`
- **52 The Lead Foundry** (`lead-foundry`, II — The Business)
- **54 The Revenue Ledger** (`revenue-ledger`, II — The Business)
- **92 The Contract Chambers** (`contract-chambers`, III — The Frontier)
- **56 The Billing Mint** (`billing-mint`, II — The Business)

### Reference Ecosystems
- Salesforce CPQ
- DealHub
- Odoo Sales

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- QuoteDocument workspace
- PriceBook workspace
- DiscountApproval workspace
- RenewalSchedule workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
