# CRAFT — World Navigation & Spatial Hierarchy Architecture

Visual Reference: `docs/design/universe/universe-map.svg` & `docs/design/universe/transit-network-map.svg`

> **Scope Boundary**: This document establishes the scalable spatial navigation model and URL/interaction contracts for the 27-World Universe. Prompt 01's live 9-World navigation (`/` and `/world/$slug`) remains untouched until Prompt 03 implements the living multi-continent interactive environment.

---

## 1. Canonical Spatial Hierarchy

```text
UNIVERSE (3 Continents · 27 Worlds · Central Plaza)
  ├── CONTINENT (I: The Core · II: The Business · III: The Frontier)
  │   ├── WORLD (01–27, e.g., 01 The Headquarters, 14 The Commerce Harbor)
  │   │   ├── DISTRICT AREA (interactive exterior zones / wings on Layer 07)
  │   │   │   ├── BUILDING (hero architectural landmark)
  │   │   │   └── LANDMARK (non-functional orientation anchor)
  │   │   └── WORKSPACE (focused operational UI for that World's domain)
  │   └── TRANSIT CONNECTIONS (bridges, tunnels, freight rail, signal piers)
  └── THE NEXUS (always-accessible overlay substrate: ⌘K Search, Inbox, Agents, Audit)
```

## 2. Zoom & Navigation Levels

| Zoom Level | Route Contract (Future Prompt 03+) | Visual Presentation | Primary User Actions |
| --- | --- | --- | --- |
| **L0 — Universe Overview** | `/` or `/universe` | Illustrated panorama showing all 3 Continents, Central Plaza, and inter-continent landmarks | Pick a Continent, jump to any World via Atlas (`M`) or `⌘K`, preview active vs. unactivated Industry Pack territories |
| **L1 — Continent View** | `/universe/:continent` (`the-core`, `the-business`, `the-frontier`) | Full-viewport illustrated living continent showing its 9 architectural Worlds connected by paths & bridges | Hover/inspect Worlds, preview live status badges, click to enter a World, cross inter-continent bridge markers |
| **L2 — World Arrival / Exterior** | `/world/:slug` | Focused illustrated district hero scene with interactive Layer 07 building wings & quick preview dock | Enter Workspace directly, jump to a specific sub-wing (e.g., Ledger Vault vs. Invoicing Dock), switch neighboring World |
| **L3 — Focused Domain Workspace** | `/world/:slug/:view` | High-clarity operational workspace (controlled chaos: crisp typography, zero visual clutter) with floating return-to-world stamp | Execute domain tasks, run agents, trigger workflows, cross-link to sibling Worlds via Nexus URN |

## 3. Persistent Floating Navigation Primitives (Zero Traditional Sidebars)

Consistent with Prompt 01's anti-SaaS-sidebar constitution, navigation across 27 Worlds relies on five compact floating chrome primitives (never a heavy left tree of 27 stacked sidebar items):

1. **CRAFT Home / Breadcrumb Stamp (Top-Left)**: Click to step cleanly up `Workspace → World → Continent → Universe` + switch active company workspace.
2. **Command Palette (`⌘K`)**: Instant Nexus Universal Search across all 27 Worlds, entities, workflows, and commands—fastest path for power users.
3. **World Atlas (`M`)**: Interactive 3-Continent / 27-World visual map drawer with Continent tabs (`I Core`, `II Business`, `III Frontier`), Industry Pack filter, and instant teleport.
4. **Quick Create (`+`)**: Context-aware creation drawer (creates a Task in Mission Yard, Deal in Exchange, Ticket in Service Quarter, Workflow in Circuit Lab, etc., via Nexus contracts).
5. **Unified Nexus Inbox & Health**: Single Nexus Notification Foundation feed + live system/agent status indicator.

## 4. Keyboard & Accessibility Navigation Contract

- `⌘K` / `Ctrl+K` — Open Universal Command Palette from any zoom level.
- `M` — Toggle 27-World Atlas overlay.
- `1`–`9` — Quick-jump to the 9 Worlds inside the currently focused Continent (preserving exact Prompt 01 shortcut ergonomics when viewing Continent I!).
- `Shift+1` / `Shift+2` / `Shift+3` — Switch active Continent view (`I The Core`, `II The Business`, `III The Frontier`).
- `Esc` — Step back one overlay or zoom out cleanly (`Workspace → World → Continent → Universe`).
- Every interactive building hotspot in Prompt 03 MUST be exposed as a real keyboard-focusable `<button>` or `<a href>` with descriptive accessible name (`"14 The Commerce Harbor — Commerce OS"`), never an inaccessible raw SVG click handler.
