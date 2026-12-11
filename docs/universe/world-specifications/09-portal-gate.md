# World 09 — The Portal Gate

> **World ID:** `world-09` · **Slug:** `portal-gate` · **Continent:** Continent I — The Core · **Functional Domain:** Integration OS

---

## Core Specification

- **World ID:** `world-09`
- **World Name:** The Portal Gate
- **Continent:** Continent I — The Core
- **Functional Domain:** Integration OS
- **Planned Route:** `/world/portal-gate`
- **SVG Namespace Prefix:** `pg-*`
- **Current Production Status:** `standalone-svg-ready`
- **Primary Purpose:** Connect CRAFT reliably to external software systems via APIs, MCP servers, webhooks, and connector credentials while governing core workspace technical settings.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Third-party technical integrations and OAuth/API connector management
- MCP (Model Context Protocol) server registry and tool bindings
- Inbound and outbound webhook delivery, signing, and logs
- Workspace technical configuration and system administration settings

### Owned Business Entities
- `IntegrationConnector`
- `MCPServer`
- `WebhookEndpoint`
- `WebhookDelivery`
- `WorkspaceSetting`

### Core Operations
- Connect external SaaS/APIs
- Register MCP servers
- Manage webhook subscriptions
- Configure workspace system settings

### Supporting Capabilities
- Connector health checks
- Payload inspection & replay
- Rate-limit throttling

### Data Dependencies & Relationships
- **Data Dependencies:** Security policies from The Guardian Citadel; Marketplace listings from The Bazaar; Event routing via The Nexus Event System
- **Inbound Relationships:** The Bazaar (installed connector packages); The Circuit Lab (outbound integration actions); External Systems (incoming webhooks & API calls)
- **Outbound Relationships:** The Circuit Lab (normalized external trigger events); The Crew District (MCP tool endpoints for agents); The Observatory (integration health telemetry)
- **Shared Nexus Services:** Identity Core, Event System, Audit & Observability, Data Foundation

### Explicit Exclusions
- Does NOT manage partner portals, customer forums, or external community relationships (owned by The Network — World 27)
- Does NOT operate the extension storefront or browse third-party themes/packs (owned by The Bazaar — World 24)
- Does NOT own SSO, MFA, IAM policies, or compliance audits (owned by The Guardian Citadel — World 20)

### Overlap Risk & Mitigation
Critical explicit separation from The Network (World 27): Portal Gate owns technical machine-to-machine plumbing (APIs, MCP, webhooks, connector auth); The Network owns human/partner external ecosystems (partner portals, developer communities, forums).

---

## Visual & Architectural Specification

- **Visual Identity:** A monumental segmented stone-and-iron keystone gateway glowing with a swirling Signal Orange and golden energy vortex, flanked by crown and infinity banners and glowing stone lanterns.
- **Architectural Silhouette:** Heavy semicircular segmented stone arch with orange keystone inlays, flanking vertical banners, glowing sentinel lanterns, and ascending wide central staircase.
- **Primary Building Type:** Monumental Keystone Energy Gateway Arch
- **Architectural Language:** Underground-fantasy meets industrial tunnel engineering—beveled concrete voussoirs, riveted orange keystone plates, and a swirling luminous energy portal.
- **Structural Characteristics:** Thick concentric stone ring with recessed orange telemetry blocks, twin side banner pylons, stepped central staircase, illuminated Acid Yellow entry lanterns.
- **Main Building:** The Great Keystone Portal Arch acting as the technical ingress/egress threshold of Continent I.
- **Signature Landmark:** The Swirling Signal Orange & Gold Vortex Inside the Segmented Stone Keystone Arch
- **Entrance Design:** Ascending wide slate staircase flanked by glowing Acid Yellow lanterns leading directly into the swirling orange portal.
- **Signage:** Centered overhead plate "09 THE PORTAL GATE" with "INTEGRATION OS" orange strip, left CRAFT crown banner, and right infinity-loop banner.

### Supporting Buildings
- Left MCP Relay Pylon
- Right Webhook Switch Pylon
- Lantern Guard Pedestals

### Environmental Props
- Swirling energy vortex
- Left CRAFT crown banner
- Right infinity banner
- Twin glowing stone lanterns
- Ascending stone steps

### Ambient Storytelling Details
- Slow spiraling golden-orange plasma ribbons inside the arch
- Silhouetted travelers ascending the steps
- Warm reflected light on staircase treads

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Wide stone plaza threshold with twin Acid Yellow lanterns and iron guide rails.
- **Midground (Layers 03–05):** The massive segmented stone arch, swirling vortex core, flanking orange banners, and ascending central steps.
- **Background (Layers 01–02):** Central Nexus bridge span connecting Continent I directly toward Continent II (The Business) and Continent III (The Frontier).
- **Lighting Characteristics:** Intense radial warm orange-white luminance radiating outward from the vortex core, rim-lighting the inner stone blocks and staircase.
- **Visual Focal Point:** The luminous swirling orange-gold vortex centered inside the massive dark stone arch.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **04 The Crew District** (`crew-district`, Continent I — The Core)
- **05 The Workshop** (`workshop`, Continent I — The Core)
- **03 The Garage** (`garage`, Continent I — The Core)
- **27 The Network** (`network`, Continent III — The Frontier)

### Infrastructure Connections
- Central Plaza Axis to Headquarters
- Walkway to Crew District & Workshop
- Stone Path to Garage
- Nexus Portal Spine to The Network & The Bazaar

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/districts/portal-gate/portal-gate.svg`
- `public/assets/illustrations/districts/portal-gate.png`
- `src/assets/icons/destinations/portal-gate.svg`

### Important Visual Assets
- `portal-gate.svg`
- `craft-portal-ring.svg`
- `stone-stairs.svg`
- `crown-banner.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Swirling Portal Core (Active Connectors)
- Left Crown Pylon (MCP Servers)
- Right Infinity Pylon (Webhooks & APIs)

### Asset Dependencies
- Existing Prompt 02 standalone portal-gate.svg and craft-portal-ring.svg

### Future Production Requirements
- Compose dramatic animated portal vortex and stepped threshold scene for Prompt 03
