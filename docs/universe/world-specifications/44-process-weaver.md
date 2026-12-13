# World 44 — The Process Weaver

> **World ID:** `world-44` · **Slug:** `process-weaver` · **Continent:** I — The Core · **Functional Domain:** Durable Business Workflows (BPMN)

---

## Core Specification

- **World ID:** `world-44`
- **World Name:** The Process Weaver
- **Continent:** I — The Core
- **Functional Domain:** Durable Business Workflows (BPMN)
- **Enterprise Discipline:** Business Process Management & Saga Orchestration
- **Parent World:** `circuit-lab`
- **Planned Route:** `/world/process-weaver`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Stateful orchestration loom executing long-running, multi-day approval sagas with compensating rollbacks across enterprise domains.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Model deterministic BPMN workflows and state-machine sagas
- Coordinate multi-step human approvals, SLA escalations, and compensations
- Maintain durable execution history across server restarts

### Owned Business Entities
- `WorkflowDefinition`
- `SagaInstance`
- `ApprovalTask`
- `CompensationLog`

### Core Operations
- Model deterministic BPMN workflows and state-machine sagas
- Coordinate multi-step human approvals, SLA escalations, and compensations
- Maintain durable execution history across server restarts

### Supporting Capabilities
- event-bus
- audit-governance
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, audit-governance, notifications-inbox
- **Inbound Relationships:** `circuit-lab`, `trigger-relay`, `rpa-forge`, `mission-yard`
- **Outbound Relationships:** `circuit-lab`, `trigger-relay`, `rpa-forge`, `mission-yard`
- **Shared Nexus Services:** event-bus, audit-governance, notifications-inbox

### Explicit Exclusions
- Unstructured autonomous LLM loops (38 Orchestration Bay)
- Agile sprint boards (31 Sprint Yard)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Process Weaver strictly to WorkflowDefinition, SagaInstance, ApprovalTask, CompensationLog and leaving Unstructured autonomous LLM loops (38 Orchestration Bay) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.process_weaver`
- **Table:** `bellum_process_weaver`
- **Primary Record:** `WorkflowDefinition`
- **Secondary Record:** `SagaInstance`
- **Reference Label:** Payroll Run Ref
- **Accountable Owner Label:** Payroll Owner
- **Measure Label:** Gross Amount (USD) (currency)
- **Advance Action:** Advance Cycle
- **Resolution Action:** Mark Paid

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Business Process Management & Saga Orchestration
- `WF-D` — WF-D · Business Process Management & Saga Orchestration
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`
- `D`

### Declared Views
- `bellum-process_weaver-ledger` — WorkflowDefinition Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `circuit-lab`
- **43 The Trigger Relay** (`trigger-relay`, I — The Core)
- **45 The RPA Forge** (`rpa-forge`, I — The Core)
- `mission-yard`

### Reference Ecosystems
- Camunda
- Temporal
- ServiceNow Flow Designer

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- WorkflowDefinition workspace
- SagaInstance workspace
- ApprovalTask workspace
- CompensationLog workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
