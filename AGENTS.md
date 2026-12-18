# AGENTS.md — CRAFT Engineering Guide

## Product Identity
- Product: **CRAFT**
- Tagline: **MAKE WORK MOVE.**
- Vision: *One workspace. Humans and agents. One delivery system.*
- Visual DNA: Controlled chaos — Riot Grunge × Punk Zine × Graphic Novel × Industrial Cartoon × Functional Clarity.

## Design Rules
1. The home screen is the **CRAFT World** (`/`), never a conventional SaaS KPI dashboard.
2. Navigation is spatial (9 clickable landmarks), augmented by the Command Palette (`Cmd/Ctrl + K`), World Atlas (`M`), and floating utility controls.
3. Palette tokens live in `apps/web/src/design/tokens/craftTokens.ts` and `apps/web/src/index.css`. Signal Orange (`#FF6A24`) is the signature accent; Acid Yellow (`#D9F04A`) is a controlled highlight.
4. Keep mock workspace previews strictly separated from live backend telemetry (`/api/health`, `/api/data-plane/health`, `/api/planes/topology`, `/api/meta`, `/api/work-items`, `/api/notifications`).

## Directory Guide (Zero Root `/src` — 4 Isolated Planes)
- `apps/web/` — Next.js App Router + Vite preview Web Plane (`app/`, `src/app/`, `src/design/`, `src/components/`, `src/features/`).
- `apps/api/` — Fastify 5 Data Plane API (`src/index.ts`, SQLite repository, ORM router, workflows, AI service, and Go Control Plane proxy).
- `apps/control-plane/` — Isolated Go 1.23 Control Plane microservice (OIDC/PKCE, HMAC Webhooks, OTLP Telemetry, HLC Brain Sync).
- `apps/server/` — Rust / Loco.rs / SeaORM core server & `compute-rust` sidecar engine.
- `packages/` — 10 shared `@craft/*` workspaces (zero reverse-imports).
- `docs/` — Architecture notes, design system guide, and ADRs.

---

# The Rules of the Repository

These eight rules are the ones the last hardening wave proved matter. Each
one names the gate that enforces it. A rule with no gate is a wish — the
list at the end says which rules are still wishes, and what the gate for
each of them should be.

A gate is a file under `tests/contracts/`. **A gate that reads source text
proves nothing** — it must *run* the thing.

## R1 — A gate that reads source text proves nothing; it must run the thing

A gate that greps a file for a call passes as long as the call is written
down — even if the route never calls it. Every defect of the last wave was
found by a gate that *ran* the code, and hidden by a gate that read it.

Enforced by:
- `tests/contracts/write-route-auth-live.test.ts` — asks every write route
  as an anonymous caller; each must refuse.
- `tests/contracts/deep-health.test.ts` — starts a core server, then kills it.
- `tests/contracts/backup-restore.test.ts` — copies, breaks, puts back.
- `tests/contracts/prometheus-metrics.test.ts` — offers a forged span.
- `tests/contracts/core-server-behaviour.test.ts`, `go-plane-behaviour.test.ts`,
  `core-server-workspace-scope.test.ts`, `sdk-client-behaviour.test.ts`,
  `client-timeouts.test.ts`, `client-address-guards.test.ts`,
  `compose-reachability.test.ts`, `hlc-order-parity-live.test.ts`,
  `upstream-guard-behaviour.test.ts`.
- `tests/contracts/gate-strength.test.ts` — every gate that watches a defect
  says what it watches, and the fix has the shape the gate would catch.
- `tests/contracts/gate-independence.test.ts` — a gate does not lean on the
  state another gate left behind.

## R2 — A change to the shape of the database is a numbered migration, in one place

One place: `apps/api/src/dbMigrations.ts`. Numbered, only forward, never
renumbered, never removed, recorded in `craft_schema_migrations` and in
`PRAGMA user_version`. A database newer than the build is refused
(`SchemaTooNewError`), not written to.

Enforced by:
- `tests/contracts/schema-migrations.test.ts` — the version is recorded once;
  an older build is brought forward with its records intact; a newer build
  is refused; a failed migration leaves the workspace as it was.
- `tests/contracts/schema-migration-race.test.ts` — two processes migrating
  at the same moment.

## R3 — Every route that holds the state of the workspace asks who the caller is

The auth of the workspace is **always mounted**; the mode says whether a
**password has been set**, not whether auth is mounted. An unclaimed
workspace is the workspace of one operator on one machine and answers
everyone. A claimed one asks for a password, and a caller that names nobody
gets `401`.

Enforced by:
- `tests/contracts/auth-always-present.test.ts` — auth is present without
  being asked for; a claimed workspace refuses an anonymous caller.
- `tests/contracts/anonymous-read-refused.test.ts` — every read route names
  a caller.
- `tests/contracts/state-read-gate.test.ts`, `observability-read-gate.test.ts`,
  `agent-state-gate.test.ts`, `control-plane-read-gate.test.ts`.
- `tests/contracts/core-server-read-gate.test.ts`, `core-server-write-gate.test.ts`,
  `go-workspace-scope.test.ts`, `edge-workspace-scope.test.ts`.
- `tests/contracts/identity-mode-agreement.test.ts` — both planes decide the
  mode the same way.

## R4 — Every path that writes asks which workspace it writes to — not only the routes

A route is not the only way in. The sync path writes records too, and it
reads the workspace from the body — and that name never passed the guard,
so one push could rename another tenant's workspace.

Enforced by:
- `tests/contracts/write-path-tenant-guard.test.ts` — the sync path asks
  about the workspace before it writes; every write call names the
  workspace it writes to.
- `tests/contracts/sync-tenant-isolation.test.ts`, `sync-tenant-scope.test.ts`,
  `tenant-scope.test.ts`, `tenant-boundary-honesty.test.ts`.
- `tests/contracts/workspace-guard-coverage.test.ts`, `ghost-workspace-refused.test.ts`.
- `tests/contracts/core-server-write-gate.test.ts`, `core-server-write-integrity.test.ts`.

## R5 — A refusal says what kind it is, and never carries the inside of the machine

`404` — a record or a workspace that does not exist (`WORKSPACE_NOT_FOUND`,
`RECORD_NOT_FOUND`). `403` — one that is there but is not yours
(`WORKSPACE_FORBIDDEN`). `400` — a body that is wrong. `501` — a capability
that is not mounted. And no answer ever carries the path of the machine: no
`ENOENT`, no `/workspace/`, no folder of the build.

Enforced by:
- `tests/contracts/http-status-honesty.test.ts` — 404 for a record and for a
  workspace that does not exist, 400 for a body that does not fit, 501 for a
  capability that is not mounted.
- `tests/contracts/core-server-workspace-scope.test.ts`,
  `go-workspace-scope.test.ts`, `edge-workspace-scope.test.ts`,
  `webhook-workspace-scope.test.ts` — 403 with `WORKSPACE_FORBIDDEN` when the
  workspace is there and it is not yours.
- `tests/contracts/no-path-leak-in-answers.test.ts` — the answer of the
  index, the edge probe and the doctor carry no path of the machine.
- `tests/contracts/core-server-refusal-parity.test.ts` — the core server
  carries the same status and code as the data plane.

## R6 — A number on a screen is the number that is true, and says when it is showing the first N

The answer of the ORM carries `total`, `limit` and `hasMore` — so a client
is never handed a truncated list without being told. A count is counted,
not written down. A collection that is cut short says so.

Enforced by:
- `tests/contracts/meta-counts-parity.test.ts` — the counts are counted, not
  written down, and both planes count the same way.
- `tests/contracts/no-silent-truncation.test.ts` — no collection in the web
  app is truncated without saying so.
- `tests/contracts/observability-summary-count.test.ts`,
  `web-mutation-failures.test.ts`, `label-and-zero-meaning.test.ts`,
  `wave-16-truthfulness.test.ts`.

> **Not yet enforced:** the `total` / `limit` / `hasMore` shape of the ORM
> answer itself (`GET /api/orm/:model`) has **no gate**. See the wish list
> below.

## R7 — A secret is never written to a log, a screen, or an answer

The access log writes the address of a request with its secrets taken out.
A user record never carries the password hash. A session list shows only
the first eight characters of a token. The signature of a master secret is
not given to anybody.

Enforced by:
- `tests/contracts/webhook-master-secret.test.ts` — the master secret's
  signature is handed to nobody (the Go plane is *run*, and its answer is
  what the gate looks at).
- `tests/contracts/deploy-secrets-not-committed.test.ts` — the file of the
  secrets is never tracked, is ignored, and holds no secret in the history.
- `tests/contracts/edge-live-readiness.test.ts` — the worker says which
  secret the environment does not name.
- `tests/contracts/coding-agent-safety.test.ts` — the sandbox blocks secret
  files.

> **Not yet enforced:** there is **no gate** that says "a secret never
> reaches a log line" in general, and **no gate** on the ORM answer shape
> of R6. See the wish list below.

## R8 — The deployment is not the root of the machine, and it says how it is ready

Every service runs as a user that is not root, has a memory limit and a CPU
limit, has `restart: unless-stopped`, and has a healthcheck that runs in the
image it runs in. Only the interface (`3001`) and the data plane (`3000`)
are published; the other three planes live inside the network of the
containers.

Enforced by:
- `tests/contracts/deploy-hardening.test.ts` — not root, has a ceiling, comes
  back, says when it is ready, the healthcheck runs in its image, only the
  two doors are open.
- `tests/contracts/compose-reachability.test.ts` — every service is
  reachable and the services wait for each other.
- `tests/contracts/deploy-can-start.test.ts` — the healthcheck of the deploy
  runs in its image and the secrets have to be there.

---

## The rules that are not yet enforced

A rule with no gate is a wish. These three are wishes today.

### W1 — The ORM answer says how many there are, and how many it carries

**The rule:** `GET /api/orm/:model` answers `{ records, total, limit,
hasMore }` — never a bare list. A caller that gets `hasMore: true` knows
there are more.

**Today:** the shape **is** there (`apps/api/src/ormRouter.ts` →
`db.orm.searchPage(...)`, `apps/api/src/orm/ormEngine.ts` →
`{ records, total, limit, hasMore }`) and it was verified by running it —
but **no gate** holds it. Someone can drop `total` or `hasMore` tomorrow
and the suite stays green.

**The gate to write:** `tests/contracts/orm-answer-truthfulness.test.ts` —
boot the app, seed more records than the limit, request the ORM list with
`limit=2`, and assert the answer carries `records` (of length ≤ `limit`),
`total` (the real count), `limit` (what was asked for) and `hasMore`
(`true` when `total > limit`). Then assert the same for the Rust core
server's ORM route, so the two planes agree — that is what
`core-server-orm-parity.test.ts` does for filters and filters only.

### W2 — A secret never reaches a log line

**The rule:** no secret — a token, a password, a signing key — is ever
written to a log, to a screen, or into an answer.

**Today:** parts of it are held. The access log redacts the secret
parameters of an address (`redactSecretsInUrl` in
`packages/kernel/src/redact.ts`), the deployment's secret file is never
committed, and the master secret's signature is not handed out. But
**nothing checks a log line** — and `redactSecretsInUrl` itself has no
gate, so the list of redacted parameters could shrink without anything
noticing.

**The gate to write:** `tests/contracts/secret-never-logged.test.ts` —
(1) run the server with the structured log on, make a request whose
address carries a token, and assert the captured log line does not contain
the token; (2) assert the redacted parameters of `redactSecretsInUrl`
include the ones the workspace uses (`token`, `access_token`, `code`,
`password`, `secret`, `signature`) — so the list cannot shrink silently;
(3) assert the answer of `/api/auth/me` carries a `tokenPrefix` and never a
whole token.

### W3 — The backup and the restore of the workspace honour the flags they are given

**The rule:** `npm run backup -- --db <path>` copies that database, and
`npm run restore -- --db <path>` puts the copy back into that workspace.
Both write down `--db` in their own `--help`.

**Today:** both **parse `--db` and then ignore it.**
`scripts/backup.ts` overwrites `outputDir` with the value of `--db` and
still copies `data/craft.sqlite`; `scripts/restore.ts` discards the value
entirely and always restores into `data/craft.sqlite`. This was found by
running both commands, not by reading them. The workspace was not harmed
(the restore is checked by its digest and the copy that was there is kept),
but a restore aimed at the wrong workspace is a dangerous surprise.

**The gate to write:** `tests/contracts/backup-restore-flags.test.ts` —
(1) build a workspace of its own, take a copy with `--db` naming it, and
assert the copy holds **that** workspace's records; (2) restore into a
second workspace with `--db`, and assert the records land **there** and the
first workspace is untouched; (3) assert the `--help` of both scripts
lists exactly the flags they honour. Run the scripts as **processes**, so
the flag handling is exercised and not the exported function — the gate
has to run the thing.

**And one more, found while writing the runbook — the restore leaves a
stale journal behind.** `scripts/restore.ts` replaces the database file but
does not remove the `-wal` / `-shm` of the database that was there. SQLite
then replays that journal onto the fresh file. This was reproduced: after a
restore over a workspace whose `-wal` held 4 MB, `PRAGMA integrity_check`
reported *"Tree 2 page 389 cell 8: Rowid 3474 out of order"* and the
workspace could not be read at all.

**The gate to write:** the same file — after a restore, assert no `-wal`
or `-shm` of the previous database is left beside the restored file, and
assert the restored workspace passes `PRAGMA integrity_check` and holds the
records the copy held.

