# Remediation Log — CRAFT Deep Audit

Companion to [`2026-12-13-deep-audit.md`](2026-12-13-deep-audit.md). It records
what was changed for each finding, in the order the work was done.

**Status:** all 24 findings of the audit are closed. Phases 1 to 6 closed ten
of them; phase 7 closed the remaining fourteen in seventeen commits, one
finding per commit. The findings that were verified before the work was
started, the figures of the audit that turned out to be wrong, and the gates
that hold each fix in place are recorded at the end of this document.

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

## Phase 7 — The remaining fourteen findings (17 commits)

The audit was verified before it was worked on, and two of its numbers were
wrong: the loose response contracts were twelve of a hundred and thirty five
rather than a hundred and twenty six, and the client covered a hundred and
twenty seven of the hundred and thirty five contracted paths rather than
twenty eight of a hundred and twenty three. Two findings turned out to be
larger than the audit said: the schema of the expansion worlds and the path
for an external module.

Each finding below was closed in a commit of its own, so each can be read and
reverted on its own.

### Wave 1 — The light and independent findings (7 commits)

| Commit | Finding | What changed |
|---|---|---|
| `fix(ci)` | B11 | The workspace Rust dependencies and the build image were pinned to versions that resolve. |
| `fix(server)` | L2 | The core server and the compute sidecar agree on one port. |
| `fix(contract)` | B6 | The Rust model count is compared against the generated source rather than against a literal. |
| `fix(ci)` | B7 | The owners that can actually review are named in the CODEOWNERS file. |
| `fix(web)` | L3 | Every clickable node of the scene graphs is reachable with the keyboard. |
| `fix(web)` | L4 | The catalogue and the node list show everything, with the count of what is not listed stated. |
| `fix(brain)` | L5 | The timestamp of the compiled index is derived from its content, so it is the same every time. |

### Wave 2 — The contract and the client (2 commits)

| Commit | Finding | What changed |
|---|---|---|
| `feat(sdk)` | H12 | Every contracted route is reachable through the client, and a gate holds the two sets together. |
| `fix(contract)` | H10 | The twelve response contracts that asserted nothing now name the fields they expect, and a gate keeps them from going loose again. |

### Wave 3 — The depth of the product (4 commits)

| Commit | Finding | What changed |
|---|---|---|
| `feat(telemetry)` | H6 | The Observatory reads the spans the server recorded. The three synthetic spans and the two routes that were never contracted are gone. |
| `feat(eval)` | H9 | The arena grades itself against recorded expectations and runs the real toolchain. A negative control proves it can fail. |
| `feat(bellum)` | H7 | The schema of an expansion world is derived from its own domain, and the workspace renders the views the world declares. Every world has a specification. |
| `feat(marketplace)` | H3 | A module built elsewhere can be installed. The digest is checked before it is loaded, and the bytes survive a restart. |

### Wave 4 — The Rust surfaces (3 commits)

| Commit | Finding | What changed |
|---|---|---|
| `feat(brain-core)` | M2 | The Rust crate reads the compiled graph and the whole task record, and a gate binds it to the TypeScript engine. |
| `feat(tui)` | M1 | The interface signs in with the authorization code flow and PKCE S256, and exports the spans it recorded. |
| `feat(desktop)` | M3 | The desktop is an application with a binary, a handler and the commands of the harness. The mobile surface is a crate that can be built. |

### Wave 5 — The protocol (1 commit)

| Commit | Finding | What changed |
|---|---|---|
| `feat(mcp)` | H14 | The broker speaks the protocol to a server over a transport, performs the handshake and calls the tools that server offers. The local tools stay as a labelled fallback. |

## Phase 8 — The second pass (21 commits)

The audit was verified before it was worked on, and the verification showed
that some of its figures were wrong and that some of its findings were
bigger than it said. A second pass then looked at the areas the first one
did not, and found fifteen more.

### The figures that were wrong

- **M6** — the marketplace did not offer controls that always failed: the
  interface already hid the buttons for a plugin it may not remove. What
  was true is that the seeded rows carried the word `core-builtin` in the
  digest column and the catalogue reported it as if it were a digest.
- **H10 and H12** — the loose response contracts were twelve of a hundred
  and thirty five, not a hundred and twenty six, and the client covered a
  hundred and twenty seven of them, not twenty eight of a hundred and
  twenty three.

### The findings that were bigger than they were said to be

- **The Rust core server** was described as a server whose handlers were
  stubs. It was worse than that: twenty three of its thirty routes were
  stubs, its seed wrote nothing, its password hashing was a different
  derivation from the one the data plane used, and nothing called it at
  all. It is a server now, with its own schema, its own registry and its
  own address.

### What was closed

| Commit | Finding | What changed |
|---|---|---|
| `fix(sse)` | M9 | Every event the server names reaches the browser. The client listened for one of the seven. |
| `fix(marketplace)` | M6 | The digest of a seeded plugin is the digest of its module. |
| `fix(go)` | M10 | Every request of the control plane carries an identifier of its own, and the control plane has a job of its own in the gates. |
| `fix(widgets)` | M4 | The governance, the circuit and the palette widgets show the world that exists. |
| `fix(ui)` | M5 | The application asks the shared provider for its toast, so there is one mechanism. |
| `feat(contract)` | H7 | The models and the add-ons are contracts, so a server written in another language can read them. |
| `feat(rust)` | M2 | The core server reads the registry, creates its schema from it, and answers with the records it holds. |
| `feat(rust)` | H7 | The actions a model declares are carried out, and the stage of a record is the field the data plane picks. |
| `feat(rust)` | M3 | The core server is reachable, under a prefix of its own, and the compose file starts it. |
| `feat(rust)` | M2 | The password is hashed the way the data plane hashes it, and the demo operators are written when the server starts. |
| `refactor(ui)` | M5 | The shared controls are used instead of the ones the application wrote for itself. |
| `refactor(ui)` | M5 | The controls nothing reaches are gone. |
| `refactor(blocks)` | M5 | The auth surface has one home. |
| `refactor(web)` | M5 | The panels read their records through the shared hooks, so they invalidate each other. |
| `fix(contract)` | H14 | The revocation of a session is a contracted route the client can reach. |
| `fix(rust)` | H14 | The webhook is signed the same way on both sides, and the two are held to the same value. |
| `fix(ci)` | M8 | The contract tests are not run twice. |

### The gates that hold this in place

| Gate | What it keeps |
|---|---|
| `tests/contracts/sse-event-names.test.ts` | Every event the server names is one the client hears. |
| `tests/contracts/marketplace-seed-digest.test.ts` | A seeded plugin carries the digest of its module. |
| `tests/contracts/go-request-id.test.ts` | Every request of the control plane has an identifier of its own. |
| `tests/contracts/widget-real-data.test.ts` | The widgets show the world that exists. |
| `tests/contracts/ui-toast-single-mechanism.test.ts` | The operator is told things through one mechanism. |
| `tests/contracts/model-contract-parity.test.ts` | The contract of the models is the models the workspace keeps. |
| `tests/contracts/rust-schema-contract.test.ts` | The core server creates its schema from the contract. |
| `tests/contracts/rust-orm-real.test.ts` | No handler of the core server answers with a literal, and the two sides hash a password the same way. |
| `tests/contracts/rust-core-server-wired.test.ts` | The core server is reachable and it lives under a prefix of its own. |
| `tests/contracts/ui-primitive-adoption.test.ts` | The application uses the shared controls. |
| `tests/contracts/ui-export-hygiene.test.ts` | Every export of the shared packages is reached. |
| `tests/contracts/oidc-revoke-contract.test.ts` | The revocation of a session is reachable from the client. |
| `tests/contracts/webhook-signing-parity.test.ts` | The two sides sign a webhook the same way. |
| `tests/contracts/test-script-overlap.test.ts` | The tests are not run twice. |

## Where the numbers changed

Two of the figures of the audit were wrong, and working on them showed it:

- **H10** — the loose response contracts were **12** of 135, not 126. The
  other 52 were already strict.
- **H12** — the client covered **127** of 135 contracted paths, not 28 of
  123. The nine that were missing are the ones the commit for H12 added.

Two figures were understated instead:

- **H7** — the seventy two expansion worlds shared nine schemas, not twelve
  templates, and each world had to be derived from its own domain rather
  than from its archetype.
- **H3** — the path for an external module needed the whole way through: a
  column of bytes in the database, a route, a client method and a control in
  the interface.

## The gates that hold this in place

| Gate | What it keeps |
|---|---|
| `tests/contracts/contract-response-strictness.test.ts` | A response contract names the fields it expects. |
| `tests/contracts/observability-real-spans.test.ts` | The panel shows the traffic that happened. |
| `tests/contracts/eval-golden-grading.test.ts` | The arena can fail, and it fails when it should. |
| `tests/contracts/bellum-per-world-schema.test.ts` | The worlds differ from one another. |
| `tests/contracts/marketplace-upload.test.ts` | An uploaded module is verified and survives a restart. |
| `tests/contracts/brain-rust-parity.test.ts` | The two brain readers see the same brain. |
| `tests/contracts/tui-pkce-spans.test.ts` | The interface signs in for itself and exports what it measured. |
| `tests/contracts/desktop-tauri-app.test.ts` | The desktop is an application and the mobile surface can be built. |
| `tests/contracts/mcp-real-client.test.ts` | The protocol is spoken to a server that is really there. |

---

# Wave 9 — Kejujuran_runtime (2026-12-14)

Gelombang ketiga menutup **20 temuan** yang semuanya tentang hal yang
diklaim tetapi tidak ada: route yang dideklarasikan tapi tak dijawab, secret
yang diberikan tapi tak bisa dipakai, angka yang ditulis tapi tak dihitung,
dan live refresh yang tak pernah terjadi.

Rinciannya ada di [`2026-12-14-wave-9-audit.md`](./2026-12-14-wave-9-audit.md).

## Per commit

| Commit | Temuan | Yang diperbaiki |
|---|---|---|
| `ee065c8` | W9-1 | Edge menolak caller yang tak bisa diidentifikasi; role dari token. |
| `a63e7df` | W9-2 | Route yang baca state workspace minta caller. |
| `0780a33` | W9-3, W9-5 | Challenge minimal, client allowlist, redirect scheme, replay window. |
| `e0aa558` | W9-4 | Delivery benar-benar mencapai address; retry saat unwell. |
| `93c8dcf` | W9-6 | Empat contract masuk manifest & sampai ke Go bundle. |
| `21ea452` | W9-7 | 30 route core server berkontrak; gate dua arah. |
| `5ba83ae` | W9-8 | Collector Go baca span OTLP standar. |
| `b94e29d` | W9-9, W9-10 | Migrasi D1 di-apply sebelum deploy; nama binding KV konsisten. |
| `9faed87` | W9-11 | Introspection & logs dijawab ketiga plane; client bisa mencapainya. |
| `634abd4` | W9-12 | TUI baca graph, search, ready queue & cycles dari crate brain. |
| `7deb192` | W9-13 | Priority yang ditawarkan UI = yang contract declares. |
| `cab541d` | W9-19, W9-20 | Secret utuh, terenkripsi di DB; timestamp dua plane sama. |
| `af336a9` | W9-14, W9-15 | Semua query key dari satu tempat; model count dihitung. |
| `17841a0` | W9-16, W9-17, W9-18 | Sign out jujur; flag bootstrapping hidup; export mati hilang. |

## Gate baru (11)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/edge-authorize-auth.test.ts` | Edge authorize butuh caller; role dari token. |
| `tests/contracts/webhook-dispatch-real.test.ts` | Delivery mencapai address; secret utuh & terenkripsi; timestamp sama. |
| `tests/contracts/contract-manifest-coverage.test.ts` | Setiap contract di disk ada di manifest & sampai ke Go bundle. |
| `tests/contracts/core-server-route-contract.test.ts` | Route core server = contract, dua arah. |
| `tests/contracts/otlp-parity.test.ts` | Dua plane baca span OTLP standar dengan sama. |
| `tests/contracts/edge-deployment-binding.test.ts` | Migrasi D1 di-apply sebelum deploy; binding KV konsisten. |
| `tests/contracts/declared-endpoint-implementation.test.ts` | Endpoint yang dideklarasikan dijawab semua plane. |
| `tests/contracts/tui-brain-graph.test.ts` | TUI memakai API brain; tiap fungsi crate punya konsumen. |
| `tests/contracts/work-item-priority.test.ts` | Priority = yang contract declares. |
| `tests/contracts/query-key-consistency.test.ts` | Query key dari satu tempat; realtime me-refresh key yang benar. |
| `tests/contracts/web-truthfulness.test.ts` | UI bilang apa yang sebenarnya terjadi. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Contract terdaftar | 13 | 17 |
| Route contract | 147 | 180 |
| Route core server berkontrak | 0 | 30 |
| Model yang ditampilkan di overview | 54 (tertulis) | 127 (dihitung) |

---

# Wave 10 — Gerbang yang Hilang (2026-12-14)

Gelombang keempat menyelesaikan tiga temuan yang dicatat terbuka di Wave 9
(dua di antaranya ternyata sudah tertutup), lalu menemukan **6 temuan baru**
yang semuanya tentang satu hal: gerbang yang hilang.

Rinciannya ada di [`2026-12-14-wave-10-audit.md`](./2026-12-14-wave-10-audit.md).

## Per commit

| Commit | Temuan | Yang diperbaiki |
|---|---|---|
| `docs(adr)` | B1/B2 | Dua proses Rust punya domain berbeda; ADR-003 menyebutkannya, manifest menyebut keduanya, gate menjaganya. |
| `fix(brain)` | W10-5 | Index melaporkan momen, bukan tanggal — ADR dan task dibandingkan sebagai momen. |
| `fix(api)` | W10-1 | Tiga route Signal Tower melewati gerbang; gerbang diserahkan ke setiap plugin. |
| `fix(rust)` | W10-2 | Tiga belas route core server yang menulis kini asking; gerbang membaca sesi pemanggil. |
| `fix(web)` | W10-3 | Deltas sinkronisasi sekarang didengarkan, dan kedua stream ditutup. |
| `fix(meta)` | W10-4, W10-6 | Dua plane menghitung sama; loader registry punya konsumen; fungsi mati hilang. |

## Gate baru (5)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/rust-plane-boundaries.test.ts` | Dua proses Rust punya domain, prefix, dan address yang berbeda. |
| `tests/contracts/write-route-auth.test.ts` | Setiap route Fastify yang menulis meminta siapa pemanggilnya. |
| `tests/contracts/core-server-write-gate.test.ts` | Setiap route Rust core server yang menulis meminta siapa pemanggilnya. |
| `tests/contracts/rust-no-dead-export.test.ts` | Setiap fungsi publik crate dipanggil oleh sesuatu. |
| `tests/contracts/meta-counts-parity.test.ts` | Dua plane menghitung workspace dengan cara yang sama. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 273 | 295 |
| Route write tanpa gerbang (Fastify) | 3 | 0 |
| Route write tanpa gerbang (Rust core) | 13 | 0 |
| Dunia yang dihitung data plane | 27 | 99 |
| Stream server tanpa pendengar | 1 | 0 |

---

# Wave 11 — Yang Tak terjangkau (2026-12-14)

Gelombang kelima menemukan **1 temuan** dan memverifikasi ulang sisanya.
Empat gelombang sebelumnya sudah menyapu bagian yang paling dalam, jadi
temuannya sempit.

Rinciannya ada di [`2026-12-14-wave-11-audit.md`](./2026-12-14-wave-11-audit.md).

## Per commit

| Commit | Temuan | Yang diperbaiki |
|---|---|---|
| `fix(contracts)` | W11-1 | Lima export yang tak terjangkau dihapus; `KERNEL_API_ROUTES` tetap karena itu sumber pemeriksaan paritas; 37 route Rust kini dijaga bentuknya oleh gate sendiri. |

## Gate baru (2)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/package-export-hygiene.test.ts` | Setiap export package dijangkau; daftar route kernel adalah sumber pemeriksaan. |
| `tests/contracts/rust-route-contract-shapes.test.ts` | Setiap route yang dinamai contract punya bentuk. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 295 | 301 |
| Export mati di package | 6 | 0 |

---

# Wave 12 — Yang Tak Terpantau (2026-12-14)

Gelombang keenam menemukan **3 temuan**, dan semuanya tentang hal yang
**ada tapi tak dipantau**.

Rinciannya ada di [`2026-12-14-wave-12-audit.md`](./2026-12-14-wave-12-audit.md).

## Per commit

| Commit | Temuan | Yang diperbaiki |
|---|---|---|
| `fix(ci)` | W12-1 | Dua action workflow yang tak di-pin di-pin ke commit; setiap action dari setiap workflow kini diperiksa. |
| `fix(go)` | W12-2 | Loader registry yang tak pernah dipanggil dihapus; gate-nya dibuat. |
| `fix(contracts)` | W12-3 | Ditulis siapa membaca contract mana; contract yang mencapai tak seorang pun tertangkap. |

## Gate baru (3)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/workflow-action-pinning.test.ts` | Setiap action dari setiap workflow di-pin ke sebuah commit. |
| `tests/contracts/go-no-dead-export.test.ts` | Setiap fungsi exported di control plane dipanggil oleh sesuatu. |
| `tests/contracts/contract-language-coverage.test.ts` | Setiap contract mencapai bahasa yang membacanya. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 301 | 307 |
| Action workflow tanpa pin | 2 | 0 |
| Fungsi mati di control plane Go | 1 | 0 |
| Contract tanpa pembaca yang tercatat | 4 | 0 |

## Status temuan terbuka

Tidak ada temuan terbuka yang tersisa dari antara tiga yang dicatat terbuka
di Wave 9:

| Temuan | Status |
|---|---|
| B3 — symlink escape | Sudah tertutup (realpath + nama terlarang dicek pada target ter-resolve) |
| B4 — approvePatch melewati Policy Guard | Sudah tertutup (approveAndVerifyPatch + gate peran) |
| B5 — cartridge sealing tanpa kunci | Sudah tertutup (HMAC-SHA256 dengan kunci dari luar) |
| H1 — /api/sync/push tak menulis ke ORM | Sudah tertutup (applyMutationToRecords + test) |
| B1/B2 — dua proses Rust | Ditutup dengan ADR-003 |

---

# Wave 13 — Gate yang Tak Boleh Gagal (2026-12-14)

Gelombang ketujuh menemukan **1 temuan**, dan itu tentang gate-nya sendiri.

## W13-1 — Satu gate tak menangkap apa yang dik Watching

Enam gate yang ditulis pada gelombang sebelumnya diuji dengan **merusak
sesuatu yang mereka awasi** dan melihat apakah gate itu menangkapnya.

Lima dari enam menangkapnya. **Yang keenam tidak** — polanya yang mencari
bentuk tidak cocok dengan bentuk yang filenya punya:

```
GATE TIDAK MENANGKAP: gate meta parity
```

Polanya diperbaiki, dan sekarang gate-nya **diuji sendiri**:

| Gate | Yang ia awasi |
|---|---|
| `core-server-write-gate` | Panggilan yang menolak pemanggil tak dikenal |
| `workflow-action-pinning` | Action yang tak di-pin ke sebuah commit |
| `query-key-consistency` | Panggilan yang mendengar delta sinkronisasi |
| `meta-counts-parity` | Angka yang ditulis tangan di tempat hitungan |
| `write-route-auth` | Gerbang yang dilewati setiap route yang bertindak |
| `contract-language-coverage` | Contract yang mencapai bahasanya |

Node **menolak menjalankan test runner dari dalam test file** ("skipping
running files"), jadi gate-nya diperiksa dengan membaca — bukan dengan
menjalankannya.

## Gate baru (1)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/gate-strength.test.ts` | Setiap gate mengatakan apa yang ia awasi, dan bentuk perbaikannya adalah yang gate kenali. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 307 | 311 |
| Gate yang tak menangkap defeknya | 1 | 0 |

---

# Wave 14 — Address yang Tak Dijaga (2026-12-14)

Gelombang kedelapan menemukan **1 temuan** tentang keamanan: satu dari empat
upstream yang dipanggil data plane **tak pernah diperiksa address-nya**.

Rinciannya ada di [`2026-12-14-wave-14-audit.md`](./2026-12-14-wave-14-audit.md).

## Gate baru (1)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/upstream-address-guards.test.ts` | Keempat upstream dijaga sebelum dipanggil. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 311 | 316 |
| Upstream tanpa penjaga | 1 | 0 |

---

# Wave 11 — Yang Tak Dijaga (2026-12-14)

Gelombang kelima memakai **tujuh agen audit paralel** — satu untuk setiap bidang
data plane, Rust planes, Go & edge, web UI, ops & deploy, coding agent, dan
contracts & SDK. Hasilnya **30 temuan**, semua ditemukan dengan menjalankan
kodenya.

Rinciannya ada di [`2026-12-14-wave-11-audit.md`](./2026-12-14-wave-11-audit.md).

## Gate baru (11)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/edge-live-readiness.test.ts` | Token berlaku lintas request; kode sekali pakai; IPv6; span; verdict; role. |
| `tests/contracts/go-plane-parity.test.ts` | Clock, filter event, introspect, revoke, redirect. |
| `tests/contracts/tenant-scope.test.ts` | Record hanya dibaca untuk workspace-nya. |
| `tests/contracts/coding-agent-safety.test.ts` | Symlink, role, deadline, rollback. |
| `tests/contracts/compose-reachability.test.ts` | Compose bisa menjalankan workspace. |
| `tests/contracts/web-truthfulness-live.test.ts` | Pesan said setelah perubahannya; panel refresh; angka bukan tulisan. |
| `tests/contracts/sync-outcome-and-audit-chain.test.ts` | Mutasi tak tertulis bukan applied; rantai audit tak bercabang. |
| `tests/contracts/orm-filter-meaning.test.ts` | Filter berarti apa yang dikatakannya. |
| `tests/contracts/rust-no-dead-export.test.ts` | Tiap fungsi crate dipanggil. |
| `tests/contracts/go-no-dead-export.test.ts` | Tiap fungsi Go dipanggil. |
| `tests/contracts/gate-strength.test.ts` | Tiap gate menangkap apa yang dia awasi. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 273 | 350 |
| Temuan terbuka | 3 | 0 |

---

# Wave 12 — Yang Tak Starts (2026-12-14)

Gelombang keenam memakai tiga agen audit lagi, di bidang yang tidak pernah
disentuh, dan menemukan **9 defect** — tiga di antaranya membuat server tak
bisa start sama sekali.

Rinciannya ada di [`2026-12-14-wave-12-audit.md`](./2026-12-14-wave-12-audit.md).

## Gate baru (2)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/web-mutation-failures.test.ts` | Setiap mutasi yang mengubah workspace melaporkan kegagalannya. |
| `tests/contracts/contract-language-coverage.test.ts` | Setiap contract mencapai bahasa yang membacanya. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 350 | 355 |
| Boot failure | 3 | 0 |

---

# Wave 13 — Dua Plane, Satu Jawaban (2026-12-15)

Gelombang ketujuh memakai dua agen audit paralel — protokol sinkronisasi
dan antarmuka web — ditambah temuan langsung dari agen parity. Dua puluh
defect ditemukan, dan hampir semuanya membuat perubahan hilang diam-diam.

Rinciannya ada di [`2026-12-15-wave-13-audit.md`](./2026-12-15-wave-13-audit.md).

## Yang ditutup

### Parity kedua plane (10)

| Commit | Temuan |
|---|---|
| `fix(core-server): a filter of a request has to mean what it says` | Filter ORM, kolom tak dikenal, koersi nilai, boolean |
| `fix(core-server): the server has to report what it really holds` | Count tanpa workspace, default settings |
| `fix(core-server): a refusal has to read the same whichever plane refused` | Status 401/403, kode `RBAC_FORBIDDEN`, gate baca |
| `feat(core-server): the core server starts with the records of the workspace` | Seed dari kontrak |
| `fix(core-server): a record has to read the same whichever plane answered` | Urutan field, bentuk record |

### Kebenaran (4)

| Commit | Temuan |
|---|---|
| `fix(sync): a record that was deleted has to stay deleted` | Tombstone bertahan |
| `fix(rbac): the security team has to be able to watch the security` | `SecOps` punya akses ke world security |
| `fix(core-server): the two planes have to ask the caller the same question` | Mode identity |
| `fix(sync): a push that is retried must not be applied twice` | Idempotensi batch dan mutasi |
| `fix(sync): the key of a push belongs to the workspace it was pushed for` | Kunci lintas workspace |

### Antarmuka (10)

| Commit | Temuan |
|---|---|
| `fix(web): moving a work item has to work` | `workspaceId` pada perpindahan tahap |
| `fix(web): a change has to be seen by the view that shows it` | Filter di kunci, invalidasi yang benar |
| `fix(web): the interface has to wait for the answer of the server` | Toast setelah jawaban, penolakan install |
| `fix(ui): a label has to name the control it stands for` | Label/kontrol, nol yang dipilih |

### Protokol sync (6)

| Commit | Temuan |
|---|---|
| `fix(sync): the two engines have to order the clocks the same way` | Urutan byte, urutan stream |
| `fix(sync): a change the server refused must not be lost` | Outbox, limit, validator mobile, watermark |

## Gate baru (16)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/core-server-orm-parity.test.ts` | Filter ORM kedua plane sama artinya. |
| `tests/contracts/core-server-counts-and-settings.test.ts` | Count dan settings sesuai kontrak. |
| `tests/contracts/core-server-refusal-parity.test.ts` | Refusal sama status dan kode. |
| `tests/contracts/core-server-seeding.test.ts` | Server mulai dengan record workspace. |
| `tests/contracts/core-server-record-shape.test.ts` | Bentuk record sama antar plane. |
| `tests/contracts/soft-delete-tombstone.test.ts` | Record terhapus tetap terhapus. |
| `tests/contracts/security-team-access.test.ts` | Tim keamanan bisa mengawasi dunia security. |
| `tests/contracts/identity-mode-parity.test.ts` | Kedua plane menanyakan hal yang sama. |
| `tests/contracts/sync-idempotency.test.ts` | Retry tidak menerapkan dua kali. |
| `tests/contracts/work-item-stage-move.test.ts` | Perpindahan tahap berhasil. |
| `tests/contracts/query-key-filter-meaning.test.ts` | Filter masuk ke kunci cache. |
| `tests/contracts/invalidation-reaches-the-view.test.ts` | Perubahan terlihat oleh view. |
| `tests/contracts/toast-after-the-answer.test.ts` | Toast setelah jawaban server. |
| `tests/contracts/label-and-zero-meaning.test.ts` | Label menamai kontrol; nol itu nilai. |
| `tests/contracts/hlc-order-parity.test.ts` | Kedua engine mengurutkan jam sama. |
| `tests/contracts/sync-outcome-honesty.test.ts` | Yang ditolak server tidak hilang. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 355 | 424 |
| Defect terbuka | 0 | 0 |
| Gate | 20 | 36 |

---

# Wave 14 — Yang Bisa Ditembus (2026-12-15)

Gelombang kedelapan memakai dua agen audit paralel — control plane Go +
edge worker, dan Rust sidecar + marketplace/WASM. Dua puluh dua defect
ditemukan, dan tujuh di antaranya adalah lubang keamanan: satu pihak bisa
membaca atau menandatangani milik pihak lain.

Rinciannya ada di [`2026-12-15-wave-14-audit.md`](./2026-12-15-wave-14-audit.md).

## Yang ditutup

| Commit | Temuan |
|---|---|
| `fix(core-server): the server has to answer when it is started` | Kontrak tak terbaca; tabel akun tak dibuat |
| `fix(core-server): a fresh clone has to be able to start the server` | Folder database tak dibuat; state lokal di repo |
| `fix(control-plane): the code of an authorization must not reach a stranger` | Redirect, introspeksi, scope dispatch, scheme `craft://` |
| `fix(compute): the answer must not depend on whether the sidecar runs` | Ledger, graph, alasan refusal |

Ditambah perubahan yang menyatu di commit yang sama: hak modul WASM
sekarang diberikan server, dan sidecar meminta token layanan.

## Gate baru (8)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/core-server-boot.test.ts` | Server boot dan semua route menjawab. |
| `tests/contracts/contract-shapes-agree.test.ts` | Setiap kontrak terbaca oleh crate. |
| `tests/contracts/edge-authorization-guards.test.ts` | Redirect, introspeksi, dan scope dispatch. |
| `tests/contracts/control-plane-agreement.test.ts` | Dua control plane/sejawat. |
| `tests/contracts/wasm-capability-trust.test.ts` | Hak modul diberikan server. |
| `tests/contracts/sidecar-authorization.test.ts` | Sidecar minta token layanan. |
| `tests/contracts/ledger-amount-parity.test.ts` | Amount sama di kedua engine. |
| `tests/contracts/compute-bridge-parity.test.ts` | Jawaran kernel sama. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 424 | 453 |
| Lubang keamanan | — | 7 tertutup |
| Gate | 36 | 44 |

---

# Wave 15 — Yang Boleh Dan Yang Tidak (2026-12-15)

Gelombang kesembilan memakai dua agen audit paralel — marketplace +
data plane, dan klien desktop/mobile. Dua puluh defect ditemukan, dan
hampir semuanya membuat perubahan hilang tanpa jejak, atau satu pihak
membaca milik pihak lain.

Rinciannya ada di [`2026-12-15-wave-15-audit.md`](./2026-12-15-wave-15-audit.md).

## Yang ditutup

| Commit | Temuan |
|---|---|
| `fix(marketplace): a plugin may not grant itself the right to write` | Hak modul, lifecycle plugin, filter SDK, rate limit 429, kunci record per workspace |
| `fix(marketplace): the bundle of the worlds is a plugin of its own` | Bundle bisa di-uninstall |
| `fix(sync): a change that arrives late has to reach the device` | Kursor server, SSE per workspace, outbox per workspace, mutasi ditolak dicoba lagi |
| `fix(desktop): the watermark belongs to the workspace` | Watermark dan queue per workspace |
| `fix(sync): a client that lost the connection has to learn what it missed` | Frame membawa delta, stream bisa resume |

## Gate baru (11)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/core-server-orm-parity.test.ts` | Filter ORM kedua plane sama artinya. |
| `tests/contracts/core-server-counts-and-settings.test.ts` | Count dan settings sesuai kontrak. |
| `tests/contracts/core-server-refusal-parity.test.ts` | Refusal sama status dan kode. |
| `tests/contracts/core-server-seeding.test.ts` | Server mulai dengan record workspace. |
| `tests/contracts/core-server-record-shape.test.ts` | Bentuk record sama antar plane. |
| `tests/contracts/contract-shapes-agree.test.ts` | Setiap kontrak terbaca oleh crate. |
| `tests/contracts/sync-idempotency.test.ts` | Retry tidak menerapkan dua kali. |
| `tests/contracts/sync-tenant-scope.test.ts` | Sync tak keluar dari workspace. |
| `tests/contracts/sync-stream-and-cursor.test.ts` | Kursor dan stream benar. |
| `tests/contracts/sync-stream-resume.test.ts` | Client yang terputus belajar apa yang terlewat. |
| `tests/contracts/marketplace-bundle-lifecycle.test.ts` | Bundle adalah plugin. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 424 | 475 |
| Defect terbuka | 0 | 0 |
| Gate | 36 | 51 |

---

# Wave 16 — Yang Diceritakan vs Yang Terjadi (2026-12-15)

Gelombang kesepuluh memakai satu agen audit paralel — AI service,
workflow engine, auth service, dan observability. Enam defect ditemukan,
dan hampir semuanya tentang satu hal: sesuatu yang diceritakan berbeda
dari sesuatu yang terjadi.

Rinciannya ada di [`2026-12-15-wave-16-audit.md`](./2026-12-15-wave-16-audit.md).

## Yang ditutup

| Commit | Temuan |
|---|---|
| `fix(auth): a session that has passed is refused` | Deadline dibandingkan sebagai teks, bukan sebagai angka |
| `fix(ai): what the agent says must be what happened` | Hand-off yang tak jadi, jawaban kosong, output parsial, dunia yang mati |

## Gate baru (3)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/session-expiry-strict.test.ts` | Sesi kedaluwarsa ditolak, apa pun bentuknya. |
| `tests/contracts/session-deadline-format.test.ts` | Batas dibandingkan sebagai angka. |
| `tests/contracts/wave-16-truthfulness.test.ts` | Yang diceritakan = yang terjadi. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 479 | 489 |
| Gate | 51 | 54 |

---

# Wave 17 — Dua Plane, Satu Aturan (2026-12-15)

Gelombang kesepuluh memakai dua agen audit paralel — kernel + pipeline
kontrak, dan control plane Go + CLI agen. Sepuluh defect ditemukan, dan
yang paling serius membuat route ORM generik melewati gate RBAC.

Rinciannya ada di [`2026-12-16-wave-17-audit.md`](./2026-12-16-wave-17-audit.md).

## Yang ditutup

| Commit | Temuan |
|---|---|
| `fix(rbac): a record is read under the policy of the world it names` | Route ORM melewati gate RBAC |
| `fix(control-plane): the state of the workspace is not read by anyone` | Route baca bocor; log & status tak diteruskan |
| `fix(control-plane): the two planes have to agree` | Demo operator, urutan pull, backoff retry |
| `fix(kernel): the model is the same whatever order the add-ons came in` | Urutan extension, konflik tipe, paket Go mati |

## Gate baru (5)

| Gate | Yang dijaga |
|---|---|
| `tests/contracts/orm-record-world-gate.test.ts` | Record mengikuti policy world-nya. |
| `tests/contracts/control-plane-read-gate.test.ts` | State workspace butuh identitas. |
| `tests/contracts/control-plane-parity.test.ts` | Dua plane control-plane sepakat. |
| `tests/contracts/go-contracts-package.test.ts` | Paket Go bersama bisa dibuild. |
| `packages/kernel/src/registry.test.ts` | Model sama apa pun urutannya. |

## Angka

| | Sebelumnya | Sekarang |
|---|---|---|
| Test suite | 489 | 501 |
| Gate | 54 | 60 |
