# World 49 — The Wiki Commons

> **World ID:** `world-49` · **Slug:** `wiki-commons` · **Continent:** I — The Core · **Functional Domain:** Enterprise Knowledge & RAG Index

---

## Core Specification

- **World ID:** `world-49`
- **World Name:** The Wiki Commons
- **Continent:** I — The Core
- **Functional Domain:** Enterprise Knowledge & RAG Index
- **Enterprise Discipline:** Enterprise Knowledge Management (KM)
- **Parent World:** `archive`
- **Planned Route:** `/world/wiki-commons`
- **Current Production Status:** `expansion-ready`
- **Primary Purpose:** Company-wide living encyclopedia powering verified SOPs, playbooks, semantic retrieval indexes, and knowledge freshness verification.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Maintain verified company SOPs, glossaries, and department wikis
- Manage semantic search embeddings and citation freshness cycles
- Surface contextual answers across Service Quarter and Signal Tower

### Owned Business Entities
- `KnowledgeArticle`
- `SOPDocument`
- `VerificationCycle`
- `SemanticIndex`

### Core Operations
- Maintain verified company SOPs, glossaries, and department wikis
- Manage semantic search embeddings and citation freshness cycles
- Surface contextual answers across Service Quarter and Signal Tower

### Supporting Capabilities
- search-indexing
- document-storage
- identity-access

### Data Dependencies & Relationships
- **Data Dependencies:** search-indexing, document-storage, identity-access
- **Inbound Relationships:** `archive`, `spec-library`, `service-quarter`, `academy`
- **Outbound Relationships:** `archive`, `spec-library`, `service-quarter`, `academy`
- **Shared Nexus Services:** search-indexing, document-storage, identity-access

### Explicit Exclusions
- Structured BI data catalogs (81 Lineage Lens)
- Training course assessments (96 Certification Hall)

### Overlap Risk & Mitigation
Risk of overlapping with the worlds that share a neighbour. Mitigated by scoping The Wiki Commons strictly to KnowledgeArticle, SOPDocument, VerificationCycle, SemanticIndex and leaving Structured BI data catalogs (81 Lineage Lens) to the world that owns it.

---

## Derived Record Schema

The schema is derived from the domain of the world, not from the archetype of its parent. A world that owns different records keeps different records.

- **Model:** `bellum.wiki_commons`
- **Table:** `bellum_wiki_commons`
- **Primary Record:** `KnowledgeArticle`
- **Secondary Record:** `SOPDocument`
- **Reference Label:** Record Ref
- **Accountable Owner Label:** Accountable Owner
- **Measure Label:** Target Score (%) (integer)
- **Advance Action:** Advance Stage
- **Resolution Action:** Mark Resolved

### Record Stages
- `Draft` — Draft
- `In Progress` — In Progress
- `Verified` — Verified
- `WF-E` — WF-E · Enterprise Knowledge Management (KM)
- `Closed` — Closed

### Workflow Codes
- `D`
- `E`

### Declared Views
- `bellum-wiki_commons-ledger` — KnowledgeArticle Ledger (list, grouped by stage)
- `bellum-d-board` — Workflow D Board (list, grouped by stage)
- `bellum-e-board` — Workflow E Board (list, grouped by stage)

---

## Spatial Geography & Connections

### Neighboring Worlds
- `archive`
- **48 The Spec Library** (`spec-library`, I — The Core)
- `service-quarter`
- `academy`

### Reference Ecosystems
- Confluence
- Guru
- Glean

---

## Assets, Interactivity & Production Handoff

### Existing Repository Assets
- `docs/universe/99-bellum-expansion.json` — the domain source of this world

### Potential Interactive Areas
- KnowledgeArticle workspace
- SOPDocument workspace
- VerificationCycle workspace
- SemanticIndex workspace

### Future Production Requirements
- The record schema above is generated from the domain, so a change to the entities of the world changes the table and the screens with it.
