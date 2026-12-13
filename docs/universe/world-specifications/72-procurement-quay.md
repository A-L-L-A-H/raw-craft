# World 72 — The Procurement Quay

> **World ID:** `world-72` · **Slug:** `procurement-quay` · **Continent:** II — The Business · **Functional Domain:** Sourcing, RFQs & Purchase Orders

---

## Core Specification

- **World ID:** `world-72`
- **World Name:** The Procurement Quay
- **Continent:** II — The Business
- **Functional Domain:** Sourcing, RFQs & Purchase Orders
- **Enterprise Discipline:** Strategic Procurement (Source-to-Pay)
- **Parent World:** `supply-yard`
- **Planned Route:** `/world/procurement-quay`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Purchasing quay running vendor RFQs, blanket purchase agreements, supplier scorecards, and automated purchase-order approvals.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Issue RFQs, compare supplier bids, and manage approved vendor lists
- Generate purchase orders triggered by MRP/inventory reorder rules
- Verify goods receipts for 3-way invoice matching with Billing Mint

### Owned Business Entities
- `PurchaseOrder`
- `VendorRfq`
- `SupplierScorecard`
- `GoodsReceipt`

### Core Operations
- Issue RFQs, compare supplier bids, and manage approved vendor lists
- Generate purchase orders triggered by MRP/inventory reorder rules
- Verify goods receipts for 3-way invoice matching with Billing Mint

### Supporting Capabilities
- audit-governance
- event-bus
- document-storage

### Data Dependencies & Relationships
- **Data Dependencies:** audit-governance, event-bus, document-storage
- **Inbound Relationships:** `supply-yard`, `warehouse-grid`, `billing-mint`, `partner-portal`
- **Outbound Relationships:** `supply-yard`, `warehouse-grid`, `billing-mint`, `partner-portal`
- **Shared Nexus Services:** audit-governance, event-bus, document-storage

### Explicit Exclusions
- Vendor cash settlement runs (56 Billing Mint)
- Warehouse bin putaway (73 Warehouse Grid)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Procurement Quay strictly to PurchaseOrder, VendorRfq, SupplierScorecard, GoodsReceipt and leaving Vendor cash settlement runs (56 Billing Mint) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.procurement_quay`
- **Table:** `bellum_procurement_quay`
- **Primary Record:** `PurchaseOrder`
- **Secondary Record:** `VendorRfq`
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
- `bellum-procurement_quay-ledger` — PurchaseOrder Ledger (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `supply-yard`
- **73 The Warehouse Grid** (`warehouse-grid`, II — The Business)
- **56 The Billing Mint** (`billing-mint`, II — The Business)
- **99 The Partner Portal** (`partner-portal`, III — The Frontier)

### Reference Ecosystems
- SAP Ariba
- Coupa
- Odoo Purchase

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- PurchaseOrder workspace
- VendorRfq workspace
- SupplierScorecard workspace
- GoodsReceipt workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
