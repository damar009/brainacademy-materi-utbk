# 06 · Akun, akses, dan keamanan

## Model akun online

Login Supabase Auth membuktikan identitas. Baris `public.editors` menentukan role dan status di aplikasi. Akun yang ada di Auth tetapi tidak memiliki membership tidak otomatis mendapat akses materi. Role aktif dipetakan menjadi rank 1–5; `pending` tidak dianggap role aktif oleh RLS.

| Role | Membaca isi aktif | Mengedit materi/gambar/Sampah | Mengubah visibilitas tab | Mengelola akun |
| --- | --- | --- | --- | --- |
| `user` | Ya | Tidak | Tidak | Profil sendiri. |
| `teacher` | Ya | Tidak | Tidak | Membuat/mengelola user dalam cakupannya; tidak mereset sandi akun lain. |
| `teacher_admin` | Ya | Ya | Tidak | Teacher/user di bawah cakupannya. |
| `admin` | Ya | Ya | Ya | Semua role yang lebih rendah. |
| `superadmin` | Ya | Ya | Ya | Semua role di bawahnya, perubahan role, dan recovery membership. |
| Tanpa akun aktif | Beranda dan metadata daftar | Tidak | Tidak | Tidak. |

Guru melihat user buatannya. Teacher admin melihat teacher/user buatannya serta user dari teacher yang dibuatnya. Admin mengelola role lebih rendah tanpa pembatasan pembuat; superadmin mengelola seluruh hierarki bawahnya. Sistem melarang pengelolaan akun setara/lebih tinggi dan beberapa tindakan pada akun sendiri. Satu superadmin dilindungi unique index dan pembatasan aplikasi.

## Siklus akun

1. Pengelola berwenang membuat akun dengan role lebih rendah melalui panel.
2. Edge Function menentukan sandi sementara sesuai mekanisme implementasi dan menyimpan status `pending`.
3. Pemilik masuk, diarahkan ke aktivasi, lalu membuat sandi pribadi minimal 10 karakter yang berbeda dari sandi awal.
4. Function mengubah sandi dan status; frontend masuk ulang dengan kredensial baru.

Nilai sandi sementara **tidak dituliskan di dokumentasi ini**. Pengiriman kredensial ke pemilik akun dilakukan melalui saluran privat yang disepakati. Implementasi saat ini masih memakai sandi awal deterministik per role; penggantian menjadi undangan/sandi acak merupakan pekerjaan keamanan yang direkomendasikan, bukan fitur yang sudah tersedia.

Reset oleh pengelola mengembalikan akun ke `pending`; bukan cara melihat sandi lama. Recovery khusus superadmin memulihkan membership untuk akun yang masih ada di Auth. Akun Auth yang telah dihapus permanen tidak dapat dikembalikan hanya dengan tombol tersebut.

## Penyimpanan sesi

| Mode | Penyimpanan | Implikasi |
| --- | --- | --- |
| Online | Objek sesi pada localStorage dengan key `nalar_supabase_session` | Memuat token akses/refresh; jangan menyalin isinya. Kode memperbarui sesi menjelang kedaluwarsa. |
| Lokal | Cookie `nalar_session`, `HttpOnly`, `SameSite=Strict`; sesi pada Map di proses Node | Durasi nominal 8 jam. Restart server menghapus sesi; hash akun tetap tersimpan di `.data`. |

Server lokal menyimpan hash sandi dengan `scrypt` dan salt. Sistem ini bukan pengganti Supabase Auth untuk hosting publik: tidak ada kesetaraan fitur rate limit, email recovery, atau seluruh hierarki role. Default server loopback; cookie lokal tidak dirancang sebagai deployment HTTPS publik yang lengkap.

## Klasifikasi informasi

| Jenis | Boleh masuk repository/dokumentasi? | Tempat yang sesuai |
| --- | --- | --- |
| Source code, schema, nama variabel, path API | Ya | Repository dan `docs/`. |
| Konten demo buatan | Ya, beri label demo | `docs/contoh/`. |
| URL website/repository publik | Ya | Dokumentasi operasional umum. |
| Supabase URL + publishable key | Diizinkan browser oleh desain layanan; dokumentasi ini tetap hanya memakai placeholder | Berkas konfigurasi frontend yang ditinjau. |
| Secret/service-role key, database password, token deploy/GitHub, SMTP password | Tidak | Secret manager/dashboard server dengan akses terbatas. |
| Session JWT, refresh token, tautan aktivasi/recovery lengkap | Tidak | Sesi pengguna; jangan diarsipkan dalam tiket/log publik. |
| Nama, email, UUID, daftar akun nyata | Tidak untuk dokumentasi publik | Administrasi internal sesuai kebutuhan akses. |
| Ekspor database, materi/soal privat, backup Storage | Tidak | Cadangan terproteksi di luar repository publik. |
| `.data/`, `.env*`, file akun dan cadangan privat | Tidak | Lingkungan lokal/server yang dikelola. |

Publishable key mengidentifikasi aplikasi dan tetap bergantung pada RLS; ia tidak menggantikan login pengguna. Secret/service-role key memiliki kewenangan server dan tidak boleh dikirim ke browser. Lihat [penjelasan resmi API keys](https://supabase.com/docs/guides/getting-started/api-keys).

## Batas perlindungan konten

Watermark menampilkan nama/email untuk user dan email untuk teacher di area isi. Editor tingkat lebih tinggi tidak diberi watermark. Watermark membantu penelusuran, tetapi tidak mencegah screenshot, penyalinan, atau akses oleh akun yang sah.

Bucket `materi-images` bersifat publik pada schema saat ini. Orang yang mengetahui URL gambar dapat membukanya tanpa login materi. Judul/deskripsi daftar juga sengaja publik; jangan menaruh informasi rahasia di metadata. Menyembunyikan tab tidak mencabut akses URL langsung. Kunci jawaban yang berada dalam JSON tidak menjadi rahasia hanya karena pembahasan disembunyikan UI.

Pemformatan meng-escape HTML dan KaTeX memakai `trust:false`. Preview memeriksa origin dan sumber pesan. Pembatasan ini harus dipertahankan saat fitur diperluas; bukan bukti bahwa seluruh aplikasi sudah diaudit bebas XSS. Token di localStorage membuat pencegahan XSS sangat penting.

## Pemeriksaan sebelum membagikan perubahan

- Tinjau `git diff` dan daftar file yang akan ditambahkan; jangan memakai `git add .` tanpa melihat isinya.
- Pastikan contoh memakai data buatan dan tidak mengambil `file.json` nyata dari laptop pengelola.
- Redaksi nilai header, email pengguna, token pada URL fragment, dan isi data pada log/screenshot.
- Jangan menempelkan output `env`, isi file akun, atau konfigurasi rahasia ke laporan.
- Pastikan SQL/panel tetap menegakkan izin server; menyembunyikan tombol saja tidak cukup.
- Periksa status pending, cakupan pembuat, serta percobaan tindakan terhadap role yang lebih tinggi.

Jika rahasia terlanjur terpublikasi: hentikan penyebarannya, identifikasi pemilik layanan, cabut/rotasi rahasia melalui akses sah, lalu periksa dampak. Menghapus teks dari commit terbaru tidak mencabut token dan tidak menghilangkan histori lama. Pembersihan histori memerlukan koordinasi repository; jangan melakukan force-push tanpa rencana.
