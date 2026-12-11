# CRAFT — The Nexus Architecture (Shared Operating Foundation)

Visual Blueprint: `docs/design/universe/nexus-architecture.svg` (`nexus-architecture.png`)

> **Core Invariant**: **The Nexus is NOT a 28th World.** It has no standalone district building on the 27-World roster and is stored outside the `worlds` array in `docs/universe/world-registry.json`. Spatially, it is expressed at the center of the Universe beneath **01 The Central Plaza** and **12 The Meridian Conduit**, visually feeding power, identity, events, search, and memory outward to Continents I, II, and III.

---

## 1. The Ten Shared Nexus Capabilities

| # | Capability | Core Mandate | Anti-Duplication Rule |
| --- | --- | --- | --- |
| 01 | **Identity Core** | Users, AI agent principals, multi-tenant orgs, RBAC/ABAC roles, sessions | No World maintains a separate user login table or parallel identity store. |
| 02 | **Universal Search** | Permission-aware inverted + semantic index powering ⌘K across all 27 Worlds | Worlds push typed search records to Nexus instead of building isolated search stacks. |
| 03 | **Event System** | Authoritative pub/sub domain event bus, activity streams, reliable delivery | Cross-world updates flow through typed Nexus events—zero direct cross-world DB writes. |
| 04 | **Workflow Foundation** | Durable state machines, triggers, approval gates, retries, compensations | Circuit Lab authors flows visually while Nexus runs durable execution uniformly for all Worlds. |
| 05 | **Agent Runtime** | Sandboxed tool invocation, MCP bridging, permission checks, budget enforcement | Worlds expose typed tools to one Agent Runtime rather than embedding ad-hoc LLM loops. |
| 06 | **Memory Layer** | Shared organizational knowledge graph, citations, scoped agent/team recall | Grounded context lives in one Memory Layer curated by Archive and consumed by all Worlds. |
| 07 | **Data Foundation** | Canonical entity URNs (`craft://<world>/<entity>/<id>`), typed links, outbox | Every entity has one owning World; other Worlds link via URN instead of copying mutable rows. |
| 08 | **Audit & Observability** | Immutable append-only audit log, distributed traces, health & SLA telemetry | Every sensitive mutation logs automatically via Nexus middleware; Guardian Citadel queries it. |
| 09 | **Billing Foundation** | Plan entitlements, active World flags, AI/compute usage metering, quotas | Consistent metering and entitlement gates across Signal Tower, Cloudworks, Bazaar, and Commerce Harbor. |
| 10 | **Notification Foundation** | Single unified inbox, priority routing, quiet hours, email/webhook digests | All 27 Worlds route user alerts through one inbox so operators never chase 27 disconnected bells. |

## 2. How Worlds Plug Into The Nexus (Contract Pattern)

Each of the 27 Worlds declares a lightweight **World Manifest Contract** when mounted on The Nexus:
1. **Entity Schemas**: Owned entity types and canonical URN patterns.
2. **Emitted & Subscribed Events**: Typed Nexus Event Bus topics (e.g., `exchange.order.signed`, `garage.release.published`, `supply-yard.stock.low`).
3. **Search Projections**: Indexed fields and permission ACL predicates for Universal Search.
4. **Registered Agent Tools**: Typed actions exposed safely to Nexus Agent Runtime with explicit approval-risk tiers (`read`, `mutate-low`, `mutate-high-approval-required`).
5. **Audit & Metering Hooks**: Automatically enforced actions logged to Audit & Observability and metered via Billing Foundation.

## 3. Architectural Benefit for Prompt 03+

Because all 10 foundational substrates live in The Nexus:
- Adding Continent II (`10`–`18`) and Continent III (`19`–`27`) later does **not** multiply auth systems, notification bells, search bars, or agent runtimes.
- Global controls in the Floating UI Shell (Command Palette `⌘K`, World Atlas `M`, Quick Create `+`, Unified Inbox, Health & Profile) already align 1:1 with Nexus capabilities built in Prompt 01.
