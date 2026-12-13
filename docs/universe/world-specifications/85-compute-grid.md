# World 85 — The Compute Grid

> **World ID:** `world-85` · **Slug:** `compute-grid` · **Continent:** III — The Frontier · **Functional Domain:** Clusters, Containers & Runtimes

---

## Core Specification

- **World ID:** `world-85`
- **World Name:** The Compute Grid
- **Continent:** III — The Frontier
- **Functional Domain:** Clusters, Containers & Runtimes
- **Enterprise Discipline:** Cloud Compute & Workload Orchestration
- **Parent World:** `cloudworks`
- **Planned Route:** `/world/compute-grid`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** High-voltage compute deck managing Kubernetes clusters, serverless runtimes, GPU node pools, autoscaling policies, and capacity reservations.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Provision and autoscale production container and GPU compute pools
- Enforce workload resource quotas, node upgrades, and spot/reserved mix
- Expose runtime health directly to Release Dock and AIOps Deck

### Owned Business Entities
- `ComputeCluster`
- `WorkloadService`
- `GpuNodePool`
- `AutoscalePolicy`

### Core Operations
- Provision and autoscale production container and GPU compute pools
- Enforce workload resource quotas, node upgrades, and spot/reserved mix
- Expose runtime health directly to Release Dock and AIOps Deck

### Supporting Capabilities
- analytics-telemetry
- event-bus
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, event-bus, audit-governance
- **Inbound Relationships:** `cloudworks`, `storage-vault`, `mesh-exchange`, `aiops-deck`, `release-dock`
- **Outbound Relationships:** `cloudworks`, `storage-vault`, `mesh-exchange`, `aiops-deck`, `release-dock`
- **Shared Nexus Services:** analytics-telemetry, event-bus, audit-governance

### Explicit Exclusions
- CI/CD git artifact compilation (36 Release Dock)
- Ephemeral developer sandboxes (41 Sandbox Loft)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Compute Grid strictly to ComputeCluster, WorkloadService, GpuNodePool, AutoscalePolicy and leaving CI/CD git artifact compilation (36 Release Dock) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.compute_grid`
- **Table:** `bellum_compute_grid`
- **Primary Record:** `ComputeCluster`
- **Secondary Record:** `WorkloadService`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-I` — WF-I · Cloud Compute & Workload Orchestration
- `Closed` — Closed

### Workflow Codes
- `G`
- `I`

### Declared Views
- `bellum-compute_grid-ledger` — ComputeCluster Ledger (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `cloudworks`
- **86 The Storage Vault** (`storage-vault`, III — The Frontier)
- **87 The Mesh Exchange** (`mesh-exchange`, III — The Frontier)
- **88 The AIOps Deck** (`aiops-deck`, III — The Frontier)
- **36 The Release Dock** (`release-dock`, I — The Core)

### Reference Ecosystems
- Google Cloud GKE
- Cloud Run
- AWS EKS

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ComputeCluster workspace
- WorkloadService workspace
- GpuNodePool workspace
- AutoscalePolicy workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
