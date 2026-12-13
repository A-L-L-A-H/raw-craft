# World 69 — The Ticket Desk

> **World ID:** `world-69` · **Slug:** `ticket-desk` · **Continent:** II — The Business · **Functional Domain:** Omnichannel Case & SLA Desk

---

## Core Specification

- **World ID:** `world-69`
- **World Name:** The Ticket Desk
- **Continent:** II — The Business
- **Functional Domain:** Omnichannel Case & SLA Desk
- **Enterprise Discipline:** Customer Service Management (CSM / ITSM)
- **Parent World:** `service-quarter`
- **Planned Route:** `/world/ticket-desk`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Frontline support desk triaging omnichannel customer cases, enforcing response SLAs, and escalating engineering defects.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Unify email, chat, phone, and portal cases into SLA-prioritized queues
- Link recurring customer incidents to engineering defects or outages
- Measure CSAT, first-response time, and resolution throughput

### Owned Business Entities
- `SupportCase`
- `SlaTimer`
- `EscalationRule`
- `CsatSurvey`

### Core Operations
- Unify email, chat, phone, and portal cases into SLA-prioritized queues
- Link recurring customer incidents to engineering defects or outages
- Measure CSAT, first-response time, and resolution throughput

### Supporting Capabilities
- notifications-inbox
- search-indexing
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** notifications-inbox, search-indexing, event-bus
- **Inbound Relationships:** `service-quarter`, `field-dispatch`, `success-lounge`, `wiki-commons`, `order-wharf`
- **Outbound Relationships:** `service-quarter`, `field-dispatch`, `success-lounge`, `wiki-commons`, `order-wharf`
- **Shared Nexus Services:** notifications-inbox, search-indexing, event-bus

### Explicit Exclusions
- On-site technician van routing (70 Field Dispatch)
- Internal cloud SRE alerts (88 AIOps Deck)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Ticket Desk strictly to SupportCase, SlaTimer, EscalationRule, CsatSurvey and leaving On-site technician van routing (70 Field Dispatch) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.ticket_desk`
- **Table:** `bellum_ticket_desk`
- **Primary Record:** `SupportCase`
- **Secondary Record:** `SlaTimer`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `E`

### Declared Views
- `bellum-ticket_desk-ledger` — SupportCase Ledger (list, grouped by stage)
- `bellum-e-board` — Workflow E Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `service-quarter`
- **70 The Field Dispatch** (`field-dispatch`, II — The Business)
- **71 The Success Lounge** (`success-lounge`, II — The Business)
- **49 The Wiki Commons** (`wiki-commons`, I — The Core)
- **67 The Order Wharf** (`order-wharf`, II — The Business)

### Reference Ecosystems
- ServiceNow CSM
- Zendesk
- Jira Service Management

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- SupportCase workspace
- SlaTimer workspace
- EscalationRule workspace
- CsatSurvey workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
