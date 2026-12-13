# World 68 — The Point of Sale

> **World ID:** `world-68` · **Slug:** `point-of-sale` · **Continent:** II — The Business · **Functional Domain:** Retail POS & In-Store Operations

---

## Core Specification

- **World ID:** `world-68`
- **World Name:** The Point of Sale
- **Continent:** II — The Business
- **Functional Domain:** Retail POS & In-Store Operations
- **Enterprise Discipline:** Omnichannel Retail Point of Sale
- **Parent World:** `commerce-harbor`
- **Planned Route:** `/world/point-of-sale`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** In-store register network syncing brick-and-mortar terminals, cash drawers, BOPIS pickup counters, and loyalty wallets.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Operate offline-resilient retail checkout registers and receipts
- Sync local store stock counts and Buy-Online-Pick-Up-In-Store queues
- Reconcile daily shift cash-ups directly into Billing Mint

### Owned Business Entities
- `PosTerminal`
- `StoreShift`
- `RetailReceipt`
- `LoyaltyAccount`

### Core Operations
- Operate offline-resilient retail checkout registers and receipts
- Sync local store stock counts and Buy-Online-Pick-Up-In-Store queues
- Reconcile daily shift cash-ups directly into Billing Mint

### Supporting Capabilities
- event-bus
- identity-access
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, identity-access, audit-governance
- **Inbound Relationships:** `commerce-harbor`, `storefront-pier`, `billing-mint`, `warehouse-grid`
- **Outbound Relationships:** `commerce-harbor`, `storefront-pier`, `billing-mint`, `warehouse-grid`
- **Shared Nexus Services:** event-bus, identity-access, audit-governance

### Explicit Exclusions
- Warehouse bulk pallet storage (73 Warehouse Grid)
- General Ledger tax audits (58 Tax Bureau)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Point of Sale strictly to PosTerminal, StoreShift, RetailReceipt, LoyaltyAccount and leaving Warehouse bulk pallet storage (73 Warehouse Grid) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.point_of_sale`
- **Table:** `bellum_point_of_sale`
- **Primary Record:** `PosTerminal`
- **Secondary Record:** `StoreShift`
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
- `B`

### Declared Views
- `bellum-point_of_sale-ledger` — PosTerminal Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `commerce-harbor`
- **66 The Storefront Pier** (`storefront-pier`, II — The Business)
- **56 The Billing Mint** (`billing-mint`, II — The Business)
- **73 The Warehouse Grid** (`warehouse-grid`, II — The Business)

### Reference Ecosystems
- Odoo POS
- Square for Retail
- Shopify POS

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- PosTerminal workspace
- StoreShift workspace
- RetailReceipt workspace
- LoyaltyAccount workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
