# World 80 — The Forecast Dome

> **World ID:** `world-80` · **Slug:** `forecast-dome` · **Continent:** III — The Frontier · **Functional Domain:** Predictive Modeling & Decision Intelligence

---

## Core Specification

- **World ID:** `world-80`
- **World Name:** The Forecast Dome
- **Continent:** III — The Frontier
- **Functional Domain:** Predictive Modeling & Decision Intelligence
- **Enterprise Discipline:** Decision Intelligence & Applied Data Science
- **Parent World:** `observatory`
- **Planned Route:** `/world/forecast-dome`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Simulation observatory running demand forecasting, churn propensity models, inventory optimization, and what-if scenario stress tests.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Generate statistical and ML demand, capacity, and churn forecasts
- Run Monte Carlo and scenario simulations for leadership decisions
- Monitor model drift and forecast accuracy against actuals

### Owned Business Entities
- `ForecastModel`
- `ScenarioRun`
- `PropensityScore`
- `AccuracyBenchmark`

### Core Operations
- Generate statistical and ML demand, capacity, and churn forecasts
- Run Monte Carlo and scenario simulations for leadership decisions
- Monitor model drift and forecast accuracy against actuals

### Supporting Capabilities
- analytics-telemetry
- document-storage
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, document-storage, event-bus
- **Inbound Relationships:** `observatory`, `metric-atlas`, `fpa-vault`, `supply-yard`
- **Outbound Relationships:** `observatory`, `metric-atlas`, `fpa-vault`, `supply-yard`
- **Shared Nexus Services:** analytics-telemetry, document-storage, event-bus

### Explicit Exclusions
- General-purpose LLM prompt routing (46 Model Registry)
- Budget sign-off governance (57 FP&A Vault)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Forecast Dome strictly to ForecastModel, ScenarioRun, PropensityScore, AccuracyBenchmark and leaving General-purpose LLM prompt routing (46 Model Registry) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.forecast_dome`
- **Table:** `bellum_forecast_dome`
- **Primary Record:** `ForecastModel`
- **Secondary Record:** `ScenarioRun`
- **Reference Label:** Agent / Model Spec Ref
- **Accountable Owner Label:** AI Operator
- **Measure Label:** Eval Score (%) (integer)
- **Advance Action:** Advance Gate
- **Resolution Action:** Promote Live

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Decision Intelligence & Applied Data Science
- `WF-I` — WF-I · Decision Intelligence & Applied Data Science
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`
- `I`

### Declared Views
- `bellum-forecast_dome-ledger` — ForecastModel Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `observatory`
- **79 The Metric Atlas** (`metric-atlas`, III — The Frontier)
- **57 The FP&A Vault** (`fpa-vault`, II — The Business)
- `supply-yard`

### Reference Ecosystems
- Vertex AI Forecasting
- DataRobot
- Hex

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ForecastModel workspace
- ScenarioRun workspace
- PropensityScore workspace
- AccuracyBenchmark workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
