# 07 · Deployment dan migrasi

## Tentukan jenis rilis

| Perubahan | Cara menerapkan | Tidak otomatis ikut berubah |
| --- | --- | --- |
| HTML, CSS, JS, aset | Commit/PR lalu terbitkan melalui GitHub Pages | SQL, Function, isi database. |
| Kode `editor-management` | Deploy Edge Function ke proyek yang benar | Berkas frontend dan schema. |
| Tabel, constraint, RLS, RPC | Jalankan SQL yang telah direview pada database tujuan | Frontend dan Function. |
| Materi/soal melalui editor | Simpan ke backend aktif | Commit Git, salinan laptop, backup lama. |

Saat pemeriksaan awal, branch kerja/rilis adalah `main` dan layanan memakai GitHub Pages. Pengelola baru harus mengecek **Settings → Pages** serta workflow/deployment yang aktif. Repository tidak menyimpan workflow aplikasi kustom di `.github/workflows/` pada baseline dokumentasi; jangan menyimpulkan semua pengujian lokal dijalankan otomatis oleh Pages.

## Rilis frontend

1. Identifikasi file yang berubah dan apakah ada kebutuhan backend.
2. Gunakan branch kerja, uji lokal dengan data demo, dan jalankan `npm run check`.
3. Review diff, file publik, dan pasangan versi schema/Function jika terkait.
4. Merge ke branch yang dipakai Pages sesuai aturan repository.
5. Tunggu status build/deployment sukses; push sukses belum berarti situs selesai diterbitkan.
6. Periksa beranda, daftar, halaman isi dengan akun uji, editor/preview, gambar, rumus, dan mobile.

Frontend memakai parameter versi seperti `style.css?v=...` dan `site.js?v=...`. Jika mengubah aset bersama, perbarui versi pada seluruh entry point yang memuatnya, termasuk HTML akun, preview, dan jalur kompatibilitas yang terkait. Server lokal memakai cache aset; jangan menganggap refresh biasa selalu mengambil berkas baru.

## Edge Function

Review [kode Function](../supabase/functions/editor-management/index.ts), khususnya validasi token, role, pending, scope, serta kompensasi saat gagal. Pastikan database memiliki kolom/fungsi yang diperlukan sebelum Function baru dipakai UI.

Pola perintah CLI, dengan placeholder yang harus diganti oleh pemegang akses:

```sh
supabase functions deploy editor-management --project-ref <PROJECT_REF>
```

CLI dan autentikasinya dipersiapkan melalui alur privat. Jangan menaruh token login atau nilai secret di skrip repository. Proyek ini belum menyertakan konfigurasi gateway Function (`supabase/config.toml`/JSONC); verifikasi pengaturan deploy yang dipakai pemilik layanan. Jangan mengubah verifikasi gateway hanya untuk menghilangkan 401 tanpa memeriksa model autentikasi.

Function saat ini memverifikasi pengguna dan izin di handler. Perubahan gateway tetap harus diuji bersama jenis signing key/token proyek dan pemanggilan frontend. Rujuk [panduan deployment resmi](https://supabase.com/docs/guides/functions/deploy) untuk opsi CLI/config yang berlaku saat pelaksanaan.

Perhatikan origin: Function mengizinkan origin GitHub Pages yang tertulis di kode dan `http://localhost` dengan port opsional. `http://127.0.0.1` belum termasuk allowlist Function. Ini tidak mengganggu `start:local` yang tidak memakai Function, tetapi dapat memengaruhi pengujian frontend lokal yang terhubung online. Penggantian domain perlu review allowlist, redirect Auth, base URL HTML, dan normalisasi path statis di `catalog.js`.

## Instalasi Supabase baru

1. Siapkan proyek terpisah dan inventaris kepemilikan melalui akun organisasi yang sesuai.
2. Jalankan [setup.sql](../supabase/setup.sql) pada database baru. Script mencakup schema dasar terbaru, Sampah, purge, serta navigasi.
3. Buat/undang akun pengelola lewat Auth. Tetapkan satu superadmin menggunakan identitas akun dari proyek tersebut melalui akses database sah. Jangan menyalin akun/UUID dari proyek lain.
4. Konfigurasikan redirect Auth ke halaman `pages/admin/accept.html` pada domain tujuan. Nonaktifkan pendaftaran bebas jika model akses mengharuskan undangan/pembuatan pengelola.
5. Deploy Function dengan konfigurasi server yang benar.
6. Isi `assets/supabase-config.json` dengan URL dan publishable key proyek tujuan; dokumentasi ini sengaja tidak memuat nilainya.
7. Siapkan konten melalui editor. Setup schema tidak otomatis menyalin beranda/materi produksi. Gunakan demo bila sedang menyiapkan staging.
8. Uji matriks akses, aktivasi/recovery, baca/simpan, gambar, Sampah, dan navigasi sebelum mengundang pengguna.

`setup.sql` ditujukan untuk instalasi baru dan mengandung `CREATE POLICY` yang tidak semuanya idempotent. Jangan menjalankan ulang seluruh file pada database produksi sebagai cara umum memperbaiki error.

## Inventaris migrasi

Tabel ini adalah peta kebutuhan, **bukan daftar yang harus dijalankan semuanya atau urutan alfabetis**.

| Berkas SQL | Tujuan | Prasyarat/perhatian |
| --- | --- | --- |
| `upgrade-superadmin.sql` | Role superadmin dan aturan terkait pada instalasi lama. | Periksa schema role yang sudah ada. |
| `upgrade-pending-admins.sql` | Status pending/aktif pada model lama. | Sebelum migrasi hierarki role. |
| `upgrade-role-hierarchy.sql` | Lima role, rank, dan kebijakan akses. | Setelah pending; beberapa definisi masih menggambarkan ID PU lama. |
| `upgrade-teacher-content-access.sql` | Teacher tidak boleh menulis konten/unggah gambar. | Setelah hierarki; jangan mengembalikan kebijakan lama sesudahnya. |
| `upgrade-public-indexes.sql` | Ringkasan/daftar publik pada struktur lama. | Jangan diterapkan sesudah migrasi multi-subtes/prefix sebagai skrip perbaikan umum. |
| `upgrade-multi-subtests.sql` | Perluasan ID, constraint, RPC untuk tujuh subtes. | Sebelum prefix PU; tidak memindahkan isi konten. |
| `upgrade-user-full-name.sql` | Kolom/constraint nama lengkap. | Periksa tabel membership dan kebutuhan user. |
| `upgrade-account-ownership.sql` | `created_by` dan index. | Sebelum Function yang memakai scope pembuat. |
| `upgrade-page-trash.sql` | `deleted_at`, trigger pembersihan root `number`, RLS/RPC Sampah. | Sebelum purge; definisi lama perlu dilanjutkan prefix jika PU sudah berganti. |
| `upgrade-page-purge.sql` | RPC hapus permanen dari Sampah. | Setelah Sampah, sebelum prefix PU. |
| `upgrade-navigation-visibility.sql` | Tabel/RLS visibilitas tab. | Setelah hierarki role; rank admin minimal 4 untuk menulis. |
| `upgrade-pu-prefix.sql` | Migrasi ID PU menjadi `pu/...`, constraint, RPC/RLS terkait. | Setelah multi-subtes dan purge; hentikan sementara edit PU dan periksa konflik ID. |
| `upgrade-pu-static-paths.sql` | Mengubah referensi URL gambar/jalur statis lama di JSON. | Setelah prefix; membuat backup privat dalam schema `migration_backups`. |
| `seed-dummy-subtests.sql` | Membuat contoh lima halaman/kategori untuk enam subtes. | Opsional untuk lingkungan demo; jangan jalankan di produksi tanpa tujuan konten yang jelas. |

Script seed lama `seed-missing-pages.sql` sudah diarsipkan di luar repository karena memakai ID sebelum migrasi. Jangan menggunakannya sebagai pemulihan konten baru. Detail transisi PU historis tersedia pada [README root](../README.md); peta di atas tidak menggantikan pembacaan SQL yang akan dijalankan.

## Prosedur migrasi database yang sudah berjalan

1. Periksa schema, fungsi, RLS, ID, serta catatan migrasi yang benar-benar sudah diterapkan.
2. Siapkan backup database dan objek Storage yang dapat dipulihkan, sesuai jenis perubahan.
3. Uji rencana pada staging/salinan yang diotorisasi; gunakan data yang telah disamarkan bila perlu.
4. Tentukan urutan kompatibilitas frontend/Function/SQL dan jendela penghentian edit.
5. Review SQL. Jangan menjalankan file yang mengembalikan definisi fungsi lama setelah migrasi baru.
6. Eksekusi melalui akses pengelola yang sah. Simpan nama script, versi kode, waktu, hasil, dan referensi backup dalam catatan internal.
7. Verifikasi ID/jumlah aktif/Sampah, akses publik/anggota/editor, gambar, dan operasi yang terkait.

Migrasi prefix mendeteksi ID lama dan baru yang bertabrakan lalu membatalkan transaksi. Jangan menghapus salah satu baris secara otomatis untuk mengatasi konflik; cadangkan dan bandingkan kontennya. Jika sesi SQL tertinggal dalam transaksi gagal, selesaikan transaksi sesuai alat database sebelum mencoba ulang.

Repository belum memiliki migration runner/ledger otomatis. Tambahkan pencatatan bila pengembangan makin ramai. Daftar script yang tersedia tidak menjelaskan urutan yang telah dijalankan pada produksi.

## Rollback

| Masalah | Langkah pemulihan |
| --- | --- |
| Rilis frontend gagal | Revert commit yang relevan melalui alur Git biasa, deploy ulang, cek cache. |
| Function baru bermasalah | Deploy kembali versi Function yang kompatibel dengan schema saat ini. |
| Perubahan schema/data salah | Gunakan forward fix atau pemulihan terencana dari backup; jangan menganggap revert Git membatalkan SQL. |
| Materi tertimpa | Pulihkan konten dari cadangan data/ekspor yang benar, bukan dari branch kode lama. |

Sebelum rollback gabungan, identifikasi pasangan frontend–Function–schema yang masih kompatibel. Catat dampak perubahan data sejak backup supaya pemulihan tidak diam-diam menghilangkan suntingan pengguna yang lebih baru.

## Rilis slug judul dan pembahasan per role

Untuk database yang sudah memakai prefix PU, jalankan [upgrade-title-pages-review.sql](../supabase/upgrade-title-pages-review.sql) **sebelum** menerbitkan frontend terkait. Skrip transaksional ini mengubah ID `page-*` aktif maupun Sampah menjadi slug judul, menangani judul yang sama, membuat alias yang ikut terhapus saat purge, memperbarui daftar/Sampah/purge, serta memasang RPC `get_page` dan `save_page` dan pembatasan akses JSON. URL gambar tidak diubah. `setup.sql` telah mencakup perubahan ini untuk instalasi baru. Jangan menerapkan ulang migrasi RLS/RPC lama setelah migrasi ini.

Skrip juga membersihkan snapshot halaman yang telah di-purge dari `migration_backups.pu_assets_before_20261208`, bila tabel tersebut ada. Ia tidak menghapus halaman aktif/Sampah. Tidak ada tabel riwayat revisi aplikasi; snapshot migrasi, gambar Storage, dan backup layanan merupakan penyimpanan berbeda. Purge tidak menjanjikan pemusnahan seketika dari backup eksternal/PITR yang diatur penyedia layanan.

Untuk konten lokal, hentikan server lalu jalankan `npm run migrate:titles` dan mulai ulang server. Isi JSON dipindahkan ke folder slug dan peta ID disimpan privat di `.data/page-aliases.json`; gambar tetap di lokasi semula. Proses dapat dijalankan ulang dan memulihkan perpindahan bila terjadi kegagalan penulisan. Jangan menjalankan skrip ini bersamaan dengan editor lokal.

Validasi kode dengan `npm run check`; uji SQL secara terisolasi dengan `npm run check:database` (PGlite/PostgreSQL, tanpa koneksi produksi). Uji SQL mencakup migrasi ulang, judul duplikat, alias, lima role, penolakan baca tabel langsung, pengaturan teacher admin, dan pembersihan snapshot saat purge. Verifikasi produksi tetap memerlukan akses sah ke proyek Supabase tujuan.

### Catatan penerapan produksi · 10 Desember 2026

`upgrade-title-pages-review.sql` telah dijalankan melalui SQL Editor pada proyek yang ditetapkan di konfigurasi situs. Pemeriksaan sebelum/sesudah: 137 halaman (136 aktif, 1 Sampah); sidik isi dan status penghapusan identik (`44e1ae68feec07097fa7a2597599c3eb`). Sebanyak 132 ID nomor diubah menjadi slug dan 132 alias dibuat; ID nomor pada tabel halaman menjadi 0. Alias `pu/materi/page-20` menunjuk ke `pu/materi/silogisme-kategoris`. Snapshot migrasi berkurang dari 154 menjadi 135 baris setelah 19 salinan halaman terhapus permanen dibersihkan; snapshot konten yatim menjadi 0. Tidak ada halaman aktif/Sampah yang dihapus oleh migrasi.

## Hapus langsung permanen

Jalankan [upgrade-direct-page-delete.sql](../supabase/upgrade-direct-page-delete.sql) setelah migrasi slug/judul dan sebelum frontend hapus langsung. Migrasi mengganti `purge_page` agar menerima laman aktif dan arsip lama dengan perlindungan role/halaman sistem yang sama. Penghapusan konten, alias, referensi urutan kategori, dan snapshot migrasi berjalan dalam satu transaksi. Tidak ada data laman yang dihapus saat migrasi dipasang. UI arsip lama sudah dihilangkan; alur editor hanya hapus langsung dengan konfirmasi.

Verifikasi dengan `npm run check` dan `npm run check:database`. Tes database memakai PostgreSQL lokal terisolasi, mencakup role yang diizinkan/ditolak, laman sistem, laman aktif/arsip, alias, urutan, dan cadangan migrasi. Jangan menguji dengan menghapus konten produksi.


Untuk editor soal berformat, jalankan [upgrade-rich-question-review.sql](../supabase/upgrade-rich-question-review.sql) sebelum deploy frontend. Migrasi ini memperluas penyaringan `get_page` agar metadata format pembahasan tidak dikirim kepada role yang tidak diizinkan. Migrasi tidak mengubah isi laman dan aman dijalankan ulang; jalankan uji `npm run check:database` serta verifikasi fungsi produksi sebelum menerbitkan.
