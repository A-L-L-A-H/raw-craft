# World 42 — The Component Mill

> **World ID:** `world-42` · **Slug:** `component-mill` · **Continent:** I — The Core · **Functional Domain:** Design Systems & Internal SDKs

---

## Core Specification

- **World ID:** `world-42`
- **World Name:** The Component Mill
- **Continent:** I — The Core
- **Functional Domain:** Design Systems & Internal SDKs
- **Enterprise Discipline:** Platform Engineering & Internal Developer Kits
- **Parent World:** `workshop`
- **Planned Route:** `/world/component-mill`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Craftsmanship floor maintaining shared UI component libraries, design tokens, internal SDK packages, and golden service scaffolds.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Publish versioned UI primitives, accessibility specs, and design tokens
- Maintain internal CLI scaffolds and golden-path service templates
- Track adoption and deprecation of shared libraries across teams

### Owned Business Entities
- `ComponentSpec`
- `TokenBundle`
- `ServiceScaffold`
- `PackageRelease`

### Core Operations
- Publish versioned UI primitives, accessibility specs, and design tokens
- Maintain internal CLI scaffolds and golden-path service templates
- Track adoption and deprecation of shared libraries across teams

### Supporting Capabilities
- document-storage
- search-indexing
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** document-storage, search-indexing, event-bus
- **Inbound Relationships:** `workshop`, `sandbox-loft`, `brand-studio`, `product-foundry`
- **Outbound Relationships:** `workshop`, `sandbox-loft`, `brand-studio`, `product-foundry`
- **Shared Nexus Services:** document-storage, search-indexing, event-bus

### Explicit Exclusions
- Marketing creative assets (64 Brand Studio)
- External third-party app store (94 Extension Exchange)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Component Mill strictly to ComponentSpec, TokenBundle, ServiceScaffold, PackageRelease and leaving Marketing creative assets (64 Brand Studio) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.component_mill`
- **Table:** `bellum_component_mill`
- **Primary Record:** `ComponentSpec`
- **Secondary Record:** `TokenBundle`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-G` — WF-G · Platform Engineering & Internal Developer Kits
- `Closed` — Closed

### Workflow Codes
- `A`
- `G`

### Declared Views
- `bellum-component_mill-ledger` — ComponentSpec Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `workshop`
- **41 The Sandbox Loft** (`sandbox-loft`, I — The Core)
- **64 The Brand Studio** (`brand-studio`, II — The Business)
- `product-foundry`

### Reference Ecosystems
- Storybook
- Backstage
- Figma Tokens

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ComponentSpec workspace
- TokenBundle workspace
- ServiceScaffold workspace
- PackageRelease workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
