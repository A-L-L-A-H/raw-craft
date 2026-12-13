# World 37 — The Agent Foundry

> **World ID:** `world-37` · **Slug:** `agent-foundry` · **Continent:** I — The Core · **Functional Domain:** Agent Blueprints & Tool Contracts

---

## Core Specification

- **World ID:** `world-37`
- **World Name:** The Agent Foundry
- **Continent:** I — The Core
- **Functional Domain:** Agent Blueprints & Tool Contracts
- **Enterprise Discipline:** Autonomous Agent Engineering
- **Parent World:** `crew-district`
- **Planned Route:** `/world/agent-foundry`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Fabrication bay where AI agent personas, system instructions, allowlisted tool schemas, and domain memory bindings are versioned.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Author and version operational agent personas and role charters
- Bind strictly allowlisted tool contracts and read/write scopes
- Publish certified agent blueprints to operational Worlds

### Owned Business Entities
- `AgentBlueprint`
- `ToolContract`
- `SkillBinding`
- `PersonaVersion`

### Core Operations
- Author and version operational agent personas and role charters
- Bind strictly allowlisted tool contracts and read/write scopes
- Publish certified agent blueprints to operational Worlds

### Supporting Capabilities
- identity-access
- audit-governance
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, event-bus
- **Inbound Relationships:** `crew-district`, `orchestration-bay`, `model-registry`, `guardrail-gate`
- **Outbound Relationships:** `crew-district`, `orchestration-bay`, `model-registry`, `guardrail-gate`
- **Shared Nexus Services:** identity-access, audit-governance, event-bus

### Explicit Exclusions
- Underlying LLM weights & endpoints (46 Model Registry)
- Human HR records (60 Onboarding Hall)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Agent Foundry strictly to AgentBlueprint, ToolContract, SkillBinding, PersonaVersion and leaving Underlying LLM weights & endpoints (46 Model Registry) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.agent_foundry`
- **Table:** `bellum_agent_foundry`
- **Primary Record:** `AgentBlueprint`
- **Secondary Record:** `ToolContract`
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
- `bellum-agent_foundry-ledger` — AgentBlueprint Ledger (list, grouped by stage)
- `bellum-f-board` — Workflow F Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `crew-district`
- **38 The Orchestration Bay** (`orchestration-bay`, I — The Core)
- **46 The Model Registry** (`model-registry`, I — The Core)
- **40 The Guardrail Gate** (`guardrail-gate`, I — The Core)

### Reference Ecosystems
- Model Context Protocol (MCP)
- Google ADK
- LangGraph

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- AgentBlueprint workspace
- ToolContract workspace
- SkillBinding workspace
- PersonaVersion workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
