# World 24 — The Bazaar

> **World ID:** `world-24` · **Slug:** `bazaar` · **Continent:** Continent III — The Frontier · **Functional Domain:** Marketplace & Extensions OS

---

## Core Specification

- **World ID:** `world-24`
- **World Name:** The Bazaar
- **Continent:** Continent III — The Frontier
- **Functional Domain:** Marketplace & Extensions OS
- **Planned Route:** `/world/bazaar`
- **SVG Namespace Prefix:** `bz-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Enable companies and builders to discover, install, publish, and version modular extensions, templates, agent packs, and workflow packs that expand CRAFT.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- App & plugin directory with verified security badges and version history
- Installable Agent Packs (for Crew District) and Workflow Packs (for Circuit Lab)
- Industry Pack templates, UI themes, and starter blueprint kits
- Extension developer submission, review, licensing, and installation lifecycle

### Owned Business Entities
- `MarketplaceListing`
- `PluginPackage`
- `AgentPack`
- `WorkflowPack`
- `TemplateKit`
- `InstalledExtension`

### Core Operations
- Browse & search extensions
- Install packs into target worlds
- Manage extension versions & updates
- Publish & review developer packages

### Supporting Capabilities
- One-click pack activation into Crew District, Circuit Lab, or Portal Gate
- Security vetting via Guardian Citadel

### Data Dependencies & Relationships
- **Data Dependencies:** Security review sign-offs from The Guardian Citadel; Developer publisher profiles from The Network; Connector runtime hooks in The Portal Gate
- **Inbound Relationships:** The Network (third-party developer submissions); The Guardian Citadel (extension security verification); The Legal Hall (marketplace licensing terms)
- **Outbound Relationships:** The Crew District (installed Agent Packs); The Circuit Lab (installed Workflow Packs); The Portal Gate (installed external integration connectors); All 27 Worlds (templates & extensions)
- **Shared Nexus Services:** Identity Core, Billing Foundation, Universal Search, Event System

### Explicit Exclusions
- Does NOT operate the company’s own customer-facing retail eCommerce store (owned by The Commerce Harbor)
- Does NOT manage runtime webhook credentials or active OAuth tunnels (owned by The Portal Gate)
- Does NOT host community discussions or partner support forums (owned by The Network)

### Overlap Risk & Mitigation
Risk of colliding with Commerce Harbor (ecosystem extension marketplace vs customer retail store) and Portal Gate (browsing plugins vs configuring live connectors). Boundary: Bazaar is CRAFT’s modular app/extension/pack ecosystem; Commerce Harbor sells the company’s own products.

---

## Visual & Architectural Specification

- **Visual Identity:** An eclectic modular night-market arcade of snap-together corrugated steel stalls, colorful Signal Orange & Acid Yellow striped canopies, hanging lantern strings, and stacked display booths.
- **Architectural Silhouette:** Irregular modular cluster of stacked shipping-pod booths and interlocking pitched market canopies bridged by elevated catwalks and hanging plugin banners.
- **Primary Building Type:** Modular Night-Market Extension Arcade
- **Architectural Language:** Tinkerer-punk modular architecture—interlocking plug-and-socket stall pods, vibrant striped awnings, glowing booth vitrines, and playful graphic hanging banners.
- **Structural Characteristics:** Grid of stackable modular stall frames, alternating orange and charcoal striped roofs, overhead string lanterns, central demo pedestal.
- **Main Building:** The Modular Bazaar Arcade featuring categorized booths for Agent Packs, Workflow Packs, Plugins, and Industry Kits.
- **Signature Landmark:** The Stacked Interlocking Modular Plugin Booths Under Crisscrossing Night-Market Lanterns
- **Entrance Design:** Vibrant arched truss market gate decorated with hanging geometric puzzle/plug flags and warm lantern garlands.
- **Signage:** Layered festival plate "24 THE BAZAAR" with Signal Orange "MARKETPLACE & EXTENSIONS OS" strip and modular-cube glyph.

### Supporting Buildings
- Publisher Submission Booth
- Sandbox Try-Before-Install Pod
- Verified Seal Stand

### Environmental Props
- Modular plug-in market stalls
- Striped stall awnings
- Hanging lantern strings
- Display vitrine crates
- Extension banner flags

### Ambient Storytelling Details
- Glowing distinct micro-displays inside each stall window
- Festive night-market warmth contrasting with steel scaffolding
- Iconic pack badges hanging from trusses

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Brick-paved market lane with glowing sample kiosks and playful zine sticker signs.
- **Midground (Layers 03–05):** The clustered modular stalls, striped awnings, overhead catwalks, and arched market gate.
- **Background (Layers 01–02):** The Network external hub glowing directly east and Legal Hall columns rising to the north.
- **Lighting Characteristics:** Warm festive lantern strings paired with crisp glowing booth showcases in Signal Orange, Bone Paper, and Acid Yellow.
- **Visual Focal Point:** The central two-story modular stall cluster framed beneath the arched truss Bazaar entry gate.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **27 The Network** (`network`, Continent III — The Frontier)
- **23 The Legal Hall** (`legal-hall`, Continent III — The Frontier)
- **25 The Academy** (`academy`, Continent III — The Frontier)
- **09 The Portal Gate** (`portal-gate`, Continent I — The Core)

### Infrastructure Connections
- Developer Bridge from The Network
- License Corridor from Legal Hall
- Install Conduit to Portal Gate
- Walkway to Academy

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- None yet (blueprint-only in Prompt 02.5; scheduled for Prompt 03 vector production).

### Important Visual Assets
- `bazaar-modular-arcade.svg`
- `crown-banner.svg`
- `crate-stack.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Plugin Stalls (Extensions & Connectors)
- Agent & Workflow Booths (Installable Packs)
- Publisher Gate (Developer Submissions)

### Asset Dependencies
- New standalone bazaar.svg district illustration (Prompt 03)

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
