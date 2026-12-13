# World 61 — The Payroll Mint

> **World ID:** `world-61` · **Slug:** `payroll-mint` · **Continent:** II — The Business · **Functional Domain:** Global Payroll, Comp & Benefits

---

## Core Specification

- **World ID:** `world-61`
- **World Name:** The Payroll Mint
- **Continent:** II — The Business
- **Functional Domain:** Global Payroll, Comp & Benefits
- **Enterprise Discipline:** Payroll & Total Rewards Administration
- **Parent World:** `people-commons`
- **Planned Route:** `/world/payroll-mint`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Precision compensation mint running multi-country payroll cycles, statutory withholdings, benefit enrollments, and GL payroll journals.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Execute recurring global payroll runs and contractor payouts
- Administer compensation bands, bonus cycles, and employee benefits
- Post summarized payroll liability journals directly to General Ledger

### Owned Business Entities
- `PayrollRun`
- `CompensationBand`
- `BenefitEnrollment`
- `PayslipRecord`

### Core Operations
- Execute recurring global payroll runs and contractor payouts
- Administer compensation bands, bonus cycles, and employee benefits
- Post summarized payroll liability journals directly to General Ledger

### Supporting Capabilities
- audit-governance
- identity-access
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** audit-governance, identity-access, event-bus
- **Inbound Relationships:** `people-commons`, `onboarding-hall`, `general-ledger`, `revenue-ledger`
- **Outbound Relationships:** `people-commons`, `onboarding-hall`, `general-ledger`, `revenue-ledger`
- **Shared Nexus Services:** audit-governance, identity-access, event-bus

### Explicit Exclusions
- Cap table investor equity governance (30 Capital Desk)
- Company-wide GL close (55 General Ledger)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Payroll Mint strictly to PayrollRun, CompensationBand, BenefitEnrollment, PayslipRecord and leaving Cap table investor equity governance (30 Capital Desk) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.payroll_mint`
- **Table:** `bellum_payroll_mint`
- **Primary Record:** `PayrollRun`
- **Secondary Record:** `CompensationBand`
- **Reference Label:** Payroll Run Ref
- **Accountable Owner Label:** Payroll Owner
- **Measure Label:** Gross Amount (USD) (currency)
- **Advance Action:** Advance Cycle
- **Resolution Action:** Mark Paid

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `D`

### Declared Views
- `bellum-payroll_mint-ledger` — PayrollRun Ledger (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `people-commons`
- **60 The Onboarding Hall** (`onboarding-hall`, II — The Business)
- **55 The General Ledger** (`general-ledger`, II — The Business)
- **54 The Revenue Ledger** (`revenue-ledger`, II — The Business)

### Reference Ecosystems
- Deel
- ADP
- Workday Payroll

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- PayrollRun workspace
- CompensationBand workspace
- BenefitEnrollment workspace
- PayslipRecord workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
