# World 35 — The Test Bench

> **World ID:** `world-35` · **Slug:** `test-bench` · **Continent:** I — The Core · **Functional Domain:** Engineering QA & Verification

---

## Core Specification

- **World ID:** `world-35`
- **World Name:** The Test Bench
- **Continent:** I — The Core
- **Functional Domain:** Engineering QA & Verification
- **Enterprise Discipline:** Software Quality Assurance & Test Automation
- **Parent World:** `garage`
- **Planned Route:** `/world/test-bench`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Automated verification hangar running unit, integration, end-to-end, performance, and regression test harnesses prior to release.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Execute deterministic automated test matrices and coverage gates
- Track flaky tests, defect escape rates, and regression suites
- Certify release candidates before production promotion

### Owned Business Entities
- `TestSuite`
- `TestRun`
- `DefectReport`
- `CoverageGate`

### Core Operations
- Execute deterministic automated test matrices and coverage gates
- Track flaky tests, defect escape rates, and regression suites
- Certify release candidates before production promotion

### Supporting Capabilities
- event-bus
- analytics-telemetry
- artifact-storage

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, analytics-telemetry, artifact-storage
- **Inbound Relationships:** `garage`, `repo-vault`, `release-dock`, `secops-watch`
- **Outbound Relationships:** `garage`, `repo-vault`, `release-dock`, `secops-watch`
- **Shared Nexus Services:** event-bus, analytics-telemetry, artifact-storage

### Explicit Exclusions
- Physical factory batch QMS (91 Quality Foundry)
- Security SIEM triage (84 SecOps Watch)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Test Bench strictly to TestSuite, TestRun, DefectReport, CoverageGate and leaving Physical factory batch QMS (91 Quality Foundry) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.test_bench`
- **Table:** `bellum_test_bench`
- **Primary Record:** `TestSuite`
- **Secondary Record:** `TestRun`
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
- `G`

### Declared Views
- `bellum-test_bench-ledger` — TestSuite Ledger (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `garage`
- **34 The Repo Vault** (`repo-vault`, I — The Core)
- **36 The Release Dock** (`release-dock`, I — The Core)
- **84 The SecOps Watch** (`secops-watch`, III — The Frontier)

### Reference Ecosystems
- Playwright
- TestRail
- BrowserStack

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- TestSuite workspace
- TestRun workspace
- DefectReport workspace
- CoverageGate workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
