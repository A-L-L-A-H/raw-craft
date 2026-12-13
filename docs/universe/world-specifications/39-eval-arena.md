# World 39 — The Eval Arena

> **World ID:** `world-39` · **Slug:** `eval-arena` · **Continent:** I — The Core · **Functional Domain:** Agent Evaluation & Benchmarks

---

## Core Specification

- **World ID:** `world-39`
- **World Name:** The Eval Arena
- **Continent:** I — The Core
- **Functional Domain:** Agent Evaluation & Benchmarks
- **Enterprise Discipline:** AI Quality & Agent Evaluation
- **Parent World:** `crew-district`
- **Planned Route:** `/world/eval-arena`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Testing arena running golden dataset benchmarks, rubric scoring, trajectory verification, and regression checks on agent behavior.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Maintain golden task datasets and graded evaluation rubrics
- Detect prompt regressions, tool misuse, and factual drift
- Certify agent blueprint upgrades prior to production rollout

### Owned Business Entities
- `EvalDataset`
- `EvalRun`
- `RubricScore`
- `RegressionAlert`

### Core Operations
- Maintain golden task datasets and graded evaluation rubrics
- Detect prompt regressions, tool misuse, and factual drift
- Certify agent blueprint upgrades prior to production rollout

### Supporting Capabilities
- analytics-telemetry
- document-storage
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, document-storage, event-bus
- **Inbound Relationships:** `crew-district`, `agent-foundry`, `orchestration-bay`, `model-registry`
- **Outbound Relationships:** `crew-district`, `agent-foundry`, `orchestration-bay`, `model-registry`
- **Shared Nexus Services:** analytics-telemetry, document-storage, event-bus

### Explicit Exclusions
- Standard unit/UI software tests (35 Test Bench)
- Model GPU infrastructure (85 Compute Grid)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Eval Arena strictly to EvalDataset, EvalRun, RubricScore, RegressionAlert and leaving Standard unit/UI software tests (35 Test Bench) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.eval_arena`
- **Table:** `bellum_eval_arena`
- **Primary Record:** `EvalDataset`
- **Secondary Record:** `EvalRun`
- **Reference Label:** Agent / Model Spec Ref
- **Accountable Owner Label:** AI Operator
- **Measure Label:** Eval Score (%) (integer)
- **Advance Action:** Advance Gate
- **Resolution Action:** Promote Live

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `F`

### Declared Views
- `bellum-eval_arena-ledger` — EvalDataset Ledger (list, grouped by stage)
- `bellum-f-board` — Workflow F Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `crew-district`
- **37 The Agent Foundry** (`agent-foundry`, I — The Core)
- **38 The Orchestration Bay** (`orchestration-bay`, I — The Core)
- **46 The Model Registry** (`model-registry`, I — The Core)

### Reference Ecosystems
- Vertex AI Eval
- Braintrust
- LangSmith

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- EvalDataset workspace
- EvalRun workspace
- RubricScore workspace
- RegressionAlert workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
