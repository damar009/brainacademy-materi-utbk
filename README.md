# Brain Academy · Penalaran Umum

Situs materi Penalaran Umum berbasis HTML, CSS, JavaScript, dan JSON. Tampilan halaman publik mengikuti struktur desain pada halaman materi asli di folder `legacy/`: hero terpusat, badge topik, kartu materi, kotak contoh, dan kuis.

## Menjalankan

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
