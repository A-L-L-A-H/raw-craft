# World 23 — The Legal Hall

> **World ID:** `world-23` · **Slug:** `legal-hall` · **Continent:** Continent III — The Frontier · **Functional Domain:** Legal & Contract OS

---

## Core Specification

- **World ID:** `world-23`
- **World Name:** The Legal Hall
- **Continent:** Continent III — The Frontier
- **Functional Domain:** Legal & Contract OS
- **Planned Route:** `/world/legal-hall`
- **SVG Namespace Prefix:** `lh-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Author, review, execute, and govern legally binding agreements, corporate filings, intellectual property records, and contractual obligations across the company.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Contract lifecycle management (drafting, clause libraries, redlining, approvals)
- Binding e-signature execution and executed contract repository
- Corporate governance records, board resolutions, cap tables, and entity filings
- Intellectual property registry (patents, trademarks, OSS licenses) and obligation reminders

### Owned Business Entities
- `Contract`
- `ClauseTemplate`
- `SignatureEnvelope`
- `CorporateFiling`
- `IPAsset`
- `LegalObligation`
- `LegalMatter`

### Core Operations
- Draft & redline contracts
- Dispatch e-signature envelopes
- Track renewal/obligation deadlines
- Maintain corporate & IP registries

### Supporting Capabilities
- AI clause review powered by Signal Tower & Archive playbooks
- Automated renewal alerts via Circuit Lab

### Data Dependencies & Relationships
- **Data Dependencies:** Deal terms from The Exchange; Compliance attestations from The Guardian Citadel; Vendor agreements from The Supply Yard
- **Inbound Relationships:** The Exchange (customer MSA/order-form review requests); The Supply Yard (vendor agreements); The People Commons (employment & NDA templates); The Research Lab (patent & IP disclosures)
- **Outbound Relationships:** The Exchange (executed signed contracts); The Guardian Citadel (regulatory & privacy obligations); The Headquarters (board & corporate governance filings)
- **Shared Nexus Services:** Identity Core, Audit & Observability, Workflow Foundation, Universal Search

### Explicit Exclusions
- Does NOT store informal engineering wikis, product notes, or team SOPs (owned by The Archive)
- Does NOT configure SSO/MFA or technical IAM permissions (owned by The Guardian Citadel)
- Does NOT book financial revenue or pay invoices (owned by The Treasury)

### Overlap Risk & Mitigation
Risk of colliding with Archive (legal contracts vs general docs) and Guardian Citadel (legal governance vs technical security). Boundary: Legal Hall owns legally binding instruments, e-signatures, corporate records, and IP.

---

## Visual & Architectural Specification

- **Visual Identity:** A dignified neo-industrial neoclassical hall with tall fluted Bone Paper stone colonnades, a crisp triangular steel-ribbed pediment, balanced iron scales finial, and sealed bronze doors.
- **Architectural Silhouette:** Wide symmetrical temple-hall facade with six tall vertical columns, crisp low triangular industrial pediment, stepped grand plinth, and flanking archive vaults.
- **Primary Building Type:** Formal Neoclassical-Industrial Civic Records Hall
- **Architectural Language:** Ordered institutional permanence—tall Bone Paper stone columns, sharp Graphite Ink shadows, bronze-orange seal plaques, and zero zine chaos inside the formal portico.
- **Structural Characteristics:** Symmetrical portico of six rectangular fluted columns, riveted steel triangular gable pediment, wide granite stair plinth, twin bronze-framed seal doors.
- **Main Building:** The Hall of Instruments housing the contract signing rotunda, clause archive, and corporate seal chamber.
- **Signature Landmark:** The Six-Column Bone Paper Portico & Balanced Industrial Scales Pediment Finial
- **Entrance Design:** Wide symmetrical granite staircase ascending to tall recessed bronze-and-ink double doors topped by a crisp Signal Orange seal transom.
- **Signage:** Engraved horizontal architrave plate "23 THE LEGAL HALL" with Signal Orange "LEGAL & CONTRACT OS" strip and balanced-scales mark.

### Supporting Buildings
- E-Signature Registry Wing
- IP & Patent Vault
- Corporate Governance Chambers

### Environmental Props
- Fluted Bone Paper columns
- Balanced iron scales finial
- Granite stair plinth
- Bronze seal lanterns
- Engraved charter plaques

### Ambient Storytelling Details
- Crisp vertical light beams washing down the fluted columns
- Warm glowing signing-chamber windows behind the portico
- Orderly symmetrical stone paving

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Formal stepped granite promenade with symmetrical bronze lantern pedestals.
- **Midground (Layers 03–05):** The six-column Bone Paper portico, riveted steel pediment with scales finial, and flanking registry wings.
- **Background (Layers 01–02):** Guardian Citadel armored bastion immediately west and The Archive dome across the high bridge to the north.
- **Lighting Characteristics:** Clean architectural uplighting illuminating the Bone Paper columns against deep Graphite Ink recesses, accented by warm bronze door light.
- **Visual Focal Point:** The crisp symmetrical Bone Paper colonnade and balanced scales finial atop the riveted pediment.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **20 The Guardian Citadel** (`guardian-citadel`, Continent III — The Frontier)
- **25 The Academy** (`academy`, Continent III — The Frontier)
- **08 The Archive** (`archive`, Continent I — The Core)
- **24 The Bazaar** (`bazaar`, Continent III — The Frontier)

### Infrastructure Connections
- Compliance Bridge from Guardian Citadel
- Vault Tunnel to Archive
- License Corridor to The Bazaar
- Governance Walk to Academy

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- None yet (blueprint-only in Prompt 02.5; scheduled for Prompt 03 vector production).

### Important Visual Assets
- `legal-hall-colonnade.svg`
- `stone-stairs.svg`
- `street-lamp.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Main Portico (Active Contracts & E-Sign)
- Left Wing (Clause Library & Matters)
- Right Vault (Corporate & IP Records)

### Asset Dependencies
- New standalone legal-hall.svg district illustration (Prompt 03)

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
