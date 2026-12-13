# World 98 — The Patent Forge

> **World ID:** `world-98` · **Slug:** `patent-forge` · **Continent:** III — The Frontier · **Functional Domain:** Invention Disclosures & Tech Transfer

---

## Core Specification

- **World ID:** `world-98`
- **World Name:** The Patent Forge
- **Continent:** III — The Frontier
- **Functional Domain:** Invention Disclosures & Tech Transfer
- **Enterprise Discipline:** R&D Portfolio & Intellectual Property Pipeline
- **Parent World:** `research-lab`
- **Planned Route:** `/world/patent-forge`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Innovation transfer studio capturing invention disclosures, prior-art reviews, research grant milestones, and commercialization pipelines.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Capture inventor disclosures and run technical prior-art assessments
- Manage R&D tax-credit documentation and external research grants
- Hand off approved patent applications to Privacy Court for legal filing

### Owned Business Entities
- `InventionDisclosure`
- `PriorArtReview`
- `ResearchGrant`
- `TechTransferPlan`

### Core Operations
- Capture inventor disclosures and run technical prior-art assessments
- Manage R&D tax-credit documentation and external research grants
- Hand off approved patent applications to Privacy Court for legal filing

### Supporting Capabilities
- document-storage
- audit-governance
- search-indexing

### Data Dependencies & Relationships
- **Data Dependencies:** document-storage, audit-governance, search-indexing
- **Inbound Relationships:** `research-lab`, `experiment-chamber`, `privacy-court`, `strategy-hall`
- **Outbound Relationships:** `research-lab`, `experiment-chamber`, `privacy-court`, `strategy-hall`
- **Shared Nexus Services:** document-storage, audit-governance, search-indexing

### Explicit Exclusions
- Formal statutory trademark/legal prosecution (93 Privacy Court)
- Corporate tax return filing (58 Tax Bureau)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Patent Forge strictly to InventionDisclosure, PriorArtReview, ResearchGrant, TechTransferPlan and leaving Formal statutory trademark/legal prosecution (93 Privacy Court) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.patent_forge`
- **Table:** `bellum_patent_forge`
- **Primary Record:** `InventionDisclosure`
- **Secondary Record:** `PriorArtReview`
- **Reference Label:** Objective / Pillar Ref
- **Accountable Owner Label:** Executive Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Ratified

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-H` — WF-H · R&D Portfolio & Intellectual Property Pipeline
- `Closed` — Closed

### Workflow Codes
- `A`
- `H`

### Declared Views
- `bellum-patent_forge-ledger` — InventionDisclosure Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `research-lab`
- **97 The Experiment Chamber** (`experiment-chamber`, III — The Frontier)
- **93 The Privacy Court** (`privacy-court`, III — The Frontier)
- **28 The Strategy Hall** (`strategy-hall`, I — The Core)

### Reference Ecosystems
- Anaqua
- CPA Global
- PatSnap

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- InventionDisclosure workspace
- PriorArtReview workspace
- ResearchGrant workspace
- TechTransferPlan workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
