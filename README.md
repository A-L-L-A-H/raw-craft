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
- **Active Runtime API (Port 3000)**: pure Fastify 5 + native SQLite (`node:sqlite`) with **numbered schema migrations** (`apps/api/src/dbMigrations.ts`, versions 1–6, recorded in `craft_schema_migrations` and `PRAGMA user_version`) — exposing `/api/health`, `/api/health/deep`, `/api/metrics`, `/api/meta`, `/api/auth/status`, `/api/workspaces`, `/api/workspaces/:id/settings`, `/api/work-items`, `/api/notifications`, `/api/nexus/events`, the `/api/orm/*` router, and the `/api/control-plane/*` bridge.
- **Rust / Loco.rs Backend Module (`apps/server`)**: modular monolith built for Loco.rs + SeaORM with SQLite dev config and PostgreSQL production readiness, sharing the identical `/api/health` and `/api/meta` contract.
- **Desktop Compatibility**: Pure client SPA + REST API architecture ready for Tauri 2 packaging.

### The workspace and its identity

The auth of the workspace is **always mounted** — it is not an add-on that
may be left out. The identity mode says whether a **password has been set**,
not whether the auth is mounted: an unclaimed workspace is the workspace of
one operator on one machine and answers everyone; a claimed one asks for a
password, and the routes that hold the workspace's state refuse a caller
who names nobody. See [`AGENTS.md`](AGENTS.md#the-rules-of-the-repository)
for the rules of the repository and the gate that enforces each one.

### Operating the workspace

Health of every plane, backup and restore, what to do when a plane is down,
and how to add a migration: [`docs/operations/workspace-runbook.md`](docs/operations/workspace-runbook.md).

## Running Locally & Release Verification

```bash
npm install
npm run dev
```

Single-command v1.0 pre-commit / CI verification (contracts sync, zero-shim boundary check, Brain DAG verify, 11-pillar Doctor, TypeScript lint, full test suite, and Vite build):

```bash
npm run release:verify
```

## Autonomous Delivery Pipeline

The repository runs a fully autonomous CI/CD chain. `dev` is the integration
branch and `main` is the promotion branch — no direct pushes to `main` are
allowed, and a pull request into `main` is only accepted from `dev`.

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| `ci.yml` | push/PR to `dev` or `main` | commitlint, contract/brain/boundary gates, TypeScript lint + test + build, Rust fmt/clippy/test, gitleaks secret scan, and the branch guard |
| `promote.yml` | push to `dev` or `main` | syncs `dev` with `main`, opens the `dev` → `main` promotion PR, waits for the required checks on the exact head SHA, enables auto-merge, then fast-forwards `dev` back to `main` |
| `release.yml` | push to `main` | computes the next version from the conventional commits on `main`, waits for `main`'s CI to go green, then cuts the tag and publishes the GitHub release |
| `deploy-cloudflare.yml` | manual dispatch only | deploys the Cloudflare Worker and the landing Pages on request; nothing is deployed by a push |

The Cloudflare deployment is opt-in. It only runs when the workflow is
dispatched by hand, and it skips cleanly when the Cloudflare credentials are
not configured.

The branch guard lives inside `ci.yml`, so a single run reports every required
check — `commitlint`, `verify`, `rust-workspace`, `security` and
`branch-guard` — against the same commit. `main` is protected: those five
checks must pass, force-pushes and branch deletion are disabled, and only a
pull request from `dev` is accepted.

Commits must follow Conventional Commits (enforced by `commitlint` locally via
`lefthook` and in CI). The release version is derived from those commit
subjects, and the git tag is the single source of truth — `package.json` only
mirrors it.

Run the Coding Agent Eval Arena (offline deterministic suite):

```bash
npm run agent:eval
```

For concurrent multi-surface operations (**Web Workbench + Rust Ratatui TUI v2 + Desktop Tauri v2 + Rust Compute Sidecar**) and the **Phase 2 Cloudflare Workers + D1 Edge Control Plane** runbook, see [`docs/operations/v1-local-first-ops-guide.md`](docs/operations/v1-local-first-ops-guide.md).
