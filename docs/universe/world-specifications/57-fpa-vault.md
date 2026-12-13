# World 57 — The FP&A Vault

> **World ID:** `world-57` · **Slug:** `fpa-vault` · **Continent:** II — The Business · **Functional Domain:** Budgeting, Forecasting & Cashflow

---

## Core Specification

- **World ID:** `world-57`
- **World Name:** The FP&A Vault
- **Continent:** II — The Business
- **Functional Domain:** Budgeting, Forecasting & Cashflow
- **Enterprise Discipline:** Financial Planning & Analysis (FP&A)
- **Parent World:** `treasury`
- **Planned Route:** `/world/fpa-vault`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Strategic finance studio building departmental budgets, rolling 13-week cash forecasts, headcount cost models, and variance reviews.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Construct annual operating plans and rolling budget-vs-actual models
- Monitor cash runway, treasury liquidity, and FX exposure
- Evaluate unit economics and gross margin across Worlds and product lines

### Owned Business Entities
- `OperatingBudget`
- `CashForecast`
- `VarianceReport`
- `CostCenter`

### Core Operations
- Construct annual operating plans and rolling budget-vs-actual models
- Monitor cash runway, treasury liquidity, and FX exposure
- Evaluate unit economics and gross margin across Worlds and product lines

### Supporting Capabilities
- analytics-telemetry
- document-storage
- identity-access

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, document-storage, identity-access
- **Inbound Relationships:** `treasury`, `general-ledger`, `strategy-hall`, `forecast-dome`
- **Outbound Relationships:** `treasury`, `general-ledger`, `strategy-hall`, `forecast-dome`
- **Shared Nexus Services:** analytics-telemetry, document-storage, identity-access

### Explicit Exclusions
- Statutory journal posting (55 General Ledger)
- Sales quota splits (54 Revenue Ledger)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The FP&A Vault strictly to OperatingBudget, CashForecast, VarianceReport, CostCenter and leaving Statutory journal posting (55 General Ledger) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.fpa_vault`
- **Table:** `bellum_fpa_vault`
- **Primary Record:** `OperatingBudget`
- **Secondary Record:** `CashForecast`
- **Reference Label:** Record Ref
- **Accountable Owner Label:** Accountable Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Resolved

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Financial Planning & Analysis (FP&A)
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`

### Declared Views
- `bellum-fpa_vault-ledger` — OperatingBudget Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `treasury`
- **55 The General Ledger** (`general-ledger`, II — The Business)
- **28 The Strategy Hall** (`strategy-hall`, I — The Core)
- **80 The Forecast Dome** (`forecast-dome`, III — The Frontier)

### Reference Ecosystems
- Anaplan
- Adaptive Planning
- SAP Analytics Cloud

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- OperatingBudget workspace
- CashForecast workspace
- VarianceReport workspace
- CostCenter workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
