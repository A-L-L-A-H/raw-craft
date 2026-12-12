---
id: TASK-003
title: Connect Coding Agent TUI OTel Telemetry & Brain Task Sync to Cloudflare Edge
status: done
priority: P0
epicId: EPIC-01
domain: coding-agent
worldSlug: crew-district
owner: coding-agent
dependsOn: [TASK-001, TASK-002]
tags: [tui, ratatui, otel, dx-tracker, brain-sync]
filesTouched: [apps/coding-agent/rust-tui/src/main.rs, apps/coding-agent/ts-cli/src/index.ts, packages/brain-engine/src/index.ts]
hlc: 1797063002000#0001@coding-agent
updatedAt: 2026-12-12T00:22:00Z
---

Coding Agent TUI authenticates via OIDC PKCE, reads brain/index.json, emits OTLP/HTTP traces & metrics to Cloudflare DX Tracker, and syncs task state via HLC delta push.
