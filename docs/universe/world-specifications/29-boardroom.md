# World 29 — The Boardroom

> **World ID:** `world-29` · **Slug:** `boardroom` · **Continent:** I — The Core · **Functional Domain:** Executive & Entity Governance

---

## Core Specification

- **World ID:** `world-29`
- **World Name:** The Boardroom
- **Continent:** I — The Core
- **Functional Domain:** Executive & Entity Governance
- **Enterprise Discipline:** Corporate Governance & Multi-Entity Structure
- **Parent World:** `headquarters`
- **Planned Route:** `/world/boardroom`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Executive governance chamber managing legal subsidiaries, board resolutions, fiduciary minutes, and multi-entity organizational charts.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Maintain multi-entity corporate hierarchy and subsidiary charters
- Prepare board packets, resolutions, and fiduciary voting records
- Coordinate cross-functional executive operating cadences

### Owned Business Entities
- `LegalEntity`
- `BoardResolution`
- `ExecutiveMeeting`
- `CharterPolicy`

### Core Operations
- Maintain multi-entity corporate hierarchy and subsidiary charters
- Prepare board packets, resolutions, and fiduciary voting records
- Coordinate cross-functional executive operating cadences

### Supporting Capabilities
- identity-access
- audit-governance
- document-storage

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, document-storage
- **Inbound Relationships:** `headquarters`, `strategy-hall`, `capital-desk`, `legal-hall`
- **Outbound Relationships:** `headquarters`, `strategy-hall`, `capital-desk`, `legal-hall`
- **Shared Nexus Services:** identity-access, audit-governance, document-storage

### Explicit Exclusions
- Contract redlining (92 Contract Chambers)
- Statutory tax filings (58 Tax Bureau)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Boardroom strictly to LegalEntity, BoardResolution, ExecutiveMeeting, CharterPolicy and leaving Contract redlining (92 Contract Chambers) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.boardroom`
- **Table:** `bellum_boardroom`
- **Primary Record:** `LegalEntity`
- **Secondary Record:** `BoardResolution`
- **Reference Label:** Matter / Control Ref
- **Accountable Owner Label:** Governance Lead
- **Measure Label:** Controls / Risk Score (integer)
- **Advance Action:** Advance Control
- **Resolution Action:** Mark Certified

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `H`

### Declared Views
- `bellum-boardroom-ledger` — LegalEntity Ledger (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `headquarters`
- **28 The Strategy Hall** (`strategy-hall`, I — The Core)
- **30 The Capital Desk** (`capital-desk`, I — The Core)
- `legal-hall`

### Reference Ecosystems
- Diligent
- SAP Group Reporting
- Odoo Multi-Company

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- LegalEntity workspace
- BoardResolution workspace
- ExecutiveMeeting workspace
- CharterPolicy workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
