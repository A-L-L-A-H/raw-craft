# World 55 — The General Ledger

> **World ID:** `world-55` · **Slug:** `general-ledger` · **Continent:** II — The Business · **Functional Domain:** Core Accounting & Period Close

---

## Core Specification

- **World ID:** `world-55`
- **World Name:** The General Ledger
- **Continent:** II — The Business
- **Functional Domain:** Core Accounting & Period Close
- **Enterprise Discipline:** Financial Accounting (FI / GL)
- **Parent World:** `treasury`
- **Planned Route:** `/world/general-ledger`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Immutable double-entry accounting vault governing the chart of accounts, journal postings, intercompany eliminations, and monthly close.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Maintain multi-currency chart of accounts and balanced journal entries
- Execute bank reconciliations, accruals, and period-end close checklists
- Produce auditable income statements, balance sheets, and cash-flow statements

### Owned Business Entities
- `AccountCode`
- `JournalEntry`
- `ClosePeriod`
- `TrialBalance`

### Core Operations
- Maintain multi-currency chart of accounts and balanced journal entries
- Execute bank reconciliations, accruals, and period-end close checklists
- Produce auditable income statements, balance sheets, and cash-flow statements

### Supporting Capabilities
- audit-governance
- identity-access
- analytics-telemetry

### Data Dependencies & Relationships
- **Data Dependencies:** audit-governance, identity-access, analytics-telemetry
- **Inbound Relationships:** `treasury`, `billing-mint`, `fpa-vault`, `tax-bureau`
- **Outbound Relationships:** `treasury`, `billing-mint`, `fpa-vault`, `tax-bureau`
- **Shared Nexus Services:** audit-governance, identity-access, analytics-telemetry

### Explicit Exclusions
- Customer quote negotiation (53 Deal Desk)
- Operational budget scenario modeling (57 FP&A Vault)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The General Ledger strictly to AccountCode, JournalEntry, ClosePeriod, TrialBalance and leaving Customer quote negotiation (53 Deal Desk) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.general_ledger`
- **Table:** `bellum_general_ledger`
- **Primary Record:** `AccountCode`
- **Secondary Record:** `JournalEntry`
- **Reference Label:** Account / Deal Ref
- **Accountable Owner Label:** Commercial Lead
- **Measure Label:** Deal Value (USD) (currency)
- **Advance Action:** Advance Pipeline
- **Resolution Action:** Mark Won

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Financial Accounting (FI / GL)
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`

### Declared Views
- `bellum-general_ledger-ledger` — AccountCode Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `treasury`
- **56 The Billing Mint** (`billing-mint`, II — The Business)
- **57 The FP&A Vault** (`fpa-vault`, II — The Business)
- **58 The Tax Bureau** (`tax-bureau`, II — The Business)

### Reference Ecosystems
- SAP S/4HANA FI
- NetSuite
- Odoo Accounting

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- AccountCode workspace
- JournalEntry workspace
- ClosePeriod workspace
- TrialBalance workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
