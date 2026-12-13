# World 63 — The Campaign Stage

> **World ID:** `world-63` · **Slug:** `campaign-stage` · **Continent:** II — The Business · **Functional Domain:** Omnichannel Campaigns & Lifecycle

---

## Core Specification

- **World ID:** `world-63`
- **World Name:** The Campaign Stage
- **Continent:** II — The Business
- **Functional Domain:** Omnichannel Campaigns & Lifecycle
- **Enterprise Discipline:** Marketing Automation & Demand Generation
- **Parent World:** `market-square`
- **Planned Route:** `/world/campaign-stage`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** High-energy campaign floor orchestrating product launches, email/SMS journeys, field events, and automated lead nurture programs.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Plan and launch multi-channel demand generation and product campaigns
- Run automated lifecycle nurture journeys and event registrations
- Pass marketing-qualified leads seamlessly to Lead Foundry

### Owned Business Entities
- `CampaignPlan`
- `JourneyFlow`
- `EventRegistration`
- `AudienceSegment`

### Core Operations
- Plan and launch multi-channel demand generation and product campaigns
- Run automated lifecycle nurture journeys and event registrations
- Pass marketing-qualified leads seamlessly to Lead Foundry

### Supporting Capabilities
- event-bus
- analytics-telemetry
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, analytics-telemetry, notifications-inbox
- **Inbound Relationships:** `market-square`, `brand-studio`, `attribution-yard`, `lead-foundry`
- **Outbound Relationships:** `market-square`, `brand-studio`, `attribution-yard`, `lead-foundry`
- **Shared Nexus Services:** event-bus, analytics-telemetry, notifications-inbox

### Explicit Exclusions
- Sales quote negotiation (53 Deal Desk)
- Internal employee announcements (77 Broadcast Hall)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Campaign Stage strictly to CampaignPlan, JourneyFlow, EventRegistration, AudienceSegment and leaving Sales quote negotiation (53 Deal Desk) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.campaign_stage`
- **Table:** `bellum_campaign_stage`
- **Primary Record:** `CampaignPlan`
- **Secondary Record:** `JourneyFlow`
- **Reference Label:** Billing Reference
- **Accountable Owner Label:** Billing Owner
- **Measure Label:** Billed Amount (USD) (currency)
- **Advance Action:** Advance Billing
- **Resolution Action:** Mark Billed

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `B`

### Declared Views
- `bellum-campaign_stage-ledger` — CampaignPlan Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `market-square`
- **64 The Brand Studio** (`brand-studio`, II — The Business)
- **65 The Attribution Yard** (`attribution-yard`, II — The Business)
- **52 The Lead Foundry** (`lead-foundry`, II — The Business)

### Reference Ecosystems
- HubSpot Marketing
- Marketo
- Braze

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- CampaignPlan workspace
- JourneyFlow workspace
- EventRegistration workspace
- AudienceSegment workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
