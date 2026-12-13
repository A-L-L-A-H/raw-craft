# World 74 — The Freight Yard

> **World ID:** `world-74` · **Slug:** `freight-yard` · **Continent:** II — The Business · **Functional Domain:** Transportation & Logistics (TMS)

---

## Core Specification

- **World ID:** `world-74`
- **World Name:** The Freight Yard
- **Continent:** II — The Business
- **Functional Domain:** Transportation & Logistics (TMS)
- **Enterprise Discipline:** Transportation Management & Global Freight
- **Parent World:** `supply-yard`
- **Planned Route:** `/world/freight-yard`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Intermodal freight hub managing carrier rate shopping, container manifests, customs brokerage docs, and live shipment telemetry.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Rate-shop parcel, LTL, ocean, and air carriers for outbound/inbound loads
- Manage bills of lading, customs HS codes, and dock appointments
- Monitor transit exceptions and carrier on-time delivery SLAs

### Owned Business Entities
- `FreightLoad`
- `CarrierContract`
- `CustomsManifest`
- `TransitException`

### Core Operations
- Rate-shop parcel, LTL, ocean, and air carriers for outbound/inbound loads
- Manage bills of lading, customs HS codes, and dock appointments
- Monitor transit exceptions and carrier on-time delivery SLAs

### Supporting Capabilities
- event-bus
- document-storage
- analytics-telemetry

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, document-storage, analytics-telemetry
- **Inbound Relationships:** `supply-yard`, `warehouse-grid`, `order-wharf`, `tax-bureau`
- **Outbound Relationships:** `supply-yard`, `warehouse-grid`, `order-wharf`, `tax-bureau`
- **Shared Nexus Services:** event-bus, document-storage, analytics-telemetry

### Explicit Exclusions
- Customer order allocation logic (67 Order Wharf)
- Field repair technician routing (70 Field Dispatch)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Freight Yard strictly to FreightLoad, CarrierContract, CustomsManifest, TransitException and leaving Customer order allocation logic (67 Order Wharf) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.freight_yard`
- **Table:** `bellum_freight_yard`
- **Primary Record:** `FreightLoad`
- **Secondary Record:** `CarrierContract`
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
- `bellum-freight_yard-ledger` — FreightLoad Ledger (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `supply-yard`
- **73 The Warehouse Grid** (`warehouse-grid`, II — The Business)
- **67 The Order Wharf** (`order-wharf`, II — The Business)
- **58 The Tax Bureau** (`tax-bureau`, II — The Business)

### Reference Ecosystems
- SAP TM
- Project44
- Flexport

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- FreightLoad workspace
- CarrierContract workspace
- CustomsManifest workspace
- TransitException workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
