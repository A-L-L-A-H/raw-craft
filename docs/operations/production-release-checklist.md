# Production Release Checklist — CRAFT

Checklist ini adalah urutan kerja **sebelum** rilis. Setiap langkah punya
satu perintah. Jika satu langkah gagal, **berhenti di situ** — jangan
melanjutkan. Rilis yang merusak produksi lebih buruk daripada rilis yang
ditunda.

Semua perintah dijalankan dari root repository, pada branch `dev` yang
sudah berisi commit yang hendak dirilis.

---

## 0. Kunci branch dan tag — baca dulu

Tidak ada perintah otomatis yang menyentuh produksi. Yang dilepas ke
produksi adalah **image**, bukan branch. Rilis menghasilkan *tag*; yang
menerapkan ke mesin adalah `deploy/docker-compose.public.yml`.

---

## 1. Pastikan branch bersih dan sinkron dengan `main`

```bash
git fetch upstream --tags
git status --porcelain          # harus kosong
git log --oneline upstream/main..dev   # commit yang hendak naik
```

**Gagal?** Working tree kotor → simpan/commit dulu (`git status` harus
kosong). `dev` di belakang `main` → tunggu workflow "Promote dev to main"
menyinkronkan, atau `git merge upstream/main` secara manual.

---

## 2. Kontrak sinkron dengan bundelnya

```bash
npm run contracts:sync
git status --porcelain -- contracts/ apps/control-plane/internal/contracts/bundle/ packages/go-contracts/bundle/
```

**Gagal?** Output `git status` tidak boleh kosong. Kalau ada file yang
berubah, kontrak dan bundelnya tidak sinkron — **jangan** commit hasil
sinkron ini diam-diam. Periksai apa yang berubah (`git diff`), perbaiki
di sumbernya, lalu jalankan ulang langkah ini sampai bersih.

---

## 3. Gerbang struktur dan knowledge graph

```bash
npm run boundaries:check
npm run brain:verify
```

**Gagal?** `boundaries:check` → ada pelanggaran layer/DAG atau kebocoran
rahasia; perbaiki di plane yang memiliki. `brain:verify` → DAG Brain
berputar atau checksum basi; jalankan `npm run brain:index`.

---

## 4. Diagnostik workspace

```bash
npm run doctor
```

**Gagal?** Kalau status `FAIL` (ada pillar gagal), release berhenti.
Status `WARN` **tidak** memblokir, tapi WARN yang berarti "belum
diprovide" (mis. `CRAFT_EDGE_URL`, `GEMINI_API_KEY`) harus dicatat di
runbook dan disepakati sebelum produksi.

---

## 5. Tipe dan lint

```bash
npx tsc --noEmit
```

**Gagal?** Error tipe = blocker. Perbaiki di plane pemiliknya.

---

## 6. Seluruh test

```bash
bun test
```

**Gagal?** Baca nama test yang gagal — **jangan** menaikkan timeout
sebagai jalan keluar tanpa memastikan akar masalahnya. Kalau test membangun
probe Go, remember: `bun test` punya default timeout **5000 ms per
test**; build Go yang dingin bisa memakan 17 detik. Test yang membangun
probe wajib punya `{ timeout: 300_000 }`.

---

## 7. Rust

```bash
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

**Gagal?** `fmt` → `cargo fmt --all` lalu ulangi. `clippy` → perbaiki
warning. `test` → blocker.

---

## 8. Go control plane

```bash
cd apps/control-plane && gofmt -l . | tee /dev/stderr | (! read) && go vet ./... && go test ./... && cd -
```

**Gagal?** `gofmt -l` yang tidak kosong = format salah. `vet`/`test`
gagal = blocker.

---

## 9. Build antarmuka

```bash
npm run build
```

**Gagal?** Build produksi gagal = blocker.

---

## 10. Gerbang rilis: versi tidak meleset

```bash
npm run release:check
```

**Gagal?** `check=failed` dengan "Version drift" berarti `package.json`
dan tag terakhir berbeda. Periksai:

```bash
git tag --list 'v*' --sort=-v:refname | head -1
```

Kalau tag yang terlihat jauh lebih tua dari versi `package.json`, itu
klon yang belum mengambil tag — `git fetch upstream --tags`, lalu ulangi.
Kalau memang berbeda, **jangan** menaikkan tag secara manual; tag dibuat
otomatis oleh workflow Rilis.

---

## 11. Backup database produksi — SEBELUM ada perubahan apa pun

```bash
npm run backup
```

**Gagal?** Rilis tanpa backup **bukan** rilis. Migrasi skema bersifat
*maju saja* — tidak pernah mundur.

---

## 12. Naikkan versinya ke produksi

```bash
./scripts/deploy-public.sh <public-address>
```

---

## 13. Pastikan seluruh plane menjawab

```bash
curl -s http://127.0.0.1:3000/api/health
curl -s http://127.0.0.1:3000/api/health/deep
```

**Gagal?** `/api/health` harus 200. `/api/health/deep` harus melaporkan
**setiap** plane `ok` — plane yang `down` berarti workspace tidak utuh,
sekalpun `/api/health` bilang `ok`. Jangan lanjutkan.

---

## 14. Kalau harus rollback — image **dan** database, bersama-sama

```bash
docker compose -f deploy/docker-compose.public.yml --env-file deploy/.env.public up -d   # image lama
npx tsx scripts/restore.ts --from data/backups/craft-<stamp>.sqlite                   # database lama
```

**Urutan itu wajib.** Migrasi tidak pernah mundur, dan workspace akan
menolak membuka database yang lebih baru dari kodenya
(`SchemaTooNewError`).

---

## Ringkas — satu perintah untuk semua gerbang

```bash
npm run release:verify
```

Menjalankan: `contracts:sync` → `boundaries:check` → `brain:verify` →
`doctor` → `lint` → `test` → `build`. Tetap jalankan langkah 7 (Rust),
8 (Go), 10 (release:check), dan 11 (backup) secara terpisah — `release:verify`
tidak mencakup Rust, Go, maupun backup.
