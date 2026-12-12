# CRAFT Internal Brain (`brain/`)

Central machine-indexed engineering memory, task DAG, Architectural Decision Records (ADRs), and domain Context Packs.

- **Single Index:** Run `npm run brain:index` to regenerate `brain/index.json` and `brain/graph.json`.
- **CI Verification:** `npm run brain:verify` checks zero dependency cycles and verifies `brain/index.json` matches every task/ADR file hash.
- **Coding Agent Sync:** `apps/coding-agent` reads this index, emits OpenTelemetry (OTLP/HTTP) spans to the Cloudflare Edge Control Plane, and syncs task state via `/v1/brain/sync/push`.
