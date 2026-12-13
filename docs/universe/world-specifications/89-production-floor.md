# World 89 — The Production Floor

> **World ID:** `world-89` · **Slug:** `production-floor` · **Continent:** III — The Frontier · **Functional Domain:** Manufacturing Execution (MES / MRP)

---

## Core Specification

- **World ID:** `world-89`
- **World Name:** The Production Floor
- **Continent:** III — The Frontier
- **Functional Domain:** Manufacturing Execution (MES / MRP)
- **Enterprise Discipline:** Manufacturing Execution & Material Planning
- **Parent World:** `operations-plant`
- **Planned Route:** `/world/production-floor`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Heavy industrial assembly floor converting PLM engineering revisions into Manufacturing BOMs (mBOM), work-center schedules, and production runs.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Run MRP material planning and work-center capacity scheduling
- Execute shop-floor manufacturing orders against versioned mBOMs
- Record yield, scrap variance, and finished-goods handoff to Warehouse Grid

### Owned Business Entities
- `ManufacturingOrder`
- `ManufacturingBom`
- `WorkCenter`
- `ProductionYield`

### Core Operations
- Run MRP material planning and work-center capacity scheduling
- Execute shop-floor manufacturing orders against versioned mBOMs
- Record yield, scrap variance, and finished-goods handoff to Warehouse Grid

### Supporting Capabilities
- event-bus
- analytics-telemetry
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, analytics-telemetry, audit-governance
- **Inbound Relationships:** `operations-plant`, `maintenance-bay`, `quality-foundry`, `plm-forge`, `warehouse-grid`
- **Outbound Relationships:** `operations-plant`, `maintenance-bay`, `quality-foundry`, `plm-forge`, `warehouse-grid`
- **Shared Nexus Services:** event-bus, analytics-telemetry, audit-governance

### Explicit Exclusions
- Upstream CAD/eBOM ECO engineering (76 PLM Forge)
- Warehouse outbound shipping (73 Warehouse Grid)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Production Floor strictly to ManufacturingOrder, ManufacturingBom, WorkCenter, ProductionYield and leaving Upstream CAD/eBOM ECO engineering (76 PLM Forge) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.production_floor`
- **Table:** `bellum_production_floor`
- **Primary Record:** `ManufacturingOrder`
- **Secondary Record:** `ManufacturingBom`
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
- `bellum-production_floor-ledger` — ManufacturingOrder Ledger (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `operations-plant`
- **90 The Maintenance Bay** (`maintenance-bay`, III — The Frontier)
- **91 The Quality Foundry** (`quality-foundry`, III — The Frontier)
- **76 The PLM Forge** (`plm-forge`, II — The Business)
- **73 The Warehouse Grid** (`warehouse-grid`, II — The Business)

### Reference Ecosystems
- SAP PP/MES
- ERPNext Manufacturing
- Odoo MRP

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ManufacturingOrder workspace
- ManufacturingBom workspace
- WorkCenter workspace
- ProductionYield workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
