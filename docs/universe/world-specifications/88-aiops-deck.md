# World 88 — The AIOps Deck

> **World ID:** `world-88` · **Slug:** `aiops-deck` · **Continent:** III — The Frontier · **Functional Domain:** AIOps, CMDB & Self-Healing Ops

---

## Core Specification

- **World ID:** `world-88`
- **World Name:** The AIOps Deck
- **Continent:** III — The Frontier
- **Functional Domain:** AIOps, CMDB & Self-Healing Ops
- **Enterprise Discipline:** IT Operations Management (ITOM / AIOps)
- **Parent World:** `cloudworks`
- **Planned Route:** `/world/aiops-deck`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Telemetry command deck deduplicating infrastructure alerts, mapping CMDB service dependencies, and triggering automated self-healing runbooks.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Correlate logs, metrics, and traces against live CMDB topology
- Suppress alert storms and pinpoint probable root cause automatically
- Trigger verified self-healing remediations or on-call escalations

### Owned Business Entities
- `CmdbServiceNode`
- `CorrelatedIncident`
- `SloBurnAlert`
- `AutoRemediation`

### Core Operations
- Correlate logs, metrics, and traces against live CMDB topology
- Suppress alert storms and pinpoint probable root cause automatically
- Trigger verified self-healing remediations or on-call escalations

### Supporting Capabilities
- event-bus
- analytics-telemetry
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, analytics-telemetry, notifications-inbox
- **Inbound Relationships:** `cloudworks`, `compute-grid`, `secops-watch`, `spec-library`, `inference-meter`
- **Outbound Relationships:** `cloudworks`, `compute-grid`, `secops-watch`, `spec-library`, `inference-meter`
- **Shared Nexus Services:** event-bus, analytics-telemetry, notifications-inbox

### Explicit Exclusions
- External customer support tickets (69 Ticket Desk)
- Security breach forensics (84 SecOps Watch)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The AIOps Deck strictly to CmdbServiceNode, CorrelatedIncident, SloBurnAlert, AutoRemediation and leaving External customer support tickets (69 Ticket Desk) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.aiops_deck`
- **Table:** `bellum_aiops_deck`
- **Primary Record:** `CmdbServiceNode`
- **Secondary Record:** `CorrelatedIncident`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `I`

### Declared Views
- `bellum-aiops_deck-ledger` — CmdbServiceNode Ledger (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `cloudworks`
- **85 The Compute Grid** (`compute-grid`, III — The Frontier)
- **84 The SecOps Watch** (`secops-watch`, III — The Frontier)
- **48 The Spec Library** (`spec-library`, I — The Core)
- **47 The Inference Meter** (`inference-meter`, I — The Core)

### Reference Ecosystems
- ServiceNow ITOM/AIOps
- Datadog
- PagerDuty

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- CmdbServiceNode workspace
- CorrelatedIncident workspace
- SloBurnAlert workspace
- AutoRemediation workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
