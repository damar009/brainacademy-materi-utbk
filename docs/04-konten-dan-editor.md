# 04 · Kontrak konten dan editor

## Identitas dan URL halaman

ID adalah identitas penyimpanan; URL adalah cara membukanya. Contoh:

| Jenis | ID | URL relatif |
| --- | --- | --- |
| Beranda | `beranda` | `index.html` |
| Daftar materi | `pu/materi` | `pages/belajar/index.html?subtes=pu&kategori=materi` |
| Pengenalan | `pu/materi/pengenalan` | `pages/belajar/index.html?subtes=pu&kategori=materi&halaman=pengenalan` |
| Halaman materi | `pu/materi/page-1` | `pages/belajar/index.html?subtes=pu&kategori=materi&halaman=page-1` |
| Contoh subtes lain | `pk/latihan-soal/page-1` | Query `subtes=pk&kategori=latihan-soal&halaman=page-1` pada shell belajar |

Semua subtes menggunakan prefix. Alias PU tanpa `pu/` tetap dikenali helper dan server. `page-N` menerima bilangan positif sesuai pola katalog; `page-0` tidak valid. `pengenalan` hanya valid untuk kategori materi. `number` di root JSON tidak diperlukan dan dibuang oleh normalisasi/trigger; nomor soal atau nilai jawaban di dalam isi tidak dibuang.

Daftar mengambil judul/deskripsi secara dinamis. Jangan menganggap adanya `page-20/index.html` berarti konten page-20 ada di database, atau jumlah halaman maksimal adalah 20. Alokasi halaman baru memperhitungkan halaman aktif dan Sampah agar ID yang belum dipurge tidak dipakai ulang.

## Field umum

| Field | Arti |
| --- | --- |
| `title` | Judul halaman, string tidak kosong. |
| `description` | Deskripsi ringkas; pada editor yang menyiapkan dokumen, nilai yang tidak ada dapat dinormalisasi menjadi string kosong. |
| `eyebrow` | Label tampilan opsional. |
| `category` | Kategori isi, disesuaikan dengan halaman tujuan. |
| `sections` | Bagian-bagian materi. |
| `questions` | Kumpulan soal pada contoh/latihan. |
| `settings` | Pengaturan latihan, termasuk `showAnswerReview`. |

Beranda mempunyai schema tersendiri: `framework`, `generalReasoning`, `testGroups`, `categories`, serta `source`, `homeCopy`, dan `images` bila diperlukan. Gunakan [contoh beranda buatan](contoh/beranda.demo.json) agar field minimum sesuai validator lokal; jangan mengganti beranda dengan schema materi.

## Materi

`sections[]` berisi `heading` dan `content[]`. `navTitle` memendekkan judul daftar isi; `navGroup` mengelompokkan bagian. Urutan array menentukan urutan tampilan.

| `content[].type` | Field dan kegunaan |
| --- | --- |
| `paragraph` | `text`: paragraf. |
| `subheading` | `text`: judul kecil di dalam bagian. |
| `definition` | `text`, `label` opsional: kotak definisi. |
| `note` | `text`, `label` opsional: kotak catatan. |
| `formula` | `text`: LaTeX blok tanpa pembatas dolar pada JSON. |
| `list` | `style`: `bullet`, `number`, atau `letter`; `items[]` berisi `text`, `label` opsional, dan `details[]` opsional. |
| `table` | `headers[]` dan `rows[][]` berupa string; jumlah sel setiap baris sama dengan jumlah header. |
| `image` | `src`, `alt`; `caption` opsional. |

Contoh lengkap tanpa materi privat ada di [materi.demo.json](contoh/materi.demo.json). Schema bukan JSON Schema formal yang disimpan terpusat: periksa `document.js`, `checkQuestions()` dalam editor, `server.mjs`, serta renderer ketika menambah tipe atau field.

## Contoh soal dan latihan

| Field soal | Aturan |
| --- | --- |
| `prompt` | Teks pertanyaan; pemeriksaan Simpan menolak prompt kosong. |
| `options` | Array string. Kosong untuk jawaban singkat; satu opsi tidak valid, pilihan ganda minimal dua opsi. |
| `answer` | String kunci atau `null` bila belum tersedia. Gunakan label opsi yang sesuai, misalnya `A`; jawaban numerik juga ditulis string. |
| `explanation` | String pembahasan atau `null` bila belum tersedia. |
| `topic` | Label topik opsional. |
| `images` | Array gambar opsional dengan `src`, `alt`, `caption` opsional. |

Contoh soal menampilkan tombol pembahasan bila tersedia. Pada latihan, `settings.showAnswerReview` default `false`. Aktifkan hanya bila semua soal memiliki kunci dan pembahasan; editor melakukan pemeriksaan tambahan sebelum menyimpan. Kunci yang hilang tidak boleh ditebak oleh sistem maintenance.

Latihan menyimpan pilihan dan menampilkan riwayat selama interaksi halaman. Tidak ada tabel progres siswa di schema proyek ini; jangan menjanjikan hasil akan tetap ada setelah pindah perangkat/reload. Menyembunyikan review merupakan aturan antarmuka; kunci yang sudah dikirim dalam JSON tetap dapat dilihat pengguna teknis yang berhak membaca halaman.

## Format teks dan rumus

Parser bersama menerima `**tebal**`, `*miring*`, `~~coret~~`, serta rumus inline `$...$`. HTML diperlakukan sebagai teks, bukan markup yang bebas dijalankan. Garis bawah biasa bukan penanda italic. Tanda literal dapat di-escape sesuai panduan toolbar.

Dalam formulir visual, LaTeX dapat diketik langsung seperti `$\frac{1}{2}$`. Dalam string JSON, backslash harus di-escape: `"$\\frac{1}{2}$"`. Baris baru di string JSON menggunakan `\n`. Jangan mengganti semua backslash dengan operasi pencarian umum karena dapat merusak rumus.

KaTeX dimuat saat diperlukan dari aset vendor lokal. Renderer memakai `trust:false`. Menambahkan paket npm tidak otomatis memperbarui salinan KaTeX yang dibaca browser; keduanya perlu ditinjau bersama bila upgrade.

## Mode editor dan batas Markdown

Visual bekerja pada bagian/soal aktif. Informasi halaman mengatur judul/deskripsi dan pengaturan latihan. JSON lanjutan mengedit model seluruh halaman. Markdown hanya tersedia untuk bagian materi, termasuk pengenalan.

Markdown mendukung paragraf, subjudul, daftar datar poin/angka, rumus blok dengan `$$` pada baris terpisah, serta `> [!NOTE]` dan `> [!DEFINITION]`. Gambar, tabel, daftar bertingkat/huruf, dan blok bermetadata khusus dipertahankan sebagai blok Visual. Parser tidak mengubah semua JSON menjadi Markdown; blok yang tidak didukung tidak boleh hilang saat berpindah mode.

Impor menerima teks/file maksimum 500.000 byte. Pilih halaman tujuan, periksa ringkasan, konfirmasi penggantian draf, lihat preview, lalu Simpan. Impor ke kategori yang salah ditolak. Tidak ada penggabungan otomatis isi baru dengan materi online yang lebih mutakhir.

## Gambar

Editor menerima PNG, JPG/JPEG, dan WebP; sumber maksimal 20 MiB. Berkas besar dapat dikecilkan di browser, sisi terpanjang ditargetkan maksimal 2000 piksel pada proses optimasi, lalu hasil unggah dibatasi 5 MiB. Batas bucket dalam setup juga 5 MiB.

Online memakai bucket `materi-images`; lokal memakai `pages/<id>/images/`. Nama hasil unggah unik. Unggah dan Simpan adalah dua langkah: gambar dapat sudah terunggah walaupun draf belum disimpan, sehingga berkas yang tidak dirujuk mungkin tertinggal.

`imageUrl()` membatasi gambar ke path statis yang dikenali atau bucket pada origin Supabase yang dikonfigurasi. URL internet sembarang tidak otomatis tampil. Dalam mode lokal yang menonaktifkan Supabase, gambar remote Storage produksi tidak otomatis mendapat dukungan preview; gunakan gambar lokal untuk fixture.

## Penghapusan dan arsip lama

Arsip lama hanya memuat laman isi dari alur hapus sebelumnya. Beranda, daftar kategori, dan pengenalan dilindungi. Arsip online ditandai `deleted_at`; arsip lokal berada di `.data/deleted-pages/`. Daftar siswa tidak menampilkan arsip. Pemulihan arsip lama mengembalikan laman dengan identitas semula. Penghapusan baru tidak membuat arsip.

Hapus laman langsung permanen setelah satu konfirmasi UI, tanpa masuk Sampah. Gambar yang mungkin dipakai halaman lain tetap disimpan. ID yang dipurge dapat dialokasikan ulang. Memulihkan commit Git tidak memulihkan konten yang telah dipurge di Supabase; gunakan cadangan data yang sesuai.

## Judul halaman, hapus, dan akses pembahasan

Halaman baru memakai slug judul, misalnya `pu/materi/silogisme-kategoris`, dengan URL `pages/belajar/index.html?subtes=pu&kategori=materi&halaman=silogisme-kategoris`. Judul yang sama memperoleh akhiran acak pendek, bukan nomor urut. Slug tetap stabil ketika judul disunting agar tautan yang sudah dibagikan tetap berlaku. Migrasi judul menyimpan peta URL lama tanpa salinan isi; membuka URL `page-20` lama mengarah ke URL judul. Kartu pemilih dan judul editor tidak menampilkan ID nomor.

**Hapus halaman** langsung menghapus permanen setelah satu konfirmasi yang menyebut judul laman. Batal tidak mengirim permintaan. **Arsip lama** hanya untuk laman yang diarsipkan sebelum perubahan alur ini; masih dapat dipulihkan atau dihapus permanen. Purge menghapus baris laman aktif/arsip, alias, referensi urutan kategori, serta salinan di tabel cadangan migrasi yang diketahui dalam satu transaksi. Gambar tetap disimpan karena dapat digunakan halaman lain. Cadangan layanan/ekspor di luar aplikasi memiliki siklus retensi tersendiri.

Pada halaman latihan, buka **Informasi halaman → Role yang mendapat penilaian dan pembahasan**. Hanya admin dan superadmin yang dapat mengubah pilihan. Pilih role penerima atau kosongkan semua. Aturannya berlaku per halaman. Pengelola konten tetap bisa melihat sumber soal di editor; laman belajar mengikuti role pembacanya. Pembaca yang tidak diizinkan tidak menerima field `answer`/`explanation` dalam response API. Pengaturan lama `showAnswerReview: true` tetap berarti semua role hingga pilihan khusus ditetapkan.

Pratinjau bagian dan laman lengkap menampilkan isi sumber editor tanpa pilihan role. Pratinjau bagian menggunakan dokumen iframe, renderer, dan CSS laman belajar. Lebar panel memengaruhi pembungkusan teks; pratinjau laman menyediakan ukuran Desktop/Mobile untuk memeriksa lebar layar tujuan. Dropdown konten mengikuti kelompok Struktur teks (Subjudul H3, Paragraf, Daftar), Penjelas, dan Media; judul bagian adalah H2. Kartu konten memakai warna dan label jenis untuk membantu pemindaian.

## Mengatur tabel dan berpindah halaman

Blok Tabel memiliki editor sel. Ubah judul kolom atau isi sel langsung, gunakan **+ Kolom** / **+ Baris**, dan hapus kolom/baris melalui tombolnya. Buka **Tampilan tabel** untuk mengatur lebar tiap kolom (10–600 px), rata teks, jarak isi sel, posisi vertikal, penebalan kolom pertama, dan warna baris bergantian. Pengaturan berlaku hanya untuk tabel itu dan tampil sama pada pratinjau serta laman belajar. Tabel lebar dapat digeser ke samping; kata tidak dipaksa menjadi deretan potongan pendek.

Pengaturan disimpan pada `layout` blok tabel. Contoh:

```json
{
  "type": "table",
  "headers": ["Label", "Penalaran", "Keterangan"],
  "rows": [["Pasti benar", "Deduktif", "Semua syarat terpenuhi."]],
  "layout": {
    "columnWidths": [160, 120, 280],
    "columnAlignments": ["left", "center", "left"],
    "density": "comfortable",
    "verticalAlign": "top",
    "firstColumnHeader": true,
    "striped": true
  }
}
```

`layout` opsional; tabel lama tetap dapat dibaca dengan lebar awal 160 px per kolom. Array lebar dan perataan harus mengikuti jumlah kolom. Pengaturan ini tidak memerlukan migrasi database.

Setelah subtes dipilih, **Materi**, **Contoh Soal**, dan **Latihan Soal** pada navigasi pembaca membuka dropdown halaman sesuai subtes tersebut. **Semua …** tetap tersedia untuk membuka daftar lengkap. Halaman aktif ditandai, kategori yang disembunyikan tetap tidak tampil, dan daftar bisa digunakan dengan keyboard (Enter/Spasi untuk membuka, panah untuk memilih tautan, Escape untuk menutup).

### Sisip dan tempel rentang tabel

Pilih huruf kolom (A, B, C, …) atau nomor baris, lalu gunakan **+ Kiri** / **+ Kanan** atau **+ Atas** / **+ Bawah** pada toolbar untuk menyisipkan posisi baru, termasuk di awal atau di antara dua kolom/baris. **+ Kolom** dan **+ Baris** tetap menambah di akhir. Nilai dan pengaturan kolom yang sudah ada ikut bergeser.

Untuk menempel dari Google Sheets, salin rentang sel, klik sel tujuan di editor, lalu tekan **Ctrl/Cmd+V**. Rentang ditempel mulai dari sel aktif dan tabel diperluas otomatis. Sel kosong dalam salinan ikut menimpa sel tujuan; isi di luar rentang tetap dipertahankan. Jika mulai dari judul kolom, baris pertama salinan menjadi judul kolom, dan sisanya mengisi baris data mulai baris pertama. Nilai, tanda kutip, serta baris baru di dalam sel dipertahankan. Formula disimpan sebagai teks sesuai isi clipboard, tanpa dihitung oleh editor. Satu operasi tempel dapat diurungkan dengan **Urungkan**, kemudian simpan halaman untuk menerapkannya.

Batas lebar kolom kini 10–600 px sehingga kolom 50 px dapat dipakai untuk kode atau isi singkat. Kolom sempit memakai padding lebih kecil pada laman belajar.

### Memindahkan urutan dalam grid spreadsheet

Klik **huruf kolom** atau **nomor baris** untuk memilihnya. Pilihan ditandai biru, dan toolbar di atas grid menampilkan kolom/baris yang sedang diatur. Gunakan **← Geser / Geser →** untuk kolom atau **↑ Geser / Geser ↓** untuk baris. Judul, seluruh isi, lebar, serta perataan kolom ikut berpindah. Tombol arah dinonaktifkan saat sudah mencapai tepi. Perubahan dapat diurungkan, lalu disimpan seperti edit lainnya.

Grid kini menggunakan garis sel tipis, header yang tetap terlihat saat grid digulir, dan tinggi baris yang menyesuaikan isi. Pengaturan lebar 10–600 px berlaku pada **hasil laman belajar**; lebar grid editor dapat diubah dengan menyeret batas kanan huruf kolom. Drag hanya mengubah ruang penyuntingan dan tidak masuk ke JSON atau pengaturan laman belajar. Lebar grid disimpan otomatis di browser per halaman dan posisi tabel, sehingga tetap tersedia setelah refresh atau membuka kembali halaman pada browser yang sama. Pengaturan ini tidak masuk ke JSON konten dan tidak mengubah ukuran pada laman belajar; browser yang memblokir penyimpanan tetap dapat memakai drag selama sesi aktif. Klik dua kali batas kolom untuk kembali ke lebar awal; saat batas kolom difokuskan, gunakan panah kiri/kanan (Shift untuk langkah 1 px) atau Home untuk mereset. Seluruh tinggi area nomor baris dapat diklik untuk memilih baris. Kolom yang lebih kecil dari 32 px tidak memakai padding horizontal tambahan agar ukuran yang dipilih dapat diterapkan.


### Paragraf visual, daftar, dan subpoin

Paragraf memakai editor visual: bold, italic, coret, bullet, penomoran dan rumus langsung terlihat. Pilih teks lalu klik **B**, **I**, atau **S**; menu **Teks biasa / Poin / Angka / Huruf** mengubah bentuk paragraf atau daftar pada posisi kursor. Tombol **← / →** mengurangi atau menambah tingkat subpoin, dengan tooltip sebagai penjelas. Enter melanjutkan daftar; Tab/Shift+Tab mengatur tingkat; Ctrl/Cmd+Z mengurungkan edit dalam paragraf.

Gunakan **x₂** untuk subscript dan **x²** untuk superscript pada teks yang dipilih. Tombol **Ω** membuka simbol logika, matematika, dan huruf Yunani; simbol disisipkan di posisi kursor. Tombol **ƒ** menyisipkan rumus LaTeX. Rumus lama dibuka sebagai rumus yang terlihat langsung; klik dua kali untuk mengedit.

Konten lama dibaca tanpa harus dikonversi massal. Setelah disunting, paragraf menyimpan dokumen format terstruktur bersama teks cadangan; renderer pengunjung dan pratinjau memakai daftar elemen yang diizinkan. Mode Markdown mempertahankan paragraf berformat agar format tidak hilang; sunting paragraf tersebut melalui Visual. Mengubah `text` langsung dalam JSON membuat pembaca menggunakan teks baru jika tidak lagi cocok dengan dokumen format.

Subjudul H3 memiliki jarak atas 24 px saat berada setelah konten lain. H3 pertama dalam bagian tidak mendapat jarak atas tambahan.

Komponen rich-text dibundel lokal dari Tiptap (MIT) dan KaTeX melalui `npm run build:editor`. Setelah mengubah `pages/admin/rich-text.js`, jalankan perintah tersebut dan sertakan bundle beserta berkas lisensinya pada deployment. Tidak diperlukan migrasi SQL.

### Format langsung di sel tabel

Header dan isi tabel memakai editor visual. Pilih sel lalu seleksi teksnya untuk memakai toolbar **Format sel tabel** di atas grid: bold, italic, coret, subscript, superscript, simbol, dan rumus. Klik dua kali rumus untuk mengubah LaTeX-nya. Satu toolbar dipakai bersama agar tidak ada deretan tombol di setiap sel.

**Enter** membuat baris baru di dalam sel; **Tab/Shift+Tab** berpindah ke sel berikutnya/sebelumnya. Tinggi baris menyesuaikan isi dan seluruh tinggi area nomor baris tetap bisa diklik. Grid hanya mengaktifkan editor lengkap saat sel digunakan, sehingga tabel besar tidak perlu memuat editor untuk seluruh sel sekaligus.

Format disimpan bersama sel dan ikut berpindah saat baris/kolom digeser, disisipkan, atau dihapus. Paste rentang Sheets tetap tersedia: sel dalam rentang diganti, sementara isi dan format di luarnya dipertahankan. Paste rentang dapat dibatalkan sekali melalui **Urungkan**. Pembaca dan pratinjau memakai renderer format yang sama. Lebar kolom pengunjung tetap melalui input px; drag lebar grid hanya mengubah tampilan editor.

### Judul menyatu dengan Paragraf

**Subjudul (H3)** tidak lagi menjadi pilihan terpisah di Jenis konten. Gunakan **Paragraf**, lalu pilih **Judul** pada menu **Format teks** di toolbar. Judul menghasilkan H3 pada laman belajar; judul bagian tetap H2. Satu blok dapat memuat judul dan paragraf biasa. Konten Subjudul lama dibuka sebagai Judul dan baru disimpan dalam blok Paragraf berformat setelah disunting, tanpa menghapus teksnya.

### Tema terang dan gelap

Pilih ikon **matahari** atau **bulan** pada header editor atau navigasi halaman belajar. Tombol hanya berisi ikon, dengan tooltip dan label aksesibilitas. Pilihan disimpan di browser dan berlaku pada kedua tampilan, termasuk tab lain pada situs yang sama. Tanpa pilihan tersimpan, tema mengikuti preferensi sistem. Pergantian memakai transisi warna, indikator aktif yang bergeser, dan animasi ikon; preferensi mengurangi gerakan tetap dihormati. Pengaturan ini tidak mengubah konten atau memerlukan migrasi SQL.

Area unggah gambar memiliki padding 16 px pada desktop dan 14 px pada layar kecil, dengan jarak konsisten antara pratinjau, tombol, keterangan, dan input.
