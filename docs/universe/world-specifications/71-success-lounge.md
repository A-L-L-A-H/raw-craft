# World 71 — The Success Lounge

> **World ID:** `world-71` · **Slug:** `success-lounge` · **Continent:** II — The Business · **Functional Domain:** Customer Success & Retention

---

## Core Specification

- **World ID:** `world-71`
- **World Name:** The Success Lounge
- **Continent:** II — The Business
- **Functional Domain:** Customer Success & Retention
- **Enterprise Discipline:** Customer Success Management
- **Parent World:** `service-quarter`
- **Planned Route:** `/world/success-lounge`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Proactive account stewardship lounge monitoring customer health scores, adoption milestones, executive QBRs, and expansion signals.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Track account health composites across usage, tickets, and sentiment
- Run customer onboarding playbooks and quarterly business reviews
- Surface upsell and renewal risks directly to Deal Desk

### Owned Business Entities
- `AccountHealth`
- `SuccessPlaybook`
- `QbrPacket`
- `ChurnRisk`

### Core Operations
- Track account health composites across usage, tickets, and sentiment
- Run customer onboarding playbooks and quarterly business reviews
- Surface upsell and renewal risks directly to Deal Desk

### Supporting Capabilities
- analytics-telemetry
- notifications-inbox
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, notifications-inbox, event-bus
- **Inbound Relationships:** `service-quarter`, `ticket-desk`, `deal-desk`, `academy`
- **Outbound Relationships:** `service-quarter`, `ticket-desk`, `deal-desk`, `academy`
- **Shared Nexus Services:** analytics-telemetry, notifications-inbox, event-bus

### Explicit Exclusions
- Reactive L1 support ticketing (69 Ticket Desk)
- New logo cold prospecting (52 Lead Foundry)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Success Lounge strictly to AccountHealth, SuccessPlaybook, QbrPacket, ChurnRisk and leaving Reactive L1 support ticketing (69 Ticket Desk) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.success_lounge`
- **Table:** `bellum_success_lounge`
- **Primary Record:** `AccountHealth`
- **Secondary Record:** `SuccessPlaybook`
- **Reference Label:** Account / Deal Ref
- **Accountable Owner Label:** Commercial Lead
- **Measure Label:** Deal Value (USD) (currency)
- **Advance Action:** Advance Pipeline
- **Resolution Action:** Mark Won

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-E` — WF-E · Customer Success Management
- `Closed` — Closed

### Workflow Codes
- `B`
- `E`

### Declared Views
- `bellum-success_lounge-ledger` — AccountHealth Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-e-board` — Workflow E Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `service-quarter`
- **69 The Ticket Desk** (`ticket-desk`, II — The Business)
- **53 The Deal Desk** (`deal-desk`, II — The Business)
- `academy`

### Reference Ecosystems
- Gainsight
- Totango
- Planhat

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- AccountHealth workspace
- SuccessPlaybook workspace
- QbrPacket workspace
- ChurnRisk workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
