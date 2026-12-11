# World 16 — The Supply Yard

> **World ID:** `world-16` · **Slug:** `supply-yard` · **Continent:** Continent II — The Business · **Functional Domain:** Supply Chain OS

---

## Core Specification

- **World ID:** `world-16`
- **World Name:** The Supply Yard
- **Continent:** Continent II — The Business
- **Functional Domain:** Supply Chain OS
- **Planned Route:** `/world/supply-yard`
- **SVG Namespace Prefix:** `sy-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Source materials from vendors, track physical inventory across warehouses, coordinate freight logistics, and fulfill outbound shipments accurately.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Vendor directory, supplier scorecards, RFQs, and purchase orders
- Multi-warehouse inventory ledgers, bin locations, and stock movements
- Goods receiving, quality check-ins, pick/pack/ship fulfillment
- Freight carriers, shipment tracking, and demand/supply replenishment planning

### Owned Business Entities
- `Vendor`
- `PurchaseOrder`
- `Warehouse`
- `InventoryItem`
- `StockMovement`
- `Shipment`
- `FulfillmentOrder`

### Core Operations
- Issue purchase orders
- Receive incoming stock
- Transfer warehouse inventory
- Pick, pack & ship customer orders
- Forecast replenishment

### Supporting Capabilities
- Barcode/QR label generation
- Low-stock automation triggers via Circuit Lab
- 3-way match receipts for Treasury

### Data Dependencies & Relationships
- **Data Dependencies:** Fulfillment orders from The Commerce Harbor; Production material demands from The Operations Plant; Vendor billing hooks to The Treasury
- **Inbound Relationships:** The Commerce Harbor (outbound fulfillment orders); The Operations Plant (raw material requisitions & finished goods intake); The Headquarters (approved procurement caps)
- **Outbound Relationships:** The Treasury (verified POs & receiving vouchers for payment); The Commerce Harbor (real-time stock availability & tracking numbers); The Operations Plant (delivered manufacturing inputs); The Observatory (inventory turn & lead-time metrics)
- **Shared Nexus Services:** Event System, Workflow Foundation, Universal Search, Data Foundation, Audit & Observability

### Explicit Exclusions
- Does NOT operate manufacturing factory floors, work orders, or CNC/IoT machinery (owned by The Operations Plant)
- Does NOT operate online retail storefronts or shopping carts (owned by The Commerce Harbor)
- Does NOT pay vendor invoices or book general ledger entries (owned by The Treasury)

### Overlap Risk & Mitigation
Risk of colliding with Operations Plant (inventory/logistics vs manufacturing production) and Commerce Harbor (fulfillment vs ordering). Boundary: Supply Yard moves, buys, stores, and ships goods; Operations Plant transforms raw inputs into manufactured outputs.

---

## Visual & Architectural Specification

- **Visual Identity:** A massive intermodal rail-and-container logistics yard dominated by straddling rail gantry cranes, stacked Signal Orange and Rust shipping containers, and sawtooth warehouse roofs.
- **Architectural Silhouette:** Wide sawtooth-roofed steel freight warehouse flanked by stacked rectangular shipping containers and a tall overhead straddle rail crane spanning freight tracks.
- **Primary Building Type:** Intermodal Rail Freight Warehouse & Container Yard
- **Architectural Language:** Heavy-duty industrial logistics—corrugated steel containers, sawtooth skylight warehouse trusses, diagonal hazard bumpers, and steel railway tracks.
- **Structural Characteristics:** Three-bay sawtooth industrial roof, elevated yellow-and-black loading docks, stacked Signal Orange/Steel Grey containers, overhead rail bridge crane.
- **Main Building:** The Central Freight Warehouse & Rail Loading Bay managing incoming vendor deliveries and outgoing fulfillment containers.
- **Signature Landmark:** The Overhead Straddle Rail Crane Spanning Stacked Signal Orange & Slate Shipping Containers
- **Entrance Design:** Double-wide truck & rail loading gate with hazard-striped dock bumpers, weighbridge scales, and Acid Yellow signal lights.
- **Signage:** Stenciled cargo plate "16 THE SUPPLY YARD" with Signal Orange "SUPPLY CHAIN OS" strip and crane-hook/crate insignia.

### Supporting Buildings
- Container Stack Sector
- Receiving Weighbridge Gate
- Rail Dispatch Shed

### Environmental Props
- Stacked cargo containers
- Rail freight tracks
- Overhead straddle crane
- Hazard loading dock bumpers
- Oil drums & wooden crates

### Ambient Storytelling Details
- Acid Yellow rail signal lights switching lanes
- Glowing sawtooth warehouse skylights
- Numbered cargo stencil codes on container sides

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Steel freight tracks, wooden pallets, cargo crate stacks, and yellow-black loading curb.
- **Midground (Layers 03–05):** The sawtooth warehouse, stacked shipping containers, loading dock bays, and spanning straddle crane.
- **Background (Layers 01–02):** Freight rail viaduct heading directly north-east into Continent III Operations Plant and west to Commerce Harbor.
- **Lighting Characteristics:** High-bay industrial floodlights casting crisp pools over container stacks against dark Graphite Ink rail beds.
- **Visual Focal Point:** The towering straddle rail crane silhouetted over the illuminated Signal Orange cargo container stack.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **14 The Commerce Harbor** (`commerce-harbor`, Continent II — The Business)
- **11 The Treasury** (`treasury`, Continent II — The Business)
- **22 The Operations Plant** (`operations-plant`, Continent III — The Frontier)
- **15 The Service Quarter** (`service-quarter`, Continent II — The Business)

### Infrastructure Connections
- Freight Rail Spur to Commerce Harbor
- Heavy Material Rail Viaduct to Operations Plant
- Invoice Conveyor to Treasury
- Order Status Line to Service Quarter

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/environmental/crate-stack.svg`
- `src/assets/patterns/warning-hazard.svg`

### Important Visual Assets
- `supply-yard-warehouse.svg`
- `crate-stack.svg`
- `warning-strip.svg`
- `signal-light.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Sawtooth Warehouse (Inventory & Bins)
- Straddle Crane (Shipments & Fulfillment)
- Weighbridge Gate (Vendors & Purchase Orders)

### Asset Dependencies
- New standalone supply-yard.svg district illustration (Prompt 03)
- Existing crate-stack & hazard assets

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
