# Brain Academy · Bahan Ajar UTBK

Situs bahan ajar tujuh subtes UTBK berbasis HTML, CSS, JavaScript, dan JSON. Halaman publik memakai hero terpusat, badge topik, kartu materi, kotak contoh, dan kuis. Konten online disimpan di Supabase; kode website diterbitkan melalui GitHub Pages.

## Dokumentasi pengembangan dan serah terima

Mulai dari [indeks dokumentasi di `docs/`](docs/README.md) untuk arsitektur, peta kode, pengembangan lokal, kontrak konten/API, keamanan, deployment/migrasi, maintenance/backup, troubleshooting, kontribusi, dan serah terima. Contributor baru dapat memakai [contoh JSON publik buatan](docs/contoh/README.md) tanpa meminta materi atau data akun produksi. README ini juga mempertahankan catatan perubahan dan migrasi historis; gunakan panduan di `docs/` untuk alur operasional terstruktur.

## Struktur proyek

| Lokasi | Kegunaan |
| --- | --- |
| `assets/` | Gaya halaman, renderer, konfigurasi Supabase, dan pustaka rumus KaTeX. |
| `pages/` | Halaman belajar, login, panel editor, tautan kompatibilitas, dan gambar yang masih digunakan. |
| `scripts/` | Perintah uji lokal, generator contoh, dan alat migrasi folder. |
| `supabase/` | Setup database, migrasi, dan Edge Function pengelolaan akun. |
| `tests/` | Pengujian fitur dan kompatibilitas. |
| `.data/` | Data akun dan pengaturan server lokal; tidak diterbitkan ke GitHub. |
| `node_modules/` | Dependensi hasil `npm install`; tidak diterbitkan ke GitHub. |

Arsip website lama `legacy/`, seed konten dengan ID PU sebelum migrasi, serta file metadata Finder telah dicadangkan di luar proyek pada 9 Desember 2026, lalu dibersihkan dari folder kerja. Cadangan berada di `Documents/Cadangan_Bahan_Ajar_UTBK/2026-12-09-pembersihan-proyek/file-lama-sebelum-pembersihan.zip`, dilengkapi manifest SHA-256 dan petunjuk pemulihan. Folder kosong di `assets/` dan placeholder gambar admin yang tidak digunakan juga dibersihkan. Gambar halaman aktif, jalur kompatibilitas, skrip migrasi, dan pengujiannya dipertahankan.

Cadangan ini terpisah dari arsip 154 JSON konten lokal. Dua JSON tetap tersedia untuk beranda dan satu halaman materi uji; gunakan `npm run start:local` agar membaca dan menyimpan konten hanya di laptop. Pembersihan file tidak menjalankan SQL, mengubah akun, atau menulis ke Supabase.

## Menjalankan

### Editor online dengan Supabase dan GitHub Pages

1. Buat proyek Supabase. Di **SQL Editor**, jalankan [supabase/setup.sql](supabase/setup.sql).
2. Di **Authentication > Providers > Email**, matikan pendaftaran pengguna baru. Di **Authentication > Users**, buat atau undang akun editor. Jangan gunakan akun awal server lokal untuk situs online.
3. Daftarkan akun itu sebagai editor lewat SQL Editor:

   ```sql
   insert into public.editors (user_id)
   select id from auth.users where email = 'email-anda@example.com';
   ```

4. Isi `url` dan **publishable key** dari proyek Supabase di `assets/supabase-config.json`, lalu commit dan push. Publishable key memang boleh berada di browser; jangan pernah memasukkan secret key atau service role key. Setelah mengubah konfigurasi, tunggu GitHub Pages selesai menerbitkan commit baru.
5. Atur **Authentication → URL Configuration → Site URL** ke `https://damar009.github.io/brainacademy-materi-utbk/pages/admin/accept.html`. Undang akun editor dari **Authentication → Users**. Penerima membuka tautan undangan dan membuat sandi di halaman aktivasi.
6. Buka halaman `/pages/admin/index.html` di situs GitHub Pages dan masuk dengan akun editor Supabase. Setelah disimpan, konten halaman tersimpan di database dan langsung dibaca oleh halaman publik. Halaman online dibaca dari Supabase. `file.json` hanya untuk server lokal dan tidak diterbitkan. Gambar baru disimpan di Supabase Storage.

Pada login online, tautan **Lupa sandi?** mengirim email pemulihan melalui Supabase Auth. Tautan email membuka `/pages/admin/accept.html`, tempat admin membuat sandi baru. Proyek ini memakai `https://damar009.github.io/brainacademy-materi-utbk/pages/admin/accept.html` sebagai Site URL Supabase. Pengiriman email tetap mengikuti batas layanan email Supabase. Untuk pemakaian rutin, atur SMTP sendiri.

Perubahan editor online **tidak otomatis menjadi commit GitHub**. Simpan cadangan database dan Storage di Supabase sesuai kebutuhan. Untuk mengelola akun dari panel online, deploy Edge Function [editor-management](supabase/functions/editor-management/index.ts) di proyek Supabase. Fungsi ini memverifikasi sesi dan hierarki peran pada setiap permintaan, lalu menggunakan secret key yang hanya tersedia di server. Jangan salin secret key ke situs GitHub Pages. Teacher dapat membuat user melalui profil; admin dan teacher admin dapat membuat akun di bawah perannya. Superadmin mengelola semua role melalui `/pages/admin/roles.html`. Akun baru berstatus `pending` dan pemiliknya mengganti sandi sementara saat pertama masuk. Sandi sementara ditentukan oleh implementasi server sesuai role dan tidak dicantumkan dalam dokumentasi. Kolom sandi tidak perlu diisi saat membuat akun; Edge Function menentukan sandinya. Pemilik akun wajib membuat sandi pribadi minimal 10 karakter saat pertama masuk. Perubahan ini memerlukan deploy ulang Edge Function `editor-management`; tidak memerlukan migrasi database. Daftar akun superadmin dikelompokkan per role dengan buka/tutup dan pengurutan nama, email, tanggal dibuat (dari Supabase Auth), atau status. Tindakan **Hapus akun** menghapus akun Supabase Auth secara permanen; baris `public.editors` ikut terhapus melalui `ON DELETE CASCADE`, sehingga emailnya dapat didaftarkan lagi sebagai akun baru. Jika Supabase menolak penghapusan karena akun memiliki objek Storage, akun tetap ada sampai kepemilikan objek dipindahkan atau objek dihapus lewat Storage API.

Semua role masuk melalui `/pages/login/index.html`. Setelah masuk, pengunjung menuju beranda atau kembali ke halaman isi yang semula diminta. Halaman profil tersedia di `/pages/admin/profile.html`: user melihat nama, email, dan formulir ubah sandi; teacher dapat menambahkan user; teacher admin, admin, dan superadmin juga mendapat tautan editor halaman. **Sandi lama tidak dapat dilihat**, karena Supabase Auth menyimpan hash. Teacher admin dan admin dapat memakai tombol **Reset sandi ke default** pada daftar Kelola akun di profil. Teacher admin hanya dapat mereset teacher/user dalam cakupannya (termasuk user dari teacher bawahannya); admin dapat mereset teacher admin, teacher, dan user. Superadmin memakai tombol yang sama di halaman Kelola semua role. Teacher tidak dapat melakukan reset. Reset memakai sandi default sesuai role akun saat ini, tanpa mengirim email; status akun menjadi `pending` dan pemilik wajib membuat sandi pribadi saat login berikutnya. Akun sendiri, role setara/lebih tinggi, dan akun di luar cakupan tidak dapat direset. Permintaan bantuan disampaikan langsung kepada pengelola akun; fitur ini tidak membuat antrean permintaan. Deploy ulang Edge Function `editor-management` sebelum menerbitkan antarmuka baru; tidak memerlukan migrasi database.

Akun `user` baru wajib memiliki **nama lengkap**, email, dan sandi sementara (minimal 10 karakter). Watermark berulang pada halaman isi materi, contoh soal, dan latihan soal menampilkan nama lengkap serta email untuk `user`, dan hanya email untuk `teacher`. Akun `teacher_admin`, `admin`, dan `superadmin` tidak diberi watermark. Polanya melekat pada area konten utama sehingga ikut bergerak ketika halaman di-scroll; beranda dan ketiga halaman daftar dapat dibuka semua pengunjung tanpa watermark. Watermark membantu mengidentifikasi tangkapan layar, tetapi tidak mencegah penyalinan konten.

#### Mengubah tampilan watermark secara manual

Buka [assets/js/site.js](assets/js/site.js), lalu cari `const WATERMARK_STYLE` tepat sebelum fungsi `mountWatermark`. Semua nilai berikut bisa diubah langsung pada objek itu:

| Pengaturan | Nilai awal | Efek perubahan |
| --- | --- | --- |
| `fontSize` | `28` | Ukuran huruf dalam piksel. Misalnya `34` membuat teks lebih besar. Lebar pola ikut menyesuaikan panjang teks. |
| `fontFamily` | `'Arial, sans-serif'` | Jenis huruf. Gunakan font sistem yang tersedia di perangkat pengguna agar pola SVG tampil konsisten. |
| `fontWeight` | `600` | Ketebalan huruf; `400` lebih tipis, `700` lebih tebal. |
| `letterSpacing` | `1` | Jarak antarhuruf dalam piksel. |
| `color` | `'#46576a'` | Warna teks dalam kode hex CSS. |
| `opacity` | `0.18` | Kepekatan watermark dari `0` (tidak terlihat) sampai `1` (penuh). Misalnya `0.12` lebih samar. |
| `angle` | `-42` | Kemiringan dalam derajat. Nilai negatif membuat teks naik ke kanan; `0` mendatar. |
| `lineSpacing` | `37` | Jarak vertikal antara nama dan email. Berlaku saat dua baris ditampilkan. |
| `tileHeight` | `340` | Jarak pengulangan pola ke bawah. Kecilkan agar watermark lebih rapat. |
| `minTileWidth`, `maxTileWidth` | `440`, `760` | Batas jarak pengulangan pola ke samping. Lebar aktual dihitung dari panjang nama/email agar teks tidak mudah bertumpuk. |
| `horizontalPadding` | `160` | Ruang tambahan dalam perhitungan lebar pola; naikkan jika teks antarpola terlalu dekat. |

Untuk menggeser **titik awal pola** di dalam area konten, buka [assets/css/style.css](assets/css/style.css), cari `.confidential-watermark`, lalu ubah `background-position: 0 0` menjadi misalnya `background-position: 80px 40px` (80 px ke kanan, 40 px ke bawah). Lapisan tersebut dipasang oleh `mountWatermark` ke `#main-content`, sehingga header dan navbar tidak terkena pola. Setelah mengubah kode, commit dan push ke GitHub, lalu tunggu GitHub Pages selesai menerbitkan versi baru. Jika browser masih menampilkan tampilan lama, naikkan parameter versi `site.js?v=` atau `style.css?v=` pada berkas HTML.

### Hierarki akses online

| Peran | Mengelola akun | Mengedit materi | Membaca semua halaman |
| --- | --- | --- | --- |
| superadmin | admin, teacher_admin, teacher, user | Ya | Ya |
| admin | teacher_admin, teacher, user | Ya | Ya |
| teacher_admin | teacher, user | Ya | Ya |
| teacher | user | Tidak | Ya |
| user | Tidak | Tidak | Ya |
| Belum terdaftar | Tidak | Tidak | Beranda dan daftar Materi, Contoh Soal, Latihan Soal |

Instalasi baru menggunakan `supabase/setup.sql` dan pengisian konten melalui editor. Seed lama `seed-missing-pages.sql` memakai ID PU sebelum migrasi dan telah dipindahkan ke cadangan eksternal; jangan menjalankannya pada struktur baru. Pada instalasi yang sudah memakai hierarki lama, jalankan `supabase/upgrade-teacher-content-access.sql` sesuai kebutuhan migrasi. `file.json` konten lokal diabaikan Git agar pengunjung tidak dapat mengambil salinan materi dari GitHub Pages. Histori Git lama yang pernah memuat materi masih dapat diakses selama repo publik; untuk konten yang benar-benar rahasia, gunakan repo privat dan hapus histori publik atau pindah ke repo baru. Gambar lama di repo dan gambar di bucket publik tetap dapat diakses lewat URL langsung.

Untuk proyek Supabase yang sudah berjalan, jalankan [supabase/upgrade-public-indexes.sql](supabase/upgrade-public-indexes.sql) di SQL Editor sebelum menerbitkan perubahan situs. Migrasi ini membuka tiga halaman daftar dan menyediakan judul serta deskripsi halaman isi untuk daftar publik; isi materi dan soal tetap memerlukan akun aktif.

Untuk proyek yang sudah memakai setup sebelumnya, jalankan [supabase/upgrade-pending-admins.sql](supabase/upgrade-pending-admins.sql) sekali sebelum menerbitkan versi baru Edge Function. Migrasi ini membuat akun lama tetap aktif dan membatasi akun `pending` pada tingkat database.

Untuk proyek yang sudah memakai setup awal, jalankan [supabase/upgrade-superadmin.sql](supabase/upgrade-superadmin.sql) sekali. Undang akun Anda melalui **Authentication → Users**, lalu ganti placeholder email berikut dengan email akun tersebut untuk memberi peran superadmin:

```sql
insert into public.editors (user_id, role)
select id, 'superadmin' from auth.users
where email = 'email-anda@example.com';
```

Hanya satu akun dapat memiliki peran superadmin. Sandi superadmin online ditentukan melalui Supabase Auth atau undangan aktivasi, terpisah dari konfigurasi awal server lokal. Akun lain memakai sandi awal sesuai default per role dan pemilik menggantinya saat pertama kali masuk; reset tetap tersedia melalui panel web.

### Pengujian lokal setelah pengarsipan konten

Pada 9 Desember 2026, 154 file JSON konten lokal dicadangkan dan diverifikasi dengan SHA-256 di `Documents/Cadangan_Bahan_Ajar_UTBK/2026-12-09-konten-lokal/konten-lokal.zip`, di luar folder proyek. Arsip ini adalah salinan konten lokal, bukan ekspor terbaru Supabase. Sebanyak 152 JSON dihapus dari folder kerja; `pages/beranda/file.json` dan `pages/pu/materi/page-1/file.json` dipertahankan untuk beranda dan satu halaman materi uji. Folder halaman aktif, kode, dan gambar tetap dipertahankan; arsip `legacy/` kemudian dipindahkan ke cadangan eksternal pada pembersihan berikutnya.

Untuk mencoba konten lokal tanpa menggunakan Supabase, jalankan:

```sh
npm run start:local
```

Jika port 3000 sedang dipakai, hentikan server lama dahulu atau gunakan `PORT=3001 npm run start:local`. Mode ini hanya mendengarkan `127.0.0.1` dan mengembalikan konfigurasi Supabase kosong kepada browser, tanpa mengubah berkas konfigurasi aslinya. Setelah menjalankan atau mengganti mode server, muat ulang tab browser. Buka `http://127.0.0.1:3000/`, lalu pilih Penalaran Umum → Materi, atau langsung buka `http://127.0.0.1:3000/pages/belajar/index.html?subtes=pu&kategori=materi&halaman=page-1`.

Halaman materi dan editor tetap memerlukan akun **server lokal**, terpisah dari akun Supabase. Instalasi lokal yang sudah memiliki akun memakai akun tersebut; instalasi baru mengikuti bootstrap pada bagian Server lokal di bawah. Simpan di editor pada mode ini hanya menulis JSON lokal. Halaman uji merupakan salinan lama yang disimpan untuk mencoba tampilan/fitur, bukan materi terbaru Supabase. Daftar kategori lain kosong sampai konten lokal ditambahkan.

`npm start` tetap memakai konfigurasi Supabase yang ada. Mode uji ini tidak mengubah website online dan tidak mengirim konten lokal ke Supabase. Kedua JSON yang dipertahankan tetap diabaikan Git. Untuk memulihkan konten lain, ekstrak cadangan ke folder kosong lalu salin JSON yang dibutuhkan sesuai struktur foldernya; periksa dahulu sebelum menimpa perubahan lokal baru.

### Server lokal

Gunakan Node.js LTS yang masih didukung dan memenuhi minimum dependency tree saat ini: **Node.js >=22.12.0** (`commander` pada lockfile). Gunakan `npm ci` pada clone baru untuk mengikuti lockfile. Petunjuk lengkap penyiapan data demo dan akun lokal ada di [panduan pengembangan lokal](docs/03-pengembangan-lokal.md).

```sh
npm start
```

Buka `http://127.0.0.1:3000`. Panel admin berada di `/pages/admin/index.html`. Server hanya mendengarkan `127.0.0.1` secara default. Set `HOST` dan `PORT` jika perlu menjalankannya di lingkungan lain; gunakan HTTPS dan kontrol akses jaringan sebelum membuka panel admin ke internet.

Pada instalasi lokal baru, isi `NALAR_BOOTSTRAP_EMAIL` dan `NALAR_BOOTSTRAP_PASSWORD` melalui variabel lingkungan privat untuk membuat satu akun superadmin. Sandi minimal 10 karakter. Tidak ada kredensial superadmin bawaan di kode; server menolak startup pertama bila konfigurasi belum diisi atau tidak valid. Contoh berikut meminta input di terminal tanpa menuliskan sandi dalam riwayat perintah (sandi tidak ditampilkan saat diketik):

```sh
printf 'Email superadmin lokal: '
read -r NALAR_BOOTSTRAP_EMAIL
printf 'Sandi superadmin lokal: '
read -rs NALAR_BOOTSTRAP_PASSWORD
printf '\n'
export NALAR_BOOTSTRAP_EMAIL NALAR_BOOTSTRAP_PASSWORD
npm start
unset NALAR_BOOTSTRAP_EMAIL NALAR_BOOTSTRAP_PASSWORD
```

Setelah akun dibuat, startup berikutnya cukup memakai `npm start` tanpa variabel bootstrap. Data akun tersimpan di `.data/admin-users.json` dalam bentuk hash sandi dan tidak disajikan oleh server sebagai file publik. Restart tidak mengganti email atau sandi akun yang sudah ada, termasuk bila variabel bootstrap diisi lagi. Jangan commit konfigurasi privat atau data akun; `.env`, `.env.*`, dan `.data/` sudah diabaikan Git. Server tidak membaca file `.env` secara otomatis, sehingga variabel bootstrap harus tersedia di lingkungan proses Node.

Pembersihan ini tidak mengubah sandi default per role atau fitur reset melalui panel web. Kredensial yang pernah dipublikasikan masih dapat ditemukan pada commit lama; apabila akun lokal pernah memakai kredensial awal tersebut, ganti email/sandinya melalui Profil akun. Perubahan ini tidak menulis ulang riwayat Git atau mengganti sandi akun secara otomatis.

Profil akun berada di `/pages/admin/profile.html`. Di sana admin dapat mengganti email dan sandi sendiri. Super admin dapat menambah admin, mereset sandi admin, dan menghapus admin. Akun super admin tunggal tidak dapat dihapus atau direset dari daftar tersebut. Editor Beranda memakai bagian yang dapat dilipat; `homeCopy` mengatur judul dan label informasi umum tes.

## Hierarki halaman

- `index.html` dan `pages/beranda/`: beranda umum tujuh subtes.
- `pages/belajar/`: halaman bersama untuk semua daftar dan isi konten subtes.
- `pages/pu/materi/`, `pages/pu/contoh-soal/`, `pages/pu/latihan-soal/`: konten Penalaran Umum, seragam dengan folder subtes lain.
- `404.html`: pengalihan tautan PU lama ke `pages/pu/` pada GitHub Pages. Folder kategori PU lama sudah dihapus.

Konten lokal disimpan dalam `file.json` dan folder `images/`; halaman bersama membacanya sesuai ID. Halaman lama juga memiliki `index.html`. Semua halaman publik merujuk ke stylesheet umum `assets/css/style.css` dan renderer umum `assets/js/site.js`. Admin cukup mengedit `file.json` setiap halaman; tidak perlu mengubah HTML atau CSS untuk mengatur konten. Panel admin memiliki CSS dan JavaScript khusus untuk antarmuka editornya. Perubahan ditulis ke `file.json` secara atomik.

Pada halaman Materi, `sections[].content[]` menentukan urutan serta jenis kontainer. Nilai `type` yang didukung ialah `paragraph`, `subheading`, `definition`, `note`, `list`, `table`, `formula`, dan `image`. Rumus LaTeX inline memakai `$...$` dalam teks; blok `formula` memakai LaTeX tanpa pembatas dolar. KaTeX disimpan lokal di `assets/vendor/katex/`. Daftar dapat berisi `details` agar premis dan simpulan tampil pada baris tersendiri. `heading` adalah judul lengkap materi; `navTitle` dan `navGroup` opsional untuk membuat daftar isi singkat dan berkelompok. Contoh lengkap format JSON ada di [kontrak konten dan contoh publik](docs/04-konten-dan-editor.md) dan `pages/pu/materi/page-1/file.json`.

Editor admin mendukung unggah gambar PNG, JPG, dan WebP. Berkas sumber sampai 20 MB dikecilkan di browser jika ukurannya besar; berkas yang dikirim ke server tetap dibatasi 5 MB. Beranda menyimpan gambar pada `images[]`, Materi memakai blok `type: "image"`, sedangkan Contoh Soal dan Latihan Soal memakai `questions[].images[]`. File disimpan di folder `images/` halaman terkait; simpan perubahan halaman setelah unggah agar gambar tampil. Teks alternatif (`alt`) dan keterangan (`caption`) dapat diedit di panel gambar.

KaTeX hanya diunduh saat konten memiliki rumus. Aset statis memakai cache singkat dan ETag; gambar unggahan memakai URL unik dengan cache panjang. JSON halaman tetap tidak di-cache sehingga perubahan admin langsung tersedia.

Server lokal diperlukan untuk memuat JSON lewat `fetch`. Menjalankan `index.html` langsung dari `file://` tidak didukung.

## Perbedaan Contoh Soal dan Latihan Soal

Sumber belajar dapat berupa PDF, tautan internet, teks, gambar, atau dokumen lain yang dapat dibaca. Panduan konversi memilahnya menjadi Materi, Contoh Soal, dan Latihan Soal, dengan satu objek JSON halaman per kategori yang memiliki konten; permintaan kategori tertentu mengesampingkan pemilahan otomatis. ID konten baru memakai slug judul (misalnya `silogisme-kategoris`); daftar kategori mengambil judul dari konten halaman. Contoh Soal menyimpan satu atau lebih soal di `questions[]`. Tombol **View Solution** muncul bila kunci atau pembahasan terisi; keduanya boleh `null` bila belum tersedia. Latihan Soal memiliki navigasi nomor sehingga siswa bisa melompat antarsoal dan mengubah jawaban sebelum selesai. Setelah selesai, riwayat jawaban selalu tersedia. Admin dan superadmin mengatur role penerima pembahasan per halaman melalui `settings.answerReviewRoles`; daftar kosong menyembunyikannya. Seluruh soal memerlukan kunci dan pembahasan untuk mengaktifkan review. Pengaturan lama `showAnswerReview` tetap dibaca untuk kompatibilitas.

Panduan konversi berbagai sumber beserta aturan JSON laman ada di [kontrak konten dan contoh publik](docs/04-konten-dan-editor.md). Dokumentasi dan hasil konversi disimpan di luar proyek, pada `Documents/Hasil Konversi Bahan Ajar/`. Keluaran bawaan berupa file JSON per kategori dalam `hasil/<nama-sumber>/`; pengujian berada di `pengujian/`. Pengguna mengimpor hasil secara manual melalui editor laman. Skill hanya membaca kode proyek untuk skema dan validasi, tanpa memasang konten atau menulis ke Supabase.

## Navigasi tujuh subtes

Beranda memuat gambaran umum tes dan tujuh pilihan subtes. Setiap pilihan langsung membuka daftar Materi. Navigasi Materi, Contoh Soal, dan Latihan Soal mengikuti subtes yang dipilih; mengganti subtes membuka daftar Materi subtes tujuan.

Halaman bersama berada di `pages/belajar/index.html?subtes=pu&kategori=materi`. Parameter `halaman=pengenalan` atau `halaman=silogisme-kategoris` membuka konten. ID `pu`, `ppu`, `pbm`, `pk`, `lbi`, `lbe`, dan `pm` ditetapkan di `assets/js/catalog.js`.

**Supabase yang sudah berjalan:** jalankan [upgrade-multi-subtests.sql](supabase/upgrade-multi-subtests.sql) sebelum menerbitkan kode ini. Instalasi baru menggunakan `setup.sql` yang sudah diperbarui. Migrasi memperluas ID, kebijakan baca daftar publik, dan fungsi ringkasan; tidak menimpa materi yang sudah diedit online. Jangan jalankan ulang migrasi indeks lama setelah migrasi ini.

ID semua subtes memakai prefix dan slug judul, misalnya `pu/materi/silogisme-kategoris` atau `pk/materi/konsep-bilangan`. Tautan HTML dan ID nomor lama diterima sebagai alias setelah migrasi judul. Jumlah halaman mengikuti konten yang tersimpan, tidak lagi dibatasi 20. Editor menyediakan pilihan subtes dan tombol **Tambah halaman** dalam pemilih halaman. Halaman baru langsung tersimpan, jadi isi judul yang sesuai sebelum menambahkannya.

Materi **Pengenalan Subtes …** tampil paling awal. Sebelum disimpan melalui editor, isinya dibentuk dari profil subtes di katalog dan informasi beranda yang tersimpan. Pengenalan Penalaran Umum mengambil profil dan komponen `generalReasoning` dari beranda lama, sehingga data online yang ada tetap digunakan. Setelah editor menyimpan materi pengenalan, materi itu memakai isinya sendiri. Data umum `framework`, `testGroups`, dan `source` tetap dikelola dari Beranda. Informasi jumlah soal dan waktu berasal dari data beranda yang ada; perbarui sesuai kerangka tahun yang digunakan.

Daftar publik hanya memuat judul dan deskripsi. Membaca isi materi, contoh, dan latihan tetap membutuhkan akun aktif. `file.json` seluruh subtes diabaikan Git untuk menjaga pola penyimpanan konten di Supabase.

## Format teks di editor

Kolom deskripsi, teks materi, butir daftar, pertanyaan, pilihan jawaban, dan pembahasan mendukung `**bold**`, `*italic*`, `~~strikethrough~~`, serta gabungannya. Toolbar muncul ketika kolom aktif; pilih teks lalu tekan tombol format. Ctrl/Cmd+B dan Ctrl/Cmd+I juga tersedia. Hapus format membersihkan seleksi, atau seluruh kolom bila tidak ada seleksi. Judul dan kunci jawaban tetap berupa teks biasa.

Tombol **Lihat pratinjau** di bawah setiap kolom memperbarui hasil saat mengetik, termasuk rumus KaTeX. Pilihan jawaban ditampilkan per baris sebagai opsi A, B, dan seterusnya. **Panduan penulisan** di samping Buka semua/Tutup semua menjelaskan tanda baca, format, rumus, dan JSON; tombol ? membuka bagian format dan panel JSON memiliki tautan bantuannya sendiri.

Kutip satu dan dua ditulis langsung di formulir visual. Dalam JSON, kutip dua pada kalimat ditulis `\"`, backslash ditulis `\\`, dan baris baru ditulis `\n`. Contoh rumus sebaris di formulir visual: `$\frac{1}{2}$`; string JSON yang sama adalah `"$\\frac{1}{2}$"`. Toolbar mempertahankan teks di dalam pembatas rumus. Untuk tanda bintang, tilde, atau dolar literal, gunakan `\*`, `\~`, atau `\$`. Garis bawah ditampilkan sebagai teks biasa. HTML selalu ditampilkan sebagai teks.

Parser bersama berada di `assets/js/formatting.js`; editor dan laman pembaca memakai aturan yang sama. Format disimpan dalam string konten yang sudah ada, sehingga fitur ini tidak membutuhkan migration Supabase. Penerbitan memerlukan berkas JavaScript/CSS dan HTML yang sudah diperbarui.

### Perilaku editor saat memuat dan tampilan mobile

Editor menonaktifkan formulir, JSON, pratinjau halaman, dan tombol Simpan selama memuat isi halaman. Jika pilihan berganti cepat, hanya hasil permintaan terakhir yang dipakai; kegagalan memuat mempertahankan halaman yang sudah terbuka. Daftar subtes dimuat bersamaan untuk mengurangi waktu tunggu.

Tampilan mobile merapatkan padding kartu, memperbesar area sentuh toolbar dan kolom input, serta memakai area Simpan yang lebih ringkas. Panduan mengunci guliran halaman di belakang modal. Tabel dan rumus panjang dapat digeser di dalam area masing-masing agar halaman tidak melebar. Pemformatan beberapa baris opsi mempertahankan penanda yang seimbang saat format dibatalkan.


Pengelolaan akun menyimpan `public.editors.created_by` ketika akun dibuat. Teacher hanya melihat user buatannya; teacher admin melihat teacher/user buatannya dan user yang dibuat teacher tersebut; admin melihat semua teacher admin, teacher, dan user. Pembatasan yang sama berlaku pada tindakan hapus di Edge Function. Jalankan `supabase/upgrade-account-ownership.sql` sebelum deploy ulang `editor-management` untuk pembaruan ini. Relasi pembuat memakai `ON DELETE SET NULL`, sehingga menghapus admin, teacher admin, atau teacher tidak menghapus akun bawahannya. Akun yang kehilangan pembuat tetap dapat dikelola admin/superadmin. Akun lama tanpa catatan pembuat tidak otomatis dikaitkan dengan teacher/teacher admin tertentu.


### Autofill profil dan pemulihan akun lama

Formulir ganti email dan sandi baru dipasang saat tombol Ubah email/Ubah sandi dibuka. Kolom akun saat ini mengikuti akun yang sedang masuk; pembatalan, penyimpanan berhasil, dan pemulihan halaman dari cache browser membersihkan kolom. Form login memakai nama kolom username/password serta autocomplete standar; prompt simpan sandi tetap mengikuti pengaturan browser/password manager.

Superadmin dapat membuka **Pulihkan akun** di Kelola semua role. Daftar hanya memuat akun yang masih ada di Supabase Auth tetapi tidak memiliki baris akses di public.editors. Pilih role, nama lengkap (wajib untuk user), dan pengelola aktif dengan role lebih tinggi. Pemulihan mempertahankan ID Auth, mengembalikan sandi default role, dan memberi status pending sampai pemilik membuat sandi pribadi. Akun yang sudah memiliki role ditolak; pengelolaan akun normal tetap digunakan. Teacher/admin tidak dapat memanggil fitur ini melalui UI maupun API. Jika pembaruan sandi gagal, baris akses yang baru dibuat dibatalkan. Deploy Edge Function editor-management sebelum website; tidak memerlukan migrasi database.


### Hapus laman permanen

Teacher admin, admin, dan superadmin aktif dapat memilih **Hapus halaman**. Satu popup menampilkan judul laman dan meminta konfirmasi. Batal tidak mengirim permintaan; setuju langsung menghapus konten permanen tanpa memindahkannya ke Sampah. Beranda, daftar kategori, dan pengenalan subtes tetap dilindungi.

Jalankan [supabase/upgrade-direct-page-delete.sql](supabase/upgrade-direct-page-delete.sql) setelah `upgrade-title-pages-review.sql` sebelum menerbitkan frontend baru. Migrasi hanya memasang fungsi; tidak menghapus laman apa pun saat dijalankan. Fungsi menghapus baris laman, alias URL, referensi pada urutan kategori, dan salinan konten pada tabel cadangan migrasi yang diketahui dalam satu transaksi. Gambar tetap disimpan karena dapat digunakan laman lain. Cadangan layanan/ekspor di luar aplikasi mengikuti retensinya sendiri.

Editor hanya menyediakan **Hapus halaman → konfirmasi → hapus permanen**. Tombol, panel, dan tindakan pemulihan arsip lama sudah dihilangkan. Server lokal menghapus JSON aktif/arsip dan referensi urutannya secara langsung, dengan perlindungan halaman sistem dan gambar bersama yang sama.

Field `number` pada root JSON tidak diperlukan. Identitas laman memakai slug judul; nomor soal, jawaban numerik, dan gaya daftar `number` tetap berlaku.

### Editor dengan daftar bagian

Editor konten menampilkan satu bagian Materi atau satu soal pada satu waktu. Gunakan daftar di kiri untuk berpindah, tombol Naik/Turun untuk mengatur urutan bagian dan konten, Duplikasi untuk menyalin struktur, dan Urungkan untuk mengembalikan perubahan selama halaman masih terbuka. Beranda dan pengaturan kategori tetap dapat diedit. URL editor menyimpan ID halaman aktif agar reload kembali ke halaman tersebut.

**Impor JSON** menerima file atau teks maksimal 500 KB. Pilih halaman tujuan dahulu, periksa ringkasan, lalu konfirmasi penggantian isi editor. Impor tidak langsung menyimpan ke Supabase; tekan **Simpan perubahan** setelah memeriksa hasil. Mode **JSON lanjutan** juga memvalidasi struktur sebelum diterapkan atau disimpan. Pengaturan peran, gambar, dan fitur Sampah tetap memakai backend yang sama.

**Markdown** tersedia untuk bagian Materi, termasuk pengenalan subtes. Mode ini mendukung paragraf, subjudul `###`, daftar datar poin/angka, rumus `$$` pada baris terpisah, serta catatan `> [!NOTE] Label` dan definisi `> [!DEFINITION] Label` dengan isi diawali `>`. Bold, italic, strikethrough, dan rumus sebaris memakai penulisan yang sama dengan halaman pembaca. Gambar, tabel, daftar bertingkat/huruf, dan blok dengan metadata khusus tidak dikonversi ke Markdown; semuanya dipertahankan pada urutan semula dan dapat diedit atau dipindahkan lewat Visual. Isi Markdown diterapkan saat berpindah mode/bagian atau menyimpan; kesalahan penulisan menghentikan perpindahan dan penyimpanan. Latihan/Contoh Soal tetap menggunakan formulir soal dan JSON agar kunci, gambar, serta pengaturan penilaian tetap lengkap.

**Pratinjau laman** membuka seluruh isi editor dalam popup dengan renderer dan gaya halaman siswa yang sama. Popup memakai salinan mandiri, termasuk perubahan JSON/Markdown yang belum diterapkan, tanpa menekan Simpan atau mengubah model editor. Gambar, tabel, daftar bertingkat, metadata khusus, serta urutan bagian/konten tetap utuh. Navigasi daftar isi dan interaksi contoh/latihan tetap tersedia di popup; tautan ke halaman lain tidak meninggalkan pratinjau. **Buka versi tersimpan** membuka halaman yang sudah disimpan pada website. Pengubahan teks dan impor tidak membuat salinan draf di backend; tombol Simpan perubahan memperbarui halaman aktif seperti sebelumnya.

Kontrol Naik/Turun pada daftar kiri ditempatkan di atas daftar dan berlaku untuk bagian/soal yang sedang dipilih. Hanya daftar yang menggulir, sehingga kontrol dan indikator pilihan tetap terlihat. Tombol naik/turun pada bagian/konten di area edit tetap tersedia. Judul halaman dan bagian membungkus otomatis saat panjang atau ukuran layar berubah. Pratinjau tidak memerlukan perubahan skema Supabase maupun hak akses baru.

Di popup Pratinjau laman, pilih **Desktop (1280 px)** atau **Mobile (390 px)**. Lebar viewport iframe benar-benar diubah agar breakpoint halaman mengikuti ukuran tersebut; tampilan diskalakan bila ruang popup lebih kecil. Pergantian ukuran tidak memuat ulang iframe, mengirim ulang konten, menerapkan JSON/Markdown, atau menyimpan perubahan. Isi, jawaban latihan sementara, dan struktur khusus tetap dipertahankan.

**Informasi halaman** pada daftar kiri mengatur Judul halaman, Deskripsi singkat, dan pengaturan pembahasan latihan. Formulir ini tidak diulang ketika mengedit bagian atau soal. **Pratinjau bagian** di kanan atas editor membuka panel yang mengikuti bagian/soal aktif dan perubahan Visual, Markdown, atau JSON; tombol Tutup menutup panel tanpa menyimpan atau menerapkan draf. **Pratinjau laman** tetap membuka popup penuh dengan pilihan Desktop/Mobile secara terpisah.


### Visibilitas tab navigasi per subtes

Admin dan superadmin dapat membuka **Pengaturan navigasi** di toolbar editor, memilih subtes, lalu mengatur tampilan tab **Materi**, **Contoh Soal**, dan **Latihan Soal**. Centang berarti tampil; hilangkan centang untuk menyembunyikan. Klik **Simpan pengaturan** untuk menerapkan pilihan pada subtes tersebut. Subtes lain tidak berubah dan semua tab tampil secara default. Pengaturan ini terpisah dari draf konten: menyimpannya tidak menyimpan atau membuang perubahan editor. `teacher_admin` tetap dapat mengedit konten tetapi tidak dapat mengubah pengaturan ini.

Untuk situs Supabase yang sudah terpasang, jalankan [supabase/upgrade-navigation-visibility.sql](supabase/upgrade-navigation-visibility.sql) sekali di SQL Editor sebelum memakai pengaturan ini. Instalasi baru sudah mencakup tabel dan kebijakan tersebut dalam `supabase/setup.sql`. Kebijakan database membatasi perubahan ke role aktif `admin` dan `superadmin`; preferensi tersimpan di tabel `subtest_navigation`. Server lokal menyimpan preferensi di `.data/navigation-<subtes>.json`. Pengaturan hanya menghilangkan tombol kategori pada navigasi pengguna desktop dan mobile. Konten, daftar editor, breadcrumb, dan akses melalui URL langsung tetap tersedia.

**Lihat Situs** pada header editor membuka tab baru menuju versi tersimpan dari halaman yang sedang diedit, termasuk subtes, kategori, dan ID halamannya. Gunakan **Pratinjau laman** untuk melihat perubahan yang belum disimpan. Pertanyaan, pilihan jawaban, dan pembahasan pada contoh/latihan memakai bobot teks biasa sehingga **bold**, *italic*, dan ~~coret~~ terlihat jelas. Latihan memakai kartu kuning dengan susunan pertanyaan, gambar, lalu opsi secara vertikal seperti contoh soal; navigasi nomor, isian singkat, penyelesaian, dan riwayat jawaban tetap tersedia.


### Migrasi struktur PU ke `pages/pu/`

Semua subtes kini memakai ID `<subtes>/<kategori>/<halaman>`. Contoh: `materi/page-1` menjadi `pu/materi/page-1`, `contoh-soal/page-1` menjadi `pu/contoh-soal/page-1`, dan `latihan-soal` menjadi `pu/latihan-soal`. Beranda tetap `beranda`. ID lama masih diterima oleh editor, pembaca, dan API server lokal sebagai alias ke ID baru. Tautan `pages/belajar/index.html?subtes=pu&kategori=materi&halaman=page-1` tetap sama. Tautan HTML lama di `pages/materi/`, `pages/contoh-soal/`, serta `pages/latihan-soal/` dialihkan oleh `404.html` ke alamat baru, termasuk query dan anchor bagian materi.

**Untuk Supabase yang sudah berisi konten:**

1. Siapkan backup tabel `public.pages` melalui fasilitas backup/ekspor yang biasa dipakai. Hentikan sementara pengeditan PU dan tutup tab editor lama selama penerapan.
2. Terbitkan kode baru ini terlebih dahulu. Pembaca baru dapat membaca ID PU lama sebagai fallback selama SQL belum dijalankan; jangan menyimpan, menambah, atau menghapus konten PU pada masa transisi ini.
3. Buka proyek Supabase website di Dashboard → **SQL Editor → New query**. Migrasi ini ditujukan untuk proyek yang sudah memakai hierarki role, multi-subtes, dan Sampah halaman (`upgrade-multi-subtests.sql` dan `upgrade-page-purge.sql`).
4. Salin seluruh [supabase/upgrade-pu-prefix.sql](supabase/upgrade-pu-prefix.sql), lalu klik **Run**. Skrip berjalan dalam transaksi: mengubah ID PU aktif dan Sampah, memperbarui constraint, daftar publik, aturan baca, serta fungsi hapus permanen. Isi JSON, timestamp Sampah, akun, dan pengaturan navigasi tidak diubah. Instalasi baru cukup memakai `supabase/setup.sql` terbaru.
5. Jika ada pesan **Konflik ID PU**, transaksi dibatalkan. Artinya, misalnya `materi/page-1` dan `pu/materi/page-1` sama-sama ada. Bandingkan dan cadangkan kedua konten melalui pengelola database sebelum menentukan versi yang dipertahankan. Skrip tidak memilih atau menimpa salah satunya secara otomatis. Bila SQL Editor masih berada dalam transaksi gagal, jalankan `rollback;` sebelum query selanjutnya.
6. Setelah berhasil, verifikasi lewat query berikut. Hasil query pertama harus `0`; query kedua menunjukkan ID baru beserta status Sampahnya:

   ```sql
   select count(*) as sisa_id_lama from public.pages
   where id ~ '^(materi|contoh-soal|latihan-soal)(/|$)';

   select id, content->>'title' as title, deleted_at from public.pages
   where id like 'pu/%' order by id;
   ```

7. Refresh website dan buka ulang editor. Periksa ketiga kategori PU, gambar di dalam soal/materi, preview, Simpan, dan Sampah. Coba tautan lama seperti `pages/materi/page-1/index.html` serta tautan baru `pages/pu/materi/page-1/index.html`. Semua tab kategori tetap mengikuti pengaturan navigasi PU yang sudah disimpan. Subtes lain tidak berpindah ID.

Migrasi boleh dijalankan kembali bila sudah sukses. Jangan menjalankan ulang skrip upgrade struktur lama setelah migrasi ini, karena skrip tersebut masih menggambarkan struktur sebelum prefix PU. Tidak perlu memindahkan objek Supabase Storage: URL gambar lama disimpan utuh dalam JSON. Unggahan baru memakai prefix `pu/`, sementara gambar lama tetap diambil melalui URL semula.

**Untuk data server lokal:** hentikan server, lalu jalankan `npm run migrate:pu` dari folder proyek sebelum `npm start`. Perintah ini memindahkan `file.json` aktif dan Sampah ke folder `pu/`, memverifikasi salinan aset dan halaman baru, memperbarui referensi statis dalam JSON, lalu menghapus ketiga folder lama. Semua benturan diperiksa sebelum pemindahan; berkas yang berbeda tidak ditimpa. Perintah dapat dijalankan kembali. Data lokal tetap diabaikan Git melalui `/pages/pu/**/file.json`; jangan memasukkan JSON materi privat ke commit. Struktur pada workspace ini sudah dimigrasikan.


### Finalisasi penghapusan folder PU lama

Folder `pages/materi/`, `pages/contoh-soal/`, dan `pages/latihan-soal/` sudah dihapus dari workspace. Satu gambar PNG lama memiliki salinan identik di `pages/pu/contoh-soal/page-2/images/`; satu referensi lokal dan satu halaman Supabase yang masih memakai URL statis lama sudah diperbarui. Arsip `legacy/` kemudian dipindahkan ke cadangan eksternal pada pembersihan 9 Desember 2026. CSS kosong/tidak digunakan, konfigurasi editor `pages/admin/file.json` yang sudah tidak dibaca, folder `docs/` kosong, serta metadata Finder di root dan `pages/` dibersihkan.

[upgrade-pu-static-paths.sql](supabase/upgrade-pu-static-paths.sql) sudah dijalankan pada proyek Supabase website. SQL tersebut mencadangkan tabel `pages` ke schema privat `migration_backups`, lalu memperbarui URL statis secara rekursif di konten aktif dan Sampah. Jumlah halaman tetap 154; satu halaman berubah hanya pada referensi yang diharapkan, dan tidak ada lagi referensi `pages/materi/`, `pages/contoh-soal/`, atau `pages/latihan-soal/` dalam konten online saat verifikasi. Objek/URL Supabase Storage tidak dipindahkan, karena tetap menjadi lokasi gambar yang sah dan tidak bergantung pada folder repository. Cadangan ini memuat konten privat dan tidak boleh diekspor ke repository publik.

GitHub Pages memakai `404.html` untuk tautan lama: browser yang membuka URL lama akan diarahkan dengan JavaScript ke URL baru. Query dan anchor dipertahankan; URL lain yang tidak dikenal tetap menjadi halaman tidak ditemukan. Respons awal tautan lama berstatus HTTP 404, bukan redirect HTTP 301, dan membutuhkan JavaScript. Gambar di konten website sudah memakai alamat baru. Penyematan URL gambar lama langsung melalui `<img>` di situs lain tidak dapat dialihkan oleh JavaScript halaman 404; penyematan eksternal tersebut perlu memakai URL baru. Server lokal melayani alias path lama langsung dari folder `pu/`, termasuk gambar dan JSON.

Saat perubahan ini diterbitkan, sertakan `404.html` bersama penghapusan folder lama dalam deployment yang sama. Perubahan URL statis tidak memerlukan perubahan sandi, akun, atau pengaturan navigasi. Untuk checkout lokal lain, jalankan `npm run migrate:pu` sebelum mulai server; perintah dapat dijalankan ulang dan hanya memproses folder konten lokal.

## Slug judul dan pembahasan per role · 10 Desember 2026

Rilis editor ini memerlukan [upgrade-title-pages-review.sql](supabase/upgrade-title-pages-review.sql) sebelum frontend dipublikasikan. Migrasi mengganti ID nomor aktif/Sampah dengan slug judul, mempertahankan tautan lama melalui alias, serta memasang penyaringan pembahasan di API. Purge membersihkan halaman, alias, dan snapshot migrasi lama yang diketahui. Baca [panduan penerapan](docs/07-deployment-dan-migrasi.md#rilis-slug-judul-dan-pembahasan-per-role) dan [alur editor](docs/04-konten-dan-editor.md#judul-halaman-hapus-dan-akses-pembahasan). Untuk data lokal, hentikan server lalu jalankan `npm run migrate:titles` dan mulai ulang. Jalankan `npm run check` serta `npm run check:database` untuk validasi terisolasi.

## A4 Preview / Export PDF

Admin dan superadmin aktif mendapat tombol ikon cetak di kanan atas header **halaman baca** materi, contoh soal, dan latihan soal. Tombol membuka preview layar penuh dari satu laman yang sudah tersimpan. Semua soal dimasukkan, termasuk soal yang tidak sedang dibuka pada latihan interaktif. Preview memeriksa kembali akses; membuka URL `/pages/a4-preview/index.html?subtes=pu&kategori=materi&halaman=<slug>` secara langsung juga memerlukan akses admin/superadmin. Data diambil melalui API konten tersimpan dengan `editing: true` agar admin memperoleh kunci/pembahasan lengkap, mengikuti otorisasi API yang sudah ada. Fitur tidak menyimpan perubahan konten dan tidak memerlukan migrasi database baru.

Preview menampilkan lembar A4 portrait 210 × 297 mm, margin isi 15 mm, latar putih solid, batas lembar tipis, serta nomor halaman. Zoom dan lebar layar tidak mengubah paginasi. Soal yang muat satu halaman tetap utuh, meskipun menyisakan ruang kosong. Konten yang lebih panjang dilanjutkan pada batas blok/paragraf dan, jika perlu, antarbaris teks. Tabel panjang dibagi antarbaris dengan header berulang; baris sangat tinggi dapat dilanjutkan, dan sel gabungan dijaga sebagai kelompok selama muat. Font, gambar, serta rumus ditunggu sebelum pengukuran. Kegagalan memuat gambar atau elemen yang tidak bisa dimuat dalam A4 menghentikan pencetakan dan menampilkan pesan.

Untuk contoh/latihan soal, checkbox **Sertakan kunci jawaban** dan **Sertakan pembahasan** bekerja secara independen, keduanya nonaktif secara default. Bagian yang dipilih dikumpulkan setelah seluruh soal, mulai pada halaman baru. Data yang belum tersedia dilewati dengan pemberitahuan. Kembali menutup preview dan memulihkan posisi baca.

Pilih **Cetak / Simpan PDF**, lalu tujuan **Save as PDF** pada browser. Gunakan A4 portrait, skala 100%, margin browser **Tidak ada / None** (margin 15 mm sudah berada di lembar), header/footer browser nonaktif, dan background graphics aktif. Preview dan cetak memakai DOM lembar yang sama, termasuk nomor dan pemisahan halaman; jarak antarkertas dan toolbar hanya tampil di layar. Browser tetap menentukan dialog, nama/lokasi penyimpanan, serta hasil rasterisasi akhir. PDF tidak diunduh otomatis.

Validasi: `npm run check` untuk regresi proyek. `npm run check:a4` menjalankan uji browser dengan fixture dan akun sintetis, tanpa membaca atau mengubah akun/konten asli. Uji ini memerlukan paket Playwright dan Chromium yang telah diinstal (`npx playwright install chromium`); bila memakai runtime terpisah, isi `PLAYWRIGHT_MODULE` dengan path absolut ke `playwright/index.mjs`. PDF dan tangkapan preview uji ditulis ke `tmp/pdfs/a4-check/` (diabaikan Git), atau direktori yang ditentukan melalui `A4_TEST_OUTPUT`.
