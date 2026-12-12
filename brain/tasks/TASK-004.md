---
id: TASK-004
title: Build Rust Heavy-Compute Cargo Workspace & TS Parity Compute Bridge
status: done
priority: P1
epicId: EPIC-02
domain: rust-compute
worldSlug: garage
owner: coding-agent
dependsOn: [TASK-001]
tags: [rust, cargo-workspace, axum, decimal-ledger, audit-chain]
filesTouched: [Cargo.toml, crates/craft-ledger/src/lib.rs, apps/server/compute-rust/src/main.rs, packages/compute-bridge/src/index.ts]
hlc: 1797063003000#0001@coding-agent
updatedAt: 2026-12-12T00:23:00Z
---

Pure Rust domain crates for exact decimal double-entry reconciliation, RBAC, HLC sync merge, DAG workflow planning, 99-node bottleneck radar, and SHA-256 hash-chained audit logs.
