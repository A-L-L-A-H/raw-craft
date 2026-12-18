# Runbook — CRAFT Workspace (hari ke-hari)

Runbook ini adalah cara **mengoperasikan** workspace CRAFT setiap hari:
bagaimana tahu ia sehat, bagaimana membaca kesehatan tiap plane, bagaimana
mengambil cadangan dan bagaimana memasangnya kembali, apa yang dilakukan
ketika satu plane mati, dan bagaimana menambahkan migrasi.

Semua perintah di bawah sudah dijalankan. Yang disebut *gate* adalah nama
berkas di `tests/contracts/` yang menegakkan aturan — bukan halaman dokumen
ini.

---

## 1. Apakah workspace ini sehat?

### 1a. Dua tingkat health

| Route | Apa yang ia tanya | Kapan dipakai |
|---|---|---|
| `GET /api/health` | **hanya** database data plane | monitor cepat (healthcheck, liveness) |
| `GET /api/health/deep` | **setiap** plane: database, compute sidecar, control plane, core server, edge | operator, diagnosis, post-deploy |

`/api/health` sengaja ringan: ia tidak menunggu plane yang lambat, jadi
probe tiap 10 detik tidak menumpuk. `/api/health/deep` yang menjawab
"apakah workspace ini utuh".

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/api/health
# 200 = database menjawab; 503 = database tidak menjawab
```

`/api/health/deep` mengembalikan **503** kalau ada plane yang `down` atau
`degraded`, dan **200** kalau semua baik. Whole = **worst** of the planes,
bukan best.

> Gate: `tests/contracts/deep-health.test.ts`
> — "The workspace says which plane is broken" (mematikan core server,
> jawaban berubah jadi `degraded` + `503`), "A plane that is not there is
> not a fault", "Every plane is asked, and every plane is reported".

### 1b. Membaca kesehatan setiap plane

```bash
curl -s http://127.0.0.1:3000/api/health/deep | python3 -m json.tool
```

Bentuk jawabannya:

```json
{
  "status": "ok",
  "planes": {
    "database":      { "plane": "database",      "state": "ok", "configured": true,  "url": null, "latencyMs": null, "detail": null },
    "computeSidecar":{ "plane": "computeSidecar","state": "not-configured", "configured": false, "url": null, "latencyMs": null, "detail": null },
    "controlPlane":  { "plane": "controlPlane",  "state": "ok", "configured": true,  "url": "http://...", "latencyMs": 3, "detail": null },
    "coreServer":    { "plane": "coreServer",    "state": "ok", "configured": true,  "url": "http://...", "latencyMs": 5, "detail": null },
    "edge":          { "plane": "edge",          "state": "not-configured", "configured": false, "url": null, "latencyMs": null, "detail": null }
  },
  "database": { "connected": true, "modelsSynced": 7, "addonsLoaded": 4 },
  "uptimeSeconds": 812,
  "timestamp": "2026-12-18T00:00:00.000Z"
}
```

Empat nilai `state` yang mungkin:

| `state` | Arti | Apakah ini cacat? |
|---|---|---|
| `ok` | plane menjawab | — |
| `degraded` | plane menjawab, tetapi tidak sehat (mis. HTTP != 200) | **ya** |
| `down` | plane dikonfigurasi tapi tidak menjawab | **ya** |
| `not-configured` | plane tidak dikonfigurasi (`configured: false`) | **tidak** |

**Plane yang tidak dikonfigurasi bukan cacat.** Workspace yang berjalan
sendiri di satu mesin tidak punya edge, tidak punya compute sidecar, dan
tidak punya control plane — dan itu **bukan** degraded. Kalau
`not-configured` ikut dihitung sebagai cacat, setiap workspace solo akan
melaporkan dirinya rusak, dan operator akan belajar mengabaikan jawaban —
yang lebih buruk daripada tidak punya jawaban sama sekali.

> Gate: `tests/contracts/deep-health.test.ts` — "A plane that is not there is
> not a fault" menghapus keempat env address lalu menyatakan workspace
> `ok` dengan kelima plane `not-configured`.

### 1c. Metrik dan trace

```bash
curl -s http://127.0.0.1:3000/api/metrics
```

Format Prometheus, dibangun **hanya** dari span yang diukur server itu
sendiri. Span yang di-*offer* client (browser) tidak pernah dihitung — jadi
angka request rate, error rate, dan latensi tidak bisa dipalsukan.

> Gate: `tests/contracts/prometheus-metrics.test.ts` — "The metrics cannot
> be forged by a span a client offers", "The metrics carry nothing the
> browser measured", "The metrics rise after a request".

Trace satu request dibawa ke plane lain lewat header `traceparent`, jadi
dua separuh dari satu request adalah **satu trace**.

> Gate: `tests/contracts/trace-propagation.test.ts` — "The trace is carried
> on to the core server", "The answer carries the trace".

---

## 2. Cadangan dan pemulihan

### 2a. Mengambil cadangan

```bash
npm run backup                          # ke data/backups/ (default)
npm run backup -- --out /mnt/backup     # ke tempat lain
npm run backup -- --keep 30             # berapa salinan disimpan (default 14)
```

Yang dilakukan:

1. Salinan diambil dengan **`VACUUM INTO`** — jadi utuh dan aman saat
   server sedang berjalan (tidak ada halaman yang sedang ditulis).
2. Digest **SHA-256** ditulis di sebelahnya (`craft-<stempel>.sqlite.sha256`).
3. Salinan yang lebih lama dari `--keep` dihapus (dan digestnya ikut).

> Gate: `tests/contracts/backup-restore.test.ts` — "The workspace can be put
> back", "A copy that was damaged is not put back", "The copies that are
> too old are removed".

### 2b. Memulihkan

```bash
npm run restore -- --from data/backups/craft-<stempel>.sqlite
```

Yang dilakukan:

1. Digest dicek **lebih dulu** — salinan yang rusak tidak pernah ditimpa.
2. Salinan yang sebelumnya ada disimpan sebagai
   `<workspace>.before-restore` — jadi pemulihan yang keliru bisa
   dibatalkan.
3. Salinan diletakkan di samping workspace lalu di-*rename* ke atasnya —
   jadi workspace tidak pernah setengah file.

> Gate: `tests/contracts/backup-restore.test.ts`.

### 2c. Dua hal yang harus diketahui sebelum memakai `--db`

> **Penting.** Perintah `npm run restore -- --db <path>` dan
> `npm run backup -- --db <path>` **tidak bekerja seperti yang ditulis
> di `--help`**: kedua perintah itu mengurai `--db`, tetapi **tidak
> pernah memakainya**. Workspace yang ditulis selalu
> `data/craft.sqlite` (atau `CRAFT_DB_PATH`).
>
> - `scripts/backup.ts` — `--db` di-parse, lalu `outputDir` ditimpa dengan
>   nilai `--db`, dan `databasePath` tetap `data/craft.sqlite`.
> - `scripts/restore.ts` — `--db` di-parse, lalu nilainya **dibuang**
>   (`i += 1` tanpa menyimpan), dan `databasePath` tetap dari env/default.
>
> **Sampai saat ini keduanya belum punya gate**, jadi tidak ada yang
> menjaganya. Yang benar hari ini: untuk workspace lain, pakai
> `CRAFT_DB_PATH`.
>
> ```bash
> CRAFT_DB_PATH=/path/lain/craft.sqlite npm run restore -- --from <file>
> CRAFT_DB_PATH=/path/lain/craft.sqlite npm run backup -- --out <folder>
> ```
>
> Lihat §7 (aturan yang belum ditegakkan) untuk usulan gate-nya.

### 2d. Kop-cadangan di luar mesin

Salinan di disk yang sama **bukan** cadangan. Kapan: harian, dan **sebelum
setiap rilis**. Salinan yang sudah di luar mesin (disk lain, mesin lain,
object store) — itu yang menyelamatkan.

---

## 3. Mode identitas: apakah workspace ini milik satu orang atau banyak?

Ini yang sering dikira kebalik, jadi escrito eksplisit:

| Yang | Arti |
|---|---|
| **Auth selalu terpasang** | auth workspace **selalu ada**. Tidak ada opsi "tanpa auth". |
| **Mode = `solo-local`** | **belum ada** password yang disetel → workspace milik **satu operator di satu mesin**, dan route-nya terbuka untuk siapa pun yang bisa menjangkau. |
| **Mode = `auth-plugin`** | workspace **sudah diklaim** → **selalu** minta password. Route yang memegang state workspace membalas **401** untuk pemanggil yang tidak menyebut siapa dirinya. |

Jadi **mode.identity menjawab "apakah password sudah disetel?" — bukan
"apakah auth-nya terpasang?"**. Auth-nya selalu terpasang.

Cara memastikannya:

```bash
curl -s http://127.0.0.1:3000/api/auth/status
# { "mode": "solo-local" | "auth-plugin", "claimed": true|false,
#   "authPluginInstalled": true, "activeAuthPluginId": "auth.local" }
```

`authPluginInstalled` **selalu `true`** — itulah inti aturan ini.

> Gate: `tests/contracts/auth-always-present.test.ts` — "The workspace has
> its auth without being asked for it" (tanpa `installAuth`, registry tanpa
> baris auth: `authPluginInstalled` tetap `true`), "A workspace that has
> been claimed is not the workspace of one operator" (setelah diklaim,
> `GET /api/workspaces` → **401**), "A workspace that nobody has claimed is
> the workspace of one operator" (`GET /api/workspaces` → **200**).
> Gate: `tests/contracts/identity-mode-agreement.test.ts` — kedua plane
> memutuskan mode dengan **cara yang sama** (bukan hanya lewat env).

---

## 4. Apa yang dilakukan ketika satu plane mati

| Plane | Gejala | Yang harus dilakukan | Yang **tidak** harus |
|---|---|---|---|
| **database** | `planes.database.state = "down"`; `/api/health` → 503 | cek file & izin: `ls -la data/craft.sqlite`; pastikan uid service cocok (`sudo chown -R 1000:1000 data`); restart data plane | jangan `rm` file database |
| **compute sidecar** | `planes.computeSidecar.state = "down"`, `configured: true` | restart service sidecar (`docker compose -f deploy/docker-compose.public.yml up -d server-rust`); **sementara** workspace tetap jalan — TS parity fallback dipakai | workspace **tidak** mati karena sidecar mati; ini bukan alasan untuk restore |
| **control plane (Go)** | `planes.controlPlane.state = "down"` | restart `control-plane-go`; cek `CRAFT_CONTROL_PLANE_GO_URL` masih menunjuk ke alamat yang benar | bukan alasan untuk me-restore workspace |
| **core server (Rust)** | `planes.coreServer.state = "down"` | restart `core-server-rust`; `detail` menyebut error yang spesifik | bukan alasan untuk me-restore workspace |
| **edge** | `planes.edge.state = "down"` | restart worker edge / cek `CRAFT_EDGE_URL` | workspace lokal tetap utuh tanpa edge |

**Yang penting:** plane yang mati **tidak pernah** berarti "restore
database". Restore adalah tindakan yang **mahal** (menimpa seluruh state
workspace). Urutan yang benar:

1. Lihat `detail` di `planes.<plane>.detail` — itu yang paling sering
   langsung memberi tahu penyebabnya.
2. Restart plane itu saja.
3. **Kalau** plane itu tidak pernah hidup (mis. `CRAFT_CORE_SERVER_URL`
   disetel ke alamat yang salah), **hapus** address-nya dari env → plane
   jadi `not-configured`, dan workspace kembali `ok`. Ini bukan menutup
   masalah, tapi ini memisahkan "salah konfigurasi" dari "rusak".
4. Restore **hanya** kalau workspace-nya sendiri rusak (data hilang, file
   korup, migrasi gagal).

---

## 5. Migrasi: cara menambahkan perubahan bentuk database

### Aturan

> **Perubahan bentuk database adalah SATU migrasi bernomor, di SATU tempat.**

- **Bernomor** — versinya hanya bertambah.
- **Tidak pernah di-*renumber*** dan **tidak pernah dihapus** — database yang
  sudah menjalankan migrasi 3 tetap menyimpan rekamannya.
- **Direkam** — setiap migrasi yang sudah jalan tercatat di tabel
  `craft_schema_migrations`, dan nomor skema juga ditulis ke
  `PRAGMA user_version` (di header file — jadi alat yang hanya memegang
  file itu tahu versinya tanpa membaca satu tabel pun).
- **Hanya maju** — migrasi tidak pernah dijalankan mundur. Database yang
  **lebih baru** dari build **ditolak** (`SchemaTooNewError`), bukan ditulis
  dengan bentuk yang tidak dikenal.

### Di mana

**`apps/api/src/dbMigrations.ts`** — satu-satunya tempat. Daftar
`CRAFT_MIGRATIONS`, dengan `version` 1 … 6 hari ini:

| Versi | Nama | Tabel | Yang ditambahkan |
|---|---|---|---|
| 1 | `installed_plugins_carry_their_module_and_their_source` | `craft_installed_plugins` | kolom `wasm_blob`, `source` |
| 2 | `sessions_have_a_deadline` | `craft_sessions` | kolom `expires_at` |
| 3 | `the_log_of_the_changes_carries_the_sequence` | `local_first_sync_log` | kolom `seq` |
| 4 | `a_delivery_of_a_webhook_is_recorded_and_belongs_to_a_workspace` | `cp_webhook_deliveries` | kolom `delivered`, `workspace_id` |
| 5 | `the_log_of_the_changes_is_indexed_by_the_record_it_holds` | `local_first_sync_log` | index `idx_sync_log_record`, `idx_sync_log_workspace_hlc` |
| 6 | `the_chain_of_the_audit_and_the_deliveries_are_indexed` | `audit_hash_chain`, `cp_webhook_deliveries` | index `idx_audit_chain_workspace`, `idx_webhook_deliveries_workspace` |

### Cara menambahkan migrasi

1. **Tambah nomor berikutnya** di `CRAFT_MIGRATIONS` — `version: 7`. Never
   renumber, never remove.
2. Isi `name` (apa yang dia lakukan), `table` (tabel yang dia ubah),
   `columns` (kolom yang dijamin ada setelah migrasi), dan `up`.
3. `up` **harus idempoten**: pakai `addColumnIfMissing` dan
   `createIndexIfMissing` — bukan `ALTER TABLE` telanjang. Alasannya dua
   proses (data plane + core server) membuka file workspace yang sama pada
   saat yang sama, dan salah satunya bisa menemukan kolom sudah ada.
4. **Jangan** menaruh `ALTER TABLE` di tempat lain. Modul yang memiliki
   tabel membuat tabelnya **dengan kolomnya sudah ada**, dan migrasi
   hanya menjahit database yang sudah lebih tua.
5. Jalankan gate-nya.

> Gate: `tests/contracts/schema-migrations.test.ts` — "The workspace
> remembers the shape it is in" (`user_version` == versi target, setiap
> migrasi terekam **sekali**), "A workspace that is opened twice is not
> migrated twice", "A workspace of an older build is brought forward"
> (build lama → build baru, kolom ikut, record lama tetap ada),
> "A workspace that is newer than the build is not opened"
> (`SchemaTooNewError`), "A migration that fails leaves the workspace as it
> was".
> Gate: `tests/contracts/schema-migration-race.test.ts` — dua proses
> bermigrasi pada saat yang sama.

### Kalau migrasi gagal saat start

Database **tidak** ditinggalkan setengah jadi: setiap migrasi berjalan
dalam satu transaksi, dan kalau gagal transaksinya di-*rollback* dan
rekamannya **tidak** ditulis — jadi start berikutnya mencoba lagi dari
tempat yang sama.

Kalau `SchemaTooNewError` muncul saat start: build ini **lebih tua** dari
database. **Jangan** memaksa — ambil image/build yang lebih baru, atau
restore database ke salinan sebelum rilis (lihat §6).

---

## 6. Rilis dan rollback

Rilis selalu **dua hal** yang diambil bersama, urutannya penting:

1. **Cadangkan dulu.**

   ```bash
   npm run backup -- --out /a/tempat/di/luar/mesin
   ```

   > **Rilis tanpa cadangan bukan rilis.**

2. **Naikkan build baru**, lalu periksa:

   ```bash
   curl -s http://127.0.0.1:3000/api/health        # 200
   curl -s http://127.0.0.1:3000/api/health/deep   # semua plane "ok"
   ```

3. **Rollback** = ambil image **dan** database kembali:

   ```bash
   docker compose -f deploy/docker-compose.public.yml --env-file deploy/.env.public up -d
   npm run restore -- --from data/backups/craft-<stempel>.sqlite
   ```

   Karena migrasi **tidak pernah mundur**, image yang lebih tua **akan
   ditolak** oleh workspace itu sendiri (`SchemaTooNewError`) — dan itu
   memang tujuannya: itu sebabnya cadangan diambil **sebelum** rilis.

---

## 7. Ringkasan cepat (yang sering dicegat orang)

| Pertanyaan | Jawaban |
|---|---|
| Auth-nya terpasang? | **Selalu.** `authPluginInstalled` selalu `true`. |
| Apa arti `mode`? | Apakah **password sudah disetel** — bukan apakah auth terpasang. |
| Workspace belum diklaim? | `solo-local` — satu operator di satu mesin, route terbuka. |
| Workspace sudah diklaim? | `auth-plugin` — selalu minta password; route state → **401**. |
| Health mana yang dipakai? | `/api/health` untuk monitor; `/api/health/deep` untuk operator. |
| Plane `not-configured`? | Bukan cacat. |
| Cadangan? | `npm run backup` (VACUUM INTO + digest SHA-256 di sebelahnya). |
| Pemulihan? | `npm run restore -- --from <file>` (cek digest dulu; simpan yang lama). |
| Bentuk database diubah? | Satu migrasi bernomor di `apps/api/src/dbMigrations.ts`. |
| Migrasi pernah mundur? | Tidak pernah. Database lebih baru → ditolak. |
| Angka di layar? | Yang benar, dan bilang kalau itu hanya N pertama. |
| Penolakan? | 404 / 403 / 400 / 501 — dan tidak pernah membawa path mesin. |
| Metrik bisa dipalsukan? | Tidak — hanya span yang diukur server. |
| Trace nyambung antar plane? | Ya — `traceparent` dibawa. |
| Deployment root? | Tidak — semua service punya `user:`, limit, restart policy, healthcheck. |
| Port yang dipublikasikan? | Hanya `3001` (interface) dan `3000` (data plane). |
