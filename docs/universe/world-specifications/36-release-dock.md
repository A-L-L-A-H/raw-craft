# World 36 — The Release Dock

> **World ID:** `world-36` · **Slug:** `release-dock` · **Continent:** I — The Core · **Functional Domain:** CI/CD & Release Trains

---

## Core Specification

- **World ID:** `world-36`
- **World Name:** The Release Dock
- **Continent:** I — The Core
- **Functional Domain:** CI/CD & Release Trains
- **Enterprise Discipline:** Release Engineering & Continuous Delivery
- **Parent World:** `garage`
- **Planned Route:** `/world/release-dock`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Industrial deployment dock managing build artifacts, semantic release trains, feature flags, canary promotions, and instant rollbacks.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Build signed software artifacts and container images from verified commits
- Orchestrate staged rollouts, feature flags, and release freeze windows
- Maintain immutable deployment changelogs and rollback checkpoints

### Owned Business Entities
- `BuildArtifact`
- `ReleaseTrain`
- `FeatureFlag`
- `DeploymentRecord`

### Core Operations
- Build signed software artifacts and container images from verified commits
- Orchestrate staged rollouts, feature flags, and release freeze windows
- Maintain immutable deployment changelogs and rollback checkpoints

### Supporting Capabilities
- event-bus
- audit-governance
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, audit-governance, notifications-inbox
- **Inbound Relationships:** `garage`, `test-bench`, `compute-grid`, `aiops-deck`
- **Outbound Relationships:** `garage`, `test-bench`, `compute-grid`, `aiops-deck`
- **Shared Nexus Services:** event-bus, audit-governance, notifications-inbox

### Explicit Exclusions
- Underlying cloud VPC networking (87 Mesh Exchange)
- Customer helpdesk tickets (69 Ticket Desk)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Release Dock strictly to BuildArtifact, ReleaseTrain, FeatureFlag, DeploymentRecord and leaving Underlying cloud VPC networking (87 Mesh Exchange) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.release_dock`
- **Table:** `bellum_release_dock`
- **Primary Record:** `BuildArtifact`
- **Secondary Record:** `ReleaseTrain`
- **Reference Label:** Artifact / Pipeline Ref
- **Accountable Owner Label:** Lead Engineer
- **Measure Label:** Checks Passed (integer)
- **Advance Action:** Promote Stage
- **Resolution Action:** Mark Shipped

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-I` — WF-I · Release Engineering & Continuous Delivery
- `Closed` — Closed

### Workflow Codes
- `G`
- `I`

### Declared Views
- `bellum-release_dock-ledger` — BuildArtifact Ledger (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `garage`
- **35 The Test Bench** (`test-bench`, I — The Core)
- **85 The Compute Grid** (`compute-grid`, III — The Frontier)
- **88 The AIOps Deck** (`aiops-deck`, III — The Frontier)

### Reference Ecosystems
- GitHub Actions
- Argo CD
- LaunchDarkly

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- BuildArtifact workspace
- ReleaseTrain workspace
- FeatureFlag workspace
- DeploymentRecord workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
