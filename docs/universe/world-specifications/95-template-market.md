# World 95 — The Template Market

> **World ID:** `world-95` · **Slug:** `template-market` · **Continent:** III — The Frontier · **Functional Domain:** Industry Packs & Workflow Templates

---

## Core Specification

- **World ID:** `world-95`
- **World Name:** The Template Market
- **Continent:** III — The Frontier
- **Functional Domain:** Industry Packs & Workflow Templates
- **Enterprise Discipline:** Solution Blueprints & Vertical Accelerators
- **Parent World:** `bazaar`
- **Planned Route:** `/world/template-market`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Blueprint bazaar distributing turnkey vertical Industry Packs, pre-wired Workflow A–J templates, and starter ORM schema bundles.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Package curated multi-world Industry Packs for 10+ vertical sectors
- Publish cloneable workflow templates, dashboards, and agent starter kits
- Version blueprint migrations cleanly across workspaces

### Owned Business Entities
- `IndustryBlueprint`
- `WorkflowTemplate`
- `SchemaPack`
- `BlueprintInstall`

### Core Operations
- Package curated multi-world Industry Packs for 10+ vertical sectors
- Publish cloneable workflow templates, dashboards, and agent starter kits
- Version blueprint migrations cleanly across workspaces

### Supporting Capabilities
- search-indexing
- document-storage
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** search-indexing, document-storage, event-bus
- **Inbound Relationships:** `bazaar`, `extension-exchange`, `process-weaver`, `academy`
- **Outbound Relationships:** `bazaar`, `extension-exchange`, `process-weaver`, `academy`
- **Shared Nexus Services:** search-indexing, document-storage, event-bus

### Explicit Exclusions
- Executable third-party code plugins (94 Extension Exchange)
- Internal employee SOP wikis (49 Wiki Commons)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Template Market strictly to IndustryBlueprint, WorkflowTemplate, SchemaPack, BlueprintInstall and leaving Executable third-party code plugins (94 Extension Exchange) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.template_market`
- **Table:** `bellum_template_market`
- **Primary Record:** `IndustryBlueprint`
- **Secondary Record:** `WorkflowTemplate`
- **Reference Label:** Record Ref
- **Accountable Owner Label:** Accountable Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Resolved

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `J`

### Declared Views
- `bellum-template_market-ledger` — IndustryBlueprint Ledger (list, grouped by stage)
- `bellum-j-board` — Workflow J Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `bazaar`
- **94 The Extension Exchange** (`extension-exchange`, III — The Frontier)
- **44 The Process Weaver** (`process-weaver`, I — The Core)
- `academy`

### Reference Ecosystems
- Odoo Industry Packs
- ServiceNow Store
- Notion Templates

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- IndustryBlueprint workspace
- WorkflowTemplate workspace
- SchemaPack workspace
- BlueprintInstall workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
