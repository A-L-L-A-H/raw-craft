# World 84 — The SecOps Watch

> **World ID:** `world-84` · **Slug:** `secops-watch` · **Continent:** III — The Frontier · **Functional Domain:** SIEM, Vulnerability & Incident Response

---

## Core Specification

- **World ID:** `world-84`
- **World Name:** The SecOps Watch
- **Continent:** III — The Frontier
- **Functional Domain:** SIEM, Vulnerability & Incident Response
- **Enterprise Discipline:** Security Operations (SecOps)
- **Parent World:** `guardian-citadel`
- **Planned Route:** `/world/secops-watch`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** 24/7 watchtower correlating security telemetry, CVE vulnerability scans, secret leaks, and rapid containment playbooks.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Triage SIEM detections, anomalous logins, and cloud posture alerts
- Track CVE remediation SLAs across repos and cloud containers
- Lead security incident containment and forensic evidence capture

### Owned Business Entities
- `SecurityAlert`
- `VulnerabilityTicket`
- `ContainmentPlaybook`
- `ForensicCase`

### Core Operations
- Triage SIEM detections, anomalous logins, and cloud posture alerts
- Track CVE remediation SLAs across repos and cloud containers
- Lead security incident containment and forensic evidence capture

### Supporting Capabilities
- event-bus
- audit-governance
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, audit-governance, notifications-inbox
- **Inbound Relationships:** `guardian-citadel`, `risk-bastion`, `aiops-deck`, `test-bench`
- **Outbound Relationships:** `guardian-citadel`, `risk-bastion`, `aiops-deck`, `test-bench`
- **Shared Nexus Services:** event-bus, audit-governance, notifications-inbox

### Explicit Exclusions
- Non-security cloud latency alerts (88 AIOps Deck)
- Functional QA regression testing (35 Test Bench)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The SecOps Watch strictly to SecurityAlert, VulnerabilityTicket, ContainmentPlaybook, ForensicCase and leaving Non-security cloud latency alerts (88 AIOps Deck) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.secops_watch`
- **Table:** `bellum_secops_watch`
- **Primary Record:** `SecurityAlert`
- **Secondary Record:** `VulnerabilityTicket`
- **Reference Label:** Monitor / Incident Ref
- **Accountable Owner Label:** Platform SRE
- **Measure Label:** Health Score (%) (integer)
- **Advance Action:** Advance Check
- **Resolution Action:** Mark Nominal

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-H` — WF-H · Security Operations (SecOps)
- `WF-I` — WF-I · Security Operations (SecOps)
- `Closed` — Closed

### Workflow Codes
- `G`
- `H`
- `I`

### Declared Views
- `bellum-secops_watch-ledger` — SecurityAlert Ledger (list, grouped by stage)
- `bellum-g-board` — Workflow G Board (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `guardian-citadel`
- **83 The Risk Bastion** (`risk-bastion`, III — The Frontier)
- **88 The AIOps Deck** (`aiops-deck`, III — The Frontier)
- **35 The Test Bench** (`test-bench`, I — The Core)

### Reference Ecosystems
- Chronicle / Google SecOps
- CrowdStrike
- Wiz

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- SecurityAlert workspace
- VulnerabilityTicket workspace
- ContainmentPlaybook workspace
- ForensicCase workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
