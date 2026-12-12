# AGENTS.md — CRAFT Engineering Guide

## Product Identity
- Product: **CRAFT**
- Tagline: **MAKE WORK MOVE.**
- Vision: *One workspace. Humans and agents. One delivery system.*
- Visual DNA: Controlled chaos — Riot Grunge × Punk Zine × Graphic Novel × Industrial Cartoon × Functional Clarity.

## Design Rules
1. The home screen is the **CRAFT World** (`/`), never a conventional SaaS KPI dashboard.
2. Navigation is spatial (9 clickable landmarks), augmented by the Command Palette (`Cmd/Ctrl + K`), World Atlas (`M`), and floating utility controls.
3. Palette tokens live in `apps/web/src/design/tokens/craftTokens.ts` and `apps/web/src/index.css`. Signal Orange (`#FF6A24`) is the signature accent; Acid Yellow (`#D9F04A`) is a controlled highlight.
4. Keep mock workspace previews strictly separated from live backend telemetry (`/api/health`, `/api/data-plane/health`, `/api/planes/topology`, `/api/meta`, `/api/work-items`, `/api/notifications`).

## Directory Guide (Zero Root `/src` — 4 Isolated Planes)
- `apps/web/` — Next.js App Router + Vite preview Web Plane (`app/`, `src/app/`, `src/design/`, `src/components/`, `src/features/`).
- `apps/api/` — Fastify 5 Data Plane API (`src/index.ts`, SQLite repository, ORM router, workflows, AI service, and Go Control Plane proxy).
- `apps/control-plane/` — Isolated Go 1.23 Control Plane microservice (OIDC/PKCE, HMAC Webhooks, OTLP Telemetry, HLC Brain Sync).
- `apps/server/` — Rust / Loco.rs / SeaORM core server & `compute-rust` sidecar engine.
- `packages/` — 10 shared `@craft/*` workspaces (zero reverse-imports).
- `docs/` — Architecture notes, design system guide, and ADRs.
