---
id: TASK-001
title: Deploy Centralized OIDC Auth Provider (PKCE S256 & JWKS) on Cloudflare Workers
status: done
priority: P0
epicId: EPIC-01
domain: oidc-auth
worldSlug: identity-keep
owner: coding-agent
dependsOn: []
tags: [cloudflare, oidc, pkce, auth, control-plane]
filesTouched: [contracts/control-plane.json, apps/edge-cloudflare/src/controlPlaneCore.ts, apps/edge-cloudflare/src/worker.ts]
hlc: 1797063000000#0001@coding-agent
updatedAt: 2026-12-12T00:20:00Z
---

Centralized OIDC discovery, JWKS, PKCE S256 authorization code flow, JWT verification, and UserInfo endpoints running on Cloudflare Workers with local SQLite parity mirror.
