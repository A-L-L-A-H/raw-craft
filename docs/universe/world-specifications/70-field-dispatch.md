# World 70 — The Field Dispatch

> **World ID:** `world-70` · **Slug:** `field-dispatch` · **Continent:** II — The Business · **Functional Domain:** Field Service & On-Site Work Orders

---

## Core Specification

- **World ID:** `world-70`
- **World Name:** The Field Dispatch
- **Continent:** II — The Business
- **Functional Domain:** Field Service & On-Site Work Orders
- **Enterprise Discipline:** Field Service Management (FSM)
- **Parent World:** `service-quarter`
- **Planned Route:** `/world/field-dispatch`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Dispatch center scheduling certified technicians, truck-stock spare parts, mobile work orders, and on-site customer installations.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Schedule field technicians by skill certification, location, and SLA window
- Track van spare-part inventory, work-order sign-offs, and service photos
- Feed completed field labor and parts into Billing Mint

### Owned Business Entities
- `FieldWorkOrder`
- `TechnicianRoute`
- `VanStockPart`
- `SiteSignOff`

### Core Operations
- Schedule field technicians by skill certification, location, and SLA window
- Track van spare-part inventory, work-order sign-offs, and service photos
- Feed completed field labor and parts into Billing Mint

### Supporting Capabilities
- event-bus
- notifications-inbox
- document-storage

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, notifications-inbox, document-storage
- **Inbound Relationships:** `service-quarter`, `ticket-desk`, `warehouse-grid`, `maintenance-bay`
- **Outbound Relationships:** `service-quarter`, `ticket-desk`, `warehouse-grid`, `maintenance-bay`
- **Shared Nexus Services:** event-bus, notifications-inbox, document-storage

### Explicit Exclusions
- Internal factory plant machinery maintenance (90 Maintenance Bay)
- Long-haul freight carriers (74 Freight Yard)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Field Dispatch strictly to FieldWorkOrder, TechnicianRoute, VanStockPart, SiteSignOff and leaving Internal factory plant machinery maintenance (90 Maintenance Bay) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.field_dispatch`
- **Table:** `bellum_field_dispatch`
- **Primary Record:** `FieldWorkOrder`
- **Secondary Record:** `TechnicianRoute`
- **Reference Label:** Order / Shipment Ref
- **Accountable Owner Label:** Operations Lead
- **Measure Label:** Units / Amount (USD) (integer)
- **Advance Action:** Advance Flow
- **Resolution Action:** Mark Dispatched

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `E`

### Declared Views
- `bellum-field_dispatch-ledger` — FieldWorkOrder Ledger (list, grouped by stage)
- `bellum-e-board` — Workflow E Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `service-quarter`
- **69 The Ticket Desk** (`ticket-desk`, II — The Business)
- **73 The Warehouse Grid** (`warehouse-grid`, II — The Business)
- **90 The Maintenance Bay** (`maintenance-bay`, III — The Frontier)

### Reference Ecosystems
- Salesforce Field Service
- ServiceNow FSM
- Odoo Field Service

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- FieldWorkOrder workspace
- TechnicianRoute workspace
- VanStockPart workspace
- SiteSignOff workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
