# World 32 — The Portfolio Bridge

> **World ID:** `world-32` · **Slug:** `portfolio-bridge` · **Continent:** I — The Core · **Functional Domain:** Program & Portfolio PPM

---

## Core Specification

- **World ID:** `world-32`
- **World Name:** The Portfolio Bridge
- **Continent:** I — The Core
- **Functional Domain:** Program & Portfolio PPM
- **Enterprise Discipline:** Project Portfolio Management (PPM)
- **Parent World:** `mission-yard`
- **Planned Route:** `/world/portfolio-bridge`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Cross-program coordination bridge tracking critical paths, milestone dependencies, risk heatmaps, and delivery timelines across teams.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Map multi-team program dependencies and critical-path milestones
- Monitor delivery health across concurrent initiatives
- Escalate schedule slippage and scope trade-offs to leadership

### Owned Business Entities
- `ProgramPortfolio`
- `MilestoneGate`
- `DependencyLink`
- `DeliveryRisk`

### Core Operations
- Map multi-team program dependencies and critical-path milestones
- Monitor delivery health across concurrent initiatives
- Escalate schedule slippage and scope trade-offs to leadership

### Supporting Capabilities
- event-bus
- analytics-telemetry
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, analytics-telemetry, notifications-inbox
- **Inbound Relationships:** `mission-yard`, `sprint-yard`, `capacity-dock`, `strategy-hall`
- **Outbound Relationships:** `mission-yard`, `sprint-yard`, `capacity-dock`, `strategy-hall`
- **Shared Nexus Services:** event-bus, analytics-telemetry, notifications-inbox

### Explicit Exclusions
- Detailed code reviews (34 Repo Vault)
- Financial GL consolidation (55 General Ledger)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Portfolio Bridge strictly to ProgramPortfolio, MilestoneGate, DependencyLink, DeliveryRisk and leaving Detailed code reviews (34 Repo Vault) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.portfolio_bridge`
- **Table:** `bellum_portfolio_bridge`
- **Primary Record:** `ProgramPortfolio`
- **Secondary Record:** `MilestoneGate`
- **Reference Label:** Record / Program Ref
- **Accountable Owner Label:** People Lead
- **Measure Label:** Participants / Units (integer)
- **Advance Action:** Advance Cycle
- **Resolution Action:** Mark Completed

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-G` — WF-G · Project Portfolio Management (PPM)
- `Closed` — Closed

### Workflow Codes
- `A`
- `G`

### Declared Views
- `bellum-portfolio_bridge-ledger` — ProgramPortfolio Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `mission-yard`
- **31 The Sprint Yard** (`sprint-yard`, I — The Core)
- **33 The Capacity Dock** (`capacity-dock`, I — The Core)
- **28 The Strategy Hall** (`strategy-hall`, I — The Core)

### Reference Ecosystems
- ServiceNow SPM
- Planview
- Atlassian Jira Align

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ProgramPortfolio workspace
- MilestoneGate workspace
- DependencyLink workspace
- DeliveryRisk workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
