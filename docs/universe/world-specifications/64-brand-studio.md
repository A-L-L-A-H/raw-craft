# World 64 — The Brand Studio

> **World ID:** `world-64` · **Slug:** `brand-studio` · **Continent:** II — The Business · **Functional Domain:** Creative Ops & Digital Asset Library

---

## Core Specification

- **World ID:** `world-64`
- **World Name:** The Brand Studio
- **Continent:** II — The Business
- **Functional Domain:** Creative Ops & Digital Asset Library
- **Enterprise Discipline:** Digital Asset Management (DAM) & Brand Systems
- **Parent World:** `market-square`
- **Planned Route:** `/world/brand-studio`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Zine-press creative studio storing approved brand guidelines, media kits, campaign artwork, and creative review workflows.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Maintain canonical brand assets, typography kits, and usage rights
- Manage creative production briefs and campaign visual sign-offs
- Distribute localized creative packs to Storefront Pier and Campaign Stage

### Owned Business Entities
- `BrandAsset`
- `CreativeBrief`
- `MediaLicense`
- `StyleGuide`

### Core Operations
- Maintain canonical brand assets, typography kits, and usage rights
- Manage creative production briefs and campaign visual sign-offs
- Distribute localized creative packs to Storefront Pier and Campaign Stage

### Supporting Capabilities
- document-storage
- search-indexing
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** document-storage, search-indexing, audit-governance
- **Inbound Relationships:** `market-square`, `campaign-stage`, `component-mill`, `storefront-pier`
- **Outbound Relationships:** `market-square`, `campaign-stage`, `component-mill`, `storefront-pier`
- **Shared Nexus Services:** document-storage, search-indexing, audit-governance

### Explicit Exclusions
- Software React UI component packages (42 Component Mill)
- Product CAD/eBOM specs (76 PLM Forge)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Brand Studio strictly to BrandAsset, CreativeBrief, MediaLicense, StyleGuide and leaving Software React UI component packages (42 Component Mill) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.brand_studio`
- **Table:** `bellum_brand_studio`
- **Primary Record:** `BrandAsset`
- **Secondary Record:** `CreativeBrief`
- **Reference Label:** Record Ref
- **Accountable Owner Label:** Accountable Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Resolved

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-B` — WF-B · Digital Asset Management (DAM) & Brand Systems
- `Closed` — Closed

### Workflow Codes
- `A`
- `B`

### Declared Views
- `bellum-brand_studio-ledger` — BrandAsset Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `market-square`
- **63 The Campaign Stage** (`campaign-stage`, II — The Business)
- **42 The Component Mill** (`component-mill`, I — The Core)
- **66 The Storefront Pier** (`storefront-pier`, II — The Business)

### Reference Ecosystems
- Bynder
- Frontify
- Brandfolder

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- BrandAsset workspace
- CreativeBrief workspace
- MediaLicense workspace
- StyleGuide workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
