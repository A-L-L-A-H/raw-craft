---
id: ADR-003
title: Two Rust Processes With Distinct Domains (Compute Sidecar And Core Server)
status: accepted
date: 2026-12-14
supersedes: null
amends: ADR-001
---

# Context

The audit of 2026-12-13 found two Rust processes in `apps/server` and asked
whether one of them was a shadow of the other:

- `apps/server/compute-rust` — the **compute sidecar**, reachable at
  `/compute/*`.
- `apps/server` — the **core server**, reachable under the prefix `/api/core`.

The question was not academic: `apps/server/compute-rust` was the process
`CRAFT_RUST_ENGINE_URL` points at, and `apps/server` was the process
`CRAFT_CORE_SERVER_URL` points at. A reader could not tell from the names,
the manifests, or the documentation whether they were two halves of one design
or one of them a leftover.

**They are not the same thing, and neither is a shadow of the other.**

| | Compute sidecar | Core server |
|---|---|---|
| Crate | `craft-compute-rust` | `craft-server` |
| Framework | Axum 0.8 + Tokio | Loco.rs 0.14 (Axum underneath) |
| Prefix | `/compute/*` | `/api/core/*` |
| Port (compose) | `4000` | `5150` |
| Address variable | `CRAFT_RUST_ENGINE_URL` | `CRAFT_CORE_SERVER_URL` |
| State | **none** | SQLite/Postgres via SeaORM 1.1 |
| Answers | pure functions over a payload | stateful CRUD |

The sidecar answers eight routes, all of them pure functions:

```
GET  /compute/health           readiness, crate versions, contract checksum
POST /compute/rbac/evaluate    deterministic RBAC decision (craft-rbac)
POST /compute/ledger/reconcile exact decimal double-entry (craft-ledger)
POST /compute/workflow/plan    DAG topological validation (craft-workflow)
POST /compute/graph/analyze    99-node centrality analysis (craft-graph)
POST /compute/audit/hash       SHA-256 hash chain (craft-audit)
POST /compute/webhook/sign     HMAC-SHA256 signature (craft-audit)
POST /compute/sync/merge       HLC conflict resolution (craft-sync-core)
```

It holds no database and no session. Every one of those eight routes takes a
payload and returns a decision; `craft-sync-core` and `craft-rbac` in
particular are the crates the golden vectors of
`contracts/engine-parity-vectors.json` are written against, and the parity
check runs the TypeScript and the Rust side of the same vector side by side.

The core server answers thirty routes under `/api/core/*`, all of them
stateful: the ORM (search, read, create, write, unlink, declarative actions),
authentication (register, login, logout, profile), the add-on registry, the
workspaces and their settings, the Nexus events, the work items, and the
notifications. Its schema is created from `contracts/models.json` by
`sync_declarative_models`, so it cannot drift from the model registry the
TypeScript data plane uses.

Neither process serves the other's routes, and neither has an ORM the other
lacks. The sidecar is the only one of the two that can answer "is this
RBAC decision correct", and the core server is the only one of the two that
can answer "what does this workspace hold".

# Decision

**The two Rust processes are kept, and their domains are made explicit.**

1. **The compute sidecar is stateless and pure.** It must never hold a
   database, a session, or a cache. Every route is a function of its
   payload. A route that needs state does not belong here — it belongs in
   the core server.

2. **The core server is the only Rust process with a database.** It owns the
   ORM, the schema, and the session. The data plane proxies the `/api/core/*`
   prefix to it and answers everything else itself.

3. **The two are reached through different address variables and different
   prefixes**, and those names are the contract:
   - `CRAFT_RUST_ENGINE_URL` → `http://server-rust:4000` → `/compute/*`
   - `CRAFT_CORE_SERVER_URL` → `http://core-server-rust:5150` → `/api/core/*`

4. **Neither process may serve the prefix of the other.** The compute sidecar
   has no `/api/core` route, and the core server has no `/compute` route. If a
   route appears in the wrong process, the contract says so and the gate
   fails.

5. **The compute bridge falls back to TypeScript, and the core server does
   not.** `@craft/compute-bridge` prefers the sidecar and falls back to the
   contract-identical TypeScript implementation when it cannot be reached —
   the two are held to the same golden vectors, so the fallback is safe. The
   core server has no such fallback: there is one stateful Rust server, and
   the data plane answers when it cannot be reached.

# Consequences

- The compute sidecar can be scaled, restarted, and replaced without touching
  any state. The core server cannot be replaced without taking its data with
  it.
- The parity vectors stay meaningful: they test the sidecar against the
  TypeScript implementation of the same decision, not two processes that
  happen to share a port.
- A reader of `contracts/api-routes.json` can tell which process answers a
  route from the `ownerPlane` field: `plane-core` routes are the core
  server's, `/compute/*` routes are the sidecar's.
- The cost is that two Rust processes have to be built and run. That cost is
  already paid, and the alternative — merging them — would mean either
  giving the sidecar a database or giving the core server the pure crates,
  and both make the parity check weaker.

# What this closes

The audit finding "B1/B2 — decide whether `apps/server` is real" is answered:
it is real, it is the core server, and it is not the sidecar. The claim in
`apps/server/craft.manifest.json` and `README.md` that there is a "Pure Rust
Core Server" is accurate for the core server and does not apply to the
sidecar, which is a compute engine.

The gate `tests/contracts/rust-plane-boundaries.test.ts` holds this in place.
