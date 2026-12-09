# 01 · Arsitektur dan sumber data

## Tujuan aplikasi

Website menyediakan materi, contoh soal, dan latihan untuk tujuh subtes UTBK. Pengelola mengedit konten melalui panel admin. Pengguna membaca materi setelah masuk sesuai izin. Halaman beranda dan daftar kategori dapat dibaca tanpa login.

Tujuh ID subtes berasal dari [catalog.js](../assets/js/catalog.js): `pu`, `ppu`, `pbm`, `pk`, `lbi`, `lbe`, dan `pm`. Kategori yang digunakan adalah `materi`, `contoh-soal`, dan `latihan-soal`.

## Komponen

| Komponen | Tugas | Kode utama |
| --- | --- | --- |
| GitHub Pages | Menyajikan berkas website statis. Tidak menjalankan server Node atau SQL. | HTML, `assets/`, `pages/`, `404.html` |
| Browser siswa | Memuat data, merender konten, menjalankan navigasi dan kuis. | `catalog.js`, `online.js`, `formatting.js`, `site.js` |
| Browser editor | Menyunting draf JSON, memvalidasi, membuat preview, lalu menyimpan. | `pages/admin/` |
| Supabase Database | Konten, keanggotaan/role, preferensi navigasi, dan pembatasan akses. | `supabase/*.sql` |
| Supabase Auth | Identitas akun dan sesi online. | Dipanggil melalui `online.js` dan halaman akun |
| Supabase Storage | Gambar yang diunggah online. | Bucket `materi-images` |
| Edge Function | Operasi pengelolaan akun dengan kredensial server. | `supabase/functions/editor-management/index.ts` |
| Server Node lokal | Menyajikan aset, API akun/data lokal, dan mode uji terpisah. | `server.mjs`, `scripts/start-local.mjs` |

Tidak ada React, bundler, atau proses build frontend di `package.json`. Paket npm utama adalah KaTeX; salinan browsernya telah disimpan di `assets/vendor/katex/`. Browser frontend memakai `fetch` langsung, sedangkan Edge Function memakai `supabase-js` pada runtime Deno.

## Sumber kebenaran data

| Jenis data | Online | Mode uji lokal | Ikut Git? |
| --- | --- | --- | --- |
| Kode/tampilan | Berkas hasil deployment | Berkas di folder proyek | Ya |
| Isi halaman | `public.pages.content` | `pages/<id>/file.json` | JSON konten lokal diabaikan |
| Gambar | Storage, atau URL gambar statis yang masih dirujuk | Folder gambar halaman | Gambar statis yang tracked: ya |
| Akun | Supabase Auth + `public.editors` | `.data/admin-users.json` | Tidak untuk akun lokal |
| Navigasi tab | `public.subtest_navigation` | `.data/navigation-<subtes>.json` | Tidak untuk pengaturan lokal |
| Sampah halaman | `pages.deleted_at` | `.data/deleted-pages/<id>/file.json` | Tidak untuk data lokal |

**Clone/pull Git tidak mengunduh database, Storage, atau akun produksi.** Backup kode saja tidak cukup untuk memulihkan keseluruhan layanan.

## Alur membaca online

```mermaid
sequenceDiagram
    participant U as Browser
    participant G as GitHub Pages
    participant A as Supabase Auth
    participant D as Database dan RLS
    participant S as Storage
    U->>G: Minta HTML, CSS, JavaScript
    U->>G: Baca konfigurasi Supabase publik
    opt Halaman memerlukan akun
        U->>A: Periksa sesi pengguna
    end
    U->>D: Minta konten atau ringkasan dengan izin pengguna
    D-->>U: Data yang diizinkan RLS
    U->>S: Muat gambar jika URL mengarah ke Storage
    U->>U: Render teks, tabel, rumus, dan interaksi
```

Gambar yang memakai path `pages/.../images/...` dimuat dari website statis, bukan otomatis dipindahkan ke Storage. Jangan menghapus gambar repository hanya karena teks materinya berada di Supabase.

## Alur menyimpan editor

```mermaid
flowchart LR
    A[Form Visual / Markdown / JSON] --> B[Draf dalam memori browser]
    B --> P[Preview tanpa menyimpan]
    B --> C[Validasi saat Simpan]
    C --> M{Backend yang aktif}
    M -->|Supabase dikonfigurasi| D[Upsert konten ke public.pages]
    M -->|Mode lokal| E[PUT API Node lalu tulis file.json]
```

Simpan online tidak membuat commit. Push kode tidak mengimpor JSON laptop ke database. Impor JSON memperbarui draf editor terlebih dahulu; tombol **Simpan perubahan** yang memperbarui backend.

## Dua cara menjalankan server di laptop

| Perintah | Perilaku |
| --- | --- |
| `npm run start:local` | Memaksa `NALAR_LOCAL_CONTENT=1`, mengikat server ke `127.0.0.1`, dan menyajikan konfigurasi Supabase kosong kepada browser. Membaca dan menyimpan data lokal. |
| `npm start` | Menyajikan konfigurasi asli. Jika konfigurasi Supabase valid, browser menggunakan Supabase tersebut walaupun URL website adalah localhost. |

Pemilihan backend oleh browser bergantung pada hasil `contentStore.config()`, bukan sekadar hostname. Ketika konfigurasi online valid tetapi permintaan Supabase gagal, kode tidak diam-diam membaca `file.json` lama. Jika konfigurasi tidak valid/kosong, jalur data lokal yang dipakai; kegagalan mengambil berkas konfigurasi karena gangguan jaringan juga dapat membuat boot gagal.

Muat ulang tab setelah mengganti mode. Konfigurasi disimpan dalam promise selama halaman browser masih hidup. Data/sesi online dan sesi lokal merupakan dua sistem yang berbeda.

## Batas deployment

Ada tiga hasil kerja terpisah: rilis frontend ke Pages, deployment Edge Function, dan penerapan SQL. Menerbitkan salah satunya tidak otomatis memperbarui dua lainnya. Hubungan versinya harus dicatat saat rilis; lihat [panduan deployment](07-deployment-dan-migrasi.md).
