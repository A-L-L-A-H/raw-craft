# World 47 — The Inference Meter

> **World ID:** `world-47` · **Slug:** `inference-meter` · **Continent:** I — The Core · **Functional Domain:** AI Telemetry, Latency & FinOps

---

## Core Specification

- **World ID:** `world-47`
- **World Name:** The Inference Meter
- **Continent:** I — The Core
- **Functional Domain:** AI Telemetry, Latency & FinOps
- **Enterprise Discipline:** AI FinOps & Inference Observability
- **Parent World:** `signal-tower`
- **Planned Route:** `/world/inference-meter`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Precision telemetry chamber tracking token throughput, TTFT latency, cache hit ratios, and per-world AI cost attribution.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Measure real-time token consumption, latency percentiles, and error rates
- Attribute inference costs back to Worlds, teams, and customer tenants
- Alert on quota exhaustion or abnormal token spikes

### Owned Business Entities
- `InferenceMetric`
- `TokenBudget`
- `LatencySLA`
- `CostAttribution`

### Core Operations
- Measure real-time token consumption, latency percentiles, and error rates
- Attribute inference costs back to Worlds, teams, and customer tenants
- Alert on quota exhaustion or abnormal token spikes

### Supporting Capabilities
- analytics-telemetry
- notifications-inbox
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, notifications-inbox, event-bus
- **Inbound Relationships:** `signal-tower`, `model-registry`, `fpa-vault`, `aiops-deck`
- **Outbound Relationships:** `signal-tower`, `model-registry`, `fpa-vault`, `aiops-deck`
- **Shared Nexus Services:** analytics-telemetry, notifications-inbox, event-bus

### Explicit Exclusions
- General Ledger financial close (55 General Ledger)
- Prompt rubric accuracy grading (39 Eval Arena)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Inference Meter strictly to InferenceMetric, TokenBudget, LatencySLA, CostAttribution and leaving General Ledger financial close (55 General Ledger) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.inference_meter`
- **Table:** `bellum_inference_meter`
- **Primary Record:** `InferenceMetric`
- **Secondary Record:** `TokenBudget`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-I` — WF-I · AI FinOps & Inference Observability
- `Closed` — Closed

### Workflow Codes
- `F`
- `I`

### Declared Views
- `bellum-inference_meter-ledger` — InferenceMetric Ledger (list, grouped by stage)
- `bellum-f-board` — Workflow F Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `signal-tower`
- **46 The Model Registry** (`model-registry`, I — The Core)
- **57 The FP&A Vault** (`fpa-vault`, II — The Business)
- **88 The AIOps Deck** (`aiops-deck`, III — The Frontier)

### Reference Ecosystems
- Helicone
- Datadog LLM Observability
- Cloud FinOps

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- InferenceMetric workspace
- TokenBudget workspace
- LatencySLA workspace
- CostAttribution workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
