# World 77 — The Broadcast Hall

> **World ID:** `world-77` · **Slug:** `broadcast-hall` · **Continent:** II — The Business · **Functional Domain:** Internal Comms & Townhalls

---

## Core Specification

- **World ID:** `world-77`
- **World Name:** The Broadcast Hall
- **Continent:** II — The Business
- **Functional Domain:** Internal Comms & Townhalls
- **Enterprise Discipline:** Enterprise Internal Communications
- **Parent World:** `town-square`
- **Planned Route:** `/world/broadcast-hall`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Public square amphitheater orchestrating company-wide announcements, all-hands recordings, read-receipt broadcasts, and cross-world digests.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Publish executive broadcasts and continent-wide operational updates
- Archive townhall Q&A sessions and track mandatory read acknowledgments
- Route structured cross-world digest summaries without notification fatigue

### Owned Business Entities
- `BroadcastPost`
- `TownhallSession`
- `ReadReceipt`
- `ChannelDigest`

### Core Operations
- Publish executive broadcasts and continent-wide operational updates
- Archive townhall Q&A sessions and track mandatory read acknowledgments
- Route structured cross-world digest summaries without notification fatigue

### Supporting Capabilities
- notifications-inbox
- search-indexing
- identity-access

### Data Dependencies & Relationships
- **Data Dependencies:** notifications-inbox, search-indexing, identity-access
- **Inbound Relationships:** `town-square`, `headquarters`, `people-commons`, `wiki-commons`
- **Outbound Relationships:** `town-square`, `headquarters`, `people-commons`, `wiki-commons`
- **Shared Nexus Services:** notifications-inbox, search-indexing, identity-access

### Explicit Exclusions
- External customer marketing blasts (63 Campaign Stage)
- Permanent SOP wiki archives (49 Wiki Commons)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Broadcast Hall strictly to BroadcastPost, TownhallSession, ReadReceipt, ChannelDigest and leaving External customer marketing blasts (63 Campaign Stage) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.broadcast_hall`
- **Table:** `bellum_broadcast_hall`
- **Primary Record:** `BroadcastPost`
- **Secondary Record:** `TownhallSession`
- **Reference Label:** Journal / Entry Ref
- **Accountable Owner Label:** Controller
- **Measure Label:** Amount (USD) (currency)
- **Advance Action:** Advance Close
- **Resolution Action:** Mark Settled

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `D`

### Declared Views
- `bellum-broadcast_hall-ledger` — BroadcastPost Ledger (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `town-square`
- `headquarters`
- `people-commons`
- **49 The Wiki Commons** (`wiki-commons`, I — The Core)

### Reference Ecosystems
- Slack Enterprise Grid
- Microsoft Viva Engage
- Loom

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- BroadcastPost workspace
- TownhallSession workspace
- ReadReceipt workspace
- ChannelDigest workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
