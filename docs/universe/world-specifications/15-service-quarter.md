# World 15 — The Service Quarter

> **World ID:** `world-15` · **Slug:** `service-quarter` · **Continent:** Continent II — The Business · **Functional Domain:** Customer Service OS

---

## Core Specification

- **World ID:** `world-15`
- **World Name:** The Service Quarter
- **Continent:** Continent II — The Business
- **Functional Domain:** Customer Service OS
- **Planned Route:** `/world/service-quarter`
- **SVG Namespace Prefix:** `sq-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Deliver fast, empathetic post-sale customer support, uphold SLAs, guide customer onboarding, and monitor ongoing customer health.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Omnichannel helpdesk inbox, ticket triage, routing, and SLA enforcement
- Customer success workspaces, onboarding checklists, and QBR tracking
- Customer health scoring, churn alerts, and structured feedback capture
- Escalation bridges to engineering/product and self-service deflection via Archive

### Owned Business Entities
- `SupportTicket`
- `SLAPolicy`
- `CustomerHealthScore`
- `SuccessPlaybook`
- `CustomerOnboarding`
- `ServiceRequest`

### Core Operations
- Triage & resolve tickets
- Monitor SLA breach countdowns
- Track customer health
- Escalate verified bugs to Mission Yard
- Feed insights to Product Foundry

### Supporting Capabilities
- AI support agent handoffs from Crew District
- Knowledge article suggestions from Archive
- Order context from Commerce Harbor

### Data Dependencies & Relationships
- **Data Dependencies:** Account records from The Exchange; Order history from The Commerce Harbor; Help articles from The Archive
- **Inbound Relationships:** The Commerce Harbor (customer order issues); The Exchange (newly closed accounts entering onboarding); The Network (community forum escalations)
- **Outbound Relationships:** The Mission Yard (escalated engineering bug issues); The Product Foundry (aggregated customer feature feedback); The Archive (new troubleshooting KB drafts); The Exchange (renewal risk & expansion alerts)
- **Shared Nexus Services:** Notification Foundation, Event System, Agent Runtime, Memory Layer, Universal Search

### Explicit Exclusions
- Does NOT manage internal team chat or company announcements (owned by The Town Square)
- Does NOT manage sprint engineering fixes or code patches (owned by The Mission Yard & Workshop)
- Does NOT operate public community forums or partner ecosystems (owned by The Network)

### Overlap Risk & Mitigation
Risk of overlapping with Town Square (external customer inbox vs internal team chat) and Archive (support macros vs master docs). Boundary: Service Quarter exclusively serves external customers on tickets, SLAs, and success health.

---

## Visual & Architectural Specification

- **Visual Identity:** A warm, approachable roadside dispatch and care station with rounded corner beacon towers, glass concierge windows, glowing SLA status dials, and curved protective canopies.
- **Architectural Silhouette:** Rounded-corner two-story civic service hub with sweeping horizontal visor awnings, rooftop circular beacon clock, and side dispatch bays.
- **Primary Building Type:** Civic Dispatch & Customer Care Station
- **Architectural Language:** Friendly retro-industrial civic architecture—rounded steel corners, warm Bone Paper cladding, glowing Acid Yellow SLA status dials, and welcoming open concierge counters.
- **Structural Characteristics:** Streamlined curved facade corners, cantilevered horizontal orange rain visors, rooftop round SLA dial tower, dual glowing helpdesk booths.
- **Main Building:** The Central Care Station housing live triage desks, SLA clock tower, and customer onboarding booths.
- **Signature Landmark:** The Illuminated Circular SLA Beacon Dial Crowned Over Curved Visor Canopies
- **Entrance Design:** Step-free welcoming wide glass entrance beneath a glowing Signal Orange canopy with warm concierge counter lights.
- **Signage:** Clean rounded-industrial sign "15 THE SERVICE QUARTER" with Signal Orange "CUSTOMER SERVICE OS" strip and headset/lifebuoy badge.

### Supporting Buildings
- Escalation Pneumatic Tube Kiosk
- Feedback Mail Drop Pillar
- Quiet Call Booths

### Environmental Props
- Circular SLA beacon clock
- Pneumatic escalation tube
- Warm waiting benches
- Helpdesk ticket kiosks
- Direction signposts

### Ambient Storytelling Details
- Steady reassuring Acid Yellow "SLA OK" dial indicator
- Warm bustling concierge windows
- Pneumatic message canisters zipping toward Mission Yard

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Accessible paved walkway with warm bollard lights and civic directional signage.
- **Midground (Layers 03–05):** The rounded two-story Care Station, curved orange rain visors, lit concierge bays, and circular rooftop SLA clock.
- **Background (Layers 01–02):** Commerce Harbor cranes visible to the west and Supply Yard freight rails to the east.
- **Lighting Characteristics:** Clean inviting warm white concierge window light paired with clear Acid Yellow status dial accents.
- **Visual Focal Point:** The illuminated circular SLA beacon clock rising above the curved orange rain visor.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **14 The Commerce Harbor** (`commerce-harbor`, Continent II — The Business)
- **18 The Town Square** (`town-square`, Continent II — The Business)
- **16 The Supply Yard** (`supply-yard`, Continent II — The Business)
- **02 The Mission Yard** (`mission-yard`, Continent I — The Core)

### Infrastructure Connections
- Support Bridge from Commerce Harbor
- Pneumatic Escalation Tunnel to Mission Yard
- Plaza Walk to Town Square
- Order Lookup Line to Supply Yard

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- None yet (blueprint-only in Prompt 02.5; scheduled for Prompt 03 vector production).

### Important Visual Assets
- `service-quarter-station.svg`
- `signal-light.svg`
- `street-lamp.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Concierge Counter (Ticket Queue)
- Rooftop SLA Clock (SLA & Health)
- Escalation Tube (Bug & Feedback Handoffs)

### Asset Dependencies
- New standalone service-quarter.svg district illustration (Prompt 03)

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
