# World 45 — The RPA Forge

> **World ID:** `world-45` · **Slug:** `rpa-forge` · **Continent:** I — The Core · **Functional Domain:** Robotic Process & Document Bots

---

## Core Specification

- **World ID:** `world-45`
- **World Name:** The RPA Forge
- **Continent:** I — The Core
- **Functional Domain:** Robotic Process & Document Bots
- **Enterprise Discipline:** Robotic Process Automation & Intelligent Document Processing
- **Parent World:** `circuit-lab`
- **Planned Route:** `/world/rpa-forge`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Automated bridge executing unattended bots, PDF/invoice OCR extraction, and legacy system form fills where APIs do not yet exist.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Extract structured fields from invoices, manifests, and PDF forms
- Run unattended desktop/browser bots against legacy partner portals
- Quarantine low-confidence extractions for human verification

### Owned Business Entities
- `BotRunner`
- `ExtractionTemplate`
- `DocumentBatch`
- `ExceptionQueue`

### Core Operations
- Extract structured fields from invoices, manifests, and PDF forms
- Run unattended desktop/browser bots against legacy partner portals
- Quarantine low-confidence extractions for human verification

### Supporting Capabilities
- document-storage
- event-bus
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** document-storage, event-bus, audit-governance
- **Inbound Relationships:** `circuit-lab`, `process-weaver`, `billing-mint`, `procurement-quay`
- **Outbound Relationships:** `circuit-lab`, `process-weaver`, `billing-mint`, `procurement-quay`
- **Shared Nexus Services:** document-storage, event-bus, audit-governance

### Explicit Exclusions
- Native API/webhook integrations (51 Sync Conduit)
- Autonomous reasoning agents (37 Agent Foundry)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The RPA Forge strictly to BotRunner, ExtractionTemplate, DocumentBatch, ExceptionQueue and leaving Native API/webhook integrations (51 Sync Conduit) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.rpa_forge`
- **Table:** `bellum_rpa_forge`
- **Primary Record:** `BotRunner`
- **Secondary Record:** `ExtractionTemplate`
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
- `C`

### Declared Views
- `bellum-rpa_forge-ledger` — BotRunner Ledger (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `circuit-lab`
- **44 The Process Weaver** (`process-weaver`, I — The Core)
- **56 The Billing Mint** (`billing-mint`, II — The Business)
- **72 The Procurement Quay** (`procurement-quay`, II — The Business)

### Reference Ecosystems
- UiPath
- Microsoft Power Automate
- Robocorp

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- BotRunner workspace
- ExtractionTemplate workspace
- DocumentBatch workspace
- ExceptionQueue workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
