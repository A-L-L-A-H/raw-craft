# World 13 — The Market Square

> **World ID:** `world-13` · **Slug:** `market-square` · **Continent:** Continent II — The Business · **Functional Domain:** Marketing & Growth OS

---

## Core Specification

- **World ID:** `world-13`
- **World Name:** The Market Square
- **Continent:** Continent II — The Business
- **Functional Domain:** Marketing & Growth OS
- **Planned Route:** `/world/market-square`
- **SVG Namespace Prefix:** `ms-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Build brand visibility, run multi-channel demand campaigns, publish editorial marketing assets, and capture attributed leads for sales and commerce.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Multi-channel marketing campaigns, editorial calendars, and brand kits
- Content publishing, social scheduling, email broadcasts, and SEO tracking
- Event marketing, landing pages, and lead capture forms
- Multi-touch marketing attribution, funnel conversion, and growth experiments

### Owned Business Entities
- `Campaign`
- `MarketingAsset`
- `ContentCalendarItem`
- `EmailBroadcast`
- `MarketingEvent`
- `AttributionTouchpoint`
- `LeadForm`

### Core Operations
- Launch omnichannel campaigns
- Publish brand & social content
- Capture & score inbound leads
- Measure channel attribution

### Supporting Capabilities
- Asset reuse from CRAFT Brand Library
- UTM & conversion sync with Observatory
- Automated nurture flows via Circuit Lab

### Data Dependencies & Relationships
- **Data Dependencies:** Product launch briefs from The Product Foundry; Revenue attribution actuals from The Exchange & Commerce Harbor
- **Inbound Relationships:** The Product Foundry (launch messaging & release dates); The Observatory (funnel & cohort analytics); The Archive (approved brand guidelines)
- **Outbound Relationships:** The Exchange (marketing-qualified leads); The Commerce Harbor (promotional campaign traffic & coupon codes); The Network (public community events)
- **Shared Nexus Services:** Event System, Workflow Foundation, Universal Search, Agent Runtime, Memory Layer

### Explicit Exclusions
- Does NOT manage individual B2B deal negotiations, quotes, or CRM account pipelines (owned by The Exchange)
- Does NOT operate storefront checkout, SKUs, or fulfillment (owned by The Commerce Harbor)
- Does NOT manage customer support tickets or SLAs (owned by The Service Quarter)

### Overlap Risk & Mitigation
Risk of colliding with Exchange (lead gen vs sales pipeline) and Commerce Harbor (promotions vs checkout). Boundary: Market Square owns top-of-funnel reach, content, campaigns, and MQL capture; once a lead enters sales negotiation it transitions to Exchange.

---

## Visual & Architectural Specification

- **Visual Identity:** An electric punk-zine broadcast plaza packed with angled Signal Orange billboard gantries, megaphone roof towers, stacked poster kiosks, and Acid Yellow neon-ink strips.
- **Architectural Silhouette:** Asymmetric stepped media studio crowned by cantilevered angled billboard frames, twin rooftop bullhorn antennas, and glowing zine display kiosks.
- **Primary Building Type:** Punk-Zine Broadcast Plaza & Media Studio
- **Architectural Language:** Riot-zine street poster culture meets creative agency studio—wheatpasted Bone Paper boards, skewed Signal Orange frames, halftone accents, and bold directional arrows.
- **Structural Characteristics:** Cantilevered steel billboard scaffolding, skewed layered poster panels, street-level glass print shop, rooftop broadcast horn mast.
- **Main Building:** The Zine Broadcast House featuring the triple cantilevered campaign billboards and ground-floor editorial print press.
- **Signature Landmark:** The Triple Cantilevered Punk-Zine Campaign Billboard Stack & Megaphone Mast
- **Entrance Design:** Vibrant open-front print & media arcade framed by diagonal orange-black striping and backlit poster vitrines.
- **Signage:** Skewed cut-paper placard "13 THE MARKET SQUARE" with Signal Orange "MARKETING & GROWTH OS" banner and megaphone/bolt decals.

### Supporting Buildings
- Poster Wheatpaste Kiosk
- Event Stage Awning
- SEO & Broadcast Relay Booth

### Environmental Props
- Cantilevered billboard frames
- Poster cylinder kiosk
- Rooftop megaphone horns
- Halftone banner flags
- Directional arrow signs

### Ambient Storytelling Details
- Bright halftone poster graphics on billboards
- Acid Yellow campaign launch indicators
- Lively plaza foot traffic

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Wheatpasted zine barricade wall, stenciled pavement arrows, and glowing media kiosk.
- **Midground (Layers 03–05):** The Zine Broadcast House, cantilevered billboard scaffold, megaphone spire, and open print-shop arcade.
- **Background (Layers 01–02):** The Exchange trading hall directly east and the busy docks of Commerce Harbor descending to the southwest.
- **Lighting Characteristics:** High-impact theatrical spot-lighting raking across Bone Paper billboards and Signal Orange banners against dark night-ink steel.
- **Visual Focal Point:** The giant skewed Signal Orange & Bone Paper triple billboard rack lit by Acid Yellow spots.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **10 The Exchange** (`exchange`, Continent II — The Business)
- **14 The Commerce Harbor** (`commerce-harbor`, Continent II — The Business)
- **17 The Product Foundry** (`product-foundry`, Continent II — The Business)
- **27 The Network** (`network`, Continent III — The Frontier)

### Infrastructure Connections
- Commercial Boulevard to Exchange
- Promo Walkway down to Commerce Harbor
- Launch Bridge from Product Foundry
- Broadcast Feed to The Network

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/signage/orange-banner.svg`
- `src/assets/textures/halftone/halftone-coarse.svg`

### Important Visual Assets
- `market-square-studio.svg`
- `orange-banner.svg`
- `industrial-sticker.svg`
- `halftone-coarse.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Triple Billboard Stack (Active Campaigns)
- Print Arcade (Content & Social)
- Megaphone Tower (Attribution & SEO)

### Asset Dependencies
- New standalone market-square.svg district illustration (Prompt 03)
- Existing Prompt 02 signage & halftone packs

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
