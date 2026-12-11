# World 22 — The Operations Plant

> **World ID:** `world-22` · **Slug:** `operations-plant` · **Continent:** Continent III — The Frontier · **Functional Domain:** Physical Operations OS

---

## Core Specification

- **World ID:** `world-22`
- **World Name:** The Operations Plant
- **Continent:** Continent III — The Frontier
- **Functional Domain:** Physical Operations OS
- **Planned Route:** `/world/operations-plant`
- **SVG Namespace Prefix:** `op-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Plan, run, and maintain real-world physical production lines, equipment fleets, facilities, quality inspections, and IoT-connected operational assets.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Bill of materials (BOM), manufacturing production runs, and shop-floor work orders
- Preventive & corrective equipment maintenance and physical asset lifecycle
- Quality assurance inspections, defect tracking, and safety checklists
- Facility management, fleet vehicle tracking, and IoT sensor telemetry intake

### Owned Business Entities
- `ProductionOrder`
- `BillOfMaterials`
- `PhysicalAsset`
- `MaintenanceTicket`
- `QualityInspection`
- `FleetVehicle`
- `IoTSensor`

### Core Operations
- Schedule production runs
- Execute shop-floor work orders
- Log quality inspections
- Dispatch equipment maintenance
- Monitor fleet & IoT streams

### Supporting Capabilities
- Edge telemetry ingestion via Cloudworks & Portal Gate
- Automated maintenance triggers via Circuit Lab

### Data Dependencies & Relationships
- **Data Dependencies:** Raw material availability from The Supply Yard; IoT runtime ingestion from The Cloudworks; Automation rules from The Circuit Lab
- **Inbound Relationships:** The Supply Yard (raw material deliveries); The Product Foundry (hardware BOM specifications); The Cloudworks (IoT telemetry gateways)
- **Outbound Relationships:** The Supply Yard (finished manufactured goods stock); The Treasury (production & asset depreciation costs); The Observatory (OEE, yield & downtime analytics)
- **Shared Nexus Services:** Event System, Workflow Foundation, Data Foundation, Audit & Observability

### Explicit Exclusions
- Does NOT manage supplier purchase orders, retail warehousing, or eCommerce parcel shipping (owned by The Supply Yard)
- Does NOT host cloud compute clusters or software repositories (owned by The Cloudworks & Garage)
- Does NOT manage human shift payroll or HR leave policies (owned by The People Commons)

### Overlap Risk & Mitigation
Risk of colliding with Supply Yard (production vs procurement/inventory). Boundary: Supply Yard buys raw stock and ships finished inventory; Operations Plant runs the physical machinery, manufacturing work orders, maintenance, facilities, and fleet.

---

## Visual & Architectural Specification

- **Visual Identity:** A monumental roaring factory complex with twin tall Rust-and-Orange smokestacks, exposed interlocking giant gear drums, ribbed assembly hall bays, and a fleet service yard.
- **Architectural Silhouette:** Broad stepped heavy-factory complex anchored by twin tall banded smokestacks, an exterior rotating gear-housing turbine, and multi-bay clerestory assembly halls.
- **Primary Building Type:** Heavy Manufacturing Factory & Fleet Operations Plant
- **Architectural Language:** Classic heavy-industry graphic comic styling—riveted Rust steel cladding, giant interlocking cogs, hazard-striped bay floors, and warm molten-amber furnace windows.
- **Structural Characteristics:** Long ribbed assembly hall, twin tall striped exhaust stacks, exposed side gear-box machine, fleet maintenance garage wing, overhead utility pipe bridge.
- **Main Building:** The Main Assembly Plant & Gear Works housing production lines, quality booths, and IoT control gantry.
- **Signature Landmark:** The Twin Banded Signal Orange Smokestacks & Giant Exposed Interlocking Gear Assembly
- **Entrance Design:** Heavy industrial roller gate striped with Acid Yellow/Graphite Ink chevrons flanked by fleet parking lanes and illuminated pressure gauges.
- **Signage:** Bold bolted steel plate "22 THE OPERATIONS PLANT" with Signal Orange "PHYSICAL OPERATIONS OS" strip and interlocking-gear badge.

### Supporting Buildings
- Fleet Maintenance Bay
- Quality Control Lab
- IoT Telemetry Substation

### Environmental Props
- Giant exposed gear assembly
- Twin banded smokestacks
- Fleet service rig
- Pressurized overhead pipes
- Hazard floor chevrons

### Ambient Storytelling Details
- Warm amber assembly-bay glow
- Clean stylized graphic exhaust puffs
- Rotating interlocking steel cogs

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Heavy concrete plant apron with painted yellow fleet lanes, steel pipe trench, and safety bollards.
- **Midground (Layers 03–05):** The long ribbed assembly hall, giant side gear housing, twin tall banded smokestacks, and fleet service bay.
- **Background (Layers 01–02):** Heavy freight rail viaduct rising toward Continent II Supply Yard and Cloudworks cooling towers to the west.
- **Lighting Characteristics:** Warm furnace-amber interior assembly light paired with crisp industrial floodlights and high-visibility Acid Yellow safety markers.
- **Visual Focal Point:** The giant exposed interlocking steel gear drum mounted alongside the twin tall orange-banded smokestacks.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **21 The Cloudworks** (`cloudworks`, Continent III — The Frontier)
- **26 The Research Lab** (`research-lab`, Continent III — The Frontier)
- **16 The Supply Yard** (`supply-yard`, Continent II — The Business)
- **06 The Circuit Lab** (`circuit-lab`, Continent I — The Core)

### Infrastructure Connections
- Heavy Material Rail Viaduct to Supply Yard
- IoT Edge Trunk to Cloudworks
- Industrial Tunnel to Circuit Lab
- Prototype Transfer to Research Lab

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/environmental/gear-machine.svg`

### Important Visual Assets
- `operations-plant-factory.svg`
- `gear-machine.svg`
- `conduit-pipe.svg`
- `warning-strip.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Main Assembly Hall (Work Orders & Production)
- Gear Works (Maintenance & Assets)
- Fleet Bay (Facilities, Fleet & IoT)

### Asset Dependencies
- New standalone operations-plant.svg district illustration (Prompt 03)
- Existing gear-machine & conduit props

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
