# World 41 — The Sandbox Loft

> **World ID:** `world-41` · **Slug:** `sandbox-loft` · **Continent:** I — The Core · **Functional Domain:** Cloud Dev Environments

---

## Core Specification

- **World ID:** `world-41`
- **World Name:** The Sandbox Loft
- **Continent:** I — The Core
- **Functional Domain:** Cloud Dev Environments
- **Enterprise Discipline:** Developer Experience & Ephemeral Workspaces
- **Parent World:** `workshop`
- **Planned Route:** `/world/sandbox-loft`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Isolated studio loft provisioning reproducible browser/cloud dev containers, seeded preview environments, and live pair-coding sessions.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Spin up zero-drift containerized dev workspaces per feature branch
- Generate shareable live preview URLs for design and QA sign-off
- Auto-hibernate idle sandboxes to optimize compute spend

### Owned Business Entities
- `DevContainer`
- `PreviewEnvironment`
- `WorkspaceTemplate`
- `SessionLease`

### Core Operations
- Spin up zero-drift containerized dev workspaces per feature branch
- Generate shareable live preview URLs for design and QA sign-off
- Auto-hibernate idle sandboxes to optimize compute spend

### Supporting Capabilities
- identity-access
- event-bus
- analytics-telemetry

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, event-bus, analytics-telemetry
- **Inbound Relationships:** `workshop`, `component-mill`, `repo-vault`, `compute-grid`
- **Outbound Relationships:** `workshop`, `component-mill`, `repo-vault`, `compute-grid`
- **Shared Nexus Services:** identity-access, event-bus, analytics-telemetry

### Explicit Exclusions
- Production Kubernetes clusters (85 Compute Grid)
- Git merge protection (34 Repo Vault)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Sandbox Loft strictly to DevContainer, PreviewEnvironment, WorkspaceTemplate, SessionLease and leaving Production Kubernetes clusters (85 Compute Grid) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.sandbox_loft`
- **Table:** `bellum_sandbox_loft`
- **Primary Record:** `DevContainer`
- **Secondary Record:** `PreviewEnvironment`
- **Reference Label:** Objective / Pillar Ref
- **Accountable Owner Label:** Executive Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Ratified

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `G`

### Declared Views
- `bellum-sandbox_loft-ledger` — DevContainer Ledger (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `workshop`
- **42 The Component Mill** (`component-mill`, I — The Core)
- **34 The Repo Vault** (`repo-vault`, I — The Core)
- **85 The Compute Grid** (`compute-grid`, III — The Frontier)

### Reference Ecosystems
- GitHub Codespaces
- Gitpod
- DevPod

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- DevContainer workspace
- PreviewEnvironment workspace
- WorkspaceTemplate workspace
- SessionLease workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
