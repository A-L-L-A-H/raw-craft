# World 87 — The Mesh Exchange

> **World ID:** `world-87` · **Slug:** `mesh-exchange` · **Continent:** III — The Frontier · **Functional Domain:** Cloud Networking, DNS & Service Mesh

---

## Core Specification

- **World ID:** `world-87`
- **World Name:** The Mesh Exchange
- **Continent:** III — The Frontier
- **Functional Domain:** Cloud Networking, DNS & Service Mesh
- **Enterprise Discipline:** Cloud Networking & Edge Delivery
- **Parent World:** `cloudworks`
- **Planned Route:** `/world/mesh-exchange`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Interconnect tower controlling VPC peering, mTLS service meshes, global CDN edge caching, DNS zones, and WAF traffic rules.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Govern VPC subnets, private interconnects, and zero-trust mTLS meshes
- Operate global DNS zones, SSL certificates, and CDN edge routing
- Mitigate DDoS bursts and inspect ingress latency anomalies

### Owned Business Entities
- `VpcNetwork`
- `DnsZone`
- `MeshPolicy`
- `EdgeRoute`

### Core Operations
- Govern VPC subnets, private interconnects, and zero-trust mTLS meshes
- Operate global DNS zones, SSL certificates, and CDN edge routing
- Mitigate DDoS bursts and inspect ingress latency anomalies

### Supporting Capabilities
- analytics-telemetry
- audit-governance
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** analytics-telemetry, audit-governance, event-bus
- **Inbound Relationships:** `cloudworks`, `compute-grid`, `api-gateway`, `secops-watch`
- **Outbound Relationships:** `cloudworks`, `compute-grid`, `api-gateway`, `secops-watch`
- **Shared Nexus Services:** analytics-telemetry, audit-governance, event-bus

### Explicit Exclusions
- Partner developer API key billing (50 API Gateway)
- SIEM threat hunting (84 SecOps Watch)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Mesh Exchange strictly to VpcNetwork, DnsZone, MeshPolicy, EdgeRoute and leaving Partner developer API key billing (50 API Gateway) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.mesh_exchange`
- **Table:** `bellum_mesh_exchange`
- **Primary Record:** `VpcNetwork`
- **Secondary Record:** `DnsZone`
- **Reference Label:** Matter / Control Ref
- **Accountable Owner Label:** Governance Lead
- **Measure Label:** Controls / Risk Score (integer)
- **Advance Action:** Advance Control
- **Resolution Action:** Mark Certified

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-J` — WF-J · Cloud Networking & Edge Delivery
- `Closed` — Closed

### Workflow Codes
- `I`
- `J`

### Declared Views
- `bellum-mesh_exchange-ledger` — VpcNetwork Ledger (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)
- `bellum-j-board` — Workflow J Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `cloudworks`
- **85 The Compute Grid** (`compute-grid`, III — The Frontier)
- **50 The API Gateway** (`api-gateway`, I — The Core)
- **84 The SecOps Watch** (`secops-watch`, III — The Frontier)

### Reference Ecosystems
- Cloudflare
- Istio
- Google Cloud Armor

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- VpcNetwork workspace
- DnsZone workspace
- MeshPolicy workspace
- EdgeRoute workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
