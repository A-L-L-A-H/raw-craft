# World 14 — The Commerce Harbor

> **World ID:** `world-14` · **Slug:** `commerce-harbor` · **Continent:** Continent II — The Business · **Functional Domain:** Commerce OS

---

## Core Specification

- **World ID:** `world-14`
- **World Name:** The Commerce Harbor
- **Continent:** Continent II — The Business
- **Functional Domain:** Commerce OS
- **Planned Route:** `/world/commerce-harbor`
- **SVG Namespace Prefix:** `ch-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Operate customer-facing selling surfaces, product catalogs, pricing tiers, shopping carts, subscriptions, POS checkouts, and order orchestration.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Product catalog, SKUs, bundles, pricing tiers, and promotional rules
- Digital storefronts, shopping carts, checkout flows, and physical POS
- Recurring subscriptions, entitlements, and customer order status
- Fulfillment handoff orchestration to Supply Yard and billing handoff to Treasury

### Owned Business Entities
- `CatalogItem`
- `SKU`
- `PriceList`
- `Storefront`
- `Cart`
- `CustomerOrder`
- `Subscription`
- `POSTerminal`

### Core Operations
- Publish catalog SKUs & pricing
- Process web & POS checkouts
- Manage subscriptions & upgrades
- Dispatch orders for fulfillment

### Supporting Capabilities
- Multi-storefront merchandising
- Abandoned cart triggers via Circuit Lab
- Self-serve order tracking links

### Data Dependencies & Relationships
- **Data Dependencies:** Available stock counts from The Supply Yard; Payment clearing from The Treasury; Promo campaigns from The Market Square
- **Inbound Relationships:** The Market Square (promotional traffic); The Exchange (converted B2B orders); The Supply Yard (real-time inventory availability); The Product Foundry (newly launched products)
- **Outbound Relationships:** The Supply Yard (fulfillment & shipment pick orders); The Treasury (captured payment & revenue entries); The Service Quarter (order lookup for support agents); The Observatory (GMV & conversion metrics)
- **Shared Nexus Services:** Billing Foundation, Event System, Universal Search, Workflow Foundation, Audit & Observability

### Explicit Exclusions
- Does NOT manage physical warehouse bins, vendor purchase orders, or freight carriers (owned by The Supply Yard)
- Does NOT maintain corporate general ledger books or tax accounting (owned by The Treasury)
- Does NOT manage B2B sales lead pipelines or cold outreach (owned by The Exchange)

### Overlap Risk & Mitigation
Risk of colliding with Supply Yard (order vs physical fulfillment) and Treasury (checkout vs ledger). Boundary: Commerce Harbor owns the customer buying experience, catalog, cart, and order; Supply Yard physically picks/packs/ships; Treasury records settlement.

---

## Visual & Architectural Specification

- **Visual Identity:** A dramatic industrial trade waterfront with corrugated Signal Orange dockside storefronts, towering steel cargo gantry cranes, moored freight barges, and warm lantern-lit pier arcades.
- **Architectural Silhouette:** Horizontal stepped waterfront pier-front of timber-and-steel market arcades punctuated by a soaring angled Signal Orange dock gantry crane and lighthouse beacon.
- **Primary Building Type:** Waterfront Trade Pier, Storefront Arcade & Gantry Crane Dock
- **Architectural Language:** Maritime industrial trade harbor—corrugated pier warehouses, striped shop awnings, riveted cargo cranes, wooden pilings over dark ink water, and warm reflection ripples.
- **Structural Characteristics:** Elevated timber-and-concrete quay deck, row of lit arched storefront bays, soaring steel L-boom dock crane, floating cargo barge moored alongside.
- **Main Building:** The Harbor Arcade & Gantry Pier combining customer-facing illuminated shops with active order dispatch cranes.
- **Signature Landmark:** The Soaring Signal Orange Dockside Gantry Crane Towering Over the Lit Waterfront Storefront Arcade
- **Entrance Design:** Lively pier boardwalk lined with glowing amber shop windows, orange striped awnings, and timber mooring bollards.
- **Signage:** Maritime stenciled board "14 THE COMMERCE HARBOR" with Signal Orange "COMMERCE OS" strip and anchor/crate mark.

### Supporting Buildings
- POS Ticket & Customs Kiosk
- Subscription Pier Pavilion
- Harbor Beacon Lighthouse

### Environmental Props
- Steel dock gantry crane
- Wooden shipping crates
- Timber mooring bollards
- Waterfront street lamps
- Moored cargo barge

### Ambient Storytelling Details
- Golden shop window reflections shimmering on dark Graphite Ink harbor water
- Swinging cargo hook
- Warm beacon rotating on the pier lighthouse

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Dark ink harbor water ripples, foreground wooden dock pilings, coiled mooring rope, and cargo crate stack.
- **Midground (Layers 03–05):** The lit waterfront storefront arcade, striped awnings, docked trade barge, and towering Signal Orange gantry crane.
- **Background (Layers 01–02):** Heavy container rail lines climbing east into The Supply Yard and Market Square billboards glowing on the upper bluff.
- **Lighting Characteristics:** Warm amber pier-arcade shopfronts and golden water reflections contrasted dramatically against deep Graphite Ink harbor water and Acid Yellow crane warning lamps.
- **Visual Focal Point:** The silhouette of the tall Signal Orange dock gantry crane rising behind the warm golden storefront arcade and water reflections.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **16 The Supply Yard** (`supply-yard`, Continent II — The Business)
- **13 The Market Square** (`market-square`, Continent II — The Business)
- **15 The Service Quarter** (`service-quarter`, Continent II — The Business)
- **10 The Exchange** (`exchange`, Continent II — The Business)

### Infrastructure Connections
- Freight Rail Spur to Supply Yard
- Harbor Tram to Exchange
- Promo Walkway to Market Square
- Support Bridge to Service Quarter

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/environmental/crate-stack.svg`
- `src/assets/illustrations/environmental/street-lamp.svg`

### Important Visual Assets
- `commerce-harbor-pier.svg`
- `crate-stack.svg`
- `street-lamp.svg`
- `warning-strip.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Storefront Arcade (Catalog & Storefronts)
- Gantry Crane Dock (Order Dispatch)
- Customs Kiosk (POS & Subscriptions)

### Asset Dependencies
- New standalone commerce-harbor.svg district illustration (Prompt 03 Pilot World #2)
- Existing crate-stack and street-lamp props

### Future Production Requirements
- Design and build as Prompt 03 Pilot World #2 to validate maximum architectural & environmental diversity (maritime waterfront vs underground dome citadel)
