# Grand Plan — CRAFT Layak Produksi

## Temuan yang jadi dasar plan ini

Dari Wave 47–67 (69 commit, 27 defect), **22 defect adalah "janji yang tidak ditegakkan"**:

| Janji di contract | Realita | Wave |
|---|---|---|
| `clock.maxDriftMs: 60000` | tak pernah dibaca | 54 |
| `requiredInProd: true` | compose tak mewajibkan | 56 |
| 99 policy RBAC | hanya 7 yang diuji | 56 |
| `maxDiffLinesPerPatch` | hitungannya salah (103 ≠ 3) | 58 |
| batas span 500 | data plane pakai 600 | 63 |
| `env-schema.json` | 4 env tak terdaftar | 67 |
| `/api/planes/topology` | Rust core server tak pernah di-probe | 67 |

**Kesimpulan**: defect produksi tidak muncul dari membaca kode — hanya dari
**mengeksekusi kontrak terhadap implementasi**. Karena itu setiap butir
plan ini berakhir dengan gate yang **mengeksekusi**, bukan yang
membaca teks.

## Peta gap yang terukur

```
DIMENSI KESIAPAN                        KESIAPAN OPERASIONAL
Gate yang mengeksekusi      61%  (137/224)  Backup                OK
Route yang meminta caller  80% (114/143)  Restore               OK
Angka contract ditegakkan  99% (435/438)  Migrasi skema berversi OK
Multi-write dalam transaksi 100%  (6/6)   Health komprehensif   OK
                                            Metrik (Prometheus)   OK
                                            Rate limit / CORS / Body limit / SSRF  OK
```

---

## GP-1 — Skema yang berversi

**Masalah**: enam migrasi `ALTER TABLE` berdiri sendiri, tanpa nomor
versi. Urutan yang salah, atau setengah yang gagal, meninggalkan database
dalam keadaan yang tak diketahui — dan tak ada yang mengatakannya.

**Perbaikan**:
- `craft_schema_migrations` — tabel yang mencatat setiap migrasi yang
  sudah dijalankan, dengan nomornya.
- Satu migrasi bernomor, bukan `ALTER TABLE` yang disebar di empat
  berkas.
- `PRAGMA user_version` disinkronkan dengan tabel itu — supaya
  pemeriksaan luar (backup, migrasi) bisa tahu tanpa membaca basis data.

**Gate**: menjalankan app pada database versi lama, lalu memastikan
skema naik ke versi yang benar dan setiap migrasi tercatat satu kali.

## GP-2 — Backup dan restore

**Masalah**: tidak ada satu pun prosedur backup. Workspace kehilangan
seluruh-workload-nya karena satu disk rusak.

**Perbaikan**:
- `scripts/backup.ts` — `VACUUM INTO` (aman saat database berjalan),
 +digest SHA-256 berkas hasilnya.
- `scripts/restore.ts` — mengembalikan backup dan memverifikasi
  digestnya sebelum menimpa.
- Runbook: kapan, seberapa sering, dan bagaimana memulihkannya.

**Gate**: backup → restore → data sama persis.

## GP-3 — Health yang komprehensif

**Masalah**: `/api/health` bilang `"ok"` walau Rust core server mati.
Operator tidak tahu apa yang rusak.

**Perbaikan**: `GET /api/health?deep=1` — memeriksa semua plane
(data, compute sidecar, Rust core server, Go control plane, edge) dan
menyatakan keadaan tiap-tiapnya, plus status gabungan. Default tetap
ringan agar monitor tak menunggu.

**Gate**: dengan core server mati, health yang dalam melaporkan
 degraded — dan yang dangkal tetap `ok`.

## GP-4 — Gate yang mengeksekusi

**Masalah**: 73 dari 191 gate hanya membaca teks berkas. Gate seperti
itu lolos walau aturannya tak ditegakkan — dan itu persis yang
terjadi di Wave 54–56.

**Perbaikan**: tulis ulang gate yang paling berisiko menjadi gate
eksekusi. Urutan menurut yang paling berguna:

| Gate | Yang dibuktikan |
|---|---|
| `core-server-workspace-scope` | Rust core server menolak workspace hantu |
| `core-server-write-gate` | Rust ORM menolak tulis tanpa workspace |
| `core-server-record-shape` | Bentuk record Rust = bentuk TypeScript |
| `contract-shapes-agree` | Bentuk jawaban 30 route cocok dengan Zod |
| `control-plane-parity` | Go & edge menjawab sama dengan data plane |
| `client-timeouts` | SDK benar-benar berhenti pada deadline |
| `client-address-guards` | Upstream privat benar-benar ditolak |
| `compose-reachability` | Compose benar-benar bisa berjalan |

**Gate**: setiap gate yang ditulis ulang harus **gagal** kalau aturannya
dilanggar — dibuktikan dengan mengubah aturannya sementara lalu melihat
gate gagal.

### Yang sudah ditulis ulang — dan apa yang ditemukan

Tujuh area sudah ditutup — dan setiap closure menemukan defect yang
gate baca-teks loloskan.

| Area | Gate baru | Temuan |
|---|---|---|
| Rust core server | `core-server-behaviour` | penolakan workspace hantu dijawab **200**, bukan 403; routes ORM mengabaikan workspace di body |
| Bentuk jawaban Rust | `core-server-contract-shapes` | bentuk jawaban core server tidak pernah diperiksa |
| Go control plane | `go-plane-behaviour` | plane Go tidak pernah diasked, dan paritasnya dijaga gate baca-teks |
| Bentuk data model | `record-shape-agreement` | tiap model punya satu bentuk — ORM dan endpoint khusus |
| Klien SDK | `sdk-client-behaviour` | gerbang address dan timeout dijaga gate baca-teks |
| HLC dua plane | `hlc-order-parity-live` | urutan dua plane dijaga gate baca-teks |
| Route yang menulis | `write-route-auth-live` | gate baca-teks bisa lolos kalau panggil gate ada di berkas lain |

**Pelajaran**: gate baca-teks tidak hanya lemah — ia **menyembunyikan**
defect, karena ia memberi rasa aman yang palsu. Gate eksekusi
menemukan defect yang gate baca-teks loloskan.


## GP-5 — Bentuk data yang konsisten

**Masalah**: empat endpoint baca record workspace dengan empat bentuk
berbeda — tiga camelCase dan satu bentuk mentah database. Hari ini
aman, tapi rapuh: begitu ada model atau kolom baru, antarmuka bisa
 salah membaca tanpa suara.

**Perbaikan**: satu bentuk untuk setiap model — dipetakan di satu
tempat, dan UI memakainya.

**Gate**: setiap model yang punya endpoint khusus punya bentuk yang
sama di keduanya.

## GP-6 — Metrik dan tracing

**Masalah**: tak ada metrik. Operator buta — tak tahu request rate,
error rate, atau latensi.

**Perbaikan**:
- `GET /api/metrics` — format Prometheus, dari collector yang sudah ada.
- W3C `traceparent` diteruskan ke upstream — sudah ada di separuh jalan.

**Gate**: metrik naik setelah request, dan angkanya benar.

### Yang ditemukan di sini

Temuan keempat — metrik membawa data span dari browser — muncul
karena gate-nya gagal **di build dan bukan di mesin**: span yang
membawa datanya datang dari gate lain, yang Offer span dengan alamat
seorang orang di dalamnya.

Jadi metrik kini dibuat dari span server saja, dan gate itu Offer
span-nya sendiri — dengan atribut yang browser boleh isi — lalu
bertanya lagi.

**Pelajaran kedua**: gate eksekusi yang **bergantung pada keadaan
bersama** bisa gagal di satu tempat dan lulus di tempat lain. Jadi
setiap gate harus berdiri sendiri, dan tidak menumpang pada keadaan
yang ditinggalkan oleh gate lain.

Collector span adalah satu objek untuk seluruh proses — jadi gate yang
menghitungnya secara absolut menghitungkan juga span gate lain. Gate
`observability-real-spans` lolos di mesin dan gagal di build, karena
build menjalankan berkas secara paralel. Gate `gate-independence`
sekarang menjaga aturan itu, dan menegaskan bahwa collector memang
dipakai bersama — jadi aturannya bukan tentang sesuatu yang tidak
ada.

---

## Wave 72 — Apa yang ditemukan audit paralel

Setelah GP-1..GP-6 selesai, dua audit berjalan berdampingan — satu atas
data plane TypeScript, satu atas plane Rust, Go, dan edge. Sepuluh
defect ditemukan, dan **semua sepuluh direproduksi dengan menjalankan
kode**.

| # | Temuan | Serius | Plane |
|---|---|---|---|
| 1 | Mutasi sync bisa men-write workspace tenant lain | **kritis** | TS |
| 2 | Cursor sync melompati perubahan device lain | tinggi | TS |
| 3 | Metrik bisa dipalsukan lewat span yang di-offer | tinggi | TS |
| 4 | Index log of changes hilang — push 8000 = 21 detik | tinggi | TS |
| 5 | Jawaban sidecar tanpa validasi → seluruh write ditolak | tinggi | TS |
| 6 | Pesan SQL bocor ke client (bentuk skema) | sedang | TS, Rust |
| 7 | Hitungan notifikasi terpotong di 200 | sedang | TS |
| 8 | Record ditulis ke workspace yang tak divalidasi | tinggi | Rust |
| 9 | `bump_metric` panic overflow → 500 | tinggi | Rust |
| 10 | Store brain Go tumbuh tanpa batas | tinggi | Go |
| 11 | Core server gagal start saat file SQLite dikunci | tinggi | Rust |
| 12 | Store edge tumbuh tanpa batas (task, kode, token) | tinggi | Edge |

### Wave 73 — enam audit paralel, sebelas cacat

Enam audit berjalan berdampingan, masing-masing di area yang berbeda,
dan masing-masing melaporkan cacat yang **direproduksi dengan menjalankan
kode** — bukan dengan membaca.

| Temuan | Serius | Plane |
|---|---|---|
| Modul WASM mengunci seluruh server saat registrasi | **kritis** | TS |
| Modul WASM mengunci seluruh server saat pemanggilan | **kritis** | TS |
| Mutasi sync bisa menulis workspace tenant lain | **kritis** | TS |
| Auth workspace tak pernah terpasang → fail-open | **kritis** | TS |
| Register workspace bisa ditulis lintas tenant | tinggi | Rust |
| Penolakan workspace dijawab 200, bukan 403 | tinggi | Rust |
| Demo-login tetap jalan setelah admin diklaim | tinggi | Rust |
| Otorisasi dunia tak berlaku di jalur tulis | **kritis** | Rust |
| Password dicatat di log akses & layar TUI | tinggi | TS, Rust |
| Antrean desktop kehilangan mutasi diam-diam | **kritis** | Desktop |
| Drain antrean desktop tidak atomik | tinggi | Desktop |
| Bentuk jawaban tak jujur (404/403/501 tercampur) | sedang | TS |
| Path mesin bocor ke jawaban | tinggi | TS |
| Store brain Go tumbuh tanpa batas | tinggi | Go |
| Body webhook berbeda byte antar plane | tinggi | Go |
| HMAC hanya menutup 2 MiB pertama | tinggi | Go |
| Demo user ID memberi token Admin | **kritis** | Go |
| Ledger tak seimbang dilaporkan seimbang | tinggi | Rust |
| Compose tak pernah bisa naik | **kritis** | Deploy |

**Yang paling penting**: tiga dari temuan itu — WASM, mutasi sync, dan
fail-open auth — **lolos dari setiap gate yang ada**. Semuanya ada di
jalur yang tidak pernah dijalankan gate mana pun: instantiate modul di
thread server, jalur mutasi yang bukan route, dan auth yang tak pernah
terpasang.

### Pelajaran yang ketiga

Gate yang **mengeksekusi** menemukan cacat yang gate yang **membaca
sumber** tidak akan pernah temukan — karena gate yang membaca sumber
hanya bisa melihat apa yang tertulis, dan cacat-cacat ini ada di apa
yang **tidak tertulis**: instantiate tanpa deadline, mutasi yang
mengambil workspace dari body, dan auth yang tak pernah dipasang.

Dan gate yang mengeksekusi pun bisa gagal karena **keadaan bersama**:
dua gate yang membangun probe Go di folder yang sama, pada saat yang
sama. Jadi setiap gate harus berdiri sendiri.

### Yang tidak bisa dilihat audit paralel

Satu area **tidak** bisa diverifikasi oleh audit paralel: edge worker.
Probe-nya gagal me-resolve import `@craft/contracts` — `node_modules/@craft`
kosong di mesin audit — jadi area itu belum diverifikasi.

Maka area itu diverifikasi sendiri. Dan temuannya sama seperti Go:
store edge tumbuh tanpa batas — lima puluh ribu task ditahan, dan
disimpan tanpa batas.

Dan perbaikannya sendiri hampir salah: penghapusan dilakukan **setiap
push**, jadi push lima puluh ribu task mengurutkan semuanya setiap kali.
Gate itu **hang tiga menit** — bukan karena cacatnya kembali, tapi karena
perbaikannya sendiri O(n²).

Pelajarannya: **gate yang hang adalah bukti**. Hang itu muncul di
perbaikan, bukan di kode yang lama — dan tanpa gate yang hang, perbaikan
itu akan lolos ke produksi.

### Yang paling penting

Temuan pertama adalah yang paling serius, dan ia **lolos dari semua gate
yang ada**. Jalur sync membaca `workspace_id` dari body — dan nama itu
tidak pernah melewati guard yang memvalidasi workspace. Jadi satu push
bisa mengganti nama workspace tenant lain.

Yang membuatnya lolos: **gate-holder yang memeriksa tidak
pernah menjalankan jalur sync**. Gate yang ada memeriksa route, bukan
jalur mutasi yang dipanggil lewat `applyLocalFirstMutations`.

Temuan keempat adalah yang paling diam: log perubahan **tidak punya
index** pada `(workspace_id, model, record_id)`. Jadi setiap mutasi
memindai seluruh tabel — dan satu push 8000 mutasi memakan **21,7 detik**
satu request. Setelah index: 5,3 detik, dan 4000 lookup turun dari
3548ms ke 44ms.

Temuan ketiga adalah **efek samping dari perbaikan GP-6 saya sendiri**:
metrik dihitung dari span dengan `kind === 'server' && plane ===
'ts-api'` — dan kedua field itu **dipilih client**. Jadi client bisa
offer span yang mengaku server, dan metrik menghitungnya sebagai
request yang pernah terjadi.

Perbaikannya bukan menyaring lebih ketat — itu tetap bisa dipalsukan.
Perbaikannya: collector **memisahkan** span server dari span yang
di-offer client, dan metrik hanya dibangun dari yang pertama.

---

## Urutan

| # | Butir | Alasan | Status |
|---|---|---|---|
| 1 | GP-2 Backup | Kerugian data tak bisa dipulihkan | selesai |
| 2 | GP-1 Migrasi | Upgrade yang rusak = kehilangan data | selesai |
| 3 | GP-3 Health | Harus tahu apa yang rusak | selesai |
| 4 | GP-4 Gate eksekusi | Mencegah pola yang berulang | berjalan — 7 area ditutup |
| 7 | Wave 72 Audit | Menemukan cacat yang lolos semua gate | selesai — 12 cacat |
| 5 | GP-5 Bentuk data | Mencegah UI salah baca | selesai |
| 6 | GP-6 Metrik | Operasional jangka panjang | selesai |

## Aturan yang berlaku untuk setiap butir

1. **Selesai berarti gate hijau** — bukan "kodenya ada".
2. **Gate yang baru harus gagal kalau aturannya dilanggar** — dibuktikan
   dengan melanggarnya sementara.
3. **Satu commit atomik per perubahan** — dan push setelahnya.
4. **Tidak ada yang dikomit karena "kecuali"** — kalau pengecualian
   dibutuhkan, itu dicatat di plan ini.
