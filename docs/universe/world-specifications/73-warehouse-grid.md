# World 73 — The Warehouse Grid

> **World ID:** `world-73` · **Slug:** `warehouse-grid` · **Continent:** II — The Business · **Functional Domain:** Warehouse Management (WMS)

---

## Core Specification

- **World ID:** `world-73`
- **World Name:** The Warehouse Grid
- **Continent:** II — The Business
- **Functional Domain:** Warehouse Management (WMS)
- **Enterprise Discipline:** Warehouse & Inventory Control (WMS)
- **Parent World:** `supply-yard`
- **Planned Route:** `/world/warehouse-grid`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** High-density logistics grid controlling aisle/bin topology, barcode pick-pack-ship waves, lot/serial traceability, and cycle counting.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Manage bin-level stock accuracy, putaway rules, and wave picking
- Maintain lot, batch, and serial number genealogy for recalls
- Execute cycle counts and real-time ATP inventory broadcasts

### Owned Business Entities
- `WarehouseBin`
- `PickWave`
- `StockQuant`
- `LotTrace`

### Core Operations
- Manage bin-level stock accuracy, putaway rules, and wave picking
- Maintain lot, batch, and serial number genealogy for recalls
- Execute cycle counts and real-time ATP inventory broadcasts

### Supporting Capabilities
- event-bus
- analytics-telemetry
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, analytics-telemetry, audit-governance
- **Inbound Relationships:** `supply-yard`, `procurement-quay`, `freight-yard`, `order-wharf`, `production-floor`
- **Outbound Relationships:** `supply-yard`, `procurement-quay`, `freight-yard`, `order-wharf`, `production-floor`
- **Shared Nexus Services:** event-bus, analytics-telemetry, audit-governance

### Explicit Exclusions
- Online storefront merchandising (66 Storefront Pier)
- Shop-floor manufacturing assembly (89 Production Floor)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Warehouse Grid strictly to WarehouseBin, PickWave, StockQuant, LotTrace and leaving Online storefront merchandising (66 Storefront Pier) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.warehouse_grid`
- **Table:** `bellum_warehouse_grid`
- **Primary Record:** `WarehouseBin`
- **Secondary Record:** `PickWave`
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
- `C`

### Declared Views
- `bellum-warehouse_grid-ledger` — WarehouseBin Ledger (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `supply-yard`
- **72 The Procurement Quay** (`procurement-quay`, II — The Business)
- **74 The Freight Yard** (`freight-yard`, II — The Business)
- **67 The Order Wharf** (`order-wharf`, II — The Business)
- **89 The Production Floor** (`production-floor`, III — The Frontier)

### Reference Ecosystems
- SAP EWM
- Manhattan WMS
- Odoo Inventory

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- WarehouseBin workspace
- PickWave workspace
- StockQuant workspace
- LotTrace workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
