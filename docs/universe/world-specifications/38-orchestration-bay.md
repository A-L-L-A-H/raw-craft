# World 38 — The Orchestration Bay

> **World ID:** `world-38` · **Slug:** `orchestration-bay` · **Continent:** I — The Core · **Functional Domain:** Multi-Agent Swarm Coordination

---

## Core Specification

- **World ID:** `world-38`
- **World Name:** The Orchestration Bay
- **Continent:** I — The Core
- **Functional Domain:** Multi-Agent Swarm Coordination
- **Enterprise Discipline:** Agent Runtime Orchestration
- **Parent World:** `crew-district`
- **Planned Route:** `/world/orchestration-bay`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Live dispatch floor coordinating multi-agent handoffs, parallel sub-tasks, context sharing, and human-agent collaboration loops.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Schedule and route concurrent multi-agent mission graphs
- Manage shared mission state, retry policies, and handoff queues
- Monitor live agent execution traces across Worlds

### Owned Business Entities
- `AgentMission`
- `SwarmGraph`
- `HandoffStep`
- `ExecutionTrace`

### Core Operations
- Schedule and route concurrent multi-agent mission graphs
- Manage shared mission state, retry policies, and handoff queues
- Monitor live agent execution traces across Worlds

### Supporting Capabilities
- event-bus
- analytics-telemetry
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, analytics-telemetry, notifications-inbox
- **Inbound Relationships:** `crew-district`, `agent-foundry`, `eval-arena`, `guardrail-gate`
- **Outbound Relationships:** `crew-district`, `agent-foundry`, `eval-arena`, `guardrail-gate`
- **Shared Nexus Services:** event-bus, analytics-telemetry, notifications-inbox

### Explicit Exclusions
- Deterministic non-AI BPMN sagas (44 Process Weaver)
- Token billing meters (47 Inference Meter)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Orchestration Bay strictly to AgentMission, SwarmGraph, HandoffStep, ExecutionTrace and leaving Deterministic non-AI BPMN sagas (44 Process Weaver) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.orchestration_bay`
- **Table:** `bellum_orchestration_bay`
- **Primary Record:** `AgentMission`
- **Secondary Record:** `SwarmGraph`
- **Reference Label:** Agent / Model Spec Ref
- **Accountable Owner Label:** AI Operator
- **Measure Label:** Eval Score (%) (integer)
- **Advance Action:** Advance Gate
- **Resolution Action:** Promote Live

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-I` — WF-I · Agent Runtime Orchestration
- `Closed` — Closed

### Workflow Codes
- `F`
- `I`

### Declared Views
- `bellum-orchestration_bay-ledger` — AgentMission Ledger (list, grouped by stage)
- `bellum-f-board` — Workflow F Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `crew-district`
- **37 The Agent Foundry** (`agent-foundry`, I — The Core)
- **39 The Eval Arena** (`eval-arena`, I — The Core)
- **40 The Guardrail Gate** (`guardrail-gate`, I — The Core)

### Reference Ecosystems
- Temporal
- Google ADK
- CrewAI

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- AgentMission workspace
- SwarmGraph workspace
- HandoffStep workspace
- ExecutionTrace workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
