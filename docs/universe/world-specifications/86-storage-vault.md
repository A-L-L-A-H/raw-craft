# World 86 — The Storage Vault

> **World ID:** `world-86` · **Slug:** `storage-vault` · **Continent:** III — The Frontier · **Functional Domain:** Databases, Object Stores & DR

---

## Core Specification

- **World ID:** `world-86`
- **World Name:** The Storage Vault
- **Continent:** III — The Frontier
- **Functional Domain:** Databases, Object Stores & DR
- **Enterprise Discipline:** Cloud Persistence & Disaster Recovery
- **Parent World:** `cloudworks`
- **Planned Route:** `/world/storage-vault`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Subterranean persistence vault governing managed relational databases, object buckets, encryption keys, point-in-time backups, and DR failover drills.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Operate managed SQL/NoSQL clusters, replication lag, and storage tiers
- Automate encrypted backup snapshots and multi-region failover tests
- Enforce lifecycle retention and cold-archival cost rules

### Owned Business Entities
- `DatabaseInstance`
- `ObjectBucket`
- `BackupSnapshot`
- `FailoverDrill`

### Core Operations
- Operate managed SQL/NoSQL clusters, replication lag, and storage tiers
- Automate encrypted backup snapshots and multi-region failover tests
- Enforce lifecycle retention and cold-archival cost rules

### Supporting Capabilities
- audit-governance
- analytics-telemetry
- event-bus

### Data Dependencies & Relationships
- **Data Dependencies:** audit-governance, analytics-telemetry, event-bus
- **Inbound Relationships:** `cloudworks`, `compute-grid`, `data-lakehouse`, `risk-bastion`
- **Outbound Relationships:** `cloudworks`, `compute-grid`, `data-lakehouse`, `risk-bastion`
- **Shared Nexus Services:** audit-governance, analytics-telemetry, event-bus

### Explicit Exclusions
- Analytical BI medallion modeling (78 Data Lakehouse)
- Business file wiki editing (49 Wiki Commons)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Storage Vault strictly to DatabaseInstance, ObjectBucket, BackupSnapshot, FailoverDrill and leaving Analytical BI medallion modeling (78 Data Lakehouse) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.storage_vault`
- **Table:** `bellum_storage_vault`
- **Primary Record:** `DatabaseInstance`
- **Secondary Record:** `ObjectBucket`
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
- `I`

### Declared Views
- `bellum-storage_vault-ledger` — DatabaseInstance Ledger (list, grouped by stage)
- `bellum-i-board` — Workflow I Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `cloudworks`
- **85 The Compute Grid** (`compute-grid`, III — The Frontier)
- **78 The Data Lakehouse** (`data-lakehouse`, III — The Frontier)
- **83 The Risk Bastion** (`risk-bastion`, III — The Frontier)

### Reference Ecosystems
- Cloud SQL
- AlloyDB
- Amazon S3
- GCS

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- DatabaseInstance workspace
- ObjectBucket workspace
- BackupSnapshot workspace
- FailoverDrill workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
