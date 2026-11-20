# Design Spec: Suggestion System Rebuild (Single-Page Form, SQCDMPE, Reviewer Notes, Dept Scope, Advanced Leaderboard & Role-Aware Dashboard)

**Date:** 2026-11-20  
**Status:** Ready for Approval

---

## 1. Intent & Why

Sistem Suggestion System DCCI saat ini sudah memiliki alur pengajuan, penilaian rubrik, klasemen, dan dashboard, namun ada beberapa gesekan di pemakaian nyata:
1. **Form pembuatan SS terlalu panjang secara alur:** 5-step wizard (`SuggestionWizard.tsx`) memaksa pengaju klik bolak-balik antar step untuk melihat keseluruhan ide, dan foto yang sebenarnya opsional terasa seperti tahap terpisah yang wajib.
2. **Kategori dan area kerja kurang presisi:** Kategori masih terbagi 3 opsi umum, padahal evaluasi memakai kerangka **SQCDMPE**, dan belum ada pemisahan **Office vs Non-Office** untuk membandingkan usulan area kantor dan area operasional/produksi.
3. **Kontrol penilaian reviewer belum lengkap:** Reviewer belum bisa menuliskan catatan penilaian (`notes`) langsung di rubrik / penolakan / permintaan revisi, dan semua reviewer masih bisa melihat serta menilai ide dari departemen mana pun tanpa dibatasi departemennya sendiri.
4. **Klasemen (Leaderboard) terlalu dangkal:** Terbatas 10 baris, terkunci pada 1 bulan (`YYYY-MM`), tidak menampilkan foto profil, tren peringkat, jumlah SS, skor rata-rata, atau filter departemen/area/kategori.
5. **Dashboard utama seragam:** Proposer, Reviewer, dan Admin melihat halaman dashboard yang sama dengan statistik global yang tidak relevan dengan aksi harian tiap peran.

Tujuan rebuild ini adalah menyederhanakan input SS menjadi satu halaman dengan tampilan lebih rapi, memperketat akses data & penilaian berbasis Role Permissions dinamis, menyesuaikan template dokumen resmi, dan menjadikan Klasemen serta Dashboard Utama benar-benar actionable untuk setiap peran.

---

## 2. Goals, Non-Goals, & Anti-Goals

### Goals
- **Bagian 1 — Core SS, Form 1 Halaman, Review Notes, Dept Scope & Template Excel:**
  - Tambah field `workType` (`"Office" | "Non-Office"`) pada `Suggestion` dan `revisionHistory`.
  - Ubah kategori improvement baru menjadi 7 kategori **SQCDMPE** (single-select): `Safety`, `Quality`, `Cost`, `Delivery`, `Morale`, `Productivity`, `Environment`.
  - Tambah catatan reviewer: `assessment.notes` pada persetujuan (`Approved`) dan `reviewNote` (plus `reviewedBy`, `reviewedAt`) untuk `Approved`, `Rejected`, dan `Revision`, lengkap dengan modal input catatan saat Reject / Minta Revisi.
  - Tambah permission dinamis `canManageAllDepartments` pada `Role.permissions` (`true` untuk Admin secara default, `false` untuk reviewer lain), dan enforce pembatasan akses ketat di seluruh endpoint (`GET/PATCH /api/suggestions*`, `comments`, `document`, `counts`, `export`, notifikasi pengajuan baru) serta di UI.
  - Modifikasi template Excel resmi (`public/templates/FR.MI-001-26 Form Suggestion System.xlsx`) untuk menambahkan kategori `MORALE` dan field `Office / Non-Office`, serta isi catatan penilai di sel komentar template (`J48` atau koordinat terbaru setelah modifikasi template).
  - Ubah `SuggestionWizard.tsx` menjadi form 1 halaman ber-section yang lebih rapi/modern dengan foto tetap opsional.
- **Bagian 2 — Rebuild Klasemen (Leaderboard):**
  - Periode fleksibel (`Bulanan`, `Kuartalan`, `Tahunan`, `All-Time`), filter `Departemen`, `Area (Office/Non-Office)`, `Kategori SQCDMPE`, dan search nama/NIK.
  - Kartu `Peringkat Saya` (`My Rank`) dengan selisih poin ke rank atasnya dan indikator perubahan peringkat dibanding periode sebelumnya.
  - Podium Top 3 (dengan `profilePicture`) + tabel lengkap semua user/departemen (termasuk yang 0 poin di periode tersebut, dengan pagination/search di UI) yang memuat Total Poin, SS Approved / Total, Rata-rata Skor Penilaian, dan Total Cost Saving.
  - Tab Top Departments menampilkan Total Poin, SS Approved, Tingkat Partisipasi (% member aktif), dan Total Cost Saving departemen.
- **Bagian 3 — Rebuild Dashboard Utama per Role:**
  - Memisahkan tampilan menjadi 3 mode berbasis `session.user.permissions` (`Admin`, `Reviewer`, `Proposer`) tanpa hardcode nama role.
  - Data API `/api/dashboard/stats` dan `/api/analytics` di-scope di server sesuai mode dan departemen user.

### Non-Goals
- Tidak melakukan migrasi paksa / penulisan ulang kategori lama di database produksi menjadi SQCDMPE.
- Tidak mengubah rumus rubrik penilaian yang sudah ada (`Original` maks 25, `Hoshin Kanri` maks 20, `Yokoten` maks 15, `SQCDMPE+P` maks 40 = total 100 poin).
- Tidak mengubah kuota bulanan pengajuan (tetap maksimal 5 non-draft per bulan sesuai `POST /api/suggestions` dan `GET /api/suggestions/quota`).
- Tidak membangun sistem multi-tier approval berantai (tetap 1 tahap keputusan reviewer).

### Anti-Goals
- **Jangan membocorkan SS lintas batas akses:** Proposer hanya boleh melihat SS miliknya sendiri (list, detail, export, komentar, dokumen), dan Reviewer tanpa `canManageAllDepartments` hanya boleh melihat & menilai SS dari departemennya sendiri (plus SS miliknya sendiri).
- **Jangan memutus backward-compatibility data SS lama:** SS lama dengan 3 kategori lama (`Safety / 5S / Lingkungan`, dll.) atau tanpa `workType` tidak boleh crash di halaman detail, tabel, filter, analitik, maupun export Excel/CSV.
- **Jangan mengunci akses berdasarkan string nama role** (mis. `role === "Employee"` atau `role === "Admin"`) pada logika baru; gunakan `session.user.permissions` agar perubahan di halaman **Roles & Permissions** benar-benar dinamis.

---

## 3. Constraints

- **Stack:** Next.js App Router, React, TypeScript, Mongoose (MongoDB), NextAuth (JWT session), Tailwind CSS, Recharts, ExcelJS (`app/api/suggestions/[id]/document/route.ts`).
- **Session & Dynamic Permissions:** Saat ini `lib/auth.ts` menyimpan `permissions` dan `department` di JWT saat login. Endpoint API harus membaca permission & departemen terbaru user dari database (`lib/authz.ts`) agar perubahan permission di `/dashboard/roles` langsung berlaku seketika tanpa menunggu logout-login ulang.
- **Controlled Excel Template (`public/templates/FR.MI-001-26 Form Suggestion System.xlsx`):** Disetujui untuk dimodifikasi guna menambahkan `MORALE` dan field `Office / Non-Office`. Semua referensi sel di `app/api/suggestions/[id]/document/route.ts` harus diverifikasi ulang terhadap koordinat sel setelah `.xlsx` diubah.
- **Existing Draft & Revision Features:** Form 1 halaman harus tetap kompatibel dengan `create/page.tsx` dan `[id]/edit/page.tsx`, `localStorage` draft mirror, kompresi gambar client-side (`lib/compressImage.ts`), `VoiceInputButton`, cek kemiripan ide (`/api/suggestions/similar`), dan quota banner (`/api/suggestions/quota`).

---

## 4. Approaches Considered

### Opsi 1: Upgrade Modular In-Place + Server-Side Aggregation *(Dipilih)*
- Memperbarui model `Suggestion` dan `Role` secara kompatibel (enum mencakup 7 kategori SQCDMPE baru + 3 nilai legacy; field baru opsional/berdefault aman), memperketat scoping akses di API existing, merefactor `SuggestionWizard.tsx` menjadi single-page form, menyesuaikan template `.xlsx`, serta meng-upgrade `/api/leaderboard*`, `/api/dashboard/stats`, dan `/api/analytics` dengan agregasi MongoDB yang di-scope oleh permission.
- **Trade-off:** Nol duplikasi endpoint `/v2`, data lama tetap jalan mulus, risiko regresi rendah, dan bisa dibangun/diverifikasi bertahap per modul.

### Opsi 2: Endpoint `v2` Terpisah + Migrasi Paksa Data Lama
- Membuat endpoint baru (`/api/v2/...`) dan memaksa seluruh dokumen `Suggestion` lama di-backfill ke salah satu dari 7 kategori SQCDMPE dan `workType` default.
- **Trade-off:** Lebih bersih secara skema, tetapi memaksa asumsi pemetaan data historis yang bisa keliru (mis. `"Safety / 5S / Lingkungan"` masuk `Safety` atau `Environment`), menduplikasi maintenance route, dan lebih lama dikerjakan.

### Opsi 3: Filtering & Agregasi di Client
- Mengembalikan semua data dari API dan menghitung filter departemen, klasemen multi-periode, serta metrik dashboard di browser.
- **Trade-off:** Melanggar batas akses data (data sensitif/departemen lain tetap terkirim di network payload) dan performanya menurun saat volume SS bertambah.

---

## 5. Architecture & Detailed Design

### 5.1 Data Model, Constants & Dynamic Permissions

1. **Shared Constants (`lib/suggestionConstants.ts` — baru):**
   - `SQCDMPE_CATEGORIES = ["Safety", "Quality", "Cost", "Delivery", "Morale", "Productivity", "Environment"] as const`
   - `LEGACY_CATEGORIES = ["Safety / 5S / Lingkungan", "Quality / Product Improvement", "Cost Down / Efisiensi Biaya Operasional"] as const`
   - `ALL_VALID_CATEGORIES = [...SQCDMPE_CATEGORIES, ...LEGACY_CATEGORIES]`
   - `WORK_TYPES = ["Office", "Non-Office"] as const`
   - Helper metadata warna badge & label singkat SQCDMPE agar konsisten di seluruh UI (Form, Detail, Table, Approvals, Leaderboard, Dashboard).

2. **`models/Suggestion.ts`:**
   - `category`: enum menerima `ALL_VALID_CATEGORIES` (form baru hanya menampilkan `SQCDMPE_CATEGORIES`; API menolak string di luar enum, dan saat mode `revise` data lama tetap valid atau bisa diperbarui ke SQCDMPE).
   - `workType`: `{ type: String, enum: ["Office", "Non-Office"] }` (wajib saat submit `Pending`, opsional saat `Draft`).
   - `assessment.notes`: `{ type: String, trim: true }` — catatan reviewer saat memberi skor & approve.
   - `reviewNote`: `{ type: String, trim: true }` — catatan/alasan reviewer untuk status `Approved`, `Rejected`, maupun `Revision` (disinkronkan dari `assessment.notes` saat `Approved`).
   - `reviewedBy`: `{ type: Schema.Types.ObjectId, ref: "User" }` & `reviewedAt`: `{ type: Date }`.
   - `revisionHistory[]`: tambahkan `workType`, dan gunakan `ALL_VALID_CATEGORIES` pada enum `category`.

3. **`models/Role.ts`, `types/next-auth.d.ts`, `types/profile.ts`, `lib/auth.ts`, `app/api/seed/route.ts`:**
   - Tambahkan permission baru: `canManageAllDepartments: boolean` (default `false` di schema).
   - Pada `app/api/seed/route.ts`: set `canManageAllDepartments: true`, `canManageSystem: true`, `canManageNews: true` untuk `Admin SS`, dan `canManageAllDepartments: false` untuk `Reviewer` & `Proposer`.
   - **[Keputusan Desain — Rollout Role Existing]:** Untuk dokumen `Role` yang sudah ada di database sebelum fitur ini (di mana `canManageAllDepartments` masih `undefined`), helper otorisasi membaca `permissions.canManageAllDepartments ?? Boolean(permissions.canManageSystem)` sehingga Admin existing tidak langsung terkunci setelah deploy, namun admin tetap bisa mengaturnya secara eksplisit (`true`/`false`) lewat halaman `/dashboard/roles`.
   - Pada `app/(dashboard)/dashboard/roles/page.tsx`: tampilkan toggle permission **"Kelola / Nilai Semua Departemen"** (`canManageAllDepartments`) beserta deskripsinya agar dinamis.

4. **Server Authz Helper (`lib/authz.ts` — baru):**
   - `getAuthorizedActor(session)`: mengambil `user.department` dan `role.permissions` terbaru langsung dari database (berdasarkan `session.user.id`), menerapkan fallback `canManageAllDepartments ?? Boolean(canManageSystem)`, dan mengembalikan `{ userId, departmentId, permissions }`.
   - Helper `canAccessSuggestion(actor, suggestion)` dan `canReviewSuggestion(actor, suggestion)` digunakan konsisten di semua route API.

### 5.2 Scoping Akses Ketat & Alur Penilaian (`API + UI`)

1. **Batas Akses Proposer (Ketat) & Reviewer (Per Departemen):**
   - **Proposer** (tidak punya `canManageSuggestions`):
     - `GET /api/suggestions`: hanya `{ author: userId }`.
     - `GET /api/suggestions/[id]`: hanya boleh jika `author === userId` (`403` jika milik orang lain).
     - `GET /api/suggestions/[id]/document`: hanya boleh jika `author === userId` (`403` jika milik orang lain).
     - `POST /api/suggestions/[id]/comments`: hanya boleh jika `author === userId` (`403` jika milik orang lain).
     - `GET /api/suggestions/export`: hanya mengekspor SS milik `{ author: userId }` (atau mengembalikan CSV khusus ide miliknya sendiri).
   - **Reviewer tanpa `canManageAllDepartments`** (punya `canManageSuggestions`, `!canManageAllDepartments`):
     - `GET /api/suggestions`: hanya non-Draft dengan `department: userDeptId` atau `{ author: userId }`.
     - `GET /api/suggestions/[id]`, `GET /api/suggestions/[id]/document`, `POST /api/suggestions/[id]/comments`: Draft tetap author-only; non-Draft hanya boleh jika `suggestion.department === userDeptId` atau `author === userId` (`403` jika departemen lain).
     - `PATCH /api/suggestions/[id]`: hanya boleh jika `suggestion.department === userDeptId` (`403`: `"Anda hanya dapat menilai suggestion dari departemen Anda sendiri."`).
     - `GET /api/suggestions/counts` & `GET /api/suggestions/export`: ter-scope ke `department: userDeptId` (plus ide sendiri di export).
   - **Admin / Cross-Dept Reviewer** (`canManageSuggestions && canManageAllDepartments`):
     - Melihat & menilai semua non-Draft lintas departemen (Draft tetap author-only).
   - **Cek Kemiripan Ide (`POST /api/suggestions/similar` & UI Form):**
     - Karena Proposer dibatasi ketat dari detail ide rekan lain, jika `POST /api/suggestions/similar` menemukan ide mirip milik orang lain yang tidak boleh diakses user, banner peringatan di form tetap menampilkan judul + skor kemiripan sebagai peringatan duplikat **tanpa link klik ke `/dashboard/suggestions/[id]`** (link hanya aktif jika user memang punya akses baca ke ide tersebut, mis. miliknya sendiri atau reviewer departemen terkait/admin).

2. **`PATCH /api/suggestions/[id]` (Keputusan & Catatan Reviewer):**
   - Terima `{ status, costImpact, assessment, reviewNote }`.
   - Untuk `status === "Rejected"` atau `status === "Revision"`: `reviewNote` wajib diisi (non-empty string, `400` jika kosong).
   - Untuk `status === "Approved"`: simpan `assessment` (termasuk `assessment.notes`), sinkronkan `reviewNote = assessment.notes?.trim() || reviewNote?.trim() || ""`.
   - Simpan `reviewedBy: actor.userId` dan `reviewedAt: new Date()`.
   - Sertakan ringkasan `reviewNote` di dalam pesan `Notification` ke author.

3. **Sinkronisasi `PointLog` & `revisionHistory` saat `PUT /api/suggestions/[id]`:**
   - `PUT` menyimpan `workType` dan mem-push `workType` ke `revisionHistory` saat `Revision -> Pending`.
   - **[Keputusan Desain]:** Jika pada `Revision -> Pending` pengaju mengubah `department`, `PUT` ikut memperbarui `PointLog.department` untuk log `Submission` milik suggestion tersebut agar statistik departemen tetap konsisten.

4. **Notifikasi Submit Baru (`POST /api/suggestions` & `PUT /api/suggestions/[id]` Draft→Pending):**
   - Hanya kirim notifikasi ke user yang role-nya memiliki `canManageSuggestions: true` **DAN** (`canManageAllDepartments: true` atau fallback `canManageSystem: true`, ATAU `user.department === suggestion.department`).

5. **Excel Document Export (`public/templates/FR.MI-001-26 Form Suggestion System.xlsx` & `app/api/suggestions/[id]/document/route.ts`):**
   - Modifikasi file `.xlsx` template untuk menambahkan pilihan `MORALE` di baris kategori (Row 7) dan label/sel `Office / Non-Office` di area header data pembuat/improvement.
   - Update `document/route.ts` untuk menandai `✓` pada kategori SQCDMPE yang sesuai (dan fallback aman untuk 3 kategori legacy), mengisi `workType` (`Office` / `Non-Office`), serta menuliskan `assessment.notes` / `reviewNote` ke area `"Komentar Penilai : "` (`J48` atau koordinat sel setelah penyesuaian template).

6. **Detail Page (`app/(dashboard)/dashboard/suggestions/[id]/page.tsx`):**
   - Tampilkan badge `workType` (`Office` / `Non-Office`) dan kategori `SQCDMPE` di metadata atas.
   - Tampilkan **Catatan Reviewer** (plus nama reviewer & waktu review) di kartu Detail Penilaian (saat `Approved`) dan di banner status (saat `Revision` atau `Rejected`).
   - Panel **Tinjauan Reviewer**: hanya aktif jika `canManageSuggestions && (canManageAllDepartments || isSameDepartment)`. Jika reviewer membuka SS departemennya sendiri, tersedia 3 tombol: **Setujui Ide** (modal rubrik + textarea **Catatan Reviewer**, di mana `Estimasi Penghematan (Rp)` muncul untuk kategori `Cost` maupun legacy `Cost Down...`), **Minta Revisi** (modal wajib isi catatan), dan **Tolak Ide** (modal wajib isi alasan penolakan, menggantikan `window.confirm`).

### 5.3 Form Pembuatan & Edit SS 1 Halaman + Upgrade UI

1. **Form 1 Halaman (`components/suggestions/SuggestionWizard.tsx` / komponen terstruktur dengan ekspor yang kompatibel):**
   - Tambahkan `workType: "Office" | "Non-Office" | ""` pada `SuggestionFormData` serta `buildSuggestionFormData` (`create/page.tsx`) dan `buildResubmitFormData` (`edit/page.tsx`).
   - Hilangkan 5-step wizard dan ubah menjadi **1 halaman layout 2-kolom responsif** (kolom utama berisi 4 section berurutan + sidebar kanan sticky di desktop sebagai ringkasan kelengkapan & aksi):
     - **Section 1: Informasi Dasar** — Judul Ide (+ `VoiceInputButton`), pilihan **Area Kerja (`Office` / `Non-Office`)**, **Departemen**, dan **Kategori Improvement (7 pill/card SQCDMPE)** dengan ikon & warna pembeda.
     - **Section 2: Masalah & Solusi** — Textarea Kondisi Saat Ini (`problem`) + Solusi (`solution`) dengan `VoiceInputButton`, counter live minimal 50 karakter, serta cek kemiripan ide otomatis (debounce) ketika judul/masalah memadai.
     - **Section 3: Dampak & Efisiensi Biaya (Opsional)** — Penjelasan dampak/penghematan & nominal (Rp).
     - **Section 4: Dokumentasi Foto (Opsional)** — Label **"Opsional"** yang eksplisit, upload `Foto Before`, `Foto After`, dan hingga 3 `Foto Pendukung` dengan kompresi otomatis client-side (`compressImageFile`) dan batas 5 MB.
     - **Sidebar / Footer Sticky:** Progress checklist kelengkapan field wajib (`Judul`, `Area Kerja`, `Kategori`, `Departemen`, `Masalah >= 50`, `Solusi >= 50`), status kuota bulanan, tombol **Simpan Draft** (mode `create`), dan **Kirim Usulan** / **Kirim Revisi**.
   - Tetap pertahankan `localStorage` draft mirror & resume prompt.
2. **UI Polish di Halaman Daftar & Antrian:**
   - `app/(dashboard)/dashboard/suggestions/page.tsx`: aktifkan search (ID, judul, nama, NIK), filter Departemen (berbasis API `/api/departments`), filter `Area (Office/Non-Office)`, filter Kategori (`7 SQCDMPE` + opsi `Kategori Lama`), dan filter Status; tampilkan badge `workType` & `SQCDMPE` di tabel.
   - `app/(dashboard)/dashboard/approvals/page.tsx`: aktifkan search, filter `Area (Office/Non-Office)`, dan filter Kategori `SQCDMPE`; tampilkan badge `workType` & `SQCDMPE`.

### 5.4 Rebuild Klasemen (Leaderboard)

1. **Aturan Perhitungan (`[Keputusan Desain]`):**
   - **Total Poin:** Penjumlahan `PointLog.points` dalam periode terpilih (mencakup `+5` Submission & `0-100` Approval, selaras dengan `User.personalPoints`). Jika filter `workType` atau `category` aktif, `PointLog` di-join dengan `Suggestion` sehingga hanya poin dari SS yang cocok yang dihitung.
   - **Metrik SS (`SS Approved / Total`, `Avg Skor`, `Total Cost Saving`):** Dihitung dari `Suggestion` dalam periode yang sama (filter `submittedAt || createdAt` untuk total pengajuan, dan status `Approved` untuk jumlah approved, rata-rata total skor assessment, serta total `costImpact`).
   - **Tingkat Partisipasi Departemen (`%`):** `(jumlah user unik di departemen yang mengajukan >= 1 non-Draft SS pada periode tersebut / total user terdaftar di departemen tersebut) * 100`.
   - **Entri 0 Poin:** Seluruh user / departemen tetap masuk daftar ranking lengkap (diurutkan berdasarkan `points` desc, lalu `approvedCount` desc, lalu `name` asc) sehingga `My Rank` dan tabel lengkap selalu terisi.

2. **API (`app/api/leaderboard/route.ts` & `app/api/leaderboard/users/route.ts`):**
   - Query params: `periodType` (`"month" | "quarter" | "year" | "all"`), `periodValue` (mis. `"2026-11"`, `"2026-Q4"`, `"2026"`), `department`, `workType` (`"all" | "Office" | "Non-Office"`), `category` (`"all"` | SQCDMPE | `"legacy"`), dan `search`.
   - Hitung peringkat periode sebelumnya (kecuali `all`) untuk mengembalikan `rankDelta` (`prevRank - currentRank`, atau `null`).
   - `/api/leaderboard/users` mengembalikan `{ entries, myRank, periodLabel }`, di mana tiap entry menyertakan `profilePicture`, `nik`, `department`, `points`, `approvedCount`, `totalSubmissions`, `avgScore`, `totalCostImpact`, `rank`, dan `rankDelta`.
   - `/api/leaderboard` mengembalikan `{ entries, periodLabel }` untuk departemen dengan `totalPoints`, `approvedCount`, `totalSubmissions`, `totalCostImpact`, `activeContributors`, `totalMembers`, `participationRate`, `topCategory`, `rank`, dan `rankDelta`.

3. **UI (`app/(dashboard)/dashboard/leaderboard/page.tsx`):**
   - Filter bar multi-dimensi (`Bulanan/Kuartalan/Tahunan/All-Time`, pemilih periode, `Office/Non-Office`, `SQCDMPE`, `Departemen`, dan search).
   - Kartu **Peringkat Saya (`My Rank`)** dengan posisi saat ini, selisih poin ke rank atasnya, dan badge perubahan peringkat.
   - Podium Top 3 (dengan `profilePicture`) + Tabel Ranking Lengkap (pagination client-side) untuk Tab **Top Innovators** dan **Top Departments**.

### 5.5 Rebuild Dashboard Utama per Role

1. **Penentuan Mode (`resolveDashboardView(permissions)`):**
   - `admin`: `canManageAllDepartments || canManageSystem`
   - `reviewer`: `canManageSuggestions && !canManageAllDepartments && !canManageSystem`
   - `proposer`: selain keduanya.
2. **Data Legacy di Chart & Breakdown (`[Keputusan Desain]`):**
   - Pada chart/breakdown kategori `SQCDMPE` dan `Office vs Non-Office`, seluruh SS non-Draft tetap terhitung 100%: kategori lama dikelompokkan ke bucket `"Kategori Lama"`, dan `workType` kosong dikelompokkan ke `"Belum Diisi"` (atau ditampilkan sebagai ringkasan terpisah bila > 0).
3. **API (`app/api/dashboard/stats/route.ts` & `app/api/analytics/route.ts`):**
   - Mengembalikan `viewMode`, `departmentName`, data umum (`announcements`, `recentNews`, metrik pribadi user + `quota` + `myAttentionItems` Draft/Revision lengkap dengan `reviewNote`), serta payload khusus role:
     - `reviewer`: `departmentSummary` (`pending`, `approvedThisMonth`, `approvalRate`, `totalCostImpact`, `workTypeBreakdown`), `pendingQueue` (5 pending terlama di departemennya), `departmentTrend` (6 bulan), `departmentCategories` (SQCDMPE), `departmentTopContributors` (top 5).
     - `admin`: `companySummary` (total SS, bulan ini, `pending`, `approvalRate`, `totalCostImpact`, `% partisipasi aktif`), `departmentComparison` (perbandingan SS, pending backlog, approved, cost saving per departemen), `workTypeBreakdown`, `companyTrend` (6 bulan Submitted vs Approved), `companyCategories` (SQCDMPE), `topDepartments`, `topUsers`.
4. **UI (`app/(dashboard)/dashboard/page.tsx` + `components/dashboard/`):**
   - `ProposerDashboard.tsx`, `ReviewerDashboard.tsx`, dan `AdminDashboard.tsx` dirender sesuai `viewMode` dari server/session, tetap menyertakan **Announcements** dan **Recent News** di tata letak yang proporsional.

---

## 6. What's Left to the Builder

Detail implementasi yang diserahkan ke builder saat menyusun implementation plan dan menulis kode:
- Penamaan file internal untuk komponen dashboard (`components/dashboard/...`), leaderboard, dan helper UI.
- Skema warna spesifik 7 kategori **SQCDMPE** dan palet Recharts agar kontras dan konsisten dengan `app/globals.css`.
- Pengaturan koordinat sel spesifik saat mengedit `public/templates/FR.MI-001-26 Form Suggestion System.xlsx` serta penyesuaian baris/kolom di `app/api/suggestions/[id]/document/route.ts`.
- Pagination / kontrol tabel client-side pada Leaderboard dan halaman Suggestions/Approvals.
- Penyusunan test/verifikasi (`tsc --noEmit`, `npm run build`, dan automated tests untuk scoping permission, leaderboard aggregation, dan form validation).
