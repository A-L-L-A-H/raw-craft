# World 31 — The Sprint Yard

> **World ID:** `world-31` · **Slug:** `sprint-yard` · **Continent:** I — The Core · **Functional Domain:** Agile Sprint Execution

---

## Core Specification

- **World ID:** `world-31`
- **World Name:** The Sprint Yard
- **Continent:** I — The Core
- **Functional Domain:** Agile Sprint Execution
- **Enterprise Discipline:** Agile Delivery & Iteration Management
- **Parent World:** `mission-yard`
- **Planned Route:** `/world/sprint-yard`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** High-tempo execution yard managing team backlogs, sprint cycles, story sizing, burndown velocity, and blocker triage.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Run time-boxed sprint planning, standups, and velocity tracking
- Prioritize team backlogs and decompose epics into executable tasks
- Resolve cross-team delivery blockers before release cutoffs

### Owned Business Entities
- `SprintCycle`
- `BacklogItem`
- `VelocityMetric`
- `DeliveryBlocker`

### Core Operations
- Run time-boxed sprint planning, standups, and velocity tracking
- Prioritize team backlogs and decompose epics into executable tasks
- Resolve cross-team delivery blockers before release cutoffs

### Supporting Capabilities
- event-bus
- notifications-inbox
- search-indexing

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, notifications-inbox, search-indexing
- **Inbound Relationships:** `mission-yard`, `portfolio-bridge`, `garage`, `roadmap-loft`
- **Outbound Relationships:** `mission-yard`, `portfolio-bridge`, `garage`, `roadmap-loft`
- **Shared Nexus Services:** event-bus, notifications-inbox, search-indexing

### Explicit Exclusions
- Git source commits (34 Repo Vault)
- Long-range corporate OKRs (28 Strategy Hall)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Sprint Yard strictly to SprintCycle, BacklogItem, VelocityMetric, DeliveryBlocker and leaving Git source commits (34 Repo Vault) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.sprint_yard`
- **Table:** `bellum_sprint_yard`
- **Primary Record:** `SprintCycle`
- **Secondary Record:** `BacklogItem`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-G` — WF-G · Agile Delivery & Iteration Management
- `Closed` — Closed

### Workflow Codes
- `A`
- `G`

### Declared Views
- `bellum-sprint_yard-ledger` — SprintCycle Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `mission-yard`
- **32 The Portfolio Bridge** (`portfolio-bridge`, I — The Core)
- `garage`
- **75 The Roadmap Loft** (`roadmap-loft`, II — The Business)

### Reference Ecosystems
- Atlassian Jira
- Linear
- Azure Boards

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- SprintCycle workspace
- BacklogItem workspace
- VelocityMetric workspace
- DeliveryBlocker workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
