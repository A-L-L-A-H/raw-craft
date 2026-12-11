# World 25 — The Academy

> **World ID:** `world-25` · **Slug:** `academy` · **Continent:** Continent III — The Frontier · **Functional Domain:** Learning & Enablement OS

---

## Core Specification

- **World ID:** `world-25`
- **World Name:** The Academy
- **Continent:** Continent III — The Frontier
- **Functional Domain:** Learning & Enablement OS
- **Planned Route:** `/world/academy`
- **SVG Namespace Prefix:** `ac-*`
- **Current Production Status:** `blueprint-only`
- **Primary Purpose:** Develop human team mastery through structured courses, role-based onboarding curricula, practical assessments, and verified skill certifications.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Course authoring, modular lessons, labs, and curriculum tracks
- Role-based onboarding & enablement learning paths
- Interactive assessments, quizzes, practical rubrics, and certifications
- Cohort scheduling, instructor sessions, and completion tracking

### Owned Business Entities
- `Course`
- `LessonModule`
- `LearningPath`
- `Enrollment`
- `Assessment`
- `Certification`

### Core Operations
- Build & publish courses
- Assign onboarding learning paths
- Grade assessments & issue certificates
- Track team enablement progress

### Supporting Capabilities
- Sources authoritative SOPs from The Archive
- Syncs earned certifications to People Commons skill profiles

### Data Dependencies & Relationships
- **Data Dependencies:** Reference SOPs & docs from The Archive; Employee roles & onboarding triggers from The People Commons
- **Inbound Relationships:** The People Commons (new-hire & upskilling enrollments); The Archive (verified SOPs & technical docs used as course source); The Product Foundry (new feature enablement briefs)
- **Outbound Relationships:** The People Commons (verified certifications & updated employee skill records); The Observatory (enablement completion metrics)
- **Shared Nexus Services:** Identity Core, Memory Layer, Event System, Universal Search, Notification Foundation

### Explicit Exclusions
- Does NOT serve as the live reference wiki, SOP store, or agent skill repository (owned by The Archive)
- Does NOT manage HR performance reviews, compensation, or payroll (owned by The People Commons)
- Does NOT run experimental R&D labs or scientific simulations (owned by The Research Lab)

### Overlap Risk & Mitigation
Explicit architectural distinction from The Archive (World 08): Archive is the passive/queryable library of truth (docs, wikis, SOPs, agent skills); Academy is active pedagogy (structured courses, cohorts, quizzes, certifications).

---

## Visual & Architectural Specification

- **Visual Identity:** A stepped campus hall combining a steep slate-and-orange sawtooth lecture amphitheater, tall square clock-bell campanile, arched courtyard breezeways, and open training terrace.
- **Architectural Silhouette:** Asymmetrical stepped lecture-hall pavilion paired with a slender square bell-and-clock tower rising on the right flank—completely distinct from The Archive’s circular glass dome.
- **Primary Building Type:** Stepped Lecture Amphitheater & Campus Clock Campanile
- **Architectural Language:** Craft-guild campus architecture—warm Bone Paper plaster walls, angled Rust roof planes, tall slender brick-and-steel clock tower, and chalk-grid drafting boards.
- **Structural Characteristics:** Sloped amphitheater roofline stepping downward, slender square bell tower with illuminated square clock face, ground-level arched study cloister.
- **Main Building:** The Guild Lecture Hall & Campanile hosting workshops, cohorts, and certification labs.
- **Signature Landmark:** The Slender Square Guild Clock Campanile Beside the Stepped Lecture Amphitheater
- **Entrance Design:** Wide arched campus cloister walkway lined with glowing lanterns and course track directory pillars.
- **Signage:** Campus plaque "25 THE ACADEMY" with Signal Orange "LEARNING & ENABLEMENT OS" strip and graduation/compass emblem.

### Supporting Buildings
- Hands-On Simulation Studio
- Certification Hall Porch
- Campus Courtyard Arcade

### Environmental Props
- Slender square clock tower
- Lecture terrace benches
- Course track directory pillars
- Warm cloister lamps
- Chalk-grid signage

### Ambient Storytelling Details
- Warm amber light pouring from tall vertical lecture hall windows
- Crisp illuminated clock face on the campanile
- Small figures walking the cloister

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Terraced brick campus steps with course pillar signage and manicured planter borders.
- **Midground (Layers 03–05):** The stepped amphitheater hall, arched study cloister, and tall slender square clock campanile.
- **Background (Layers 01–02):** Scholar Bridge curving north toward Continent I Archive and Continent II People Commons.
- **Lighting Characteristics:** Warm scholarly golden window shafts balanced with clean Bone Paper masonry and crisp Signal Orange roof accents.
- **Visual Focal Point:** The tall square clock campanile contrasting sharply against the stepped angled lecture-hall roof.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **08 The Archive** (`archive`, Continent I — The Core)
- **12 The People Commons** (`people-commons`, Continent II — The Business)
- **23 The Legal Hall** (`legal-hall`, Continent III — The Frontier)
- **24 The Bazaar** (`bazaar`, Continent III — The Frontier)

### Infrastructure Connections
- Elevated Scholar Rail to Archive
- Enablement Bridge to People Commons
- Governance Walk to Legal Hall
- Plaza Path to The Bazaar

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- None yet (blueprint-only in Prompt 02.5; scheduled for Prompt 03 vector production).

### Important Visual Assets
- `academy-campanile-hall.svg`
- `arched-window.svg`
- `street-lamp.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Lecture Hall (Courses & Cohorts)
- Simulation Studio (Assessments & Labs)
- Campanile Cloister (Learning Paths & Certificates)

### Asset Dependencies
- New standalone academy.svg district illustration (Prompt 03)

### Future Production Requirements
- Produce 640x640 standalone SVG + 1600x1600 PNG + 24px destination icon + 7-layer scene in Prompt 03
