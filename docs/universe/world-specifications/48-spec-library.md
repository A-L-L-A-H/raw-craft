# World 48 — The Spec Library

> **World ID:** `world-48` · **Slug:** `spec-library` · **Continent:** I — The Core · **Functional Domain:** RFCs, ADRs & Technical Runbooks

---

## Core Specification

- **World ID:** `world-48`
- **World Name:** The Spec Library
- **Continent:** I — The Core
- **Functional Domain:** RFCs, ADRs & Technical Runbooks
- **Enterprise Discipline:** Technical Architecture Documentation
- **Parent World:** `archive`
- **Planned Route:** `/world/spec-library`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Structured vault indexing Architectural Decision Records (ADRs), engineering RFCs, postmortems, and verified incident runbooks.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Govern ADR lifecycle from draft review to accepted/superseded
- Link operational runbooks directly to services and alert rules
- Preserve blameless incident postmortems and corrective actions

### Owned Business Entities
- `DecisionRecord`
- `TechnicalRFC`
- `IncidentRunbook`
- `PostmortemDoc`

### Core Operations
- Govern ADR lifecycle from draft review to accepted/superseded
- Link operational runbooks directly to services and alert rules
- Preserve blameless incident postmortems and corrective actions

### Supporting Capabilities
- search-indexing
- document-storage
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** search-indexing, document-storage, audit-governance
- **Inbound Relationships:** `archive`, `wiki-commons`, `garage`, `aiops-deck`
- **Outbound Relationships:** `archive`, `wiki-commons`, `garage`, `aiops-deck`
- **Shared Nexus Services:** search-indexing, document-storage, audit-governance

### Explicit Exclusions
- Legal contracts (92 Contract Chambers)
- Employee HR handbook (60 Onboarding Hall)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Spec Library strictly to DecisionRecord, TechnicalRFC, IncidentRunbook, PostmortemDoc and leaving Legal contracts (92 Contract Chambers) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.spec_library`
- **Table:** `bellum_spec_library`
- **Primary Record:** `DecisionRecord`
- **Secondary Record:** `TechnicalRFC`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-G` — WF-G · Technical Architecture Documentation
- `WF-I` — WF-I · Technical Architecture Documentation
- `Closed` — Closed

### Workflow Codes
- `A`
- `G`
- `I`

### Declared Views
- `bellum-spec_library-ledger` — DecisionRecord Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `archive`
- **49 The Wiki Commons** (`wiki-commons`, I — The Core)
- `garage`
- **88 The AIOps Deck** (`aiops-deck`, III — The Frontier)

### Reference Ecosystems
- Atlassian Confluence
- Backstage TechDocs
- Notion

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- DecisionRecord workspace
- TechnicalRFC workspace
- IncidentRunbook workspace
- PostmortemDoc workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
