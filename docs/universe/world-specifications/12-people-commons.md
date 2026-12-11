# World 12 — The People Commons

> **World ID:** `world-12` · **Slug:** `people-commons` · **Continent:** Continent II — The Business · **Functional Domain:** HR & Workforce OS

---

## Core Specification

- **World ID:** `world-12`
- **World Name:** The People Commons
- **Continent:** Continent II — The Business
- **Functional Domain:** HR & Workforce OS
- **Planned Route:** `/world/people-commons`
- **SVG Namespace Prefix:** `pc-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Support the entire human employee lifecycle from recruitment and onboarding through compensation, attendance, growth reviews, and workforce planning.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Employee directory, HRIS records, employment contracts, and org assignments
- Applicant tracking, recruitment pipelines, and structured onboarding
- Payroll calculation, compensation bands, benefits, and bonus cycles
- Time tracking, attendance, PTO/leave approvals, and performance reviews
- Human skills matrix and headcount capacity planning

### Owned Business Entities
- `Employee`
- `Candidate`
- `JobRequisition`
- `OnboardingPlan`
- `PayrollBatch`
- `LeaveRequest`
- `PerformanceReview`
- `CompensationBand`

### Core Operations
- Recruit & hire candidates
- Launch employee onboarding
- Run payroll calculations
- Approve leave & attendance
- Conduct performance reviews

### Supporting Capabilities
- Skill gap syncing with The Academy
- Role provisioning hooks into Nexus Identity Core
- Headcount forecasts for Headquarters

### Data Dependencies & Relationships
- **Data Dependencies:** Approved headcount plans from The Headquarters; Training completions from The Academy; Identity accounts from The Nexus Identity Core
- **Inbound Relationships:** The Headquarters (approved headcount & org units); The Academy (completed certifications & skill updates); The Legal Hall (employment agreement templates)
- **Outbound Relationships:** The Treasury (approved payroll disbursement batches); The Academy (new-hire onboarding course enrollments); The Town Square (welcome & milestone announcements); The Crew District (human operator assignments)
- **Shared Nexus Services:** Identity Core, Workflow Foundation, Event System, Notification Foundation, Audit & Observability

### Explicit Exclusions
- Does NOT manage AI agent rosters, prompt configs, or autonomous run approvals (owned by The Crew District)
- Does NOT host LMS courses, quizzes, or training content libraries (owned by The Academy)
- Does NOT book corporate accounting or execute bank wire settlements (owned by The Treasury)

### Overlap Risk & Mitigation
Risk of colliding with Headquarters (org units), Crew District (AI workers), and Academy (training). Boundary: People Commons owns human employees, hiring, payroll, leave, and reviews; Academy owns learning courses; Crew District owns AI agents.

---

## Visual & Architectural Specification

- **Visual Identity:** An inviting terraced brick-and-timber courtyard neighborhood with warm gabled pavilions, rooftop community gardens, lantern-lit walkways, and a welcoming recruitment board.
- **Architectural Silhouette:** Clustered low-rise stepped gabled courtyard buildings wrapping an open sunlit-amber plaza with arched colonnades and lush rooftop planters.
- **Primary Building Type:** Terraced Courtyard Neighborhood & Community Pavilion
- **Architectural Language:** Human-scale editorial-industrial commons combining warm Rust masonry, Bone Paper plaster trim, overhanging timber eaves, and living greenery.
- **Structural Characteristics:** U-shaped courtyard layout, twin pitched communal roofs, open ground-floor arches, wooden notice kiosk, elevated garden pergola.
- **Main Building:** The Commons Courtyard House uniting the onboarding hall, people registry, and open community garden terrace.
- **Signature Landmark:** The Arched Courtyard Colonnade & Illuminated Rooftop Community Garden
- **Entrance Design:** Broad welcoming timber-framed archway opening onto warm stone paving, community benches, and glowing street lanterns.
- **Signage:** Warm Bone Paper & Ink plate "12 THE PEOPLE COMMONS" with Signal Orange "HR & WORKFORCE OS" ribbon and twin-figure community emblem.

### Supporting Buildings
- Recruitment Welcome Kiosk
- Payroll & Benefits Annex
- Rooftop Garden Pergola

### Environmental Props
- Courtyard timber pergola
- Warm park street lamps
- Community recruitment noticeboard
- Planter boxes & trailing greenery
- Wooden benches

### Ambient Storytelling Details
- Warm welcoming interior glow through mullioned windows
- Small human silhouettes conversing in the courtyard
- Soft lantern garlands

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Low stone garden wall, potted workshop foliage, and smooth pedestrian tiles.
- **Midground (Layers 03–05):** The U-shaped brick-and-paper Commons buildings, arched courtyard, recruitment kiosk, and rooftop gardens.
- **Background (Layers 01–02):** Town Square social plaza to the south and elevated scholar rail connecting toward Continent III Academy.
- **Lighting Characteristics:** Soft warm amber lantern pools and generous Bone Paper wall bounce lighting creating the warmest, most approachable visual zone in the universe.
- **Visual Focal Point:** The illuminated central courtyard archway framed by warm Rust gables and rooftop greenery.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **18 The Town Square** (`town-square`, Continent II — The Business)
- **11 The Treasury** (`treasury`, Continent II — The Business)
- **25 The Academy** (`academy`, Continent III — The Frontier)
- **04 The Crew District** (`crew-district`, Continent I — The Core)

### Infrastructure Connections
- Pedestrian Promenade to Town Square
- Payroll Conduit to Treasury
- Scholar Bridge to Academy
- Underground Operator Shuttle to Crew District

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- None yet (blueprint-only in Prompt 02.5; scheduled for Prompt 03 vector production).

### Important Visual Assets
- `people-commons-courtyard.svg`
- `street-lamp.svg`
- `arched-window.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Welcome Archway (Onboarding & Directory)
- Notice Kiosk (Recruitment Pipeline)
- Payroll Annex (Comp & Leave)

### Asset Dependencies
- New standalone people-commons.svg district illustration (Prompt 03)
- Shared lamp & foliage props

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
