# World 99 — The Partner Portal

> **World ID:** `world-99` · **Slug:** `partner-portal` · **Continent:** III — The Frontier · **Functional Domain:** B2B Partner & Supplier Federation

---

## Core Specification

- **World ID:** `world-99`
- **World Name:** The Partner Portal
- **Continent:** III — The Frontier
- **Functional Domain:** B2B Partner & Supplier Federation
- **Enterprise Discipline:** Partner Relationship Management (PRM) & External Portals
- **Parent World:** `network`
- **Planned Route:** `/world/partner-portal`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Outer federation gateway enabling resellers, agencies, suppliers, and strategic allies to register deals, collaborate on orders, and access scoped views.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Operate federated external portals for channel partners and key vendors
- Manage partner tiering, deal registration, MDF funds, and co-selling
- Enforce tenant-isolated access boundaries across all external collaborators

### Owned Business Entities
- `PartnerAccount`
- `DealRegistration`
- `FederationScope`
- `MdfAllocation`

### Core Operations
- Operate federated external portals for channel partners and key vendors
- Manage partner tiering, deal registration, MDF funds, and co-selling
- Enforce tenant-isolated access boundaries across all external collaborators

### Supporting Capabilities
- identity-access
- audit-governance
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, audit-governance, event-bus
- **Inbound Relationships:** `network`, `api-gateway`, `extension-exchange`, `deal-desk`, `procurement-quay`
- **Outbound Relationships:** `network`, `api-gateway`, `extension-exchange`, `deal-desk`, `procurement-quay`
- **Shared Nexus Services:** identity-access, audit-governance, event-bus

### Explicit Exclusions
- Internal employee SSO directory (82 Identity Keep)
- Public retail storefront checkout (66 Storefront Pier)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Partner Portal strictly to PartnerAccount, DealRegistration, FederationScope, MdfAllocation and leaving Internal employee SSO directory (82 Identity Keep) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.partner_portal`
- **Table:** `bellum_partner_portal`
- **Primary Record:** `PartnerAccount`
- **Secondary Record:** `DealRegistration`
- **Reference Label:** Account / Deal Ref
- **Accountable Owner Label:** Commercial Lead
- **Measure Label:** Deal Value (USD) (currency)
- **Advance Action:** Advance Pipeline
- **Resolution Action:** Mark Won

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-C` — WF-C · Partner Relationship Management (PRM) & External Portals
- `WF-J` — WF-J · Partner Relationship Management (PRM) & External Portals
- `Closed` — Closed

### Workflow Codes
- `B`
- `C`
- `J`

### Declared Views
- `bellum-partner_portal-ledger` — PartnerAccount Ledger (list, grouped by stage)
- `bellum-b-board` — Workflow B Board (list, grouped by stage)
- `bellum-c-board` — Workflow C Board (list, grouped by stage)
- `bellum-j-board` — Workflow J Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `network`
- **50 The API Gateway** (`api-gateway`, I — The Core)
- **94 The Extension Exchange** (`extension-exchange`, III — The Frontier)
- **53 The Deal Desk** (`deal-desk`, II — The Business)
- **72 The Procurement Quay** (`procurement-quay`, II — The Business)

### Reference Ecosystems
- Salesforce Experience Cloud
- PartnerStack
- SAP Business Network

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- PartnerAccount workspace
- DealRegistration workspace
- FederationScope workspace
- MdfAllocation workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
