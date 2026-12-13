# World 28 — The Strategy Hall

> **World ID:** `world-28` · **Slug:** `strategy-hall` · **Continent:** I — The Core · **Functional Domain:** Corporate Strategy & OKRs

---

## Core Specification

- **World ID:** `world-28`
- **World Name:** The Strategy Hall
- **Continent:** I — The Core
- **Functional Domain:** Corporate Strategy & OKRs
- **Enterprise Discipline:** Enterprise Strategy & Portfolio Governance
- **Parent World:** `headquarters`
- **Planned Route:** `/world/strategy-hall`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Multi-year strategic planning chambers aligning company-wide OKRs, strategic bets, and capital allocation across all three continents.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Define annual and multi-year strategic pillars and measurable OKRs
- Score cross-continent strategic initiatives against operating capacity
- Publish quarterly executive alignment briefs to all 27 primary domains

### Owned Business Entities
- `StrategicPillar`
- `CompanyOKR`
- `StrategicInitiative`
- `QuarterlyReview`

### Core Operations
- Define annual and multi-year strategic pillars and measurable OKRs
- Score cross-continent strategic initiatives against operating capacity
- Publish quarterly executive alignment briefs to all 27 primary domains

### Supporting Capabilities
- identity-access
- analytics-telemetry
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, analytics-telemetry, audit-governance
- **Inbound Relationships:** `headquarters`, `boardroom`, `portfolio-bridge`, `fpa-vault`
- **Outbound Relationships:** `headquarters`, `boardroom`, `portfolio-bridge`, `fpa-vault`
- **Shared Nexus Services:** identity-access, analytics-telemetry, audit-governance

### Explicit Exclusions
- Day-to-day sprint execution (02 Mission Yard)
- General Ledger accounting (55 General Ledger)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Strategy Hall strictly to StrategicPillar, CompanyOKR, StrategicInitiative, QuarterlyReview and leaving Day-to-day sprint execution (02 Mission Yard) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.strategy_hall`
- **Table:** `bellum_strategy_hall`
- **Primary Record:** `StrategicPillar`
- **Secondary Record:** `CompanyOKR`
- **Reference Label:** Objective / Pillar Ref
- **Accountable Owner Label:** Executive Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Ratified

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-H` — WF-H · Enterprise Strategy & Portfolio Governance
- `Closed` — Closed

### Workflow Codes
- `A`
- `H`

### Declared Views
- `bellum-strategy_hall-ledger` — StrategicPillar Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `headquarters`
- **29 The Boardroom** (`boardroom`, I — The Core)
- **32 The Portfolio Bridge** (`portfolio-bridge`, I — The Core)
- **57 The FP&A Vault** (`fpa-vault`, II — The Business)

### Reference Ecosystems
- SAP Strategy Management
- Atlassian Focus
- Workiva

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- StrategicPillar workspace
- CompanyOKR workspace
- StrategicInitiative workspace
- QuarterlyReview workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
