# World 18 — The Town Square

> **World ID:** `world-18` · **Slug:** `town-square` · **Continent:** Continent II — The Business · **Functional Domain:** Communication OS

---

## Core Specification

- **World ID:** `world-18`
- **World Name:** The Town Square
- **Continent:** Continent II — The Business
- **Functional Domain:** Communication OS
- **Planned Route:** `/world/town-square`
- **SVG Namespace Prefix:** `ts-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Enable fast synchronous and asynchronous internal collaboration, channel communication, meetings, broadcasts, and traceable team decision records.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Real-time team chat channels, direct messages, and topic threads
- Company-wide announcements, town halls, and async video/audio updates
- Meeting scheduling, agendas, live notes, and action-item extraction
- Lightweight decision records (ADRs/RFC discussions) promoted into Archive

### Owned Business Entities
- `Channel`
- `MessageThread`
- `Announcement`
- `MeetingSession`
- `DecisionRecord`
- `Poll`

### Core Operations
- Post in team channels
- Broadcast company announcements
- Host & summarize meetings
- Capture & ratify decision records

### Supporting Capabilities
- Cross-world message embeds & unfurls
- Agent participation in channels via Crew District
- Unified inbox integration via Nexus Notification

### Data Dependencies & Relationships
- **Data Dependencies:** Notification routing from The Nexus Notification Foundation; Identity presence from The Nexus Identity Core
- **Inbound Relationships:** All 27 Worlds (actionable channel alerts & discussion threads); The People Commons (team welcomes & milestones); The Headquarters (executive town-hall broadcasts)
- **Outbound Relationships:** The Archive (ratified decision records & meeting summaries); The Mission Yard (follow-up action items converted into tasks)
- **Shared Nexus Services:** Notification Foundation, Identity Core, Event System, Universal Search, Memory Layer

### Explicit Exclusions
- Does NOT manage external customer support tickets or SLAs (owned by The Service Quarter)
- Does NOT operate public customer forums or partner communities (owned by The Network)
- Does NOT serve as long-term structured SOP/wiki storage (owned by The Archive)

### Overlap Risk & Mitigation
Risk of overlapping with Service Quarter (external support) and Archive (permanent docs). Boundary: Town Square owns live internal dialogue, meetings, and decision capture; ratified knowledge graduates into Archive.

---

## Visual & Architectural Specification

- **Visual Identity:** An iconic open circular amphitheater plaza centered around an industrial steel clock-and-megaphone pavilion, surrounded by warm cafe kiosks, notice boards, and glowing overhead string lights.
- **Architectural Silhouette:** Open octagonal pavilion spire rising from a circular stepped amphitheater plaza with radial lantern garlands and curved community notice walls.
- **Primary Building Type:** Circular Social Amphitheater & Clock-Spire Pavilion
- **Architectural Language:** Civic punk-editorial gathering square—open ironwork bandstand pavilion, warm glowing cafe booths, bold Bone Paper bulletin boards, and festive string lights.
- **Structural Characteristics:** Stepped circular stone seating ring, central octagonal steel pavilion with illuminated clock faces, overhead crisscrossing festoon cables, curved announcement wall.
- **Main Building:** The Central Clock Pavilion & Amphitheater Plaza serving as the social heartbeat of Continent II.
- **Signature Landmark:** The Illuminated Octagonal Clock-and-Broadcast Pavilion Anchoring Radial Lantern Garlands
- **Entrance Design:** Four wide cardinal walkways converging from People Commons, Exchange, Product Foundry, and Service Quarter beneath illuminated archway banners.
- **Signage:** Bold plaza banner "18 THE TOWN SQUARE" with Signal Orange "COMMUNICATION OS" strip and speech-wave emblem.

### Supporting Buildings
- Announcement Bulletin Arcade
- Meeting Pod Booths
- Async Broadcast Kiosk

### Environmental Props
- Octagonal clock pavilion
- Radial festoon string lights
- Curved notice bulletin wall
- Plaza benches
- Meeting kiosk pods

### Ambient Storytelling Details
- Glowing bulletin board posts
- Crisp clock hands lit in Acid Yellow
- Warm gatherings of humans and Craft-Bots around cafe kiosks

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Curved stone amphitheater steps, warm plaza lamps, and directional signage to surrounding Business worlds.
- **Midground (Layers 03–05):** The central octagonal clock pavilion, curved announcement wall, meeting pods, and radial lantern canopy.
- **Background (Layers 01–02):** People Commons gardens to the north, Exchange roof to the west, and Supply Yard cranes to the southeast.
- **Lighting Characteristics:** Festive warm string-light canopy bathing the circular plaza in amber glow with crisp Bone Paper bulletin illumination.
- **Visual Focal Point:** The illuminated octagonal clock pavilion rising at the center of the radial string-lit plaza.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **12 The People Commons** (`people-commons`, Continent II — The Business)
- **10 The Exchange** (`exchange`, Continent II — The Business)
- **17 The Product Foundry** (`product-foundry`, Continent II — The Business)
- **15 The Service Quarter** (`service-quarter`, Continent II — The Business)
- **16 The Supply Yard** (`supply-yard`, Continent II — The Business)

### Infrastructure Connections
- Northern Promenade to People Commons
- West Plaza Walk to Exchange
- Southwest Path to Product Foundry
- South Walk to Service Quarter
- Transit Hub to Central Plaza

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- None yet (blueprint-only in Prompt 02.5; scheduled for Prompt 03 vector production).

### Important Visual Assets
- `town-square-pavilion.svg`
- `street-lamp.svg`
- `zine-label.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Central Clock Pavilion (Announcements & Town Halls)
- Notice Wall (Channels & Threads)
- Meeting Pods (Live & Async Meetings)

### Asset Dependencies
- New standalone town-square.svg district illustration (Prompt 03)

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
