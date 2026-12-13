# World 33 — The Capacity Dock

> **World ID:** `world-33` · **Slug:** `capacity-dock` · **Continent:** I — The Core · **Functional Domain:** Resource & Time Operations

---

## Core Specification

- **World ID:** `world-33`
- **World Name:** The Capacity Dock
- **Continent:** I — The Core
- **Functional Domain:** Resource & Time Operations
- **Enterprise Discipline:** Resource Management & Utilization
- **Parent World:** `mission-yard`
- **Planned Route:** `/world/capacity-dock`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Workforce capacity and time ledger balancing human bandwidth, billable hours, project allocations, and delivery commitments.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Forecast team bandwidth and prevent overallocation across projects
- Capture billable and internal project time entries for costing
- Coordinate staffing requests with HR and Crew District agents

### Owned Business Entities
- `CapacityPlan`
- `ResourceAllocation`
- `TimeEntry`
- `UtilizationReport`

### Core Operations
- Forecast team bandwidth and prevent overallocation across projects
- Capture billable and internal project time entries for costing
- Coordinate staffing requests with HR and Crew District agents

### Supporting Capabilities
- identity-access
- analytics-telemetry
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, analytics-telemetry, event-bus
- **Inbound Relationships:** `mission-yard`, `portfolio-bridge`, `people-commons`, `fpa-vault`
- **Outbound Relationships:** `mission-yard`, `portfolio-bridge`, `people-commons`, `fpa-vault`
- **Shared Nexus Services:** identity-access, analytics-telemetry, event-bus

### Explicit Exclusions
- Payroll disbursement (61 Payroll Mint)
- Recruiting pipelines (59 Talent Harbor)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Capacity Dock strictly to CapacityPlan, ResourceAllocation, TimeEntry, UtilizationReport and leaving Payroll disbursement (61 Payroll Mint) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.capacity_dock`
- **Table:** `bellum_capacity_dock`
- **Primary Record:** `CapacityPlan`
- **Secondary Record:** `ResourceAllocation`
- **Reference Label:** Billing Reference
- **Accountable Owner Label:** Billing Owner
- **Measure Label:** Billed Amount (USD) (currency)
- **Advance Action:** Advance Billing
- **Resolution Action:** Mark Billed

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-D` — WF-D · Resource Management & Utilization
- `Closed` — Closed

### Workflow Codes
- `A`
- `D`

### Declared Views
- `bellum-capacity_dock-ledger` — CapacityPlan Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `mission-yard`
- **32 The Portfolio Bridge** (`portfolio-bridge`, I — The Core)
- `people-commons`
- **57 The FP&A Vault** (`fpa-vault`, II — The Business)

### Reference Ecosystems
- Odoo Timesheets
- Harvest
- ServiceNow Resource Management

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- CapacityPlan workspace
- ResourceAllocation workspace
- TimeEntry workspace
- UtilizationReport workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
