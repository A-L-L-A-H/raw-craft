# World 10 — The Exchange

> **World ID:** `world-10` · **Slug:** `exchange` · **Continent:** Continent II — The Business · **Functional Domain:** CRM & Sales OS

---

## Core Specification

- **World ID:** `world-10`
- **World Name:** The Exchange
- **Continent:** Continent II — The Business
- **Functional Domain:** CRM & Sales OS
- **Planned Route:** `/world/exchange`
- **SVG Namespace Prefix:** `ex-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Convert market demand into closed commercial relationships and manage the full B2B/B2C account, opportunity, quote, and renewal lifecycle.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Lead qualification, account hierarchies, and stakeholder contact directory
- Sales pipeline stages, deal rooms, and opportunity forecasting
- Commercial quotations, pricing approvals, and sales order creation
- Contract renewal tracking, expansion plays, and territory management

### Owned Business Entities
- `Lead`
- `Account`
- `Contact`
- `Opportunity`
- `Quotation`
- `SalesOrder`
- `RenewalCycle`

### Core Operations
- Qualify inbound leads
- Advance pipeline deals
- Issue commercial quotes
- Convert quotes to sales orders
- Forecast quarterly revenue

### Supporting Capabilities
- Deal-desk approval triggers
- Account health visibility from Service Quarter
- Email & meeting sync via Portal Gate

### Data Dependencies & Relationships
- **Data Dependencies:** Qualified leads from The Market Square; Pricing catalogs from The Commerce Harbor; Contract templates from The Legal Hall
- **Inbound Relationships:** The Market Square (MQLs & campaign attribution); The Service Quarter (expansion signals & renewal risks); The Legal Hall (approved redlines)
- **Outbound Relationships:** The Commerce Harbor (sales orders & subscriptions); The Treasury (invoicing & booked revenue); The Legal Hall (contract execution requests); The Observatory (pipeline & win-rate analytics)
- **Shared Nexus Services:** Identity Core, Universal Search, Event System, Workflow Foundation, Agent Runtime

### Explicit Exclusions
- Does NOT operate automated brand campaigns, ad spend, or SEO content (owned by The Market Square)
- Does NOT manage accounting ledgers, tax filings, or payment settlement (owned by The Treasury)
- Does NOT operate online checkout carts or storefront inventory (owned by The Commerce Harbor)

### Overlap Risk & Mitigation
Risk of overlapping with Market Square (lead gen vs sales pipeline) and Commerce Harbor (sales orders vs storefront checkout). Boundary: Market Square generates & scores leads; Exchange closes negotiated deals/accounts; Commerce Harbor operates self-serve catalogs & checkout.

---

## Visual & Architectural Specification

- **Visual Identity:** A soaring iron-and-glass trading floor hall with cantilevered deal ticker boards, terraced negotiation balconies, and twin Signal Orange bell towers.
- **Architectural Silhouette:** Broad vaulted industrial trading pavilion with twin asymmetric clock-and-bell turrets, recessed glass facade, and exterior ticker marquee.
- **Primary Building Type:** Vaulted Industrial Trading & Negotiation Hall
- **Architectural Language:** Early-20th-century industrial stock exchange fused with punk-zine ticker signage—riveted iron trusses, Bone Paper display boards, and Acid Yellow deal lamps.
- **Structural Characteristics:** Barrel-vaulted steel roof, double-height arched negotiation gallery, overhanging horizontal ticker gantry, stepped stone podium.
- **Main Building:** The Grand Deal Floor housing tiered pipeline boards, account booths, and the central renewal bell.
- **Signature Landmark:** The Hanging Acid Yellow & Signal Orange Deal Ticker Marquee & Twin Bell Turrets
- **Entrance Design:** Wide triple-bay iron portico with warm golden lobby doors and flanked quotation notice boards.
- **Signage:** Bold cut-paper board "10 THE EXCHANGE" with Signal Orange "CRM & SALES OS" banner and ascending step-arrow mark.

### Supporting Buildings
- Deal-Desk Mezzanine
- Quote Printing Press Booth
- Client Briefing Veranda

### Environmental Props
- Overhead LED-zine ticker board
- Negotiation bell gantry
- Terrace briefing tables
- Street lamp standards
- Directional transit signs

### Ambient Storytelling Details
- Scrolling numeric forecast tallies across the marquee
- Warm glowing upper negotiation rooms
- Deal-desk messengers crossing the terrace

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Iron railing terrace overlooking the Market Square promenade with directional stenciled arrows.
- **Midground (Layers 03–05):** The vaulted Exchange Hall, twin bell turrets, glowing ticker marquee, and triple-bay portico.
- **Background (Layers 01–02):** The fortified Treasury granite facade rising to the east and Town Square clock spire across the plaza.
- **Lighting Characteristics:** Crisp warm white interior hall glow contrasted with Acid Yellow ticker highlights and Graphite Ink ironwork.
- **Visual Focal Point:** The illuminated cantilevered ticker marquee stretching across the arched Exchange Hall facade.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **13 The Market Square** (`market-square`, Continent II — The Business)
- **11 The Treasury** (`treasury`, Continent II — The Business)
- **14 The Commerce Harbor** (`commerce-harbor`, Continent II — The Business)
- **18 The Town Square** (`town-square`, Continent II — The Business)

### Infrastructure Connections
- Commercial Boulevard from Market Square
- Armored Ledger Bridge to Treasury
- Harbor Tram down to Commerce Harbor
- Plaza Walk to Town Square

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- None yet (blueprint-only in Prompt 02.5; scheduled for Prompt 03 vector production).

### Important Visual Assets
- `exchange-trading-hall.svg`
- `ticker-marquee.svg`
- `bell-turret.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Main Trading Floor (Pipeline Board)
- Ticker Marquee (Revenue Forecast)
- Negotiation Mezzanine (Accounts & Quotes)

### Asset Dependencies
- New standalone exchange.svg district illustration (Prompt 03)
- Shared street lamp, railing, and signage kit

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
