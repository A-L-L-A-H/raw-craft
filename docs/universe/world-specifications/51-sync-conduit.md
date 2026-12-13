# World 51 — The Sync Conduit

> **World ID:** `world-51` · **Slug:** `sync-conduit` · **Continent:** I — The Core · **Functional Domain:** iPaaS Connectors & Webhook Pipelines

---

## Core Specification

- **World ID:** `world-51`
- **World Name:** The Sync Conduit
- **Continent:** I — The Core
- **Functional Domain:** iPaaS Connectors & Webhook Pipelines
- **Enterprise Discipline:** Enterprise Application Integration (EAI / iPaaS)
- **Parent World:** `portal-gate`
- **Planned Route:** `/world/sync-conduit`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Bi-directional integration manifold running certified SaaS connectors, schema transformations, webhook retries, and dead-letter queues.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Synchronize master entities with external ERP, CRM, and logistics systems
- Guarantee reliable webhook delivery with cryptographic signatures and DLQs
- Map and validate external payloads into canonical CRAFT schemas

### Owned Business Entities
- `ConnectorInstance`
- `WebhookSubscription`
- `SchemaMap`
- `DeadLetterEvent`

### Core Operations
- Synchronize master entities with external ERP, CRM, and logistics systems
- Guarantee reliable webhook delivery with cryptographic signatures and DLQs
- Map and validate external payloads into canonical CRAFT schemas

### Supporting Capabilities
- event-bus
- audit-governance
- analytics-telemetry

### Data Dependencies & Relationships
- **Data Dependencies:** event-bus, audit-governance, analytics-telemetry
- **Inbound Relationships:** `portal-gate`, `api-gateway`, `trigger-relay`, `data-lakehouse`
- **Outbound Relationships:** `portal-gate`, `api-gateway`, `trigger-relay`, `data-lakehouse`
- **Shared Nexus Services:** event-bus, audit-governance, analytics-telemetry

### Explicit Exclusions
- Analytical ELT data lake tables (78 Data Lakehouse)
- Legacy screen-scraping bots (45 RPA Forge)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Sync Conduit strictly to ConnectorInstance, WebhookSubscription, SchemaMap, DeadLetterEvent and leaving Analytical ELT data lake tables (78 Data Lakehouse) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.sync_conduit`
- **Table:** `bellum_sync_conduit`
- **Primary Record:** `ConnectorInstance`
- **Secondary Record:** `WebhookSubscription`
- **Reference Label:** Billing Reference
- **Accountable Owner Label:** Billing Owner
- **Measure Label:** Billed Amount (USD) (currency)
- **Advance Action:** Advance Billing
- **Resolution Action:** Mark Billed

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Enterprise Application Integration (EAI / iPaaS)
- `WF-J` — WF-J · Enterprise Application Integration (EAI / iPaaS)
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`
- `J`

### Declared Views
- `bellum-sync_conduit-ledger` — ConnectorInstance Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)
- `bellum-j-board` — Workflow J Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `portal-gate`
- **50 The API Gateway** (`api-gateway`, I — The Core)
- **43 The Trigger Relay** (`trigger-relay`, I — The Core)
- **78 The Data Lakehouse** (`data-lakehouse`, III — The Frontier)

### Reference Ecosystems
- MuleSoft
- Workato
- Airbyte

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ConnectorInstance workspace
- WebhookSubscription workspace
- SchemaMap workspace
- DeadLetterEvent workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
