# World 96 — The Certification Hall

> **World ID:** `world-96` · **Slug:** `certification-hall` · **Continent:** III — The Frontier · **Functional Domain:** LMS, Enablement & Operator Credentials

---

## Core Specification

- **World ID:** `world-96`
- **World Name:** The Certification Hall
- **Continent:** III — The Frontier
- **Functional Domain:** LMS, Enablement & Operator Credentials
- **Enterprise Discipline:** Learning Management System (LMS) & Enablement
- **Parent World:** `academy`
- **Planned Route:** `/world/certification-hall`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Interactive training hall delivering role-based learning paths, hands-on sandbox labs, compliance training, and verifiable skill credentials.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Author structured courses and interactive sandbox labs for every World
- Track mandatory compliance completions and partner certifications
- Issue verifiable operator badges linked to People Commons profiles

### Owned Business Entities
- `LearningTrack`
- `CourseEnrollment`
- `LabAssessment`
- `OperatorCredential`

### Core Operations
- Author structured courses and interactive sandbox labs for every World
- Track mandatory compliance completions and partner certifications
- Issue verifiable operator badges linked to People Commons profiles

### Supporting Capabilities
- identity-access
- analytics-telemetry
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, analytics-telemetry, notifications-inbox
- **Inbound Relationships:** `academy`, `onboarding-hall`, `growth-commons`, `partner-portal`
- **Outbound Relationships:** `academy`, `onboarding-hall`, `growth-commons`, `partner-portal`
- **Shared Nexus Services:** identity-access, analytics-telemetry, notifications-inbox

### Explicit Exclusions
- Performance calibration ratings (62 Growth Commons)
- Static reference wiki pages (49 Wiki Commons)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Certification Hall strictly to LearningTrack, CourseEnrollment, LabAssessment, OperatorCredential and leaving Performance calibration ratings (62 Growth Commons) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.certification_hall`
- **Table:** `bellum_certification_hall`
- **Primary Record:** `LearningTrack`
- **Secondary Record:** `CourseEnrollment`
- **Reference Label:** Record Ref
- **Accountable Owner Label:** Accountable Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Resolved

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-J` — WF-J · Learning Management System (LMS) & Enablement
- `Closed` — Closed

### Workflow Codes
- `D`
- `J`

### Declared Views
- `bellum-certification_hall-ledger` — LearningTrack Ledger (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)
- `bellum-j-board` — Workflow J Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `academy`
- **60 The Onboarding Hall** (`onboarding-hall`, II — The Business)
- **62 The Growth Commons** (`growth-commons`, II — The Business)
- **99 The Partner Portal** (`partner-portal`, III — The Frontier)

### Reference Ecosystems
- Salesforce Trailhead
- Docebo
- Workday Learning

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- LearningTrack workspace
- CourseEnrollment workspace
- LabAssessment workspace
- OperatorCredential workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
