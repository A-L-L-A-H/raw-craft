# World 08 — The Archive

> **World ID:** `world-08` · **Slug:** `archive` · **Continent:** Continent I — The Core · **Functional Domain:** Knowledge OS

---

## Core Specification

- **World ID:** `world-08`
- **World Name:** The Archive
- **Continent:** Continent I — The Core
- **Functional Domain:** Knowledge OS
- **Planned Route:** `/world/archive`
- **SVG Namespace Prefix:** `ar-*`
- **Current Production Status:** `standalone-svg-ready`
- **Primary Purpose:** Preserve, structure, and make instantly retrievable all institutional knowledge, technical documentation, SOPs, and reusable agent skills.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- Company wiki, technical docs, architecture specs, and runbooks
- Standard operating procedures (SOPs) and verified playbooks
- Curated agent skill packages and prompt/tool guidelines
- Institutional memory curation, tagging, and freshness governance
- Knowledge graph linking docs to worlds, projects, and decisions

### Owned Business Entities
- `Document`
- `WikiSpace`
- `StandardOperatingProcedure`
- `SkillDefinition`
- `KnowledgeCollection`
- `MemoryRecord`

### Core Operations
- Author & review docs
- Publish SOPs
- Version agent skills
- Curate organizational memory
- Verify knowledge freshness

### Supporting Capabilities
- Semantic retrieval via Nexus Memory
- Citation links in agent runs
- Decision archive ingestion from Town Square

### Data Dependencies & Relationships
- **Data Dependencies:** Search & indexing from The Nexus Universal Search & Memory Layer; Technical specs from The Workshop & Product Foundry
- **Inbound Relationships:** The Town Square (archived decision records); The Service Quarter (resolved troubleshooting articles); The Research Lab (published research papers); The Workshop (technical docs)
- **Outbound Relationships:** The Crew District (skills & grounded SOPs); The Academy (source material for courses); The Mission Yard (linked reference docs); All 27 Worlds (universal knowledge lookup)
- **Shared Nexus Services:** Memory Layer, Universal Search, Identity Core, Audit & Observability

### Explicit Exclusions
- Does NOT run formal courses, quizzes, LMS enrollments, or certifications (owned by The Academy)
- Does NOT manage legally binding executed contracts or IP filings (owned by The Legal Hall)
- Does NOT host BI dashboards or analytical SQL datasets (owned by The Observatory)

### Overlap Risk & Mitigation
Risk of colliding with Academy (knowledge vs structured learning) and Legal Hall (docs vs executed legal contracts). Boundary: Archive is reference knowledge, SOPs, wikis, and skills; Academy is structured learning journeys & certifications; Legal Hall is binding contracts.

---

## Visual & Architectural Specification

- **Visual Identity:** A grand golden glass-domed library rotunda stacked with glowing multi-story bookshelves, arched colonnade windows, stone flanking chimneys, and cascading rooftop greenery.
- **Architectural Silhouette:** Tall semicircular gridded golden glass dome resting atop a cylindrical stone rotunda with flanking side stacks, arched ground entrance, and finial spire.
- **Primary Building Type:** Golden Glass-Domed Rotunda Library
- **Architectural Language:** Warm grand-industrial cathedral of knowledge combining dark iron-ribbed conservatory glass with glowing honey-gold book galleries and stone masonry.
- **Structural Characteristics:** Iron-mullioned glowing amber glass dome, mid-tier open bookshelf colonnade, flanked by industrial exhaust chimneys and mossy cliff walls.
- **Main Building:** The Golden Glass Rotunda housing the luminous vertical book stacks, reading gallery, and skill catalog.
- **Signature Landmark:** The Illuminated Golden Mullioned Glass Dome & Visible Multi-Tier Bookshelves
- **Entrance Design:** Broad arched golden doorway at the top of stepped slate stairs framed by carved stone pilasters and creeping vines.
- **Signage:** Crisp plate "08 THE ARCHIVE" with "KNOWLEDGE OS" orange ribbon and hanging open-book banner.

### Supporting Buildings
- East Indexing Stack
- West Microfilm & Skill Vault
- Stone Reading Cloister

### Environmental Props
- Illuminated book stacks
- Open-book hanging banner
- Flanking stone chimneys
- Trailing ledge foliage
- Finial spire

### Ambient Storytelling Details
- Warm amber glow streaming from every glass pane
- Silhouetted rows of bound volumes and terminal desks
- Soft waterfall mist nearby

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Carved stone balustrade, lantern bollards, and arch bridge connecting back toward Headquarters.
- **Midground (Layers 03–05):** The golden glass rotunda, lit bookshelf colonnade, flanking stacks, and grand entrance steps.
- **Background (Layers 01–02):** High cavern cliffs, pale moon halo in the upper right sky, and upper transit rail toward The Academy.
- **Lighting Characteristics:** Rich warm honey-amber (#FFD35C to #FF9A3C) interior illumination glowing outward like a lantern against Graphite Ink cliffs.
- **Visual Focal Point:** The gridded golden glass conservatory dome glowing above the illuminated bookshelf gallery.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **01 The Headquarters** (`headquarters`, Continent I — The Core)
- **02 The Mission Yard** (`mission-yard`, Continent I — The Core)
- **25 The Academy** (`academy`, Continent III — The Frontier)
- **23 The Legal Hall** (`legal-hall`, Continent III — The Frontier)

### Infrastructure Connections
- High Arch Bridge from Headquarters
- Stairway from Mission Yard
- Elevated Scholar Rail to Academy
- Vault Tunnel to Legal Hall

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/districts/archive/archive.svg`
- `public/assets/illustrations/districts/archive.png`
- `src/assets/icons/destinations/archive.svg`

### Important Visual Assets
- `archive.svg`
- `arched-window.svg`
- `bridge-arch.svg`
- `street-lamp.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Golden Glass Dome (Wiki & Docs)
- Bookshelf Gallery (SOPs)
- Skill Vault Annex (Agent Skills)

### Asset Dependencies
- Existing Prompt 02 standalone archive.svg

### Future Production Requirements
- Compose full multi-layer golden library terrace with waterfall backdrop for Prompt 03
