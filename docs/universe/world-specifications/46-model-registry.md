# World 46 — The Model Registry

> **World ID:** `world-46` · **Slug:** `model-registry` · **Continent:** I — The Core · **Functional Domain:** Foundation Models & Prompt Routing

---

## Core Specification

- **World ID:** `world-46`
- **World Name:** The Model Registry
- **Continent:** I — The Core
- **Functional Domain:** Foundation Models & Prompt Routing
- **Enterprise Discipline:** AI Model Lifecycle & Prompt Management
- **Parent World:** `signal-tower`
- **Planned Route:** `/world/model-registry`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** High-altitude catalog managing foundation model endpoints, capability tiers, prompt templates, and deterministic fallback chains.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Register approved LLM, vision, audio, and embedding model profiles
- Manage semantic prompt versions and regional failover routing
- Enforce data-residency and zero-retention provider policies

### Owned Business Entities
- `ModelProfile`
- `PromptTemplate`
- `RoutingPolicy`
- `ProviderEndpoint`

### Core Operations
- Register approved LLM, vision, audio, and embedding model profiles
- Manage semantic prompt versions and regional failover routing
- Enforce data-residency and zero-retention provider policies

### Supporting Capabilities
- identity-access
- audit-governance
- analytics-telemetry

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, analytics-telemetry
- **Inbound Relationships:** `signal-tower`, `inference-meter`, `agent-foundry`, `research-lab`
- **Outbound Relationships:** `signal-tower`, `inference-meter`, `agent-foundry`, `research-lab`
- **Shared Nexus Services:** identity-access, audit-governance, analytics-telemetry

### Explicit Exclusions
- Business agent tool contracts (37 Agent Foundry)
- Raw data lake pipelines (78 Data Lakehouse)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Model Registry strictly to ModelProfile, PromptTemplate, RoutingPolicy, ProviderEndpoint and leaving Business agent tool contracts (37 Agent Foundry) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.model_registry`
- **Table:** `bellum_model_registry`
- **Primary Record:** `ModelProfile`
- **Secondary Record:** `PromptTemplate`
- **Reference Label:** Agent / Model Spec Ref
- **Accountable Owner Label:** AI Operator
- **Measure Label:** Eval Score (%) (integer)
- **Advance Action:** Advance Gate
- **Resolution Action:** Promote Live

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-I` — WF-I · AI Model Lifecycle & Prompt Management
- `Closed` — Closed

### Workflow Codes
- `F`
- `I`

### Declared Views
- `bellum-model_registry-ledger` — ModelProfile Ledger (list, grouped by stage)
- `bellum-f-board` — Workflow F Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `signal-tower`
- **47 The Inference Meter** (`inference-meter`, I — The Core)
- **37 The Agent Foundry** (`agent-foundry`, I — The Core)
- `research-lab`

### Reference Ecosystems
- Vertex AI Model Registry
- OpenRouter
- MLflow

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ModelProfile workspace
- PromptTemplate workspace
- RoutingPolicy workspace
- ProviderEndpoint workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
