# 08 · Maintenance, backup, dan pemulihan

## Prinsip operasional

Pengelola harus dapat menjawab: kode apa yang diterbitkan, backend mana yang dipakai, SQL apa yang telah diterapkan, siapa yang memegang akses layanan, dan dari cadangan mana sistem dapat dipulihkan. Catatan rahasia disimpan terpisah; repository hanya memuat prosedurnya.

Jadwal berikut adalah **rekomendasi kerja**, bukan automation/monitoring yang sudah aktif. Sesuaikan dengan banyaknya pengguna dan frekuensi penyuntingan.

| Waktu | Pemeriksaan | Bukti yang disimpan |
| --- | --- | --- |
| Setelah setiap rilis | Build/deploy sukses, beranda, daftar, login, isi, gambar, rumus, preview, dan mobile. | Commit, hasil tes, status deploy, ringkasan tanpa identitas pengguna. |
| Sebelum SQL/pemindahan data | Backup yang relevan, rencana kompatibilitas dan rollback. | Referensi backup privat dan rencana perubahan. |
| Mingguan saat aktif | Error frontend/Function, kapasitas layanan, email recovery, laporan konten. | Rekap kejadian yang sudah direduksi datanya. |
| Bulanan | Akses pengelola, akun tanpa membership/pembuat, dependency/runtime, tautan/gambar. | Daftar tindakan di sistem internal. |
| Berkala dan sebelum serah terima | Latihan restore staging, inventaris kepemilikan/billing/domain, akses cadangan. | Hasil latihan dan waktu pemulihan. |

## Apa yang perlu dicadangkan

| Komponen | Sumber | Mengapa terpisah |
| --- | --- | --- |
| Kode, SQL, contoh, dokumentasi | Repository dan riwayat Git | Tidak mencakup data runtime. |
| `public.pages` termasuk Sampah | Backup database/ekspor berakses sah | Berisi konten aktual dan `deleted_at`; commit tidak mencadangkannya. |
| `public.editors`, navigasi, relasi Auth | Backup yang mendukung komponen terkait | Dibutuhkan untuk pemulihan akses dan cakupan pembuat. |
| Objek Storage | Salinan file beserta nama/path/metadata yang diperlukan | Backup database tidak menyertakan isi objek Storage. |
| Pengaturan Auth, email, Function, domain dan akses layanan | Inventaris internal dan secret manager | Tidak semuanya direpresentasikan source code. |
| Data uji lokal penting | JSON lokal, gambar, `.data` bila perlu | Hanya untuk pemulihan lingkungan lokal; bukan backup online terbaru. |

Supabase menjelaskan bahwa backup database tidak menyertakan berkas objek Storage; cakupan, retensi, dan opsi restore bergantung layanan yang digunakan. Verifikasi fasilitas proyek melalui [panduan backup resmi](https://supabase.com/docs/guides/platform/backups) saat menyusun prosedur aktual.

Mencadangkan `public.editors` saja tidak cukup untuk membuat ulang identitas Auth. ID membership mengacu ke `auth.users`. Bila memulihkan ke proyek baru, rencanakan pemulihan Auth yang didukung dan penyesuaian relasi, bukan membuat user baru secara acak lalu mengimpor UUID lama.

## Standar cadangan

1. Simpan di luar repository publik dengan kontrol akses dan enkripsi yang sesuai.
2. Catat waktu, sumber, cakupan, metode, versi aplikasi, jumlah objek/baris, dan checksum bila tersedia.
3. Bedakan backup lokal lama, ekspor konten online, backup database lengkap, serta salinan Storage.
4. Uji bahwa arsip dapat dibaca/diekstrak dan lakukan latihan pemulihan, bukan hanya melihat ukuran file.
5. Tetapkan retensi dan pemilik cadangan; jangan membuat kebijakan hapus otomatis tanpa persetujuan pengelola.
6. Simpan petunjuk membuka backup melalui saluran terpisah dari rahasia pembukanya.

Cadangan pembersihan 9 Desember 2026 berada pada folder eksternal bernama `Cadangan_Bahan_Ajar_UTBK` di komputer pengelola saat itu. Ada arsip 154 JSON lokal dan arsip file lama proyek. Ini catatan historis, bukan jaminan bahwa lokasi tersebut tersedia pada komputer baru atau bahwa isinya sama dengan produksi saat ini. Akses/lokasi tepatnya harus diserahterimakan privat.

## Latihan pemulihan ke lingkungan terpisah

1. Tentukan tujuan latihan dan hasil yang ingin dibuktikan, misalnya satu halaman pulih atau layanan penuh pulih.
2. Gunakan proyek/checkout uji, bukan menimpa produksi untuk mencoba.
3. Pulihkan schema/data melalui prosedur layanan yang sesuai; pulihkan objek Storage terpisah.
4. Verifikasi relasi Auth–membership, satu superadmin, role/status/cakupan, navigasi, dan data Sampah.
5. Pastikan konfigurasi frontend, origin Function, dan redirect Auth menunjuk ke lingkungan uji.
6. Buka halaman dengan berbagai role, cek gambar/rumus, dan simpan konten demo untuk menguji jalur tulis.
7. Bandingkan jumlah/ID dan checksum contoh dengan manifest backup. Catat data yang tidak tercakup dan waktu yang diperlukan.
8. Hapus data latihan sesuai kebijakan setelah hasil diterima; jangan membagikan dump atau kredensial latihan.

Restore data lama dapat membuang perubahan setelah waktu backup. Catat dan rekonsiliasi perubahan tersebut sebelum mempertimbangkan restore produksi.

## Pemulihan satu halaman

Jika halaman hanya berada di Sampah, gunakan pemulihan editor. Jika isi tertimpa atau dipurge, cari versi di backup konten/database yang benar. Ekstrak hanya data yang dibutuhkan ke lingkungan aman, bandingkan ID dan kategori, lalu lakukan impor/review/Simpan dengan pengelola berwenang. Periksa URL gambar; memulihkan JSON tidak otomatis memulihkan objek gambar yang telah hilang.

File JSON lokal yang lama tidak boleh dianggap versi online terakhir. Jangan mengimpor seluruh arsip hanya karena satu halaman bermasalah.

## Respons insiden

| Tahap | Tindakan |
| --- | --- |
| Identifikasi | Bedakan gangguan kode, Auth, database, Storage, email, dan salah mode lokal. |
| Batasi dampak | Hentikan operasi edit/migrasi yang memperburuk kondisi; jangan menghapus data sebagai percobaan. |
| Simpan bukti | Catat waktu, route, commit, status HTTP, dan pesan error yang sudah disamarkan. |
| Pulihkan | Terapkan rollback/forward fix atau restore yang sesuai komponen. |
| Verifikasi | Uji jalur terdampak dan akses role lain, bukan hanya akun pengelola. |
| Tindak lanjut | Catat penyebab, durasi, data terdampak, dan pencegahan. |

Jangan meminta pengguna mengirim sandi atau session token untuk debugging. Bila ada indikasi kebocoran kredensial, ikuti [prosedur keamanan](06-akun-dan-keamanan.md).

## Pembersihan berkas berikutnya

Periksa referensi HTML/CSS/import, tes, route kompatibilitas, dan URL yang tersimpan di konten online. Backup kandidat, verifikasi checksum, hapus secara terarah, jalankan tes, lalu cek deployment. Jangan memakai jumlah referensi di source saja untuk menghapus gambar: JSON database dapat menjadi satu-satunya pemakai gambar tersebut.

`node_modules` dapat dibuat ulang dari lockfile tetapi tetap dibutuhkan oleh lingkungan pengembangan. `.data` menyimpan akun/pengaturan lokal. Folder kosong halaman dapat dipertahankan untuk pekerjaan lokal; tidak perlu membuat data dummy baru hanya agar semua folder terisi.
