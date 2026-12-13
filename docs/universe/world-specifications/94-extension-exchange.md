# World 94 — The Extension Exchange

> **World ID:** `world-94` · **Slug:** `extension-exchange` · **Continent:** III — The Frontier · **Functional Domain:** App Store & Certified Add-Ons

---

## Core Specification

- **World ID:** `world-94`
- **World Name:** The Extension Exchange
- **Continent:** III — The Frontier
- **Functional Domain:** App Store & Certified Add-Ons
- **Enterprise Discipline:** Ecosystem Marketplace & Extension Distribution
- **Parent World:** `bazaar`
- **Planned Route:** `/world/extension-exchange`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Curated marketplace where partner developers publish signed CRAFT add-ons, security-reviewed connectors, and metered extensions.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Review, sign, and list third-party CRAFT World extensions and add-ons
- Manage workspace installation lifecycles, compatibility versions, and upgrades
- Track marketplace billing splits and extension health telemetry

### Owned Business Entities
- `MarketplaceApp`
- `AppSubmission`
- `WorkspaceInstall`
- `PublisherPayout`

### Core Operations
- Review, sign, and list third-party CRAFT World extensions and add-ons
- Manage workspace installation lifecycles, compatibility versions, and upgrades
- Track marketplace billing splits and extension health telemetry

### Supporting Capabilities
- identity-access
- audit-governance
- analytics-telemetry

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, analytics-telemetry
- **Inbound Relationships:** `bazaar`, `template-market`, `api-gateway`, `partner-portal`
- **Outbound Relationships:** `bazaar`, `template-market`, `api-gateway`, `partner-portal`
- **Shared Nexus Services:** identity-access, audit-governance, analytics-telemetry

### Explicit Exclusions
- Internal private UI component packages (42 Component Mill)
- Core API rate limiting (50 API Gateway)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Extension Exchange strictly to MarketplaceApp, AppSubmission, WorkspaceInstall, PublisherPayout and leaving Internal private UI component packages (42 Component Mill) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.extension_exchange`
- **Table:** `bellum_extension_exchange`
- **Primary Record:** `MarketplaceApp`
- **Secondary Record:** `AppSubmission`
- **Reference Label:** Record Ref
- **Accountable Owner Label:** Accountable Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Resolved

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `Closed` — Closed

### Workflow Codes
- `J`

### Declared Views
- `bellum-extension_exchange-ledger` — MarketplaceApp Ledger (list, grouped by stage)
- `bellum-j-board` — Workflow J Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `bazaar`
- **95 The Template Market** (`template-market`, III — The Frontier)
- **50 The API Gateway** (`api-gateway`, I — The Core)
- **99 The Partner Portal** (`partner-portal`, III — The Frontier)

### Reference Ecosystems
- Salesforce AppExchange
- Atlassian Marketplace
- Odoo Apps

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- MarketplaceApp workspace
- AppSubmission workspace
- WorkspaceInstall workspace
- PublisherPayout workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
