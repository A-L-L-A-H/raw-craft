# World 60 — The Onboarding Hall

> **World ID:** `world-60` · **Slug:** `onboarding-hall` · **Continent:** II — The Business · **Functional Domain:** Core HRIS & Employee Lifecycle

---

## Core Specification

- **World ID:** `world-60`
- **World Name:** The Onboarding Hall
- **Continent:** II — The Business
- **Functional Domain:** Core HRIS & Employee Lifecycle
- **Enterprise Discipline:** Core Human Resource Information System (HRIS)
- **Parent World:** `people-commons`
- **Planned Route:** `/world/onboarding-hall`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** System of record for worker profiles, org reporting lines, Day-1 hardware/SSO provisioning, leave balances, and compliant offboarding.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Maintain authoritative worker directory, contracts, and org hierarchy
- Orchestrate Day-1 onboarding access, equipment, and policy sign-offs
- Manage time-off balances, lifecycle transfers, and offboarding revocation

### Owned Business Entities
- `WorkerProfile`
- `LifecycleChecklist`
- `LeaveRequest`
- `OrgAssignment`

### Core Operations
- Maintain authoritative worker directory, contracts, and org hierarchy
- Orchestrate Day-1 onboarding access, equipment, and policy sign-offs
- Manage time-off balances, lifecycle transfers, and offboarding revocation

### Supporting Capabilities
- identity-access
- audit-governance
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, event-bus
- **Inbound Relationships:** `people-commons`, `talent-harbor`, `payroll-mint`, `identity-keep`, `academy`
- **Outbound Relationships:** `people-commons`, `talent-harbor`, `payroll-mint`, `identity-keep`, `academy`
- **Shared Nexus Services:** identity-access, audit-governance, event-bus

### Explicit Exclusions
- SSO cryptographic identity policies (82 Identity Keep)
- Salary bank disbursements (61 Payroll Mint)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Onboarding Hall strictly to WorkerProfile, LifecycleChecklist, LeaveRequest, OrgAssignment and leaving SSO cryptographic identity policies (82 Identity Keep) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.onboarding_hall`
- **Table:** `bellum_onboarding_hall`
- **Primary Record:** `WorkerProfile`
- **Secondary Record:** `LifecycleChecklist`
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
- `bellum-onboarding_hall-ledger` — WorkerProfile Ledger (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `people-commons`
- **59 The Talent Harbor** (`talent-harbor`, II — The Business)
- **61 The Payroll Mint** (`payroll-mint`, II — The Business)
- **82 The Identity Keep** (`identity-keep`, III — The Frontier)
- `academy`

### Reference Ecosystems
- Workday HCM
- Rippling
- Odoo Employees

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- WorkerProfile workspace
- LifecycleChecklist workspace
- LeaveRequest workspace
- OrgAssignment workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
