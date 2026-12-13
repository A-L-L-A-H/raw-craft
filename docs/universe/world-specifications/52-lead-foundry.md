# World 52 — The Lead Foundry

> **World ID:** `world-52` · **Slug:** `lead-foundry` · **Continent:** II — The Business · **Functional Domain:** Prospecting & Lead Routing

---

## Core Specification

- **World ID:** `world-52`
- **World Name:** The Lead Foundry
- **Continent:** II — The Business
- **Functional Domain:** Prospecting & Lead Routing
- **Enterprise Discipline:** Lead Management & Outbound CRM
- **Parent World:** `exchange`
- **Planned Route:** `/world/lead-foundry`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** High-velocity intake yard scoring inbound/outbound leads, enriching accounts, assigning sales territories, and running SDR sequences.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Capture, deduplicate, and score MQL/SQL leads from Market Square
- Route qualified accounts across regional and enterprise territories
- Track SDR outreach cadences and discovery meeting conversion

### Owned Business Entities
- `LeadRecord`
- `TerritoryRule`
- `OutboundSequence`
- `QualificationScore`

### Core Operations
- Capture, deduplicate, and score MQL/SQL leads from Market Square
- Route qualified accounts across regional and enterprise territories
- Track SDR outreach cadences and discovery meeting conversion

### Supporting Capabilities
- event-bus
- search-indexing
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, search-indexing, notifications-inbox
- **Inbound Relationships:** `exchange`, `deal-desk`, `campaign-stage`, `attribution-yard`
- **Outbound Relationships:** `exchange`, `deal-desk`, `campaign-stage`, `attribution-yard`
- **Shared Nexus Services:** event-bus, search-indexing, notifications-inbox

### Explicit Exclusions
- Top-of-funnel ad campaigns (63 Campaign Stage)
- Quote pricing approvals (53 Deal Desk)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Lead Foundry strictly to LeadRecord, TerritoryRule, OutboundSequence, QualificationScore and leaving Top-of-funnel ad campaigns (63 Campaign Stage) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.lead_foundry`
- **Table:** `bellum_lead_foundry`
- **Primary Record:** `LeadRecord`
- **Secondary Record:** `TerritoryRule`
- **Reference Label:** Account / Deal Ref
- **Accountable Owner Label:** Commercial Lead
- **Measure Label:** Deal Value (USD) (currency)
- **Advance Action:** Advance Pipeline
- **Resolution Action:** Mark Won

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `B`

### Declared Views
- `bellum-lead_foundry-ledger` — LeadRecord Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `exchange`
- **53 The Deal Desk** (`deal-desk`, II — The Business)
- **63 The Campaign Stage** (`campaign-stage`, II — The Business)
- **65 The Attribution Yard** (`attribution-yard`, II — The Business)

### Reference Ecosystems
- Salesforce Sales Cloud
- HubSpot Sales
- Microsoft Dynamics 365 Sales

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- LeadRecord workspace
- TerritoryRule workspace
- OutboundSequence workspace
- QualificationScore workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
