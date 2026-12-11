# World 07 — The Signal Tower

> **World ID:** `world-07` · **Slug:** `signal-tower` · **Continent:** Continent I — The Core · **Functional Domain:** AI Hub

---

## Core Specification

- **World ID:** `world-07`
- **World Name:** The Signal Tower
- **Continent:** Continent I — The Core
- **Functional Domain:** AI Hub
- **Planned Route:** `/world/signal-tower`
- **SVG Namespace Prefix:** `st-*`
- **Current Production Status:** `standalone-svg-ready`
- **Primary Purpose:** Centralize AI model governance, provider credentials, latency/cost routing, fallbacks, and token consumption across all 27 Worlds.

## Domain Responsibilities & Boundaries

### Primary Responsibilities
- AI provider configuration (Gemini, OpenAI, Anthropic, local/self-hosted models)
- Model catalog, capability tagging, and smart routing policies
- Automatic failover chains, rate limits, and latency guardrails
- Encrypted provider API key vaulting and per-world AI budget metering
- Inference cost and token usage accounting

### Owned Business Entities
- `AIProvider`
- `ModelEndpoint`
- `RoutingPolicy`
- `FallbackChain`
- `InferenceQuota`
- `TokenLedger`

### Core Operations
- Configure model providers
- Define routing & fallback rules
- Enforce AI spend caps
- Monitor latency & error rates

### Supporting Capabilities
- Model benchmark comparisons
- Prompt cache hit monitoring
- Region compliance routing

### Data Dependencies & Relationships
- **Data Dependencies:** Security key policies from The Guardian Citadel; Cost rollups to The Treasury; Agent requests from The Crew District
- **Inbound Relationships:** The Crew District (agent inference calls); The Workshop (code completions); The Circuit Lab (AI workflow nodes); The Observatory (analytical queries)
- **Outbound Relationships:** The Observatory (token & latency metrics); The Treasury (AI vendor spend summaries); The Cloudworks (self-hosted inference clusters)
- **Shared Nexus Services:** Agent Runtime, Audit & Observability, Billing Foundation, Identity Core

### Explicit Exclusions
- Does NOT manage AI agent personas, schedules, or org charts (owned by The Crew District)
- Does NOT store business SOPs or vector knowledge bases (owned by The Archive / Nexus Memory)
- Does NOT manage general non-AI SaaS webhooks/integrations (owned by The Portal Gate)

### Overlap Risk & Mitigation
Risk of overlapping with Crew District (AI Hub vs Agent OS). Boundary: Signal Tower owns the pipes—providers, models, routing, keys, and token spend; Crew District owns the workers using those models.

---

## Visual & Architectural Specification

- **Visual Identity:** A soaring Signal Orange steel lattice broadcast spire mounted with opposing parabolic dishes and radiating concentric Acid Yellow radio rings into the dark sky.
- **Architectural Silhouette:** Tall tapering triangular steel lattice mast flanked by mid-tower dishes, low control bunker at base, and wide concentric elliptical wave arcs crowning the tip.
- **Primary Building Type:** Tapered Industrial Radio Broadcast Spire
- **Architectural Language:** High-voltage telecommunications engineering with crisscrossed Signal Orange steel girders, dark riveted bunkers, and graphic Acid Yellow waveform rings.
- **Structural Characteristics:** Wide flared base truss, stepped lattice decks, dual angled parabolic dishes, bright Acid Yellow beacon orb atop spire.
- **Main Building:** The Broadcast Lattice Spire & Base Switching Bunker where model requests are routed across providers.
- **Signature Landmark:** The Concentric Acid Yellow Broadcast Wave Rings & Signal Orange Lattice Spire
- **Entrance Design:** Low fortified steel switching bunker with warm glowing operator console windows and exposed orange cable conduits.
- **Signage:** Stepped plate "07 THE SIGNAL TOWER" with "AI HUB" orange tag and radiating radio-mast glyph.

### Supporting Buildings
- Left Relay Control Bunker
- Right Cooling Manifold Shed
- High-Voltage Transformer Pad

### Environmental Props
- Parabolic relay dishes
- Concentric broadcast arcs
- Lightning bolt zine accents
- Orange feeder conduits
- High-voltage insulators

### Ambient Storytelling Details
- Pulsing Acid Yellow signal rings
- Flashing spire beacon
- Distant dirigible passing behind the upper truss

---

## Scene Depth & Composition

- **Foreground (Layer 06):** Rocky cliffside transformer deck with warning tape and steel safety railing.
- **Midground (Layers 03–05):** The full Signal Orange lattice spire, twin dishes, glowing base control bunkers, and Acid Yellow wave rings.
- **Background (Layers 01–02):** Night sky storm clouds, high cavern peaks, and distant Signal Pier line connecting toward Continent III.
- **Lighting Characteristics:** Crisp Acid Yellow electromagnetic rings illuminating the upper truss paired with warm golden console windows at ground level.
- **Visual Focal Point:** The Acid Yellow beacon orb and concentric broadcast rings crowning the Signal Orange steel spire.

---

## Spatial Geography & Connections

### Neighboring Worlds
- **06 The Circuit Lab** (`circuit-lab`, Continent I — The Core)
- **01 The Headquarters** (`headquarters`, Continent I — The Core)
- **19 The Observatory** (`observatory`, Continent III — The Frontier)
- **21 The Cloudworks** (`cloudworks`, Continent III — The Frontier)

### Infrastructure Connections
- Overhead Signal Line to Headquarters
- High-Voltage Conduit to Circuit Lab
- Long-Range Beam to The Observatory
- Fiber Trunk to Cloudworks

---

## Assets, Interactivity & Prompt 03 Production Handoff

### Existing Repository Assets
- `src/assets/illustrations/districts/signal-tower/signal-tower.svg`
- `public/assets/illustrations/districts/signal-tower.png`
- `src/assets/icons/destinations/signal-tower.svg`

### Important Visual Assets
- `signal-tower.svg`
- `dish-antenna.svg`
- `signal-light.svg`
- `pattern-signal-waves.svg`

### Potential Interactive Areas (Layer 07 Overlay)
- Spire Beacon (Live Routing Map)
- Parabolic Dishes (Provider Endpoints)
- Base Bunker (API Keys & Quotas)

### Asset Dependencies
- Existing Prompt 02 standalone signal-tower.svg and signal-waves pattern

### Future Production Requirements
- Build vertical dramatic cliffside spire composition with subtle animated broadcast pulses for Prompt 03
