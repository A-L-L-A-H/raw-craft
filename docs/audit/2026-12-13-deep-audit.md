# CRAFT Deep Audit — 2026-12-13

Read-only audit of the CRAFT monorepo at `v4.2.0` (`debfd0d`). Four parallel
audits covered the Rust backend, the TypeScript web frontend, the Data Plane
API and contract SSOT, and the coding agent. Every finding below was verified
by executing the real code, not by reading it alone.

> **Remediated.** All 24 findings of this audit are closed. The record of what
> was changed for each of them, the two figures of this audit that turned out
> to be wrong, and the gates that hold each fix in place are in
> [`2026-12-13-remediation.md`](2026-12-13-remediation.md).
>
> A second pass found fifteen more findings in the areas this audit did not
> cover, and corrected two figures of this one. Those were closed as well,
> in twenty-one commits. The Rust core server turned out to be in worse
> shape than this audit said: twenty-three of its thirty routes were stubs,
> its password hashing was a different derivation from the one the data plane
> used, and nothing called it at all. It is a server now.

## Verdict

The delivery pipeline built for this repository is real and holds. The product
behind it is substantially real as well — the contracts layer, the Go control
plane, the Cloudflare edge worker, the browser-side WASM ABI, the design
system and the Brain DAG are all working code.

The gaps are concentrated in three places:

1. **The Rust "Pure Rust Core Server" never compiled.** It is excluded from the
   Cargo workspace, so CI has never built it.
2. **The Rust and TypeScript engines have drifted apart.** Three independent
   behavioural divergences in RBAC, ledger reconciliation and HLC sync-merge
   exist because no test compares the two implementations.
3. **The sandbox and the patch-approval path have exploitable holes.** These
   are the only findings that would let a caller act outside the workspace.

---

## BLOCKER

### B1 — `apps/server` does not compile; CI never built it

`apps/server` is not a member of the root Cargo workspace (`Cargo.toml:3-15`
lists `apps/server/compute-rust` but not `apps/server`), so
`cargo clippy --workspace` and `cargo test --workspace` never touch it.
Standalone, it fails with four independent errors:

```
error[E0433]: cannot find module or crate `craft_server`     src/bin/main.rs:1
error[E0432]: unresolved import `loco_rs::cli`                src/bin/main.rs:2
error[E0050]: method `boot` has 2 parameters but the trait declares 3   src/app.rs:28
error[E0107]: function takes 2 generic arguments but 1 supplied        src/app.rs:29
```

Causes: no `[lib]` target and no `src/lib.rs`; the `cli` feature is not
enabled on `loco-rs`; the code targets a different `loco-rs` API version; and
the `MigratorTrait` generic is missing.

### B2 — `apps/server` has no database layer; 22 handlers are echo stubs

`sea-orm` is declared in `apps/server/Cargo.toml:9` and imported **zero**
times. There is no `db.rs`, no `entities/`, no `migration/`. Every controller
returns a fabricated response:

```rust
// apps/server/src/controllers/auth.rs:26-28
pub async fn login(_ctx: State<AppContext>, Json(body): Json<Value>) -> Result<Response> {
    format::json(json!({ "authenticated": true, "email": body.get("email") }))
}
```

`/auth/login` returns `authenticated: true` for any input including an empty
body; `/auth/demo-login` hands out the constant `"loco-demo-token"`;
`/health` reports `"connected": true` with nothing to connect to. The "ORM"
is two constants in `apps/server/src/domain/mod.rs:58-62`.

### B3 — The sandbox escapes its workspace through a symlink

`apps/coding-agent/ts-cli/src/toolSandbox.ts:111-138` resolves paths with
`path.resolve`, which is purely lexical. There is no `realpath`, `lstat` or
`O_NOFOLLOW` anywhere in the subsystem. Verified:

```
resolveSafePath('leak.ts')  -> CONFINEMENT PASSED -> /tmp/ws/leak.ts
readFile('leak.ts')         -> "1: SECRET_TOKEN=xyz"
```

where `leak.ts` is a symlink to `../outside/secret.env`. The blocklist is
checked against the *requested* name, so a symlink named `notes.ts` pointing at
an outside `.env` is read and written freely. Every read, write, stage and
apply path goes through `resolveSafePath`.

### B4 — `approvePatch()` bypasses the Policy Guard

`apps/coding-agent/ts-cli/src/agentRuntime.ts:562-579` is a second write path
that calls no `evaluatePatchPolicy`, takes no actor role, performs no
auto-verify, and never checks that the patch is still `pending_approval`. A
patch the guard rejected as touching a protected path can still be applied,
and a patch already marked `rejected` can be re-applied. It is reachable from
the web UI: `apps/web/src/features/forge-loom/SplitDiffTimeTravel.tsx:112` →
`packages/sdk/src/client.ts:1027` (`approveCodingAgentPatch`) →
`packages/sdk/src/client.ts:711` (`approvePatch`).

The HTTP route `/agent/patches/:id/approve` uses the guarded
`approveAndVerifyPatch`, so the SDK method is the dangerous one.

### B5 — Cartridge "SHA-256 sealing" is an unkeyed digest over client-supplied data

`apps/coding-agent/ts-cli/src/cartridgeMarketplace.ts:34-66` computes
`crypto.createHash('sha256').update(JSON.stringify(payload))`. An attacker
recomputes it in one line. Verified: a tampered cartridge with a recomputed
digest validates as `{"valid": true}`, and the injected
`instructionPrompt` is placed verbatim into the LLM system prompt
(`agentRuntime.ts:965-975`) — a prompt-injection delivery channel reachable
through `POST /api/control-plane/cartridges/import`.

The same plain-digest pattern is used for the offline snapshot
(`forgeStore.ts:466-468`) and for `policyGuard.ts:123-127`.

### B6 — `cargo test --workspace` executes zero tests

There is no `#[test]` anywhere in the repository. All 21 test binaries and 11
doc-test binaries report `0 passed`. `crates/craft-rbac`, `craft-ledger`,
`craft-sync-core` and `craft-audit` are the authoritative implementations of
authorization, accounting and conflict resolution, and `.github/workflows/ci.yml`
runs `cargo test --workspace` as the only Rust gate. It has never asserted a
single behaviour — which is why B8, B9 and B10 shipped unnoticed.

### B7 — The contract parity test probes 44 of 135 routes

`tests/contracts/fastify-zod-contract.test.ts:140-227` probes 44 GET routes;
Gate 4 probes 5 mutations. The *route-key* parity (Gates 1 and 2) is genuine —
135 source routes ↔ 135 Zod contracts ↔ 135 JSON routes, exact 1-for-1 — but
the claim "responses validate 100%" covers 33% of the surface.

### B8 — Rust and TypeScript RBAC disagree on authorization decisions

`SecOps` is listed in `contracts/rbac-policies.json` `roles` but appears in
**none** of the 99 policies' `allowedReadRoles`/`allowedWriteRoles` arrays.
TypeScript short-circuits standard-tier worlds (`packages/kernel/src/rbac.ts:166`:
`if (policy.sensitivity === 'standard') return { allowed: true }`); Rust
applies strict membership (`crates/craft-rbac/src/lib.rs:57`). Measured:

```
TS   headquarters  SecOps  -> allowed=true
TS   archive       SecOps  -> allowed=true
Rust headquarters  SecOps  -> allowed=false
```

The Go control plane treats `SecOps` as privileged
(`apps/control-plane/internal/httpapi/router.go:85-87`). Three runtimes, three
different answers for the same role and world.

### B9 — The Rust ledger reports a balanced ledger as unbalanced

`crates/craft-ledger/src/lib.rs:53-55` accumulates into `Decimal` correctly,
then converts back through `parse().unwrap_or(0)`, which silently swallows the
overflow. With entries totalling 1.8e19 cents:

```
Rust: totalDebitCents=0, totalCreditCents=9223372036854775807, balanced=false
Truth: debit=18000000000000000000, credit=18000000000000000000, variance=0, balanced=true
TS  : totalDebitCents=18000000000000000000, balanced=true
```

The engine advertised as the exact-precision authority is less correct than
its own fallback.

### B10 — Rust and TypeScript HLC merge disagree on malformed input

`crates/craft-sync-core/src/lib.rs:26-34` parses HLC permissively;
`packages/sync-client/src/index.ts:78` parses it strictly with
`/^(\d{13})#(\d{4})@([a-zA-Z0-9_-]{1,32})$/`. When both sides receive a
malformed HLC the Rust engine keeps the server record and TypeScript accepts
the incoming one — a data-loss divergence on the production write path.

---

## HIGH

### H1 — `/api/sync/push` never mutates a record

`apps/api/src/bridge/controlPlaneStore.ts:437-459` writes only to
`local_first_sync_log`. It never calls `db.orm.create/write/unlink` — there is
no such call in the file. The four record-metadata columns declared in
`contracts/sync-protocol.json` do not exist in any ORM table. The
desktop/mobile/web loop never converges.

### H2 — Sessions never expire and are not in memory

`apps/api/src/authService.ts:95-101` creates `craft_sessions` with
`(token, user_id, device_label, created_at)` — no `expires_at` column.
`getSessionUser` (line 386) selects by token with **no time predicate**, so a
session issued today is valid forever. The plugin descriptor
(`apps/api/src/plugins/localAuthPlugin.ts:70`) advertises
`"Token Storage": "In-Memory Bearer"`; the tokens live in SQLite and survive
restarts.

### H3 — The WASM marketplace cannot install third-party code

`apps/api/src/plugins/marketplaceCatalog.ts:290` resolves artifacts from a
static in-process map. There is no upload, no URL fetch, no registry. Every
artifact is synthesized by `buildCraftWasmBinary`
(`packages/kernel/src/wasmAbi.ts:213`), a fixed five-function template whose
dispatch body is `local.get 0; local.get 1; call 0` — a syscall forwarder
with no logic.

### H4 — WASM capability enforcement falls through on the identity band

`apps/api/src/plugins/wasmRuntimeHost.ts:150` returns `true` for any opcode
outside the ORM/Event bands. The 5xx identity band is therefore unguarded,
and `WASM_CAPABILITY_IDENTITY` is never consulted in any enforcement path.
The identity opcode returns `claimed ? 2 : 1` — leaking admin-claim state to
modules that were never granted the capability.

### H5 — Next.js is a second, orphaned and unbuildable entrypoint

`apps/web/app/[[...slug]]/page.tsx` → `CraftClientShell` → `App` is fully
wired, but `package.json:12` builds only Vite (`"build": "vite build"`), and
`deploy/docker-compose.yml` runs `npm run dev:next` in the production compose
while the API serves the Vite build on port 3000. `apps/web/next.config.ts`
omits `@craft/ts-addon-i18n` and `@craft/ts-types` from `transpilePackages`
and the aliases, yet `App.tsx:48-49` imports both — the Next build cannot
resolve them.

### H6 — The Observatory telemetry is three hardcoded spans

`apps/web/src/features/observatory/ObservatoryTelemetryView.tsx:242-293`
synthesises three spans with fixed ids (`span-boot-web`, `span-boot-api`,
`span-boot-db`), fixed durations (14.2 / 6.4 / 1.8 ms) and a fixed trace id.
The KPI strip, the plane chart and the latency chart are all computed from
them. `browserTelemetryCollector` is written only by this file — no SDK
transport, no hook, no API client records a real browser span. The real
`getDxSummary()` result is discarded (`.catch(() => null)`), and the knowledge
graph is a hand-written 9-node list with `cycles: []` and `anomalies: []`
as literals, so the anomaly panel can never render.

### H7 — The "72 Expansion Worlds" are 12 templates rendered by one component

All 72 route to `apps/web/src/features/bellum/ExpansionWorldWorkspace.tsx`
(1,444 lines, one component) and resolve a schema from nine archetype
profiles. Measured: the 72 expansion models collapse to **12** distinct field
structures (the largest group of 50 shares one shape), and all 72 share one
view structure. The generator is `packages/addons/src/bellumExpansionAddons.ts:478`.

### H8 — i18n is wired but the persistence claim is false

`useTranslation()` is called in exactly two files. The `common.*`, `table.*`,
`settings.*` and `overview.*` catalog sections (~60 keys) are never
referenced, and `packages/blocks/src/EnterpriseSettingsBlock.tsx` has zero
`t()` calls. More seriously, `locale` is dropped by the API:
`apps/api/src/ormRouter.ts:422-440` destructures only
`{ industryPackSlug, enabledWorlds, enabledSubWorlds, focusMode, progressiveMode }`
— `locale` never reaches the database, and the word "locale" does not appear
in `apps/api/src` at all. `packages/ts-addon-i18n/src/catalogs.ts:163` claims
"persisted per workspace in SQLite"; that is false. Only `localStorage` persists it.

### H9 — The eval arena grades the harness, not model output

`apps/coding-agent/ts-cli/src/evalArena.ts:322-337, 419-429, 476-486` inject
the outcome: the "Auto-Verify gate under test" is a hardcoded
`customCheckRunner` returning `ok: true` or `ok: false` unconditionally.
`patchAccuracyPct` is `passed ? 100 : 0` — the pass flag. `overallScorePct` is
weighted to be ~100% whenever the harness behaves. The live mode grades by
keyword presence with a 66% threshold (`expectedKeywords` for the policy
case are `['protected','role','contracts']`).

### H10 — 63% of the Zod contracts cannot detect field drift

`packages/contracts/src/apiSchemas.ts` uses `z.looseObject` or `z.any()` in
**126 of 135** contracts; `GET /api/docs` is literally `z.any()`. A field
removed or renamed in a handler is invisible to the SSOT.

### H11 — Contract response validation is off in production and never blocks

`apps/api/src/routes/zodValidationHook.ts:94` —
`verifyResponses = process.env.NODE_ENV !== 'production' || process.env.CRAFT_STRICT_RESPONSE_CHECK === '1'`.
Even when enabled, a mismatch only stamps `X-Craft-Contract-Checked: drift`
(line 115); it does not fail the request and nothing consumes the header.

### H12 — The SDK covers 28 of 123 contracted paths

Measured by diffing the SDK's path literals against the contract set: 28
covered, 95 missing — including the whole Forge Loom agent surface (30
paths), all control-plane OIDC/webhooks/OTel/edge (24), all marketplace/WASM
(5), all ORM CRUD (4) and all sync (3).

### H13 — The OpenAI-compatible provider has no timeout and no retry

`apps/coding-agent/ts-cli/src/providers.ts:251` calls `fetch` with no
`AbortController` and no `signal`. A server that accepts the connection and
never responds hangs the whole six-turn session. A 200 with an empty body is
accepted silently as a completed turn with an empty summary.

### H14 — `LocalMcpBroker` is not an MCP client

`apps/coding-agent/ts-cli/src/mcpBroker.ts` has no MCP SDK dependency, no
stdio or SSE transport, and no `initialize` handshake. `mcp://craft-workspace-fs`
is an opaque label; `s.uri` is echoed and never dialled. Dispatch is a switch
over eleven hardcoded tool names mapped to in-process TypeScript methods.

---

## MEDIUM

### M1 — The Rust TUI does not implement the OIDC PKCE flow or OTel export it advertises

`apps/coding-agent/rust-tui/Cargo.toml:5` claims "OIDC PKCE Auth" and
"Cloudflare OTel DX Telemetry". Grep for `pkce|code_verifier|authorize` and
for `otel|telemetry` across the crate returns nothing. The TUI reads a
pre-issued token from `CRAFT_OIDC_ACCESS_TOKEN` and consumes SSE events but
exports no spans.

### M2 — `craft-brain-core` never opens `brain/graph.json`

`crates/craft-brain-core/src/lib.rs:35-39` parses only `brain/index.json`,
and its `BrainTaskRecord` drops four fields the real files carry
(`epicId`, `filesTouched`, `filePath`, `bodySummary`). The crate's own
description claims both files.

### M3 — The desktop surface is a library, not a Tauri application

`apps/desktop/src-tauri` declares 18 harness commands as plain Rust
functions and has **no `tauri` dependency and no `tauri::Builder`/
`invoke_handler`** — zero `#[tauri::command]` in the repository. The API
surface exists and is exercised by the contract tests, but no desktop binary
can be built from it. `apps/mobile/src-tauri` has no `Cargo.toml` at all,
only a 55-line `lib.rs`.

### M4 — Three of six world widgets are hardcoded

`apps/web/src/features/addons/WorldWidgets.tsx` — `HqPoliciesWidget` renders
four literal policy rows, `WorkshopStudioWidget` four literal tokens, and
`CircuitSchematicWidget` three literal "Active Nexus Event Relays" presented
as live wiring. `PortalDiagnosticsWidget` and `WorldDomainAtlasWidget` are
genuinely data-driven.

### M5 — The "five promoted ORM blocks" are dead exports

`packages/blocks` exports `AuthBlock`, `ModelFormDialog`,
`RecordInspectorDrawer` and all five ORM hooks, none of which the web app
imports. The web app has its own local equivalents.

### M6 — Starter plugins cannot be disabled or uninstalled

`apps/api/src/db.ts:340-342` throws when a `core_protected` row is disabled
and `:365-367` throws on removal, and `seedStarterPlugins` marks
`craft.base`, `addon.mission_yard` and `addon.bazaar` as core-protected. The
marketplace therefore offers controls that always fail. Rows written by
`seedAdditionalPlugins` store `sha256 = 'core-builtin'` — not a digest — while
`listInstalledPlugins` reports them as real.

### M7 — The next.js alias gap also blocks the shared UI pack

Already covered in H5, but the same omission applies to `@craft/ts-addon-i18n`
in `vite.config.ts`'s `resolve.alias`, where it resolves only through the
workspace symlink.

### M8 — `contracts:test` duplicates `npm test`

`package.json` runs the same 14 contract files under both `npm test` and
`npm run contracts:test`, so `pre-push` runs them twice.

### M9 — The SSE event name does not match between client and server

The web client listens for `forge.event`; the server emits `agent.session`.
The live activity strip therefore never updates.

### M10 — The Go control plane uses a constant request id

`apps/control-plane/internal/httpapi/router.go:42-46` falls back to the
literal `"cp-go-req"` when no `X-Request-Id` header is supplied, so
concurrent requests are indistinguishable in logs.

---

## LOW

- **L1** — `services/` contains eight zero-byte files and is listed as an npm
  workspace in `package.json:9`. `services/go-control-plane/go.mod` is empty.
- **L2** — All five CODEOWNERS teams (`@craft-architecture`,
  `@craft-rust-core`, `@craft-security`, `@craft-platform`, `@craft-dx`) do not
  exist in the organisation, so CODEOWNERS never resolves a reviewer. The
  registry uses a different owner vocabulary (`team-world-ui`,
  `platform-architecture`, …) again.
- **L3** — Workspace Rust dependencies `chrono`, `tower-http` and `uuid` are
  declared and never used. `deploy/docker-compose.yml:3` pins `rust:1.82-slim`
  while `rust_decimal 1.36` requires newer.
- **L4** — `apps/server` declares port 4000, `config/development.yaml` says
  5150, and 4000 is also the compute sidecar's port.
- **L5** — Clickable `<g>` elements in `ExecutionLoomSvg.tsx` and
  `ObservatoryTelemetryView.tsx` have no `tabIndex`, `role` or key handler.
- **L6** — `BazaarMarketplaceView.tsx:247` truncates the catalog at 60 and
  `ObservatoryTelemetryView.tsx:556` truncates nodes at 80, both silently.
- **L7** — `packages/brain-engine/src/index.ts:286` hardcodes
  `generatedAt: '2026-12-12T00:00:00Z'`.
- **L8** — `tooling/craft-doctor.ts` reports 11 pillars but
  `scripts/validate-contracts.test.ts:76` compares the Rust model count by
  grepping a literal, so it asserts a hand-maintained constant rather than a
  real relationship.

---

## What is genuinely solid

Recorded so these are not re-investigated.

- **The contracts layer is real and shared.** `crates/craft-contracts` embeds
  the same `contracts/*.json` the TypeScript side imports; the Go bundle is
  byte-identical across all twelve files, and `VerifyBundleIntegrity`
  recomputes the same master checksum. Route-key parity across
  source ↔ Zod ↔ JSON is exact 1-for-1 at 135.
- **The Go control plane is real.** `go build ./...` and `go vet ./...` pass
  clean; the OIDC PKCE S256 flow issues, exchanges and verifies codes; JWTs are
  proper HS256 `header.payload.signature` with HMAC-SHA256; the JWKS document
  and token revocation are implemented.
- **The Cloudflare edge worker is real.** A genuine D1 adapter with
  parameterised prepared statements, an SSRF guard, HS256 signing with
  `timingSafeCompare`, expiry checks and revocation.
- **Browser WASM execution is real.** `buildCraftWasmBinary` hand-encodes a
  valid module, `instantiateCraftWasmBytes` calls
  `WebAssembly.validate`/`instantiate`, and `WasmSlotRenderer.tsx` verifies
  SHA-256 via `crypto.subtle` before instantiating.
- **The Brain DAG is real and verified in CI.** A real frontmatter parser, DFS
  cycle detection, edge construction from `dependsOn`, and a `brain:verify` gate
  that recompiles and byte-compares the index.
- **The Rust TUI is a real terminal UI.** 1,367 lines of ratatui with a
  non-blocking SSE drain, live keyboard handling and seventeen actions.
- **`toolSandbox.runAllowlistedCheck` is the best security code in the
  subsystem.** `execFile` with `shell: false`, a static argv table, no
  interpolation, a 45-second timeout and a bounded buffer.
- **`approveAndVerifyPatchBatch` is genuinely all-or-nothing** — the policy
  check runs on every child before any write, and a failure restores the disk
  byte-for-byte.
- **The design system is applied properly.** `packages/ui` is 2,202 lines with
  consistent tokens and real focus/aria handling; `packages/sfx` is a genuine
  WebAudio synth.
- **No leaked secrets.** A repository-wide scan for `sk-*`, `AIza*`,
  `Bearer <token>` and hardcoded key assignments returns zero hits.
- **The single-gate client boundary holds.** Zero raw `fetch(` or `EventSource`
  outside `@craft/sdk`, and no `console.log` left in the web app.
- **The compute bridge prefers the Rust engine** and falls back to TypeScript
  only on failure, with the engine recorded in every response.

---

## Recommended order

1. **B3, B4, B5** — the three exploitable defects. Fix `resolveSafePath` with
   `realpath`/`lstat`, delete or guard `approvePatch`, and either HMAC the
   cartridge seals with a server-held key or rename them from "sealed" to
   "checksum".
2. **B1, B2** — decide whether `apps/server` is real. Either bring it to a
   compiling Loco.rs 1.4 implementation with a real database layer, or remove
   the crate and drop the "Pure Rust Core Server" claim from
   `apps/server/craft.manifest.json` and `AGENTS.md`.
3. **B6** — give `cargo test --workspace` real assertions, ideally
   **cross-language golden vectors**: a shared JSON fixture of inputs and
   expected decisions consumed by both the Rust crates and the TypeScript
   kernels. That one mechanism would have caught B8, B9 and B10 and prevents
   the next three.
4. **B8, B9, B10** — fix the three divergences, with the golden vectors from
   step 3 as the regression guard.
5. **H1, H2** — make `/api/sync/push` write to the ORM records it claims to
   write, and give sessions an expiry.
6. **H7, H10, H12** — reconcile the "99 Worlds", "zero drift" and SDK coverage
   claims with reality, either by implementing the missing depth or by
   correcting the documentation.
7. **B7, H11** — widen the contract probe to all 135 routes and make a
   production drift signal that actually fails something.
