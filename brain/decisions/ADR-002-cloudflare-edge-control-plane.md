---
id: ADR-002
title: Centralized Cloudflare Edge Control Plane (OIDC Auth, Webhooks, OTel DX Tracker & Brain Sync)
status: accepted
date: 2026-12-12
---

# Decision
Authentication, Webhook security, OpenTelemetry DX tracking, and Coding Agent Brain task sync are centralized on Cloudflare Workers + D1 + KV (`apps/edge-cloudflare`):
1. All apps (`apps/coding-agent`, `apps/desktop`, `apps/mobile`, `apps/web`, `apps/landing`, `apps/server`) authenticate via OIDC PKCE `S256`.
2. `apps/coding-agent` emits OTLP/HTTP traces & metrics (`/v1/traces`, `/v1/metrics`) and syncs `brain/tasks/*` (`/v1/brain/sync/push`) directly to the Cloudflare Control Plane before downstream business Worlds consume the telemetry.
3. A 100%-contract-identical local mirror mounts at `/api/control-plane/*` inside `apps/server/gateway-ts` for offline and sandbox verification.
