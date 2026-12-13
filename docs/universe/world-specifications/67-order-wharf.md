# World 67 — The Order Wharf

> **World ID:** `world-67` · **Slug:** `order-wharf` · **Continent:** II — The Business · **Functional Domain:** Distributed Order Management (OMS)

---

## Core Specification

- **World ID:** `world-67`
- **World Name:** The Order Wharf
- **Continent:** II — The Business
- **Functional Domain:** Distributed Order Management (OMS)
- **Enterprise Discipline:** Order Management & Reverse Logistics
- **Parent World:** `commerce-harbor`
- **Planned Route:** `/world/order-wharf`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Fulfillment brokerage routing omnichannel orders to optimal warehouses, orchestrating split shipments, exchanges, and RMA returns.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Route confirmed orders across warehouses and retail nodes by SLA and cost
- Track order lifecycle states from allocation to proof-of-delivery
- Process customer returns, refunds, and restocking inspections

### Owned Business Entities
- `FulfillmentOrder`
- `AllocationSplit`
- `ReturnAuthorization`
- `ShipmentPromise`

### Core Operations
- Route confirmed orders across warehouses and retail nodes by SLA and cost
- Track order lifecycle states from allocation to proof-of-delivery
- Process customer returns, refunds, and restocking inspections

### Supporting Capabilities
- event-bus
- notifications-inbox
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, notifications-inbox, audit-governance
- **Inbound Relationships:** `commerce-harbor`, `storefront-pier`, `warehouse-grid`, `freight-yard`, `ticket-desk`
- **Outbound Relationships:** `commerce-harbor`, `storefront-pier`, `warehouse-grid`, `freight-yard`, `ticket-desk`
- **Shared Nexus Services:** event-bus, notifications-inbox, audit-governance

### Explicit Exclusions
- Physical forklift bin scanning (73 Warehouse Grid)
- Carrier freight tendering (74 Freight Yard)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Order Wharf strictly to FulfillmentOrder, AllocationSplit, ReturnAuthorization, ShipmentPromise and leaving Physical forklift bin scanning (73 Warehouse Grid) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.order_wharf`
- **Table:** `bellum_order_wharf`
- **Primary Record:** `FulfillmentOrder`
- **Secondary Record:** `AllocationSplit`
- **Reference Label:** Order / Shipment Ref
- **Accountable Owner Label:** Operations Lead
- **Measure Label:** Units / Amount (USD) (integer)
- **Advance Action:** Advance Flow
- **Resolution Action:** Mark Dispatched

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Order Management & Reverse Logistics
- `WF-E` — WF-E · Order Management & Reverse Logistics
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`
- `E`

### Declared Views
- `bellum-order_wharf-ledger` — FulfillmentOrder Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)
- `bellum-e-board` — Workflow E Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `commerce-harbor`
- **66 The Storefront Pier** (`storefront-pier`, II — The Business)
- **73 The Warehouse Grid** (`warehouse-grid`, II — The Business)
- **74 The Freight Yard** (`freight-yard`, II — The Business)
- **69 The Ticket Desk** (`ticket-desk`, II — The Business)

### Reference Ecosystems
- Manhattan Active Omni
- Fluent Commerce
- Odoo Sales/Inventory

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- FulfillmentOrder workspace
- AllocationSplit workspace
- ReturnAuthorization workspace
- ShipmentPromise workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
