# CRAFT v1.0 Local-First Release Pack — Multi-Surface Operational Guide

Panduan operasional ini menjelaskan cara menjalankan seluruh permukaan **CRAFT 99 Bellum** secara bersamaan (Web Workbench, Rust Ratatui TUI v2, Desktop Tauri v2, dan Rust Compute Sidecar opsional), menjalankan verifikasi pre-commit/CI satu perintah, mengevaluasi kualitas Coding Agent secara objektif di **Eval Arena**, serta melakukan transisi bertahap ke **Fase 2 Cloudflare Edge Control Plane (Workers + D1 + OIDC/Webhook Sync)**.

---

## 1. Verifikasi Satu Perintah (Pre-Commit & CI Lokal)

Sebelum melakukan commit, tag rilis, atau membuka Pull Request, jalankan satu perintah gate utama:

```bash
npm run release:verify
```

Perintah ini mengeksekusi secara berurutan:
1. `npm run contracts:sync` — menyelaraskan checksum SHA-256 pada `contracts/schema-version.json`.
2. `npm run boundaries:check` — memastikan **0 legacy shim**, **0 pelanggaran layer**, **100% paritas rute API** (`contracts/api-routes.json` ↔ `controlPlaneRouter.ts`), dan **0 kebocoran kredensial**.
3. `npm run brain:verify` — memverifikasi DAG Internal Brain (`0` siklus, checksum sinkron).
4. `npm run doctor` — menjalankan **11-Pillar Polyglot Monorepo Doctor**.
5. `npm run lint` — memeriksa tipe TypeScript (`tsc --noEmit`).
6. `npm test` — menjalankan seluruh unit test & contract test (termasuk Eval Arena, D1 Worker, dan Hybrid Edge Sync Bridge).
7. `npm run build` — memvalidasi production bundle Vite.

---

## 1b. Pipeline Rilis Otonom (dev → main)

Delivery operates on two branches: `dev` is the integration branch and `main`
is the promotion branch. Nothing is pushed into `main` directly — every
promotion arrives as a pull request that the pipeline opens, verifies and merges
by itself.

| Tahap | Pemicu | Tindakan |
| --- | --- | --- |
| Verifikasi | push / PR ke `dev` atau `main` | `commitlint`, gerbang kontrak + Brain + boundary, lint + test + build TypeScript, fmt + clippy + test Rust, pemindaian rahasia gitleaks, dan branch guard |
| Promosi | push ke `dev` | Menyinkronkan `dev` dengan `main`, membuka PR `dev` → `main`, menunggu kelima check wajib pada SHA head yang sama, lalu menyalakan auto-merge |
| Sinkronisasi | push ke `main` | Mempatahkan `dev` kembali ke `main` sehingga kedua branch selalu sinkron |
| Rilis | push ke `main` | Menghitung versi berikutnya dari conventional commit di `main`, menunggu CI `main` hijau, lalu menandai tag dan membuat GitHub Release |
| Edge | dispatch manual saja | Deploy Worker Cloudflare + Landing Pages atas permintaan; tidak ada yang ter-deploy otomatis dari push, dan workflow dilewati dengan rapi bila kredensial Cloudflare belum dikonfigurasi |

`main` dilindungi branch protection: kelima check wajib (`commitlint`, `verify`,
`rust-workspace`, `security`, `branch-guard`) harus lolos, force-push dan
penghapusan branch dinonaktifkan, dan PR yang masuk ke `main` hanya diterima
dari `dev`.

Rilis tidak memakai pull request. PR yang dibuka dengan `GITHUB_TOKEN` tidak
memunculkan event `pull_request`, sehingga CI-nya tidak pernah jalan, check
wajibnya tidak pernah dilaporkan, dan branch protection tidak akan pernah
melepaskannya. Sebagai gantinya, tag git adalah satu-satunya sumber kebenaran:
versi dihitung dari subjek conventional commit yang mendarat di `main`, rilis
dipotong hanya setelah CI `main` hijau, dan `package.json` hanya mencerminkan
tag tersebut.

Semua commit mengikuti Conventional Commits, karena versi rilis dihitung dari
subjek commit.

---

## 2. Menjalankan Multi-Surface Secara Bersamaan (Local-First)

Semua permukaan berbagi satu **Local TypeScript Gateway + SQLite** di `http://localhost:3000` dengan sinkronisasi SSE real-time dan Hybrid Logical Clock (HLC).

### Terminal 1 — Local Gateway & Web Workbench (Port 3000)
```bash
npm install
npm run dev
```
- **Web OS & Forge Loom Workbench**: buka `http://localhost:3000`
- **Eval Arena & Replay**: masuk ke dunia **Workshop / Forge Loom** → tab **Eval Arena**
- **Phase 2 Edge Bridge**: masuk ke **Identity Keep (OIDC)** atau **Mission Yard (Brain Task Sync)**

### Terminal 2 — Rust Ratatui TUI v2 (Terminal Coding Agent)
Membutuhkan Rust toolchain (`rustup` / `cargo`):
```bash
CRAFT_GATEWAY_URL=http://localhost:3000 cargo run -p craft-coding-agent-tui
```
Shortcut penting di Ratatui TUI v2:
- `1–4` — pindah tab (`Sessions`, `Patches & Batches`, `Cartridges`, `Telemetry`)
- `A` / `X` / `R` — Approve / Reject / Collective Rollback untuk Atomic Multi-File Patch Batch
- `i` / `e` — Install Starter Cartridge / Export SHA-256 Cartridge Seal
- `u` — Resume HITL-paused 4-Stage Pipeline

### Terminal 3 — Desktop Tauri v2 Harness (Offline Outbox + 18 Native Commands)
```bash
npm --workspace apps/desktop run dev
```
- CSP di `apps/desktop/src-tauri/tauri.conf.json` sudah mengizinkan `http://localhost:3000` (Gateway) dan `http://localhost:4000` (Rust Compute Sidecar).
- Mutasi saat offline ditampung di local SQLite outbox (`outbox.rs`) dengan timestamp HLC dan disinkronkan otomatis saat gateway aktif.

### Terminal 4 (Opsional) — Rust Compute Sidecar (Port 4000)
Untuk mengakselerasi RBAC, Ledger Reconciliation (`rust_decimal`), Workflow DAG, 99-Node Graph Analysis, Audit Hash, dan HLC Sync:
```bash
CRAFT_RUST_ENGINE_PORT=4000 cargo run -p craft-compute-rust
```
Lalu aktifkan di Gateway melalui env `CRAFT_RUST_ENGINE_URL=http://localhost:4000`. Jika tidak dijalankan, Gateway otomatis memakai TypeScript Parity Fallback dengan checksum kontrak identik.

---

## 2b. Cadangan & Pemulihan Workspace

Workspace adalah satu berkas SQLite. Tanpa salinan, disk yang rusak
membawa seluruh workspace bersama — dan tak ada yang bisa dipulihkan.

**Mengambil salinan** (aman saat server sedang berjalan):

```bash
npm run backup                    # ke data/backups/
npm run backup -- --out /mnt/backup # ke tempat lain
npm run backup -- --keep 30       # berapa salinan yang disimpan (default 14)
```

Salinan ditulis dengan `VACUUM INTO` — jadi ia utuh dan aman ketika
server sedang berjalan. Digest SHA-256 ditulis di sebelahnya, sehingga
salinan yang rusak diketahui **sebelum** dibutuhkan, bukan sesudahnya.

**Memulihkan**:

```bash
npm run restore -- --from data/backups/craft-<stempel>.sqlite
npm run restore -- --from <file> --db <path>   # workspace lain
```

Digest diperiksa lebih dulu — salinan yang rusak tidak pernah
ditimpa. Salinan yang sebelumnya ada disimpan sebagai
`<workspace>.before-restore`, jadi pemulihan yang keliru dapat
dibatalkan.

**Kapan**: harian, dan sebelum setiap rilis. Salinan harus disimpan
di luar mesin yang sama — salinan di disk yang sama bukan cadangan.

---

## 3. Coding Agent Eval Arena & Deterministic Replay (Lokal SQLite)

### Via CLI
```bash
# 1. Offline Deterministic Benchmark Suite (5 skenario terisolasi di temp sandbox)
npm run agent:eval

# 2. Live Hybrid Benchmark (membutuhkan GEMINI_API_KEY di server env)
npm run agent:eval -- --live --provider gemini

# 3. Live Hybrid OpenAI-Compatible (Ollama / LM Studio / vLLM via CRAFT_OPENAI_BASE_URL)
npm run agent:eval -- --live --provider openai-compatible

# 4. Deterministic Session Replay terhadap sesi SQLite tersimpan
npm run agent:eval -- --replay <session_id>
```

### Via Web UI (`Forge Loom → Eval Arena`)
- Pilih mode eksekusi (**Offline Sandbox**, **Live Gemini**, atau **OpenAI-Compat**), pilih kasus benchmark, lalu klik **Run Eval Suite**.
- Bandingkan performa lintas provider di tabel **Provider Quality Scorecard** (Overall Score, Patch Accuracy, Auto-Verify Pass Rate, Avg Latency, Total Tokens).
- Pilih sesi Coding Agent sebelumnya di bagian **Deterministic Session Replay & Drift Inspector** untuk memverifikasi reproduktibilitas dan mendeteksi perubahan disk/output.

---

## 4. Fase 2: Deployment Bertahap Cloudflare Edge Control Plane (Workers + D1 + KV)

Arsitektur Fase 2 bekerja secara **Hybrid Local-First**: lokal SQLite tetap menjadi sumber utama saat offline, sedangkan **Cloudflare Workers + D1** bertindak sebagai Control Plane lintas perangkat (OIDC Authority, HMAC-SHA256 Webhook Hub, OTel Collector, dan HLC Brain Sync).

### Langkah 1 — Uji Offline D1 Dry-Run
Sebelum menyentuh akun Cloudflare, klik **Run D1 Edge Dry-Run** di panel **Phase 2 Hybrid Edge Control Plane** (atau jalankan `npm test`). Gateway akan mengeksekusi kode Cloudflare Worker asli terhadap skema `apps/edge-cloudflare/migrations/0001_control_plane.sql` di dalam SQLite terisolasi.

### Langkah 2 — Provisioning Cloudflare D1 & KV
```bash
cd apps/edge-cloudflare
npx wrangler d1 create craft-control-plane
npx wrangler kv namespace create OIDC_SESSIONS_KV
```
Salin `database_id` D1 dan `id` KV ke `apps/edge-cloudflare/wrangler.toml`, lalu terapkan migrasi SQL:
```bash
npx wrangler d1 migrations apply craft-control-plane --remote
```
> Nama binding KV harus `OIDC_SESSIONS_KV`, sama dengan yang dibaca worker dan ditulis di `wrangler.toml`. Binding lain tidak akan dipakai, dan revokasi token tidak akan tersimpan.

### Langkah 3 — Set Secrets Produksi di Cloudflare Worker
Jangan pernah menaruh secret di repo atau frontend. Setel via Wrangler secret:
```bash
npx wrangler secret put OIDC_SIGNING_KEY
npx wrangler secret put WEBHOOK_SIGNING_SECRET
npx wrangler secret put CRAFT_INGEST_TOKEN
npx wrangler deploy
```

### Langkah 4 — Hubungkan Local Gateway ke Edge Worker
Tambahkan variabel berikut di `.env` lokal server (lihat `.env.example`):
```dotenv
CRAFT_EDGE_URL=https://craft-control-plane.<subdomain>.workers.dev
CRAFT_INGEST_TOKEN=<token-sama-dengan-worker>
OIDC_ISSUER=https://craft-control-plane.<subdomain>.workers.dev
```
Restart Gateway. Panel **Phase 2 Hybrid Edge Control Plane** akan otomatis berpindah dari `LOCAL-ONLY SQLITE MIRROR` ke `HYBRID CLOUDFLARE EDGE`, sehingga tombol **Probe Live Edge**, **Push to Edge**, dan **Pull Deltas** aktif penuh dengan pengamanan origin HTTPS dan sinkronisasi HLC.
