# 11 · Serah terima proyek

## Hasil yang ingin dicapai

Penerima proyek dapat menjalankan contoh lokal dari clone baru, menjelaskan alur kode/data, merilis perubahan kecil, menangani gangguan umum, dan memulihkan data menggunakan prosedur yang sudah diuji. Ia juga memiliki akses layanan yang diberikan secara sah, tanpa mengandalkan akun pribadi pemilik sebelumnya.

Dokumentasi publik menjelaskan **jenis akses dan prosedur**. Identitas pengelola, kontak pribadi, ID proyek operasional, kredensial, kode recovery, billing, dan lokasi cadangan privat disimpan pada inventaris internal terpisah.

## Paket yang diserahterimakan

| Paket | Yang harus tersedia | Cara penyerahan |
| --- | --- | --- |
| Kode | Repository, branch rilis, commit terakhir yang diterbitkan, isu yang belum selesai. | Akses repository dengan role yang sesuai. |
| Dokumentasi | Folder `docs/`, README, catatan rilis/migrasi, keputusan teknis. | Repository. |
| Lingkungan lokal | Versi Node/npm, langkah bootstrap, demo publik, cara memilih backend. | Dokumen 03 dan demonstrasi. |
| Supabase | Kepemilikan organisasi/proyek, Auth, Database, Storage, Function. | Undangan/transfer melalui pengaturan layanan yang sah. |
| Hosting/domain | GitHub Pages, domain/DNS bila ada, sertifikat/pengaturan redirect. | Akses organisasi/penyedia terkait. |
| Email | Pemilik layanan SMTP, pengaturan pengirim, akses log dan pemulihan. | Sistem internal dan secret manager. |
| Cadangan | Cakupan, lokasi, retensi, manifest, metode membuka dan hasil uji restore. | Penyimpanan privat terkontrol. |
| Operasi | Penanggung jawab, jalur eskalasi, jadwal maintenance, biaya/renewal. | Inventaris internal yang dapat diakses penerima. |

Hak akses contributor, deployer, pengelola akun aplikasi, dan pemilik layanan adalah hal berbeda. Role `superadmin` aplikasi tidak otomatis memberi hak administrasi GitHub atau Supabase Dashboard.

## Urutan serah terima

### 1. Inventaris dan kesepakatan

- Identifikasi pemilik sah repository, proyek layanan, domain, email, dan cadangan.
- Tentukan lingkup tanggung jawab penerima serta siapa yang berwenang menerbitkan/mengubah data.
- Catat versi frontend, Function, schema/migrasi yang sudah dipasang, dan perubahan yang masih menunggu.
- Bedakan yang sudah dibuktikan dari yang hanya diasumsikan; audit kode tidak mengonfirmasi semua pengaturan layanan.

### 2. Lingkungan belajar yang aman

- Penerima clone repository dan menyiapkan demo mengikuti dokumen 03.
- Buat akun lokal pribadi tanpa menerima sandi lama pengelola.
- Gunakan staging untuk latihan operasi online. Pastikan config/redirect/origin tidak menunjuk produksi tanpa sengaja.
- Jalankan tes dan jelaskan keterbatasan pengujian tiruan versus layanan nyata.

### 3. Transfer akses

- Berikan akses melalui undangan/role layanan, bukan membagikan login akun pribadi.
- Aktifkan perlindungan akun sesuai kebijakan organisasi dan verifikasi jalur recovery.
- Sampaikan rahasia yang memang diperlukan melalui secret manager/saluran privat, di luar repository.
- Verifikasi penerima dapat menggunakan hak akses yang diberikan. Rencanakan pencabutan akses lama setelah penerimaan dan masa pendampingan disepakati.
- Aplikasi membatasi satu superadmin. Pergantian pengelola superadmin memerlukan prosedur khusus oleh pemegang akses layanan, koordinasi waktu, dan pemeriksaan unique index; jangan membuat superadmin kedua atau mengubah role langsung sebagai percobaan.

Dokumentasi ini tidak mengeksekusi transfer akses atau perubahan kredensial. Setiap tindakan mengikuti kewenangan pemilik layanan.

### 4. Demonstrasi penerima

| Tugas | Kriteria lulus |
| --- | --- |
| Jalankan clone baru | Demo tampil, akun lokal buatan sendiri bisa masuk. |
| Jelaskan sumber data | Bisa menunjukkan respons `{}` mode lokal dan membedakan JSON laptop dari Supabase. |
| Ubah tampilan kecil | Menemukan file yang tepat, menguji mobile/desktop, membuat perubahan Git yang bisa direview. |
| Edit konten demo | Impor/preview/Simpan bekerja; dapat menjelaskan kapan backend berubah. |
| Kelola akun uji di staging | Memahami role, pending, cakupan pembuat, reset/recovery, dan tindakan yang ditolak. |
| Rilis terkontrol | Menjelaskan urutan frontend–Function–SQL, status deployment, dan rollback. |
| Pulihkan contoh data | Menggunakan cadangan uji, memverifikasi gambar/relasi, dan mencatat hasil restore. |
| Tangani insiden simulasi | Membedakan error kode, jaringan, izin, dan salah backend tanpa menghapus data. |

### 5. Penutupan

- Tinjau backlog dan risiko yang diketahui pada dokumen 12.
- Sepakati target waktu pemulihan dan toleransi kehilangan data; angka ini belum ditetapkan oleh source code.
- Pastikan tidak ada satu orang menjadi satu-satunya pemegang akses cadangan/recovery.
- Simpan catatan penerimaan di sistem internal, lalu lakukan perubahan akses lama sesuai kesepakatan.

## Template catatan penerimaan internal

Salin template ini ke penyimpanan internal. Jangan mengisi data pribadi/rahasia lalu meng-commit hasilnya ke `docs/`.

```text
Tanggal serah terima:
Penyerah / penerima / ruang lingkup tanggung jawab: [isi secara privat]
Commit frontend yang diterbitkan:
Versi/commit Function:
Migrasi yang sudah diterapkan dan referensi ledger:
Lingkungan layanan dan referensi inventaris privat:
Hak akses yang sudah diverifikasi:
Backup terakhir: cakupan, waktu, referensi privat:
Hasil latihan restore:
Hasil demonstrasi penerima:
Masalah terbuka dan penanggung jawab:
Masa pendampingan dan jalur eskalasi:
Rencana pencabutan akses lama:
Pernyataan penerimaan dan batas yang belum terpenuhi:
```

## Dokumen ini bukan pengganti akses

Memiliki folder proyek saja tidak cukup untuk menjalankan layanan online lengkap. Sebaliknya, memiliki password satu akun aplikasi tidak cukup untuk merawat repository, schema, email, dan backup. Serah terima baru selesai ketika pengetahuan, akses sah, dan kemampuan pemulihan telah dibuktikan bersama.
