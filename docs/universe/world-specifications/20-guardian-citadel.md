# World 20 — The Guardian Citadel

> **World ID:** `world-20` · **Slug:** `guardian-citadel` · **Continent:** Continent III — The Frontier · **Functional Domain:** Security & Governance OS

---

## Core Specification

- **World ID:** `world-20`
- **World Name:** The Guardian Citadel
- **Continent:** Continent III — The Frontier
- **Functional Domain:** Security & Governance OS
- **Planned Route:** `/world/guardian-citadel`
- **SVG Namespace Prefix:** `gc-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Protect the entire CRAFT Universe through zero-trust identity governance, fine-grained access policies, compliance verification, privacy controls, and tamper-evident audit trails.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Enterprise SSO (SAML/OIDC), MFA enforcement, and session security policies
- Fine-grained RBAC/ABAC permission models across all 27 Worlds
- Security posture checks, vulnerability governance, and secret rotation policies
- Immutable audit log explorer, compliance controls (SOC2/ISO/GDPR), and risk registers

### Owned Business Entities
- `SecurityPolicy`
- `AccessRole`
- `SSOProvider`
- `ComplianceControl`
- `RiskRegisterItem`
- `AuditExport`
- `PrivacyRequest`

### Core Operations
- Configure SSO & MFA rules
- Audit cross-world permissions
- Investigate security alerts
- Generate compliance evidence packs
- Enforce privacy deletions

### Supporting Capabilities
- Policy guardrails enforced via Nexus Identity Core
- Automated compliance evidence collection from Cloudworks & Garage

### Data Dependencies & Relationships
- **Data Dependencies:** Immutable event logs from The Nexus Audit & Observability; Identity graph from The Nexus Identity Core; Contractual privacy terms from The Legal Hall
- **Inbound Relationships:** The Legal Hall (regulatory & DPA obligations); The Cloudworks (runtime security alerts); The Portal Gate (OAuth/API token audits); The Crew District (agent permission requests)
- **Outbound Relationships:** All 27 Worlds (enforced RBAC & security policies via Nexus); The Legal Hall (compliance attestations); The Observatory (risk & security posture scores)
- **Shared Nexus Services:** Identity Core, Audit & Observability, Event System, Workflow Foundation

### Explicit Exclusions
- Does NOT draft or negotiate commercial contracts or IP filings (owned by The Legal Hall)
- Does NOT manage cloud compute clusters or hosting deployments (owned by The Cloudworks)
- Does NOT execute financial accounting audits or tax filings (owned by The Treasury)

### Overlap Risk & Mitigation
Risk of colliding with Legal Hall (compliance vs legal contracts) and Portal Gate (API security vs connector setup). Boundary: Guardian Citadel owns technical security, IAM/SSO/MFA, audit trails, and risk/compliance controls; Legal Hall owns contracts and corporate law.

---

## Visual & Architectural Specification

- **Visual Identity:** An unmistakable octagonal angular fortress bastion built of dark beveled steel ramparts, recessed shield-slit watch windows, twin drawbridge pylons, and a glowing Acid Yellow perimeter seal.
- **Architectural Silhouette:** Heavy angular chamfered citadel tower rising from sloped bastion walls with crenelated steel parapets and twin vertical gatehouse pylons.
- **Primary Building Type:** Fortified Angular Security Bastion & Gatehouse
- **Architectural Language:** Architectural defense without creepy surveillance tropes—solid geometric interlocking shield plates, recessed warm amber control slits, and crisp Acid Yellow lock-seal geometry.
- **Structural Characteristics:** Sloped armored concrete plinth, octagonal chamfered steel keep, heavy recessed portcullis gate, rooftop encrypted shield emblem beacon.
- **Main Building:** The Octagonal Bastion Keep housing the IAM command core, compliance vault, and audit trail console.
- **Signature Landmark:** The Chamfered Octagonal Steel Bastion & Glowing Acid Yellow Shield-Seal Portcullis
- **Entrance Design:** Armored split steel gate flanked by twin monolithic pylons etched with hexagonal lock glyphs and crisp warning strips.
- **Signage:** Riveted steel plaque "20 THE GUARDIAN CITADEL" with Signal Orange "SECURITY & GOVERNANCE OS" strip and shield-keyhole emblem.

### Supporting Buildings
- SSO Gatehouse Checkpoints
- Audit Ledger Silo
- Key Rotation Bunker

### Environmental Props
- Chamfered steel ramparts
- Hexagonal lock gate pylons
- Hazard access barriers
- Encrypted beacon masts
- Armored cable ducts

### Ambient Storytelling Details
- Steady Acid Yellow verified-seal glow over the portcullis
- Crisp geometric light bands along armor seams
- Zero invasive cameras—pure architectural solidity

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Reinforced drawbridge span with heavy steel bollards and yellow-black checkpoint threshold.
- **Midground (Layers 03–05):** The angular octagonal Bastion Keep, recessed shield-seal portcullis, and flanking gatehouse pylons.
- **Background (Layers 01–02):** Legal Hall classical-industrial columns to the east and Cloudworks cooling towers rising to the south.
- **Lighting Characteristics:** High-discipline dark Graphite Ink steel surfaces sliced by razor-sharp Acid Yellow perimeter lines and warm amber recessed slits.
- **Visual Focal Point:** The illuminated shield-seal emblem above the heavy chamfered steel gatehouse.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **23 The Legal Hall** (`legal-hall`, Continent III — The Frontier)
- **19 The Observatory** (`observatory`, Continent III — The Frontier)
- **21 The Cloudworks** (`cloudworks`, Continent III — The Frontier)
- **11 The Treasury** (`treasury`, Continent II — The Business)

### Infrastructure Connections
- Compliance Bridge to Legal Hall
- Security Conduit to Cloudworks
- Audit Feed to Observatory
- Armored Link up to Treasury

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- None yet (blueprint-only in Prompt 02.5; scheduled for Prompt 03 vector production).

### Important Visual Assets
- `guardian-citadel-bastion.svg`
- `vault-door.svg`
- `warning-strip.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Gatehouse Portcullis (SSO & MFA)
- Bastion Keep (RBAC & Policies)
- Audit Silo (Compliance & Audit Trails)

### Asset Dependencies
- New standalone guardian-citadel.svg district illustration (Prompt 03)

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
