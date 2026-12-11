# AGENTS.md — CRAFT Engineering Guide

## Product Identity
- Product: **CRAFT**
- Tagline: **MAKE WORK MOVE.**
- Vision: *One workspace. Humans and agents. One delivery system.*
- Visual DNA: Controlled chaos — Riot Grunge × Punk Zine × Graphic Novel × Industrial Cartoon × Functional Clarity.

## Design Rules
1. The home screen is the **CRAFT World** (`/`), never a conventional SaaS KPI dashboard.
2. Navigation is spatial (9 clickable landmarks), augmented by the Command Palette (`Cmd/Ctrl + K`), World Atlas (`M`), and floating utility controls.
3. Palette tokens live in `src/design/tokens/craftTokens.ts` and `src/index.css`. Signal Orange (`#FF6A24`) is the signature accent; Acid Yellow (`#D9F04A`) is a controlled highlight.
4. Keep mock workspace previews strictly separated from live backend telemetry (`/api/health`, `/api/meta`, `/api/work-items`, `/api/notifications`).

## Directory Guide
- `src/app/` — Routing, providers, world scene, spatial navigation, and global overlays.
- `src/design/` — Tokens, halftone/zine textures, reusable brand marks, and architectural SVG vignettes.
- `src/components/` — Reusable primitives, overlays, feedback, and data-display components.
- `src/features/` — The 9 destination workspaces + World Home.
- `src/server/` — SQLite repository and migration runner.
- `apps/server/` — Rust / Loco.rs / SeaORM backend scaffold.
- `docs/` — Architecture notes, design system guide, and ADRs.
