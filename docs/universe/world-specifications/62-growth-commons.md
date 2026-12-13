# World 62 — The Growth Commons

> **World ID:** `world-62` · **Slug:** `growth-commons` · **Continent:** II — The Business · **Functional Domain:** Performance & Career Development

---

## Core Specification

- **World ID:** `world-62`
- **World Name:** The Growth Commons
- **Continent:** II — The Business
- **Functional Domain:** Performance & Career Development
- **Enterprise Discipline:** Talent Performance & Organizational Effectiveness
- **Parent World:** `people-commons`
- **Planned Route:** `/world/growth-commons`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Development commons running performance calibration cycles, 360 feedback, competency matrices, and pulse engagement surveys.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Coordinate quarterly/annual performance reviews and calibrations
- Maintain role competency ladders and individual development plans
- Measure team engagement and retention health indicators

### Owned Business Entities
- `PerformanceCycle`
- `FeedbackRecord`
- `CompetencyLadder`
- `EngagementPulse`

### Core Operations
- Coordinate quarterly/annual performance reviews and calibrations
- Maintain role competency ladders and individual development plans
- Measure team engagement and retention health indicators

### Supporting Capabilities
- identity-access
- analytics-telemetry
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, analytics-telemetry, notifications-inbox
- **Inbound Relationships:** `people-commons`, `onboarding-hall`, `academy`, `headquarters`
- **Outbound Relationships:** `people-commons`, `onboarding-hall`, `academy`, `headquarters`
- **Shared Nexus Services:** identity-access, analytics-telemetry, notifications-inbox

### Explicit Exclusions
- Technical LMS course authoring (96 Certification Hall)
- Candidate ATS screening (59 Talent Harbor)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Growth Commons strictly to PerformanceCycle, FeedbackRecord, CompetencyLadder, EngagementPulse and leaving Technical LMS course authoring (96 Certification Hall) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.growth_commons`
- **Table:** `bellum_growth_commons`
- **Primary Record:** `PerformanceCycle`
- **Secondary Record:** `FeedbackRecord`
- **Reference Label:** Record Ref
- **Accountable Owner Label:** Accountable Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Resolved

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `D`

### Declared Views
- `bellum-growth_commons-ledger` — PerformanceCycle Ledger (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `people-commons`
- **60 The Onboarding Hall** (`onboarding-hall`, II — The Business)
- `academy`
- `headquarters`

### Reference Ecosystems
- Lattice
- SAP SuccessFactors Performance
- Culture Amp

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- PerformanceCycle workspace
- FeedbackRecord workspace
- CompetencyLadder workspace
- EngagementPulse workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
