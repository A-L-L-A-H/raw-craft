# CRAFT — MAKE WORK MOVE.

One workspace. Humans and agents. One delivery system.

## Overview

CRAFT is a 3-Continent, 27-World interactive creative operating universe anchored by **The Nexus** (10 shared cross-cutting services), uniting:

- **Continent I — The Core (Worlds 01–09)**: Headquarters (Company OS), Mission Yard (Work OS), Garage (Engineering OS), Crew District (Agent OS), Workshop (Coding Studio), Circuit Lab (Automation OS), Signal Tower (AI Hub), Archive (Knowledge OS), and Portal Gate (Integration OS).
- **Continent II — The Business (Worlds 10–18)**: Exchange, Treasury, People Commons, Market Square, Commerce Harbor, Service Quarter, Supply Yard, Product Foundry, and Town Square.
- **Continent III — The Frontier (Worlds 19–27)**: Observatory, Guardian Citadel, Cloudworks, Operations Plant, Legal Hall, Bazaar, Academy, Research Lab, and Network.

## Architecture

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, TanStack Router (`/` Universe, `/universe/$continentId`, `/world/$slug`), TanStack Query, Lucide Icons, and a 7-layer modular SVG scene engine.
- **Brand & Vector Asset Pipeline (`scripts/build-craft-assets.ts`)**: 27 standalone `640×640` World vector masters + `1600×1600` transparent PNG exports, 81 destination icons, 5 original CRAFT character vectors, environmental props, textures, and 7 preview sheets indexed in `src/assets/manifest.json` & `public/assets/manifest.json`.
- **Active Runtime API (Port 3000)**: Modular Express + native SQLite (`node:sqlite` + SQL migrations `001_init.sql` & `002_universe_nexus.sql`) exposing `/api/health`, `/api/meta`, `/api/workspaces`, `/api/workspaces/:id/settings`, `/api/work-items`, `/api/notifications`, and `/api/nexus/events`.
- **Rust / Loco.rs Backend Module (`apps/server`)**: Modular monolith scaffold built for Loco.rs + SeaORM with SQLite dev config and PostgreSQL production readiness, sharing the identical `/api/health` and `/api/meta` contract.
- **Desktop Compatibility**: Pure client SPA + REST API architecture ready for Tauri 2 packaging.

## Running Locally & Release Verification

```bash
npm install
npm run dev
```

Single-command v1.0 pre-commit / CI verification (contracts sync, zero-shim boundary check, Brain DAG verify, 10-pillar Doctor, TypeScript lint, full test suite, and Vite build):

```bash
npm run release:verify
```

Run the Coding Agent Eval Arena (offline deterministic suite):

```bash
npm run agent:eval
```

For concurrent multi-surface operations (**Web Workbench + Rust Ratatui TUI v2 + Desktop Tauri v2 + Rust Compute Sidecar**) and the **Phase 2 Cloudflare Workers + D1 Edge Control Plane** runbook, see [`docs/operations/v1-local-first-ops-guide.md`](docs/operations/v1-local-first-ops-guide.md).
