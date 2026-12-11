# World 21 — The Cloudworks

> **World ID:** `world-21` · **Slug:** `cloudworks` · **Continent:** Continent III — The Frontier · **Functional Domain:** Cloud & Infrastructure OS

---

## Core Specification

- **World ID:** `world-21`
- **World Name:** The Cloudworks
- **Continent:** Continent III — The Frontier
- **Functional Domain:** Cloud & Infrastructure OS
- **Planned Route:** `/world/cloudworks`
- **SVG Namespace Prefix:** `cw-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Provision, run, scale, and observe the cloud compute, storage, network, and deployment environments powering CRAFT and user applications.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Cloud clusters, hosting environments (dev/staging/prod), and deployment targets
- Compute runtimes, scaling policies, object/block storage, and database instances
- Virtual networks, domains, TLS certificates, ingress routing, and load balancing
- Infrastructure metrics, uptime monitors, incident alerts, and cloud cost telemetry

### Owned Business Entities
- `CloudCluster`
- `DeploymentEnvironment`
- `RuntimeService`
- `StorageVolume`
- `NetworkRoute`
- `InfraAlert`

### Core Operations
- Provision environments
- Deploy release artifacts
- Scale runtime services
- Manage domains & TLS
- Respond to infrastructure alerts

### Supporting Capabilities
- Zero-downtime rollbacks triggered from Garage
- Self-hosted GPU node pools for Signal Tower
- Cloud spend reporting to Treasury

### Data Dependencies & Relationships
- **Data Dependencies:** Release artifacts from The Garage; Security network policies from The Guardian Citadel
- **Inbound Relationships:** The Garage (packaged release artifacts to deploy); The Signal Tower (self-hosted model cluster allocations); The Guardian Citadel (network & encryption rules)
- **Outbound Relationships:** The Observatory (uptime, latency & infra utilization telemetry); The Treasury (cloud infrastructure spend reports); The Mission Yard (automated incident tickets)
- **Shared Nexus Services:** Audit & Observability, Event System, Billing Foundation, Identity Core

### Explicit Exclusions
- Does NOT manage Git source control, PR code reviews, or unit-test CI authoring (owned by The Garage)
- Does NOT manage physical factories, trucks, or plant equipment (owned by The Operations Plant)
- Does NOT configure third-party SaaS OAuth webhooks (owned by The Portal Gate)

### Overlap Risk & Mitigation
Risk of colliding with Garage (CI/CD release vs hosting runtime). Boundary: Garage builds and tests software into versioned releases; Cloudworks owns the live cloud servers, environments, storage, and networks where those releases run.

---

## Visual & Architectural Specification

- **Visual Identity:** An elevated industrial sky-city of ribbed vertical server monolith towers linked by glowing fiber sky-bridges, huge turbine cooling stacks, and billowing stylized cloud-steam rings.
- **Architectural Silhouette:** Cluster of three staggered tall slatted server monolith towers bridged by horizontal cable gantries and flanked by twin cylindrical cooling turbines.
- **Primary Building Type:** Elevated Server Monolith Cluster & Cooling Tower Works
- **Architectural Language:** Monumental brutalist data-center architecture with crisp horizontal louver fins, Acid Yellow rack-status LED bands, Signal Orange coolant pipes, and stylized vapor plumes.
- **Structural Characteristics:** Triple vertical server slab towers, elevated steel gantry sky-bridges, twin wide-flue cooling fans, heavy concrete raised-floor viaduct.
- **Main Building:** The Tri-Tower Compute Cluster housing active runtime racks, network switch core, and cooling manifolds.
- **Signature Landmark:** The Three Bridged Slatted Server Monoliths & Glowing Acid Yellow Rack Status Bands
- **Entrance Design:** Elevated fiber-bridge catwalk descending into an industrial switching lobby framed by massive Signal Orange cooling pipes.
- **Signage:** Technical plate "21 THE CLOUDWORKS" with Signal Orange "CLOUD & INFRASTRUCTURE OS" strip and server-rack/cloud mark.

### Supporting Buildings
- Storage Silo Array
- Ingress Network Substation
- Cooling Turbine Deck

### Environmental Props
- Slatted server monoliths
- Overhead fiber sky-bridges
- Cylindrical cooling turbines
- Orange coolant manifolds
- Rack status LED strips

### Ambient Storytelling Details
- Rhythmic Acid Yellow horizontal rack status bars
- Stylized comic-ink cooling vapor drifting cleanly upward
- Glowing fiber conduits spanning between towers

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Elevated steel mesh catwalk with heavy orange fiber bundles and industrial safety rails.
- **Midground (Layers 03–05):** The three bridged server monoliths, twin cooling turbines, and glowing network substation.
- **Background (Layers 01–02):** Sky Bridge sweeping north back toward Continent I Garage and Signal Tower.
- **Lighting Characteristics:** Crisp Graphite Ink tower facades punctuated by neat rows of Acid Yellow LEDs and warm orange turbine exhaust lighting.
- **Visual Focal Point:** The illuminated central fiber sky-bridge joining the three tall slatted server monoliths.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **19 The Observatory** (`observatory`, Continent III — The Frontier)
- **20 The Guardian Citadel** (`guardian-citadel`, Continent III — The Frontier)
- **22 The Operations Plant** (`operations-plant`, Continent III — The Frontier)
- **03 The Garage** (`garage`, Continent I — The Core)

### Infrastructure Connections
- Release Deployment Sky-Bridge from Garage
- Data Fiber Conduit to Observatory
- Security Link from Guardian Citadel
- IoT Edge Trunk to Operations Plant

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/environmental/conduit-pipe.svg`
- `src/assets/illustrations/environmental/overhead-cable.svg`

### Important Visual Assets
- `cloudworks-towers.svg`
- `conduit-pipe.svg`
- `overhead-cable.svg`
- `platform-deck.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Center Monolith (Live Environments)
- Storage Silos (Databases & Storage)
- Network Substation (Routing & Uptime)

### Asset Dependencies
- New standalone cloudworks.svg district illustration (Prompt 03)
- Existing conduit-pipe & overhead-cable props

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
