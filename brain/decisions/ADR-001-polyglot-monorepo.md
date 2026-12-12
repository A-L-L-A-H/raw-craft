---
id: ADR-001
title: Enterprise Polyglot Monorepo (TypeScript Data Layer + Rust Heavy Compute Workspace)
status: accepted
date: 2026-12-12
---

# Decision
CRAFT adopts a contract-oriented polyglot monorepo:
- `/contracts/*.json` is the single source of truth read by both TypeScript (`@craft/contracts`) and Rust (`craft-contracts`).
- TypeScript/Node (`apps/server/gateway-ts`) owns data orchestration, 126-model Auto-Sync ORM CRUD, SSE streaming, and Gemini AI orchestration.
- Rust (`crates/*` + `apps/server/compute-rust`) owns CPU-bound and strict-invariant workloads: exact decimal double-entry ledger math (`rust_decimal`), HLC sync conflict resolution, 99-node graph analysis, and SHA-256 hash-chained audit logs.
- `@craft/compute-bridge` routes calls to Rust via `CRAFT_RUST_ENGINE_URL` in production and falls back cleanly to contract-identical TS implementations during standalone local development.
