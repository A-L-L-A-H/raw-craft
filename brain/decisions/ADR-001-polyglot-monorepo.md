---
id: ADR-001
title: Enterprise Polyglot Monorepo (TypeScript Data Layer + Rust Heavy Compute Workspace)
status: accepted
date: 2026-12-12
amended_by: ADR-003
---

# Decision
CRAFT adopts a contract-oriented polyglot monorepo:
- `/contracts/*.json` is the single source of truth read by both TypeScript (`@craft/contracts`) and Rust (`craft-contracts`).
- TypeScript/Node (`apps/api`) owns data orchestration, the 127-model Auto-Sync ORM CRUD, SSE streaming, and Gemini AI orchestration. Its local mirror of the control plane lives in `apps/api/src/bridge`.
- Rust (`crates/*`) owns CPU-bound and strict-invariant workloads: exact decimal double-entry ledger math (`rust_decimal`), HLC sync conflict resolution, 99-node graph analysis, and SHA-256 hash-chained audit logs.
- `apps/server/compute-rust` serves those crates over HTTP as the **compute sidecar** (`/compute/*`), reached through `CRAFT_RUST_ENGINE_URL`.
- `apps/server` serves the **core server** (`/api/core/*`): the stateful ORM, authentication, workspaces, the Nexus and work items, reached through `CRAFT_CORE_SERVER_URL`.
- `@craft/compute-bridge` routes calls to the sidecar in production and falls back cleanly to contract-identical TS implementations during standalone local development.

The two Rust processes have distinct domains and neither is a shadow of the
other. [ADR-003](ADR-003-two-rust-processes.md) states that decision in full.
