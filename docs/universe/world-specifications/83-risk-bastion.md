# World 83 — The Risk Bastion

> **World ID:** `world-83` · **Slug:** `risk-bastion` · **Continent:** III — The Frontier · **Functional Domain:** Enterprise GRC & Audit Readiness

---

## Core Specification

- **World ID:** `world-83`
- **World Name:** The Risk Bastion
- **Continent:** III — The Frontier
- **Functional Domain:** Enterprise GRC & Audit Readiness
- **Enterprise Discipline:** Governance, Risk & Compliance (GRC / IRM)
- **Parent World:** `guardian-citadel`
- **Planned Route:** `/world/risk-bastion`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Fortified compliance bastion maintaining enterprise risk registers, continuous control monitoring, SOC2/ISO-27001 evidence, and vendor risk reviews.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Maintain enterprise risk registers, mitigation owners, and risk scores
- Collect automated compliance evidence for SOC2, ISO 27001, and HIPAA
- Assess third-party vendor security questionnaires before procurement

### Owned Business Entities
- `RiskRegisterItem`
- `ComplianceControl`
- `AuditEvidence`
- `VendorAssessment`

### Core Operations
- Maintain enterprise risk registers, mitigation owners, and risk scores
- Collect automated compliance evidence for SOC2, ISO 27001, and HIPAA
- Assess third-party vendor security questionnaires before procurement

### Supporting Capabilities
- audit-governance
- document-storage
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** audit-governance, document-storage, notifications-inbox
- **Inbound Relationships:** `guardian-citadel`, `identity-keep`, `secops-watch`, `legal-hall`
- **Outbound Relationships:** `guardian-citadel`, `identity-keep`, `secops-watch`, `legal-hall`
- **Shared Nexus Services:** audit-governance, document-storage, notifications-inbox

### Explicit Exclusions
- Real-time threat intrusion triage (84 SecOps Watch)
- Commercial contract drafting (92 Contract Chambers)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Risk Bastion strictly to RiskRegisterItem, ComplianceControl, AuditEvidence, VendorAssessment and leaving Real-time threat intrusion triage (84 SecOps Watch) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.risk_bastion`
- **Table:** `bellum_risk_bastion`
- **Primary Record:** `RiskRegisterItem`
- **Secondary Record:** `ComplianceControl`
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
- `H`

### Declared Views
- `bellum-risk_bastion-ledger` — RiskRegisterItem Ledger (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `guardian-citadel`
- **82 The Identity Keep** (`identity-keep`, III — The Frontier)
- **84 The SecOps Watch** (`secops-watch`, III — The Frontier)
- `legal-hall`

### Reference Ecosystems
- ServiceNow GRC
- Vanta
- SAP GRC

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- RiskRegisterItem workspace
- ComplianceControl workspace
- AuditEvidence workspace
- VendorAssessment workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
