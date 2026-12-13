# World 97 — The Experiment Chamber

> **World ID:** `world-97` · **Slug:** `experiment-chamber` · **Continent:** III — The Frontier · **Functional Domain:** Applied R&D & Prototype Labs

---

## Core Specification

- **World ID:** `world-97`
- **World Name:** The Experiment Chamber
- **Continent:** III — The Frontier
- **Functional Domain:** Applied R&D & Prototype Labs
- **Enterprise Discipline:** Research & Development Execution
- **Parent World:** `research-lab`
- **Planned Route:** `/world/experiment-chamber`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Frontier laboratory recording technical hypotheses, reproducible experiment notebooks, prototype benchmarks, and breakthrough discoveries.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Track R&D hypotheses, lab notebooks, and reproducible benchmark runs
- Evaluate emerging algorithms, materials, or architectures safely
- Graduate validated prototypes into Product Foundry or Model Registry

### Owned Business Entities
- `ResearchHypothesis`
- `LabNotebook`
- `PrototypeBenchmark`
- `GraduationBrief`

### Core Operations
- Track R&D hypotheses, lab notebooks, and reproducible benchmark runs
- Evaluate emerging algorithms, materials, or architectures safely
- Graduate validated prototypes into Product Foundry or Model Registry

### Supporting Capabilities
- document-storage
- analytics-telemetry
- search-indexing

### Data Dependencies & Relationships
- **Data Dependencies:** document-storage, analytics-telemetry, search-indexing
- **Inbound Relationships:** `research-lab`, `patent-forge`, `product-foundry`, `model-registry`
- **Outbound Relationships:** `research-lab`, `patent-forge`, `product-foundry`, `model-registry`
- **Shared Nexus Services:** document-storage, analytics-telemetry, search-indexing

### Explicit Exclusions
- Marketing funnel A/B tests (65 Attribution Yard)
- Production agent eval gating (39 Eval Arena)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Experiment Chamber strictly to ResearchHypothesis, LabNotebook, PrototypeBenchmark, GraduationBrief and leaving Marketing funnel A/B tests (65 Attribution Yard) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.experiment_chamber`
- **Table:** `bellum_experiment_chamber`
- **Primary Record:** `ResearchHypothesis`
- **Secondary Record:** `LabNotebook`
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
- `A`

### Declared Views
- `bellum-experiment_chamber-ledger` — ResearchHypothesis Ledger (list, grouped by stage)
- `bellum-a-board` — Workflow A Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `research-lab`
- **98 The Patent Forge** (`patent-forge`, III — The Frontier)
- `product-foundry`
- **46 The Model Registry** (`model-registry`, I — The Core)

### Reference Ecosystems
- Benchling
- Weights & Biases
- JupyterHub

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ResearchHypothesis workspace
- LabNotebook workspace
- PrototypeBenchmark workspace
- GraduationBrief workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
