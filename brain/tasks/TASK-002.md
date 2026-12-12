---
id: TASK-002
title: Implement SSRF-Guarded HMAC-SHA256 Webhook Hub & Replay Protection
status: done
priority: P0
epicId: EPIC-01
domain: webhooks
worldSlug: portal-gate
owner: coding-agent
dependsOn: [TASK-001]
tags: [webhooks, hmac, ssrf, cloudflare, security]
filesTouched: [apps/edge-cloudflare/src/controlPlaneCore.ts, apps/server/gateway-ts/src/controlPlaneRouter.ts]
hlc: 1797063001000#0001@coding-agent
updatedAt: 2026-12-12T00:21:00Z
---

Inbound & outbound webhook hub with strict HTTPS + private-IP SSRF protection, 300s timestamp replay guard, and constant-time HMAC-SHA256 verification.
