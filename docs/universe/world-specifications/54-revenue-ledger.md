# World 54 — The Revenue Ledger

> **World ID:** `world-54` · **Slug:** `revenue-ledger` · **Continent:** II — The Business · **Functional Domain:** Sales Forecasting & Commissions

---

## Core Specification

- **World ID:** `world-54`
- **World Name:** The Revenue Ledger
- **Continent:** II — The Business
- **Functional Domain:** Sales Forecasting & Commissions
- **Enterprise Discipline:** Revenue Operations (RevOps) & Incentive Compensation
- **Parent World:** `exchange`
- **Planned Route:** `/world/revenue-ledger`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Commercial telemetry desk consolidating pipeline commit forecasts, quota attainment, win/loss analytics, and sales commission splits.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Roll up weekly pipeline commit, best-case, and upside forecasts
- Calculate rep attainment, accelerators, and commission payout statements
- Audit pipeline hygiene and stage conversion velocity

### Owned Business Entities
- `ForecastSnapshot`
- `QuotaPlan`
- `CommissionStatement`
- `WinLossRecord`

### Core Operations
- Roll up weekly pipeline commit, best-case, and upside forecasts
- Calculate rep attainment, accelerators, and commission payout statements
- Audit pipeline hygiene and stage conversion velocity

### Supporting Capabilities
- analytics-telemetry
- audit-governance
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, audit-governance, event-bus
- **Inbound Relationships:** `exchange`, `deal-desk`, `fpa-vault`, `payroll-mint`
- **Outbound Relationships:** `exchange`, `deal-desk`, `fpa-vault`, `payroll-mint`
- **Shared Nexus Services:** analytics-telemetry, audit-governance, event-bus

### Explicit Exclusions
- Payroll tax disbursement (61 Payroll Mint)
- GAAP revenue recognition journals (55 General Ledger)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Revenue Ledger strictly to ForecastSnapshot, QuotaPlan, CommissionStatement, WinLossRecord and leaving Payroll tax disbursement (61 Payroll Mint) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.revenue_ledger`
- **Table:** `bellum_revenue_ledger`
- **Primary Record:** `ForecastSnapshot`
- **Secondary Record:** `QuotaPlan`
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
- `bellum-revenue_ledger-ledger` — ForecastSnapshot Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `exchange`
- **53 The Deal Desk** (`deal-desk`, II — The Business)
- **57 The FP&A Vault** (`fpa-vault`, II — The Business)
- **61 The Payroll Mint** (`payroll-mint`, II — The Business)

### Reference Ecosystems
- Clari
- CaptivateIQ
- SAP Commissions

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ForecastSnapshot workspace
- QuotaPlan workspace
- CommissionStatement workspace
- WinLossRecord workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
