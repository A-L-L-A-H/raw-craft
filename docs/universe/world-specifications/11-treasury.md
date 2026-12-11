# World 11 — The Treasury

> **World ID:** `world-11` · **Slug:** `treasury` · **Continent:** Continent II — The Business · **Functional Domain:** Finance OS

---

## Core Specification

- **World ID:** `world-11`
- **World Name:** The Treasury
- **Continent:** Continent II — The Business
- **Functional Domain:** Finance OS
- **Planned Route:** `/world/treasury`
- **SVG Namespace Prefix:** `tr-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Maintain authoritative, auditable financial books, manage cash inflows/outflows, execute billing and disbursements, and produce statutory financial statements.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Double-entry general ledger, chart of accounts, and period close
- Accounts receivable (invoicing, collections) and accounts payable (vendor bills, payouts)
- Expense reimbursements, corporate card reconciliation, and tax compliance
- Cash flow forecasting, treasury accounts, and financial reporting
- Financial budget tracking against Headquarters envelopes

### Owned Business Entities
- `LedgerAccount`
- `JournalEntry`
- `Invoice`
- `VendorBill`
- `Payment`
- `ExpenseClaim`
- `TaxFiling`
- `FinancialStatement`

### Core Operations
- Post ledger journals
- Issue & collect invoices
- Approve & pay vendor bills
- Reconcile bank feeds
- Close fiscal periods

### Supporting Capabilities
- Multi-currency consolidation
- Automated PO-to-bill 3-way matching
- Real-time burn rate feeds

### Data Dependencies & Relationships
- **Data Dependencies:** Budget envelopes from The Headquarters; Booked orders from The Exchange & Commerce Harbor; Purchase orders from The Supply Yard; Payroll runs from The People Commons
- **Inbound Relationships:** The Commerce Harbor (checkout settlements); The Exchange (sales order billing triggers); The Supply Yard (PO & goods receipt invoices); The People Commons (payroll batches); The Signal Tower (AI usage bills)
- **Outbound Relationships:** The Headquarters (budget variance actuals); The Observatory (financial KPI datasets); The Legal Hall (tax & corporate audit evidence)
- **Shared Nexus Services:** Billing Foundation, Identity Core, Audit & Observability, Event System, Workflow Foundation

### Explicit Exclusions
- Does NOT manage employee salaries/comp reviews or HR benefits administration (owned by The People Commons; Treasury executes disbursements)
- Does NOT manage storefront pricing, discounts, or shopping carts (owned by The Commerce Harbor)
- Does NOT negotiate vendor sourcing or manage physical inventory warehouses (owned by The Supply Yard)

### Overlap Risk & Mitigation
Risk of overlapping with Headquarters (budget envelopes) and People Commons (payroll). Boundary: Headquarters sets strategic spending envelopes, People Commons computes HR payroll earnings, Treasury books every dollar in the general ledger and executes cash movement.

---

## Visual & Architectural Specification

- **Visual Identity:** A monolithic faceted granite-and-iron industrial vault house anchored by a massive circular ribbed steel vault door, heavy vertical stone piers, and warm brass-amber clerestory slits.
- **Architectural Silhouette:** Severe trapezoidal fortress block with deep vertical fluted stone columns, stepped roof parapet, and oversized centered circular vault wheel doorway.
- **Primary Building Type:** Armored Industrial Bank & Vault House
- **Architectural Language:** Brutalist industrial vault architecture—thick slate masonry, bolted Rust-red steel plates, precision brass-gold wheel spokes, and zero visual frivolity.
- **Structural Characteristics:** Battered load-bearing granite walls, monumental circular vault door with spoked locking wheel, narrow fortified upper ledger windows, steel roof louver.
- **Main Building:** The Central Ledger Vault housing the double-entry clearing floor, circular vault portal, and upper audit chambers.
- **Signature Landmark:** The Giant Circular Spoked Steel Vault Door Framed by Fluted Industrial Piers
- **Entrance Design:** Heavy elevated stone threshold leading directly to the recessed circular spoked vault wheel flanked by Signal Orange indicator lamps.
- **Signage:** Stamped metallic plate "11 THE TREASURY" with Signal Orange "FINANCE OS" strip and geometric vault-wheel emblem.

### Supporting Buildings
- Clearinghouse Annex
- Armored Disbursement Dock
- Tax & Compliance Safe

### Environmental Props
- Circular spoked vault door
- Armored coin/ledger conduits
- Heavy stone bollards
- Brass-lit narrow clerestory grilles
- Ledger seal plaques

### Ambient Storytelling Details
- Subtle golden vault interior glow seeping around the steel wheel rim
- Crisp engraved ledger markings on stone lintels
- Measured rhythmic security beacon

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Reinforced concrete security apron with bolted steel bollards and armored bridge approach.
- **Midground (Layers 03–05):** The monumental trapezoidal granite vault house, fluted piers, and centered giant circular steel vault door.
- **Background (Layers 01–02):** Headquarters citadel visible across the inter-continent gorge and Guardian Citadel bastion on the distant Frontier ridge.
- **Lighting Characteristics:** Austere high-contrast chiaroscuro—deep Graphite Ink masonry illuminated by narrow warm amber ledger slits and subtle orange security beacons.
- **Visual Focal Point:** The massive circular spoked vault wheel set dead-center in the fluted stone facade.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **10 The Exchange** (`exchange`, Continent II — The Business)
- **16 The Supply Yard** (`supply-yard`, Continent II — The Business)
- **01 The Headquarters** (`headquarters`, Continent I — The Core)
- **20 The Guardian Citadel** (`guardian-citadel`, Continent III — The Frontier)

### Infrastructure Connections
- Armored Ledger Bridge from Exchange
- Invoice Conveyor from Supply Yard
- Executive Viaduct to Headquarters
- Audit Conduit to Guardian Citadel

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/environmental/vault-door.svg`

### Important Visual Assets
- `treasury-vault-house.svg`
- `vault-door.svg`
- `stone-stairs.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Circular Vault Door (General Ledger)
- Left Clearing Wing (AR & Invoicing)
- Right Disbursement Dock (AP & Expenses)

### Asset Dependencies
- Existing Prompt 02 vault-door.svg prop
- New standalone treasury.svg district illustration (Prompt 03)

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
