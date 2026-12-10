# 03 · Menjalankan pengembangan lokal

## Prasyarat

Gunakan Git, terminal, npm, dan Node.js dengan versi yang masih mendapat dukungan LTS. `package-lock.json` saat dokumentasi ini dibuat memuat `commander` yang mensyaratkan **Node >=22.12.0**. Pernyataan lama bahwa Node 18 cukup hanya mencerminkan server awal, bukan seluruh dependency tree saat ini. Pilih versi LTS yang memenuhi batas tersebut dan jalankan pengujian pada versi yang dipilih. Status dukungan dapat dicek pada [daftar rilis resmi Node.js](https://nodejs.org/en/about/previous-releases).

Repository belum mengunci versi runtime melalui `engines` atau `.nvmrc`. Catat versi yang digunakan pada laporan pengujian; jangan menganggap keberhasilan tes pada runtime lebih tua berarti instalasi dependensi juga didukung.

## Clone dan instalasi

```sh
git clone https://github.com/damar009/brainacademy-materi-utbk.git
cd brainacademy-materi-utbk
node --version
npm --version
npm ci
```

`npm ci` mengikuti lockfile. Gunakan `npm install` ketika memang bermaksud mengubah dependensi dan tinjau perubahan lockfile. Tidak ada perintah build frontend. Jalankan perintah proyek dari root repository karena server memakai direktori kerja sebagai root berkas.

## Siapkan data contoh pada clone baru

JSON konten lokal diabaikan Git, sehingga clone baru tidak membawa dua halaman uji dari laptop pengelola sebelumnya. Contoh di `docs/contoh/` adalah data buatan yang boleh disalin:

```sh
mkdir -p pages/beranda pages/pu/materi/materi-demo
cp -n docs/contoh/beranda.demo.json pages/beranda/file.json
cp -n docs/contoh/materi.demo.json pages/pu/materi/materi-demo/file.json
```

Perintah tersebut untuk macOS/Linux. Opsi `-n` mencegah penimpaan file yang sudah ada. Jika file tujuan ada, periksa isinya dahulu; jangan menggantinya hanya agar contoh sama dengan dokumentasi. Pengguna Windows dapat membuat folder dan menyalin kedua file melalui file manager dengan nama tujuan `file.json`.

Contoh soal/latihan tambahan bersifat opsional; lihat [petunjuk contoh](contoh/README.md). Jangan memulihkan seluruh ekspor produksi hanya untuk mencoba perubahan CSS.

## Buat akun lokal pada startup pertama

Server tidak memiliki kredensial superadmin bootstrap bawaan. Ia membutuhkan email dan sandi melalui environment **hanya ketika** `.data/admin-users.json` belum ada. Masukkan nilai melalui prompt terminal, bukan menulis sandi pada perintah/riwayat shell:

```sh
printf 'Email superadmin lokal: '
read -r NALAR_BOOTSTRAP_EMAIL
printf 'Sandi pribadi lokal: '
read -rs NALAR_BOOTSTRAP_PASSWORD
printf '\n'
export NALAR_BOOTSTRAP_EMAIL NALAR_BOOTSTRAP_PASSWORD
npm run start:local
unset NALAR_BOOTSTRAP_EMAIL NALAR_BOOTSTRAP_PASSWORD
```

Sandi minimal 10 karakter. Perintah `unset` dijalankan setelah server dihentikan dengan `Ctrl+C`; bila terminal ditutup, lingkungan shell tersebut juga berakhir. Jangan membagikan nilai masukan dalam tiket, screenshot, atau dokumentasi.

Setelah akun tersimpan, startup berikutnya cukup:

```sh
npm run start:local
```

Mengisi ulang variabel bootstrap tidak mengganti akun yang sudah ada. Jangan menghapus file akun untuk mencoba memperbaiki login tanpa memahami dampaknya; lihat [troubleshooting](09-troubleshooting.md).

## Buka dan verifikasi

| Keperluan | URL lokal |
| --- | --- |
| Beranda | `http://127.0.0.1:3000/` |
| Login | `http://127.0.0.1:3000/pages/login/index.html` |
| Materi uji | `http://127.0.0.1:3000/pages/belajar/index.html?subtes=pu&kategori=materi&halaman=materi-demo` |
| Editor | `http://127.0.0.1:3000/pages/admin/index.html` |
| Profil | `http://127.0.0.1:3000/pages/admin/profile.html` |

Beranda dan daftar dapat dibuka tanpa akun. Halaman isi dan editor meminta akun lokal. Akun Supabase tidak otomatis berlaku di server lokal.

Pemeriksaan mode yang tidak mengubah data:

```sh
curl http://127.0.0.1:3000/assets/supabase-config.json
```

Hasil pada `start:local` harus `{}`. Berkas asli di disk tidak dikosongkan; server mengganti respons HTTP khusus route tersebut. Setelah login, ubah konten demo melalui editor, simpan, dan pastikan `pages/pu/materi/materi-demo/file.json` berubah. Jangan menggunakan materi penting untuk pengujian penimpaan.

## Port, restart, dan mode online

```sh
PORT=3001 npm run start:local
```

Gunakan port alternatif jika 3000 dipakai proses lain. `start:local` memaksa host `127.0.0.1`; ia tidak menyediakan hot reload. Perubahan server memerlukan restart. Perubahan berkas frontend memerlukan reload browser, dan cache aset kadang memerlukan hard reload.

`npm start` menggunakan konfigurasi Supabase asli, kecuali proses diwarisi `NALAR_LOCAL_CONTENT=1`. Pada konfigurasi valid, mengedit konten lewat browser lokal dalam mode tersebut dapat menulis ke **database online**. Untuk pengujian online gunakan proyek staging tersendiri dan konfigurasi staging pada checkout terpisah. Jangan mengirim konfigurasi staging yang tidak disengaja ke branch rilis.

Server lokal tetap menginisialisasi akun lokal saat startup meskipun browser nantinya memakai Supabase. Karena itu clone baru masih perlu bootstrap akun atau data akun lokal yang dibuat sendiri secara aman.

## Variabel lingkungan

| Nama | Peran | Rahasia? |
| --- | --- | --- |
| `HOST` | Host `npm start`; default loopback. Ditimpa launcher `start:local`. | Tidak, tetapi memengaruhi jangkauan jaringan. |
| `PORT` | Port HTTP, default 3000. | Tidak. |
| `NALAR_LOCAL_CONTENT` | Nilai `1` menonaktifkan konfigurasi Supabase yang disajikan server. | Tidak. |
| `NALAR_BOOTSTRAP_EMAIL` | Identitas superadmin lokal baru. | Data pribadi; jangan commit nilainya. |
| `NALAR_BOOTSTRAP_PASSWORD` | Sandi bootstrap lokal baru. | Ya. |

Server tidak membaca `.env` otomatis. Membuat file `.env` saja tidak mengaktifkan variabel. Untuk nama variabel Edge Function, lihat [database dan API](05-database-dan-api.md).

## Pemeriksaan sebelum mulai mengubah kode

```sh
git status --short
npm run check
```

Pastikan contoh bisa dimuat, sumber data benar, dan perubahan milik contributor lain tidak tertimpa. Folder `node_modules` dan `.data` adalah bagian lingkungan kerja yang dibutuhkan; keduanya bukan sampah yang boleh dihapus sembarangan saat server digunakan.
