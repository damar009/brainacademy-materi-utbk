# Brain Academy · Penalaran Umum

Situs materi Penalaran Umum berbasis HTML, CSS, JavaScript, dan JSON. Tampilan halaman publik mengikuti struktur desain pada halaman materi asli di folder `legacy/`: hero terpusat, badge topik, kartu materi, kotak contoh, dan kuis.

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
5. Atur **Authentication → URL Configuration → Site URL** ke `https://damar009.github.io/pu_testing/pages/admin/accept.html`. Undang akun editor dari **Authentication → Users**. Penerima membuka tautan undangan dan membuat sandi di halaman aktivasi.
6. Buka halaman `/pages/admin/index.html` di situs GitHub Pages dan masuk dengan akun editor Supabase. Setelah disimpan, konten halaman tersimpan di database dan langsung dibaca oleh halaman publik. Halaman online dibaca dari Supabase. `file.json` hanya untuk server lokal dan tidak diterbitkan. Gambar baru disimpan di Supabase Storage.

Pada login online, tautan **Lupa sandi?** mengirim email pemulihan melalui Supabase Auth. Tautan email membuka `/pages/admin/accept.html`, tempat admin membuat sandi baru. Proyek ini memakai `https://damar009.github.io/pu_testing/pages/admin/accept.html` sebagai Site URL Supabase. Pengiriman email tetap mengikuti batas layanan email Supabase. Untuk pemakaian rutin, atur SMTP sendiri.

Perubahan editor online **tidak otomatis menjadi commit GitHub**. Simpan cadangan database dan Storage di Supabase sesuai kebutuhan. Untuk mengelola editor dari panel online, deploy Edge Function [editor-management](supabase/functions/editor-management/index.ts) di proyek Supabase. Fungsi ini memverifikasi sesi dan hierarki peran pada setiap permintaan, lalu menggunakan secret key yang hanya tersedia di server. Jangan salin secret key ke situs GitHub Pages. Peran pengelola membuat akun di bawah perannya melalui **Profil admin** dengan email sebagai username dan sandi sementara. Pembuatan akun ini tidak mengirim email Supabase. Akun baru berstatus `pending`; setelah masuk dengan sandi sementara, pemilik akun harus membuat sandi pribadi di `/pages/admin/activate.html` sebelum dapat mengedit halaman atau mengunggah gambar. Bagikan sandi sementara secara privat. Email akun langsung ditandai terkonfirmasi oleh admin, jadi pastikan alamat dan penerima benar. Peran pengelola juga dapat mencabut akses akun di bawahnya; tindakan ini menghapus keanggotaan editor, bukan akun Supabase Auth. Jika akses akun lama dibuat ulang, sandi lamanya diganti oleh sandi sementara baru. Panel manajemen admin lama tetap berlaku untuk server lokal.

Akun `user` baru wajib memiliki **nama lengkap**, email, dan sandi sementara (minimal 10 karakter). Watermark berulang pada halaman materi, contoh soal, dan latihan soal menampilkan nama lengkap serta email untuk `user`, dan hanya email untuk `teacher_admin` serta `teacher`. Polanya melekat pada dokumen sehingga ikut bergerak ketika halaman di-scroll; beranda tidak menampilkan watermark. Watermark membantu mengidentifikasi tangkapan layar, tetapi tidak mencegah penyalinan konten.

### Hierarki akses online

| Peran | Mengelola akun | Mengedit materi | Membaca semua halaman |
| --- | --- | --- | --- |
| superadmin | admin, teacher_admin, teacher, user | Ya | Ya |
| admin | teacher_admin, teacher, user | Ya | Ya |
| teacher_admin | teacher, user | Ya | Ya |
| teacher | user | Tidak | Ya |
| user | Tidak | Tidak | Ya |
| Belum terdaftar | Tidak | Tidak | Beranda saja |

Jalankan `supabase/seed-missing-pages.sql` sebelum `supabase/upgrade-role-hierarchy.sql`. Pada instalasi yang sudah memakai hierarki lama, jalankan `supabase/upgrade-teacher-content-access.sql`. Seed hanya mengisi halaman yang belum ada; perubahan online tidak ditimpa. Setelah migrasi, hapus `file.json` dari **repo yang diterbitkan** agar pengunjung tidak dapat mengambil salinan materi dari GitHub Pages. Berkas lokal tetap dipakai server lokal. Histori Git lama yang pernah memuat materi masih dapat diakses selama repo publik; untuk konten yang benar-benar rahasia, gunakan repo privat dan hapus histori publik atau pindah ke repo baru. Gambar lama di repo dan gambar di bucket publik tetap dapat diakses lewat URL langsung.

Untuk proyek yang sudah memakai setup sebelumnya, jalankan [supabase/upgrade-pending-admins.sql](supabase/upgrade-pending-admins.sql) sekali sebelum menerbitkan versi baru Edge Function. Migrasi ini membuat akun lama tetap aktif dan membatasi akun `pending` pada tingkat database.

Untuk proyek yang sudah memakai setup awal, jalankan [supabase/upgrade-superadmin.sql](supabase/upgrade-superadmin.sql) sekali. Setelah mengundang `achmad.damanhuri@ruangguru.id` melalui **Authentication → Users**, beri peran superadmin:

```sql
insert into public.editors (user_id, role)
select id, 'superadmin' from auth.users
where email = 'achmad.damanhuri@ruangguru.id';
```

Hanya satu akun dapat memiliki peran superadmin. Tidak ada sandi bawaan online. Superadmin membuat sandi sementara saat menambahkan admin; pemilik akun menggantinya saat pertama kali masuk.

### Server lokal

Butuh Node.js 18 atau lebih baru. Jalankan `npm install` jika dependensi belum terpasang.

```sh
npm start
```

Buka `http://127.0.0.1:3000`. Panel admin berada di `/pages/admin/index.html`. Server hanya mendengarkan `127.0.0.1` secara default. Set `HOST` dan `PORT` jika perlu menjalankannya di lingkungan lain; gunakan HTTPS dan kontrol akses jaringan sebelum membuka panel admin ke internet.

Pada startup pertama, server membuat satu akun super admin sementara: **superadmin@example.com** dengan sandi **Admin12345!**. Masuk lalu ganti sandinya melalui Pengaturan akun. Data akun tersimpan di `.data/admin-users.json` dalam bentuk hash sandi dan tidak disajikan oleh server sebagai file publik. Super admin dapat menambah admin lain; peran super admin tidak dapat diberikan melalui panel. Setelah akun dibuat, restart server tidak mereset sandinya.

Profil akun berada di `/pages/admin/profile.html`. Di sana admin dapat mengganti email dan sandi sendiri. Super admin dapat menambah admin, mereset sandi admin, dan menghapus admin. Akun super admin tunggal tidak dapat dihapus atau direset dari daftar tersebut. Editor Beranda memakai bagian yang dapat dilipat; `homeCopy` mengatur judul dan label kartu agar tampilan dapat digunakan untuk subtes lain.

## Hierarki halaman

- `pages/beranda/`: halaman awal.
- `pages/materi/`: indeks Materi dan `page-1` sampai `page-20`.
- `pages/contoh-soal/`: indeks Contoh Soal dan `page-1` sampai `page-20`.
- `pages/latihan-soal/`: indeks Latihan Soal dan `page-1` sampai `page-20`.

Setiap halaman memiliki `index.html`, `file.json`, dan folder `images/`. Semua halaman publik merujuk ke stylesheet umum `assets/css/style.css` dan renderer umum `assets/js/site.js`. Admin cukup mengedit `file.json` setiap halaman; tidak perlu mengubah HTML atau CSS untuk mengatur konten. Panel admin memiliki CSS dan JavaScript khusus untuk antarmuka editornya. Perubahan ditulis ke `file.json` secara atomik.

Pada halaman Materi, `sections[].content[]` menentukan urutan serta jenis kontainer. Nilai `type` yang didukung ialah `paragraph`, `subheading`, `definition`, `note`, `list`, `table`, dan `formula`. Rumus LaTeX inline memakai `$...$` dalam teks; blok `formula` memakai LaTeX tanpa pembatas dolar. KaTeX disimpan lokal di `assets/vendor/katex/`. Daftar dapat berisi `details` agar premis dan simpulan tampil pada baris tersendiri. `heading` adalah judul lengkap materi; `navTitle` dan `navGroup` opsional untuk membuat daftar isi singkat dan berkelompok. Contoh lengkap format JSON ada di `docs/prompt-konversi-pdf.md` dan `pages/materi/page-1/file.json`.

Editor admin mendukung unggah gambar PNG, JPG, dan WebP. Berkas sumber sampai 20 MB dikecilkan di browser jika ukurannya besar; berkas yang dikirim ke server tetap dibatasi 5 MB. Beranda menyimpan gambar pada `images[]`, Materi memakai blok `type: "image"`, sedangkan Contoh Soal dan Latihan Soal memakai `questions[].images[]`. File disimpan di folder `images/` halaman terkait; simpan perubahan halaman setelah unggah agar gambar tampil. Teks alternatif (`alt`) dan keterangan (`caption`) dapat diedit di panel gambar.

KaTeX hanya diunduh saat konten memiliki rumus. Aset statis memakai cache singkat dan ETag; gambar unggahan memakai URL unik dengan cache panjang. JSON halaman tetap tidak di-cache sehingga perubahan admin langsung tersedia.

Server lokal diperlukan untuk memuat JSON lewat `fetch`. Menjalankan `index.html` langsung dari `file://` tidak didukung.

## Perbedaan Contoh Soal dan Latihan Soal

Satu PDF dapat dikonversi menjadi satu halaman dengan judul pilihan admin. Foldernya tetap `page-1` sampai `page-20`; daftar kategori mengambil judul dari tiap `file.json`. Contoh Soal menyimpan satu atau lebih soal di `questions[]`. Jika kunci dan pembahasan tersedia, keduanya ditampilkan melalui tombol **View Solution**. Latihan Soal memiliki navigasi nomor sehingga siswa bisa melompat antarsoal dan mengubah jawaban sebelum selesai. Setelah selesai, riwayat jawaban selalu tersedia. Kunci, nilai, dan pembahasan hanya ditampilkan bila `settings.showAnswerReview` diaktifkan oleh admin; nilai awalnya `false`.

Prompt konversi PDF yang sesuai ada di `docs/prompt-konversi-pdf.md`.
