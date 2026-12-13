# World 66 — The Storefront Pier

> **World ID:** `world-66` · **Slug:** `storefront-pier` · **Continent:** II — The Business · **Functional Domain:** Digital Storefronts & Merchandising

---

## Core Specification

- **World ID:** `world-66`
- **World Name:** The Storefront Pier
- **Continent:** II — The Business
- **Functional Domain:** Digital Storefronts & Merchandising
- **Enterprise Discipline:** Digital Commerce & Merchandising
- **Parent World:** `commerce-harbor`
- **Planned Route:** `/world/storefront-pier`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Waterfront retail showcase managing product catalogs, visual merchandising, promotional pricing rules, and checkout conversion.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Publish multi-region product catalogs, variants, and collections
- Manage promotional rules, bundles, and localized pricing tiers
- Operate fast checkout flows wired directly to Order Wharf

### Owned Business Entities
- `CatalogListing`
- `MerchCollection`
- `PromoRule`
- `CheckoutSession`

### Core Operations
- Publish multi-region product catalogs, variants, and collections
- Manage promotional rules, bundles, and localized pricing tiers
- Operate fast checkout flows wired directly to Order Wharf

### Supporting Capabilities
- search-indexing
- event-bus
- analytics-telemetry

### Data Dependencies & Relationships
- **Data Dependencies:** search-indexing, event-bus, analytics-telemetry
- **Inbound Relationships:** `commerce-harbor`, `order-wharf`, `point-of-sale`, `brand-studio`
- **Outbound Relationships:** `commerce-harbor`, `order-wharf`, `point-of-sale`, `brand-studio`
- **Shared Nexus Services:** search-indexing, event-bus, analytics-telemetry

### Explicit Exclusions
- Warehouse bin picking (73 Warehouse Grid)
- B2B negotiated CPQ quotes (53 Deal Desk)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Storefront Pier strictly to CatalogListing, MerchCollection, PromoRule, CheckoutSession and leaving Warehouse bin picking (73 Warehouse Grid) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.storefront_pier`
- **Table:** `bellum_storefront_pier`
- **Primary Record:** `CatalogListing`
- **Secondary Record:** `MerchCollection`
- **Reference Label:** Record Ref
- **Accountable Owner Label:** Accountable Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Resolved

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Digital Commerce & Merchandising
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`

### Declared Views
- `bellum-storefront_pier-ledger` — CatalogListing Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `commerce-harbor`
- **67 The Order Wharf** (`order-wharf`, II — The Business)
- **68 The Point of Sale** (`point-of-sale`, II — The Business)
- **64 The Brand Studio** (`brand-studio`, II — The Business)

### Reference Ecosystems
- Shopify Plus
- Medusa
- SAP Commerce Cloud

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- CatalogListing workspace
- MerchCollection workspace
- PromoRule workspace
- CheckoutSession workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
