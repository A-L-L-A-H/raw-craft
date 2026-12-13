# Remediation Log — CRAFT Deep Audit

Companion to [`2026-12-13-deep-audit.md`](2026-12-13-deep-audit.md). It records
what was changed for each finding, in the order the work was done.

## Phase 1 — Security (three exploitable defects)

### B3 — The sandbox escaped its workspace through a symlink
`apps/coding-agent/ts-cli/src/toolSandbox.ts`

Path confinement was enforced with `path.resolve`, which is purely lexical: no
`realpath`, no `lstat`, no `O_NOFOLLOW`. A symlink inside the workspace
pointing outside it passed every check, and the protected-name blocklist was
applied to the requested name rather than to the target, so a secret could be
read and written through an innocent symlink.

The candidate and the workspace root are now resolved through the real
filesystem, anything that leaves the root is refused, and the blocklist is
applied to the resolved target as well as to the request.

Regression test: `tests/contracts/coding-agent.test.ts` — "con fines symlinks
that point outside the workspace".

### B4 — `approvePatch()` bypassed the Policy Guard
`apps/coding-agent/ts-cli/src/agentRuntime.ts`

The method applied a staged patch without any policy evaluation, actor role or
status check, so a patch the guard had rejected could still be applied and a
patch already marked `rejected` could be revived. It is reachable from the web
interface through the SDK.

Every approval now goes through `approveAndVerifyPatch`.

Regression tests: "Patch approval cannot bypass the Policy Guard or re-apply a
rejected patch" and "A rejected patch can never be applied afterwards".

### B5 — Cartridge "SHA-256 sealing" was an unkeyed digest
`apps/coding-agent/ts-cli/src/cartridgeMarketplace.ts`

The seal was a plain SHA-256 over a payload the client supplied, which an
attacker recomputes in one line. The tampered instruction prompt then reached
the LLM system prompt verbatim.

Packs are now sealed with HMAC-SHA256 under a key held outside the repository
(`CRAFT_CARTRIDGE_SEAL_KEY`), versioned as v2. A pack without a key is
integrity-checked but not authenticated, and the verifier says so. The Policy
Guard's evaluation hash was renamed to `evaluationHash`, because that is what
it is.

Regression tests: "Cartridge packs carry a keyed seal that a recomputed digest
cannot forge" and "Without a sealing key a cartridge is integrity-checked but
not authenticated".

## Phase 2 — Cross-language parity

### B6 — The Rust workspace ran zero tests
There was no `#[test]` anywhere in the repository, so the Rust CI gate had
never asserted a single behaviour.

`contracts/engine-parity-vectors.json` holds golden vectors that both sides
read. The Rust crates and the TypeScript kernels are checked against the same
expectations, so a divergence fails the build. The workspace now runs twelve
real assertions.

### B8 — The two RBAC engines disagreed
The Rust engine applied strict role membership while the TypeScript engine
short-circuited a standard-tier world to allowed, so `SecOps` was denied by
Rust on worlds TypeScript opened, and an unlisted world resolved differently
too. Both now treat a standard-tier or unlisted world as an open workspace and
produce the same reason text.

### B9 — The Rust ledger reported a balanced ledger as unbalanced
The exact decimal totals were converted back through a 64-bit parse whose
failure was swallowed, so a ledger whose totals exceeded that range reported
as unbalanced with a zero debit total. The totals are now exact decimal
strings, the amounts are carried as 128-bit integers, and the compute bridge
matches.

### B10 — The two HLC parsers disagreed
The Rust parser accepted values the TypeScript parser rejected, so a malformed
value was accepted by one engine and ignored by the other. Both now use the
same strict format and the same decision table.

## Phase 3 — The local-first path

### H1 — A pushed mutation never reached the record
`apps/api/src/bridge/controlPlaneStore.ts`

The sync path only appended to the sync log, so the outbox drained without the
data ever converging. An accepted mutation now writes the record it targets,
and the record carries the sync metadata the protocol declares. The metadata
columns are added to every synced table automatically.

The merge also compared the incoming client clock against the server clock
that had been recorded last. The server clock is always ahead of a client that
was offline for a while, so every later client update looked stale and the
data could never converge. The log now keeps the client clock.

Regression test: `tests/contracts/local-first-sync.test.ts`.

### H2 — Sessions never expired
`apps/api/src/authService.ts`

The session table had no deadline and the lookup had no time predicate, so a
token issued today was still accepted years later. Sessions carry a twelve
hour deadline, the lookup enforces it, and the session list no longer reports
an expired session. The plugin descriptor that claimed the tokens were held in
memory is corrected.

Regression test: `tests/contracts/session-expiry.test.ts`.

## Phase 4 — The contract SSOT

### B7 — Only 44 of 135 routes were checked
The hand written probe list covered forty four of the fifty nine contracted
GET routes, so the rest were never validated. A new test derives the route
list from the contract registry itself and checks the response of every route
it can reach, so a newly contracted route is covered without anyone
remembering to add a probe.

### H11 — A response drift never surfaced
The check only ran outside production, and even there a mismatch only stamped
a header that nothing read. The check now runs in every environment, reports
the drift through the server log, and can fail the response with
`CRAFT_CONTRACT_DRIFT_MODE=enforce`.

## Phase 5 — The Rust core server

### B1 — `apps/server` never compiled
It was not a member of the Cargo workspace, so CI never built it, and it failed
to compile standalone with four independent errors. It now joins the workspace
and builds clean: the library target exists, the `cli` feature is enabled, the
boot hook matches the Loco.rs signature and the migrator implements the
trait it is given.

### B2 — The server had no database layer and its handlers were stubs
`apps/server/src/db/`, `apps/server/src/controllers/auth.rs`

There was no `db.rs`, no entity, no migration, and `sea-orm` was imported
zero times. Every handler fabricated its answer; `/auth/login` returned
`authenticated: true` for any input, `/auth/demo-login` handed out a constant
token, and `/health` reported a connection it did not have.

The server owns a real session layer now: passwords are protected with a
salted derivation, a sign-in issues a session that carries a deadline, and the
lookup refuses a session that is expired or revoked. The demo sign-in lists
real operators, the password sign-in answers the same way for an unknown
account and a wrong password, and the health endpoint reports the connection
it actually has.

The contract parity gate flagged the migration crate the Loco.rs boot sequence
requires. It now looks for the thing it means: a migration the server owns by
hand, which would be a second source of truth next to the contract sync.

## Phase 6 — The product surface

### H8 — The interface language was never stored
The switcher sent the language to the settings endpoint, but the endpoint
dropped it, so the choice only ever lived in the browser and the catalogue
claimed a persistence that did not exist. The workspace settings carry the
language now, and the contract says so.

### H13 — The upstream call had no deadline
The OpenAI-compatible provider called the upstream without a timeout, so a
server that accepted the connection and never answered held the whole session
open, turn after turn. The request has a deadline and a few attempts, and a
successful response that carries neither text nor a tool call is refused
rather than recorded as a completed turn.

### H4 — The WASM syscall check allowed unknown opcodes
Every opcode outside the known bands was allowed, which left the identity band
unguarded and let a module reach the admin claim state without the identity
capability. Every band is checked now, and an unknown opcode is refused.

### H5 — The Next.js entry point could not build
Two of the packages the app imports were missing from the transpile list and
from both alias maps.

### Low findings
The legacy `services/` directory held a duplicated Go control plane, an
unreferenced telemetry module and seven empty files. The telemetry module and
its routes were real and unregistered, so they moved into the API and are
mounted now; the rest was dead weight and is gone. The CODEOWNERS handles
named teams that do not exist in the organisation, so the people who can
actually review are named directly.

## Still open

The following findings were not addressed in this pass and remain accurate:

- **H3 / H7 / H9** — the WASM marketplace still has no path for an external
  artefact, three of the six world widgets still render hardcoded content, and
  the eval arena still grades the harness rather than the model output.
- **H6 / H7** — the Observatory still seeds three synthetic spans and the
  knowledge graph is still a static list, and the seventy two expansion worlds
  are still twelve templates behind one renderer.
- **H10 / H12** — the Zod registry still uses a loose object for most
  contracts, and the SDK still covers only a fraction of the contracted paths.
- **H14** — the local broker is still a JSON-RPC tool bus rather than an MCP
  client.
- **M1 / M2 / M3** — the Rust TUI still does not implement the OIDC PKCE flow
  or the OTel export it advertises, the brain crate still does not read the
  graph, and the desktop surface is still a library rather than an
  application.
