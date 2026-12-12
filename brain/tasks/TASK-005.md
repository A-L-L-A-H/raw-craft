---
id: TASK-005
title: Provision Tauri v2 Local-First Desktop & Mobile Sync Architecture
status: ready
priority: P1
epicId: EPIC-02
domain: local-first-sync
worldSlug: cloudworks
owner: platform-team
dependsOn: [TASK-001, TASK-004]
tags: [tauri-v2, desktop, mobile, sqlite, hlc-sync]
filesTouched: [apps/desktop/src-tauri/Cargo.toml, apps/desktop/src-tauri/src/lib.rs, apps/mobile/README.md, packages/sync-client/src/index.ts]
hlc: 1797063004000#0001@coding-agent
updatedAt: 2026-12-12T00:24:00Z
---

Unified Tauri v2 shell sharing local SQLite + craft-sync-core HLC outbox for offline-first Desktop & Mobile syncing to apps/server and Cloudflare Edge OIDC.
