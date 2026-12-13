# World 34 — The Repo Vault

> **World ID:** `world-34` · **Slug:** `repo-vault` · **Continent:** I — The Core · **Functional Domain:** Source Control & Code Review

---

## Core Specification

- **World ID:** `world-34`
- **World Name:** The Repo Vault
- **Continent:** I — The Core
- **Functional Domain:** Source Control & Code Review
- **Enterprise Discipline:** Software Configuration Management (SCM)
- **Parent World:** `garage`
- **Planned Route:** `/world/repo-vault`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Armored engineering vault housing Git repositories, branch protection rules, pull request review gates, and CODEOWNERS policies.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Host canonical source repositories, branches, and commit history
- Enforce pull request reviews, signed commits, and merge checks
- Maintain code ownership maps and dependency lockfiles

### Owned Business Entities
- `Repository`
- `PullRequest`
- `BranchPolicy`
- `CodeOwnerRule`

### Core Operations
- Host canonical source repositories, branches, and commit history
- Enforce pull request reviews, signed commits, and merge checks
- Maintain code ownership maps and dependency lockfiles

### Supporting Capabilities
- identity-access
- audit-governance
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, event-bus
- **Inbound Relationships:** `garage`, `test-bench`, `release-dock`, `workshop`
- **Outbound Relationships:** `garage`, `test-bench`, `release-dock`, `workshop`
- **Shared Nexus Services:** identity-access, audit-governance, event-bus

### Explicit Exclusions
- Cloud cluster scaling (85 Compute Grid)
- Product roadmap discovery (75 Roadmap Loft)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Repo Vault strictly to Repository, PullRequest, BranchPolicy, CodeOwnerRule and leaving Cloud cluster scaling (85 Compute Grid) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.repo_vault`
- **Table:** `bellum_repo_vault`
- **Primary Record:** `Repository`
- **Secondary Record:** `PullRequest`
- **Reference Label:** Matter / Control Ref
- **Accountable Owner Label:** Governance Lead
- **Measure Label:** Controls / Risk Score (integer)
- **Advance Action:** Advance Control
- **Resolution Action:** Mark Certified

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `G`

### Declared Views
- `bellum-repo_vault-ledger` — Repository Ledger (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `garage`
- **35 The Test Bench** (`test-bench`, I — The Core)
- **36 The Release Dock** (`release-dock`, I — The Core)
- `workshop`

### Reference Ecosystems
- GitHub Enterprise
- GitLab
- Bitbucket

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- Repository workspace
- PullRequest workspace
- BranchPolicy workspace
- CodeOwnerRule workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
