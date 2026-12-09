# Dokumentasi pengembangan dan serah terima

Dokumentasi ini menjelaskan proyek **Brain Academy · Bahan Ajar UTBK** untuk pengelola, contributor, dan penerus proyek. Mulai dari gambaran umum, jalankan contoh lokal, lalu baca bagian teknis sesuai pekerjaan yang akan dilakukan.

Dasar pemeriksaan: kode pada commit `5d58b7c`, 9 Desember 2026. Perilaku yang dijelaskan berasal dari repository; pengaturan akun layanan dan keadaan database produksi harus diverifikasi oleh pemegang akses. Dokumen ini tidak menyimpan kredensial, daftar akun, hasil ekspor database, atau materi pembelajaran privat.

## Pilih jalur membaca

| Pembaca | Urutan yang disarankan |
| --- | --- |
| Pemilik/pengelola nonteknis | 01 → 08 → 09 → 11 |
| Contributor baru | 01 → 03 → 02 → 04 → 10 |
| Pengembang backend/akses akun | 05 → 06 → 07 → 12 |
| Pengelola rilis dan insiden | 07 → 08 → 09 |
| Penerima serah terima | 11, kemudian seluruh dokumen sesuai tanggung jawab |

## Daftar dokumen

| Dokumen | Isinya |
| --- | --- |
| [01 · Arsitektur dan sumber data](01-arsitektur.md) | Komponen sistem, tiga sumber penyimpanan, diagram baca/simpan, serta aturan lokal versus online. |
| [02 · Peta kode dan alur eksekusi](02-peta-kode.md) | Titik masuk HTML, fungsi utama, urutan skrip, state editor, preview, dan lokasi perubahan fitur. |
| [03 · Menjalankan pengembangan lokal](03-pengembangan-lokal.md) | Clone baru, dependensi, contoh publik, akun lokal, variabel lingkungan, dan pemeriksaan mode. |
| [04 · Kontrak konten dan editor](04-konten-dan-editor.md) | ID halaman, JSON, blok materi, soal, format teks, gambar, impor, serta Sampah. |
| [05 · Database dan API](05-database-dan-api.md) | Tabel, RLS, RPC, API lokal, layanan Supabase, dan Edge Function. |
| [06 · Akun, akses, dan keamanan](06-akun-dan-keamanan.md) | Role, cakupan pengelolaan, sesi, aktivasi, klasifikasi rahasia, dan batas keamanan. |
| [07 · Deployment dan migrasi](07-deployment-dan-migrasi.md) | Tiga jenis rilis, instalasi baru, inventaris SQL, dependensi migrasi, dan rollback. |
| [08 · Maintenance, backup, dan pemulihan](08-maintenance-dan-backup.md) | Rutinitas yang disarankan, cakupan cadangan, latihan restore, dan penanganan insiden. |
| [09 · Troubleshooting](09-troubleshooting.md) | Gejala, cara membedakan penyebab, langkah pemeriksaan, serta hasil yang diharapkan. |
| [10 · Kontribusi dan pengujian](10-kontribusi-dan-pengujian.md) | Cara bekerja dengan Git, standar perubahan, peta pengujian, dan checklist review. |
| [11 · Serah terima proyek](11-serah-terima.md) | Inventaris kepemilikan, transfer akses terpisah, demonstrasi kemampuan, dan template penerimaan. |
| [12 · Keputusan dan batasan sistem](12-keputusan-dan-batasan.md) | Alasan desain, keterbatasan yang diketahui, serta prioritas pengembangan berikutnya. |
| [Contoh konten publik](contoh/README.md) | Empat JSON buatan untuk mencoba beranda, materi, contoh soal, dan latihan; bukan salinan konten produksi. |

## Istilah singkat

| Istilah | Arti dalam proyek ini |
| --- | --- |
| Frontend | HTML, CSS, dan JavaScript yang dijalankan browser. |
| Backend | Layanan yang menyimpan data atau memeriksa izin: Supabase online atau server Node lokal. |
| Repository | Riwayat kode di Git; tidak mencakup seluruh data website. |
| Commit / push | Mencatat perubahan kode / mengirim catatan tersebut ke repository remote. |
| Deployment | Menerbitkan kode agar dipakai layanan online. |
| Database | Penyimpanan terstruktur, termasuk JSON konten halaman. |
| Storage | Penyimpanan berkas gambar, terpisah dari isi JSON. |
| RLS | Aturan akses per baris data yang dijalankan database. |
| Migration | Perubahan struktur, fungsi, atau kebijakan database melalui SQL. |
| Fixture/demo | Data buatan untuk pengujian, aman dibagikan. |
| Production | Website dan data nyata yang digunakan pengguna. |

## Cara menjaga dokumentasi tetap benar

1. Ubah dokumen bersama perubahan kode yang memengaruhi alur, schema, izin, atau operasi.
2. Jelaskan perilaku yang sudah tersedia terpisah dari usulan pengembangan.
3. Periksa nama fungsi, tautan file, contoh JSON, dan perintah setelah penyuntingan.
4. Pakai contoh buatan. Jangan menempelkan log login, token, screenshot berisi identitas pengguna, atau ekspor produksi.
5. Catat perubahan operasional layanan pada catatan internal yang berakses terbatas; simpan panduan umumnya di repository.

Folder ini adalah bagian repository dan dapat terbaca publik ketika diterbitkan. Berkas Markdown bisa dibaca di GitHub/editor; server Node proyek tidak menyediakan route khusus untuk `/docs/`.

## Validasi saat penyusunan

Pada 9 Desember 2026, paket ini diperiksa sebagai berikut:

- Tautan berkas lokal dan pasangan pembatas blok kode diperiksa; tidak ada tautan berkas yang putus.
- Empat JSON demo diuji dengan validator editor dan server, serta fungsi renderer masing-masing kategori. Round-trip Markdown contoh materi mempertahankan struktur bagiannya.
- `npm run check` lulus dengan 79 pengujian pada runtime pemeriksaan Node 20.5.0. Ini pemeriksaan source yang tersedia, bukan sertifikasi bahwa instalasi dependency tree mendukung Node 20; lockfile mensyaratkan >=22.12.0 dan instalasi pada LTS yang didukung tetap perlu diverifikasi di lingkungan contributor/CI.
- Isi `docs/` dan README root diperiksa terhadap pola token/private key, nilai konfigurasi proyek yang sebenarnya, literal sandi bawaan, serta path home pribadi; tidak ditemukan nilai tersebut. Contoh dibuat khusus, bukan diambil dari database atau file akun.

Pemeriksaan dokumentasi ini bukan audit keseluruhan histori Git atau sertifikasi keamanan layanan produksi. Pengaturan layanan, kepemilikan, dan ledger migrasi tetap perlu diverifikasi pada saat maintenance/serah terima.
