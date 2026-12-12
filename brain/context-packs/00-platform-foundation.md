---
id: PACK-00
title: CRAFT 99 Bellum Platform Foundation Context Pack
---

# Core Invariants
1. **99 Bellum Math:** 3 Continents · 27 Primary Worlds · 72 Expansion Worlds = 99 Worlds + 1 Shared Nexus (100 Add-Ons, 126 SQLite ORM models).
2. **Git Governance:** `feat/* -> dev -> main` ONLY. Direct pushes to `main` are blocked by `lefthook.yml` and `.github/workflows/branch-guard-main.yml`.
3. **Edge-First Control Plane:** Cloudflare Workers hosts OIDC Auth, HMAC Webhook Hub, OTel DX Tracker, and Brain Task Sync.
4. **Local-First Sync:** Desktop & Mobile (Tauri v2) write to local SQLite with HLC timestamps and push/pull deltas through `/api/sync/push|pull|stream`.
