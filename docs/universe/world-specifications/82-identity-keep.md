# World 82 — The Identity Keep

> **World ID:** `world-82` · **Slug:** `identity-keep` · **Continent:** III — The Frontier · **Functional Domain:** IAM, SSO & Privileged Access

---

## Core Specification

- **World ID:** `world-82`
- **World Name:** The Identity Keep
- **Continent:** III — The Frontier
- **Functional Domain:** IAM, SSO & Privileged Access
- **Enterprise Discipline:** Identity & Access Management (IAM / PAM)
- **Parent World:** `guardian-citadel`
- **Planned Route:** `/world/identity-keep`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Inner citadel controlling enterprise SSO, SCIM provisioning, RBAC/ABAC policy bundles, just-in-time elevation, and quarterly access reviews.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Enforce SSO, MFA, passkeys, and least-privilege role bindings
- Grant time-bounded Just-in-Time (JIT) privileged access sessions
- Run quarterly user and service-account access recertifications

### Owned Business Entities
- `IdentityPolicy`
- `RoleBinding`
- `JitElevation`
- `AccessReview`

### Core Operations
- Enforce SSO, MFA, passkeys, and least-privilege role bindings
- Grant time-bounded Just-in-Time (JIT) privileged access sessions
- Run quarterly user and service-account access recertifications

### Supporting Capabilities
- identity-access
- audit-governance
- notifications-inbox

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, notifications-inbox
- **Inbound Relationships:** `guardian-citadel`, `risk-bastion`, `onboarding-hall`, `api-gateway`
- **Outbound Relationships:** `guardian-citadel`, `risk-bastion`, `onboarding-hall`, `api-gateway`
- **Shared Nexus Services:** identity-access, audit-governance, notifications-inbox

### Explicit Exclusions
- HR worker employment records (60 Onboarding Hall)
- Agent tool prompt safety (40 Guardrail Gate)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Identity Keep strictly to IdentityPolicy, RoleBinding, JitElevation, AccessReview and leaving HR worker employment records (60 Onboarding Hall) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.identity_keep`
- **Table:** `bellum_identity_keep`
- **Primary Record:** `IdentityPolicy`
- **Secondary Record:** `RoleBinding`
- **Reference Label:** Matter / Control Ref
- **Accountable Owner Label:** Governance Lead
- **Measure Label:** Controls / Risk Score (integer)
- **Advance Action:** Advance Control
- **Resolution Action:** Mark Certified

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-H` — WF-H · Identity & Access Management (IAM / PAM)
- `Closed` — Closed

### Workflow Codes
- `D`
- `H`

### Declared Views
- `bellum-identity_keep-ledger` — IdentityPolicy Ledger (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)
- `bellum-h-board` — Workflow H Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `guardian-citadel`
- **83 The Risk Bastion** (`risk-bastion`, III — The Frontier)
- **60 The Onboarding Hall** (`onboarding-hall`, II — The Business)
- **50 The API Gateway** (`api-gateway`, I — The Core)

### Reference Ecosystems
- Okta
- Microsoft Entra ID
- CyberArk

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- IdentityPolicy workspace
- RoleBinding workspace
- JitElevation workspace
- AccessReview workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
