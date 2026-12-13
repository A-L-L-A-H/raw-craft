# World 50 — The API Gateway

> **World ID:** `world-50` · **Slug:** `api-gateway` · **Continent:** I — The Core · **Functional Domain:** External API & Developer Portal

---

## Core Specification

- **World ID:** `world-50`
- **World Name:** The API Gateway
- **Continent:** I — The Core
- **Functional Domain:** External API & Developer Portal
- **Enterprise Discipline:** API Management & Traffic Governance
- **Parent World:** `portal-gate`
- **Planned Route:** `/world/api-gateway`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Fortified edge gateway issuing API keys, OAuth 2.0 tokens, OpenAPI contracts, rate limits, and partner developer documentation.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Publish versioned OpenAPI/GraphQL specifications and SDK docs
- Enforce authentication, quotas, throttling, and IP allowlists
- Track external API adoption, deprecation notices, and consumer health

### Owned Business Entities
- `ApiProduct`
- `ConsumerKey`
- `RateLimitPolicy`
- `OpenApiSpec`

### Core Operations
- Publish versioned OpenAPI/GraphQL specifications and SDK docs
- Enforce authentication, quotas, throttling, and IP allowlists
- Track external API adoption, deprecation notices, and consumer health

### Supporting Capabilities
- identity-access
- analytics-telemetry
- audit-governance

### Data Dependencies & Relationships
- **Data Dependencies:** identity-access, analytics-telemetry, audit-governance
- **Inbound Relationships:** `portal-gate`, `sync-conduit`, `mesh-exchange`, `partner-portal`
- **Outbound Relationships:** `portal-gate`, `sync-conduit`, `mesh-exchange`, `partner-portal`
- **Shared Nexus Services:** identity-access, analytics-telemetry, audit-governance

### Explicit Exclusions
- Internal cloud VPC mesh routing (87 Mesh Exchange)
- Partner commercial contracts (99 Partner Portal)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The API Gateway strictly to ApiProduct, ConsumerKey, RateLimitPolicy, OpenApiSpec and leaving Internal cloud VPC mesh routing (87 Mesh Exchange) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.api_gateway`
- **Table:** `bellum_api_gateway`
- **Primary Record:** `ApiProduct`
- **Secondary Record:** `ConsumerKey`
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
- `J`

### Declared Views
- `bellum-api_gateway-ledger` — ApiProduct Ledger (list, grouped by stage)
- `bellum-j-board` — Workflow J Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `portal-gate`
- **51 The Sync Conduit** (`sync-conduit`, I — The Core)
- **87 The Mesh Exchange** (`mesh-exchange`, III — The Frontier)
- **99 The Partner Portal** (`partner-portal`, III — The Frontier)

### Reference Ecosystems
- Kong
- Apigee
- AWS API Gateway

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- ApiProduct workspace
- ConsumerKey workspace
- RateLimitPolicy workspace
- OpenApiSpec workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
