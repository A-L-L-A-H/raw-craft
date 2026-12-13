# World 59 — The Talent Harbor

> **World ID:** `world-59` · **Slug:** `talent-harbor` · **Continent:** II — The Business · **Functional Domain:** Recruiting & ATS Pipelines

---

## Core Specification

- **World ID:** `world-59`
- **World Name:** The Talent Harbor
- **Continent:** II — The Business
- **Functional Domain:** Recruiting & ATS Pipelines
- **Enterprise Discipline:** Talent Acquisition (ATS)
- **Parent World:** `people-commons`
- **Planned Route:** `/world/talent-harbor`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Hiring dock managing headcount requisitions, candidate pipelines, structured interview scorecards, and offer letter approvals.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Track open job requisitions tied to approved headcount budgets
- Run structured interview panels, rubrics, and candidate feedback
- Issue approved offer packages and trigger onboarding handoffs

### Owned Business Entities
- `JobRequisition`
- `CandidateProfile`
- `InterviewScorecard`
- `OfferLetter`

### Core Operations
- Track open job requisitions tied to approved headcount budgets
- Run structured interview panels, rubrics, and candidate feedback
- Issue approved offer packages and trigger onboarding handoffs

### Supporting Capabilities
- identity-access
- notifications-inbox
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, notifications-inbox, event-bus
- **Inbound Relationships:** `people-commons`, `onboarding-hall`, `fpa-vault`, `mission-yard`
- **Outbound Relationships:** `people-commons`, `onboarding-hall`, `fpa-vault`, `mission-yard`
- **Shared Nexus Services:** identity-access, notifications-inbox, event-bus

### Explicit Exclusions
- Active employee payroll (61 Payroll Mint)
- AI agent blueprint hiring (37 Agent Foundry)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Talent Harbor strictly to JobRequisition, CandidateProfile, InterviewScorecard, OfferLetter and leaving Active employee payroll (61 Payroll Mint) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.talent_harbor`
- **Table:** `bellum_talent_harbor`
- **Primary Record:** `JobRequisition`
- **Secondary Record:** `CandidateProfile`
- **Reference Label:** Record / Program Ref
- **Accountable Owner Label:** People Lead
- **Measure Label:** Participants / Units (integer)
- **Advance Action:** Advance Cycle
- **Resolution Action:** Mark Completed

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `D`

### Declared Views
- `bellum-talent_harbor-ledger` — JobRequisition Ledger (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `people-commons`
- **60 The Onboarding Hall** (`onboarding-hall`, II — The Business)
- **57 The FP&A Vault** (`fpa-vault`, II — The Business)
- `mission-yard`

### Reference Ecosystems
- Greenhouse
- Lever
- Workday Recruiting

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- JobRequisition workspace
- CandidateProfile workspace
- InterviewScorecard workspace
- OfferLetter workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
