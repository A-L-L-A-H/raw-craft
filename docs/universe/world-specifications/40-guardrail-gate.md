# World 40 — The Guardrail Gate

> **World ID:** `world-40` · **Slug:** `guardrail-gate` · **Continent:** I — The Core · **Functional Domain:** Agent Approvals & Execution Governance

---

## Core Specification

- **World ID:** `world-40`
- **World Name:** The Guardrail Gate
- **Continent:** I — The Core
- **Functional Domain:** Agent Approvals & Execution Governance
- **Enterprise Discipline:** AI Governance & Human-in-the-Loop Safety
- **Parent World:** `crew-district`
- **Planned Route:** `/world/guardrail-gate`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Checkpoint enforcing Human-in-the-Loop approval queues, spend ceilings, mutation allowlists, and emergency agent kill-switches.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Hold high-impact agent tool proposals for explicit human approval
- Enforce token budgets, rate limits, and domain write boundaries
- Log immutable audit trails for every approved or rejected action

### Owned Business Entities
- `ApprovalProposal`
- `SpendCap`
- `SafetyPolicy`
- `KillSwitchEvent`

### Core Operations
- Hold high-impact agent tool proposals for explicit human approval
- Enforce token budgets, rate limits, and domain write boundaries
- Log immutable audit trails for every approved or rejected action

### Supporting Capabilities
- identity-access
- audit-governance
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, notifications-inbox
- **Inbound Relationships:** `crew-district`, `orchestration-bay`, `guardian-citadel`, `risk-bastion`
- **Outbound Relationships:** `crew-district`, `orchestration-bay`, `guardian-citadel`, `risk-bastion`
- **Shared Nexus Services:** identity-access, audit-governance, notifications-inbox

### Explicit Exclusions
- Enterprise SOC2/ISO audits (83 Risk Bastion)
- User SSO login policies (82 Identity Keep)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Guardrail Gate strictly to ApprovalProposal, SpendCap, SafetyPolicy, KillSwitchEvent and leaving Enterprise SOC2/ISO audits (83 Risk Bastion) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.guardrail_gate`
- **Table:** `bellum_guardrail_gate`
- **Primary Record:** `ApprovalProposal`
- **Secondary Record:** `SpendCap`
- **Reference Label:** Matter / Control Ref
- **Accountable Owner Label:** Governance Lead
- **Measure Label:** Controls / Risk Score (integer)
- **Advance Action:** Advance Control
- **Resolution Action:** Mark Certified

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-H` — WF-H · AI Governance & Human-in-the-Loop Safety
- `Closed` — Closed

### Workflow Codes
- `F`
- `H`

### Declared Views
- `bellum-guardrail_gate-ledger` — ApprovalProposal Ledger (list, grouped by stage)
- `bellum-f-board` — Workflow F Board (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `crew-district`
- **38 The Orchestration Bay** (`orchestration-bay`, I — The Core)
- `guardian-citadel`
- **83 The Risk Bastion** (`risk-bastion`, III — The Frontier)

### Reference Ecosystems
- OPA
- ServiceNow AI Control Tower
- Vertex AI Guardrails

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ApprovalProposal workspace
- SpendCap workspace
- SafetyPolicy workspace
- KillSwitchEvent workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
