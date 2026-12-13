# World 90 — The Maintenance Bay

> **World ID:** `world-90` · **Slug:** `maintenance-bay` · **Continent:** III — The Frontier · **Functional Domain:** Enterprise Asset Management (EAM)

---

## Core Specification

- **World ID:** `world-90`
- **World Name:** The Maintenance Bay
- **Continent:** III — The Frontier
- **Functional Domain:** Enterprise Asset Management (EAM)
- **Enterprise Discipline:** Asset Lifecycle & Predictive Maintenance
- **Parent World:** `operations-plant`
- **Planned Route:** `/world/maintenance-bay`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Industrial reliability bay monitoring plant equipment telemetry, preventive maintenance calendars, spare parts, and downtime MTBF.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Maintain physical machinery registry, calibration logs, and warranties
- Schedule preventive and sensor-triggered predictive maintenance jobs
- Minimize unplanned plant downtime and track maintenance costs

### Owned Business Entities
- `PlantAsset`
- `MaintenancePlan`
- `SensorThreshold`
- `DowntimeLog`

### Core Operations
- Maintain physical machinery registry, calibration logs, and warranties
- Schedule preventive and sensor-triggered predictive maintenance jobs
- Minimize unplanned plant downtime and track maintenance costs

### Supporting Capabilities
- event-bus
- notifications-inbox
- analytics-telemetry

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, notifications-inbox, analytics-telemetry
- **Inbound Relationships:** `operations-plant`, `production-floor`, `field-dispatch`, `tax-bureau`
- **Outbound Relationships:** `operations-plant`, `production-floor`, `field-dispatch`, `tax-bureau`
- **Shared Nexus Services:** event-bus, notifications-inbox, analytics-telemetry

### Explicit Exclusions
- Customer site field service vans (70 Field Dispatch)
- Financial asset depreciation (58 Tax Bureau)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Maintenance Bay strictly to PlantAsset, MaintenancePlan, SensorThreshold, DowntimeLog and leaving Customer site field service vans (70 Field Dispatch) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.maintenance_bay`
- **Table:** `bellum_maintenance_bay`
- **Primary Record:** `PlantAsset`
- **Secondary Record:** `MaintenancePlan`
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
- `C`

### Declared Views
- `bellum-maintenance_bay-ledger` — PlantAsset Ledger (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `operations-plant`
- **89 The Production Floor** (`production-floor`, III — The Frontier)
- **70 The Field Dispatch** (`field-dispatch`, II — The Business)
- **58 The Tax Bureau** (`tax-bureau`, II — The Business)

### Reference Ecosystems
- IBM Maximo
- SAP EAM
- Odoo Maintenance

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- PlantAsset workspace
- MaintenancePlan workspace
- SensorThreshold workspace
- DowntimeLog workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
