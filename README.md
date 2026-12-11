# CRAFT — MAKE WORK MOVE.

One workspace. Humans and agents. One delivery system.

## Overview

CRAFT is a unified operating environment combining Company OS, Work OS, Build OS, Agent OS, Coding Studio, Automation OS, AI Hub, Knowledge OS, and Integration OS into a single illustrated world.

## Architecture

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Router, TanStack Query, Lucide Icons.
- **Active Runtime API (Port 3000)**: Modular Express + SQLite (`node:sqlite` + SQL migrations in `migrations/001_init.sql`) exposing `/api/health`, `/api/meta`, `/api/workspaces`, `/api/work-items`, and `/api/notifications`.
- **Rust / Loco.rs Backend Module (`apps/server`)**: Modular monolith scaffold built for Loco.rs + SeaORM with SQLite dev config and PostgreSQL production readiness, sharing the identical `/api/health` and `/api/meta` contract.
- **Desktop Compatibility**: Pure client SPA + REST API architecture ready for Tauri 2 packaging.

## Running Locally

```bash
npm install
npm run dev
```

Run tests and type-checks:

```bash
npm test
npm run lint
npm run build
```

To run the Rust/Loco backend locally on a machine with the Rust toolchain:

```bash
cd apps/server
cargo loco start
```
