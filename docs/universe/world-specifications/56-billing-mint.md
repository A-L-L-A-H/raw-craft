# World 56 — The Billing Mint

> **World ID:** `world-56` · **Slug:** `billing-mint` · **Continent:** II — The Business · **Functional Domain:** Invoicing, Subscriptions, AR & AP

---

## Core Specification

- **World ID:** `world-56`
- **World Name:** The Billing Mint
- **Continent:** II — The Business
- **Functional Domain:** Invoicing, Subscriptions, AR & AP
- **Enterprise Discipline:** Order-to-Cash & Procure-to-Pay Settlement
- **Parent World:** `treasury`
- **Planned Route:** `/world/billing-mint`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** High-throughput settlement mint issuing customer invoices, managing recurring subscriptions, automating dunning, and clearing vendor payables.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Generate metered, recurring, and milestone customer invoices (AR)
- Execute 3-way matched vendor bill payments and disbursement batches (AP)
- Track aging receivables, credit memos, and payment gateway settlements

### Owned Business Entities
- `CustomerInvoice`
- `VendorBill`
- `SubscriptionPlan`
- `PaymentSettlement`

### Core Operations
- Generate metered, recurring, and milestone customer invoices (AR)
- Execute 3-way matched vendor bill payments and disbursement batches (AP)
- Track aging receivables, credit memos, and payment gateway settlements

### Supporting Capabilities
- event-bus
- audit-governance
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, audit-governance, notifications-inbox
- **Inbound Relationships:** `treasury`, `general-ledger`, `deal-desk`, `procurement-quay`
- **Outbound Relationships:** `treasury`, `general-ledger`, `deal-desk`, `procurement-quay`
- **Shared Nexus Services:** event-bus, audit-governance, notifications-inbox

### Explicit Exclusions
- Supplier RFQ sourcing (72 Procurement Quay)
- Storefront cart UX (66 Storefront Pier)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Billing Mint strictly to CustomerInvoice, VendorBill, SubscriptionPlan, PaymentSettlement and leaving Supplier RFQ sourcing (72 Procurement Quay) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.billing_mint`
- **Table:** `bellum_billing_mint`
- **Primary Record:** `CustomerInvoice`
- **Secondary Record:** `VendorBill`
- **Reference Label:** Journal / Entry Ref
- **Accountable Owner Label:** Controller
- **Measure Label:** Amount (USD) (currency)
- **Advance Action:** Advance Close
- **Resolution Action:** Mark Settled

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Order-to-Cash & Procure-to-Pay Settlement
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`

### Declared Views
- `bellum-billing_mint-ledger` — CustomerInvoice Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `treasury`
- **55 The General Ledger** (`general-ledger`, II — The Business)
- **53 The Deal Desk** (`deal-desk`, II — The Business)
- **72 The Procurement Quay** (`procurement-quay`, II — The Business)

### Reference Ecosystems
- Stripe Billing
- SAP AR/AP
- Odoo Invoicing

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- CustomerInvoice workspace
- VendorBill workspace
- SubscriptionPlan workspace
- PaymentSettlement workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
