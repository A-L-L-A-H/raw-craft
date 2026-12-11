# CRAFT Architecture — Phase 01

## Modular Monolith
CRAFT avoids premature microservices, message brokers, or distributed schedulers. All domain state runs inside a single modular monolith backed by SQLite in development and PostgreSQL in production.

## Runtime & Rust Parity
- **Active Preview Server (`server.ts` + `src/server/db.ts`)**: Express + Vite + native SQLite (`node:sqlite`) applying SQL migrations from `migrations/001_init.sql` and exposing `/api/health`, `/api/meta`, `/api/workspaces`, `/api/work-items`, and `/api/notifications`.
- **Rust / Loco.rs Module (`apps/server/`)**: Mirrors `/api/health` and `/api/meta` using Loco.rs + SeaORM with SQLite dev config (`apps/server/config/development.yaml`) for local Rust toolchain execution.

## Desktop Readiness (Tauri 2)
The frontend communicates exclusively over relative REST JSON endpoints (`/api/*`) and stores zero server secrets in the browser, allowing direct Tauri 2 bundling in a future phase.
