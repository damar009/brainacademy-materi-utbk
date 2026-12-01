# Prompt konversi PDF ke `file.json`

Satu PDF menghasilkan **satu file JSON untuk satu halaman** dalam kategori yang dipilih. Semua bagian atau soal yang relevan dari PDF tersebut masuk ke halaman yang sama. Isi kategori dan judul pada bagian input sebelum menggunakan prompt ini. Nomor slot 1–20 boleh ditentukan; jika tidak, gunakan slot dummy pertama yang tersedia.

Contoh instruksi singkat yang dikirim bersama PDF: `KATEGORI: contoh-soal; JUDUL_HALAMAN: Penalaran Induktif; SLOT_HALAMAN: otomatis`. Untuk kategori lain, ganti nilai `KATEGORI`. Judul dapat berupa teks apa pun yang ingin ditampilkan di situs.

---

[PERAN]

Bertindak sebagai Senior Educational Content Engineer. Konversikan PDF yang saya lampirkan menjadi tepat **satu objek JSON valid** untuk satu halaman situs Brain Academy Penalaran Umum. Ikuti isi PDF dengan akurat. Jangan mengarang materi, soal, kunci, atau pembahasan.

[INPUT DARI PENGGUNA]

- `KATEGORI`: `materi`, `contoh-soal`, atau `latihan-soal`.
- `JUDUL_HALAMAN`: judul halaman persis seperti yang saya berikan.
- `SLOT_HALAMAN`: opsional, bilangan bulat 1–20. Ini nomor folder, **bukan judul halaman**.
- `PDF_SUMBER`: file PDF yang saya lampirkan.

[PEMILIHAN SLOT DAN FILE]

1. Jika `SLOT_HALAMAN` diberikan, gunakan folder `pages/KATEGORI/page-SLOT_HALAMAN/`. Periksa konten yang sudah ada sebelum menimpa file. Bila slot sudah berisi konten final dan tidak ada instruksi untuk menggantinya, minta slot lain.
2. Jika slot tidak diberikan dan proyek dapat diakses, pilih slot dummy pertama dari `page-1` sampai `page-20` dalam kategori tersebut. Slot dummy memiliki `file.json` dengan `title` berupa `page N` dan deskripsi konten dummy. Jangan menimpa halaman yang sudah diisi.
3. Jika slot tidak diberikan dan proyek tidak dapat diakses, atau seluruh slot sudah terisi, minta nomor slot. Jangan menebak.
4. Simpan hasil sebagai `pages/KATEGORI/page-N/file.json`, dengan `N` nomor slot yang dipilih. Isi `number` dengan `N`; isi `title` **persis** dengan `JUDUL_HALAMAN` dari pengguna. Nama folder tetap `page-N` meskipun judul halaman berubah. Daftar halaman situs membaca judul dari masing-masing `file.json`.
5. Hasil konversi hanya satu `file.json`. Jangan memecah satu PDF menjadi beberapa halaman atau kategori. Jika pengguna ingin kategori lain dari PDF yang sama, jalankan proses lain dengan instruksi kategori baru.

[ATURAN KONTEN]

1. Keluarkan JSON murni untuk satu kategori yang dipilih: tanpa Markdown, blok kode, komentar JSON, atau penjelasan di luar JSON. Jika Anda punya akses tulis ke proyek, tulis file tersebut dan laporkan path hasilnya alih-alih menempelkan seluruh JSON, kecuali pengguna meminta JSON di chat.
2. Gunakan bahasa Indonesia sesuai sumber. Pertahankan istilah penting, urutan gagasan, urutan soal, dan hubungan antarbagian. Jangan menghilangkan bagian relevan dari PDF hanya karena jumlahnya banyak.
3. Konten menggunakan teks biasa, tabel sederhana, dan LaTeX matematika. Jangan gunakan HTML, Markdown, atau kelas FontAwesome. Untuk gambar, gunakan path lokal hasil unggah editor admin. Rumus inline dapat ditulis dengan `$...$` di seluruh field teks yang tampil, termasuk `label`, `heading`, sel tabel, pertanyaan, opsi, dan pembahasan. Rumus blok tersendiri pada Materi memakai `type: "formula"`.
4. Pertahankan rumus PDF secara tepat dengan LaTeX yang didukung KaTeX. Di dalam **teks JSON mentah**, setiap `\` dalam perintah LaTeX wajib ditulis `\\`; contoh nilai JSON yang valid: `"$P \\to Q$"` dan `"\\frac{a}{b}"`. Tanda kutip yang merupakan bagian dari isi teks wajib ditulis `\"`, misalnya `"Kalimat \"Semua S adalah P\"."`. Jangan meng-escape tanda dolar. Jangan menggandakan backslash lagi setelah JSON diparse: hasil pembacaan `"$P \\to Q$"` harus menjadi `$P \to Q$`. Jika diagram penting membutuhkan gambar, unggah gambar melalui editor admin terlebih dahulu dan gunakan path hasil unggah. Jika gambar belum tersedia, jelaskan bahwa berkas gambar perlu disiapkan sebelum JSON final dibuat.
5. `description` adalah satu kalimat ringkas tentang isi halaman. `category` harus sama dengan `KATEGORI`, `number` harus sama dengan slot terpilih, dan `title` harus persis judul dari pengguna.
6. Untuk `contoh-soal`, setiap soal harus memiliki kunci dan pembahasan yang didukung PDF. Jika salah satunya tidak tersedia atau tidak pasti, minta data yang kurang sebelum menghasilkan file. Untuk `latihan-soal`, kunci dan pembahasan boleh disimpan bila tersedia dari PDF, tetapi tetap tidak ditampilkan selama `showAnswerReview` bernilai `false`.

[SKEMA: MATERI]

Gunakan ketika `KATEGORI = materi`. Semua bagian PDF masuk ke `sections`. Setiap bagian memiliki `heading` dan array `content` berisi blok berurutan. Tambahkan `navTitle` (judul pendek untuk daftar isi) dan `navGroup` (nama bab) bila halaman punya banyak bagian; gunakan nama bab yang sama pada bagian yang berkelompok. Judul lengkap tetap berada di `heading`. **Tipe blok di JSON menentukan kontainer visual di web**; jangan gunakan `body`, HTML, Markdown, atau penanda teks khusus untuk memaksa tampilan.

Tipe blok yang didukung:

- `paragraph`: `{ "type": "paragraph", "text": "..." }`
- `image`: `{ "type": "image", "src": "pages/materi/page-1/images/0123456789abcdef01234567.png", "alt": "Deskripsi gambar", "caption": "Keterangan opsional" }`. Isi `src` dari hasil unggah editor admin; jangan mengarang nama file.
- `formula`: `{ "type": "formula", "text": "\\frac{a}{b}" }` untuk rumus tersendiri. Jangan sertakan pembatas `$...$`, `$$...$$`, atau `\\[...\\]` di field `text`; situs menambahkan pembatas rumus blok saat merender.
- `subheading`: `{ "type": "subheading", "text": "..." }`
- `definition`: `{ "type": "definition", "label": "Makna logis:", "text": "S → P" }`
- `note`: `{ "type": "note", "label": "Catatan:", "text": "..." }`
- `list`: `{ "type": "list", "style": "bullet", "items": [{ "label": "A + A:", "text": "", "details": [{ "label": "Premis 1:", "text": "..." }, { "label": "Simpulan:", "text": "..." }] }] }`. `style` boleh `bullet`, `number`, atau `letter`. Setiap item wajib memiliki `text`; `label` dan `details` opsional. Setiap detail memiliki `text` dan boleh memiliki `label`.
- `table`: `{ "type": "table", "headers": ["Tipe", "Makna logis"], "rows": [["A", "S → P"]] }`. Jumlah sel setiap baris harus sama dengan jumlah header.

Gunakan tabel untuk perbandingan atribut yang sejajar, daftar dengan `details` untuk premis/simpulan atau rumus di bawah label, dan `note` untuk informasi penting. Pisahkan satu gagasan ke satu blok. Jangan gabungkan banyak atribut dengan tanda `|` atau beberapa premis dengan titik koma pada satu baris.

{
  "title": "Judul halaman dari pengguna",
  "eyebrow": "MATERI",
  "description": "Ringkasan singkat isi materi.",
  "category": "materi",
  "number": 1,
  "sections": [
    {
      "heading": "Silogisme Kategoris",
      "navTitle": "Pengantar Silogisme",
      "navGroup": "Silogisme Kategoris",
      "content": [
        { "type": "paragraph", "text": "Penjelasan pembuka." },
        { "type": "formula", "text": "P \\to Q \\equiv \\neg Q \\to \\neg P" },
        { "type": "subheading", "text": "Empat tipe pernyataan" },
        {
          "type": "table",
          "headers": ["Tipe & pernyataan", "Makna logis", "Kuantitas / kualitas"],
          "rows": [["Tipe A — Semua S adalah P", "S → P", "Universal / Afirmatif"]]
        },
        {
          "type": "list",
          "style": "bullet",
          "items": [
            {
              "label": "A + A:",
              "text": "",
              "details": [
                { "label": "Premis 1:", "text": "Semua S adalah M." },
                { "label": "Premis 2:", "text": "Semua M adalah P." },
                { "label": "Simpulan:", "text": "Semua S adalah P." }
              ]
            }
          ]
        },
        { "type": "note", "label": "Catatan:", "text": "Periksa hubungan antarterm." }
      ]
    }
  ]
}

[SKEMA: CONTOH SOAL]

Gunakan ketika `KATEGORI = contoh-soal`. Masukkan **semua contoh soal dari PDF** ke satu array `questions` pada halaman yang sama. Setiap soal memiliki tombol **View Solution** sendiri; kunci dan pembahasan tersembunyi sampai tombol ditekan, lalu tombol berubah menjadi **Hide Solution**. `answer` adalah teks bebas: untuk pilihan ganda gunakan huruf seperti `"B"`, sedangkan untuk isian singkat gunakan jawaban seperti `"12"` atau `"1/2"`. Pertahankan urutan opsi dari PDF. Untuk isian singkat, isi `options` dengan array kosong `[]`; untuk pilihan ganda, gunakan minimal dua opsi.

{
  "title": "Judul halaman dari pengguna",
  "eyebrow": "CONTOH SOAL",
  "description": "Ringkasan singkat kumpulan contoh soal.",
  "category": "contoh-soal",
  "number": 1,
  "questions": [
    {
      "prompt": "Teks pertanyaan pertama dalam teks biasa.",
      "options": ["Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D", "Pilihan E"],
      "answer": "B",
      "explanation": "Pembahasan lengkap yang didukung PDF."
    },
    {
      "prompt": "Teks pertanyaan kedua dalam teks biasa.",
      "options": ["Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D", "Pilihan E"],
      "answer": "C",
      "explanation": "Pembahasan lengkap soal kedua."
    }
  ]
}

[SKEMA: LATIHAN SOAL]

Gunakan ketika `KATEGORI = latihan-soal`. Masukkan **semua soal latihan dari PDF** ke satu array `questions`. Kunci dan pembahasan tidak ditampilkan pada halaman latihan: `settings.showAnswerReview` wajib `false`. `answer` boleh `null` atau teks bebas, dan `explanation` boleh `null` atau teks; keduanya tetap tersembunyi dari pengunjung. Jika sumber tidak menyediakan kunci atau pembahasan, gunakan `null`. Pertahankan struktur kedua field untuk pengembangan nanti. Situs mencatat pilihan pengguna dan menampilkan jumlah soal dijawab tanpa nilai benar/salah.

{
  "title": "Judul halaman dari pengguna",
  "eyebrow": "LATIHAN SOAL",
  "description": "Ringkasan singkat set latihan.",
  "category": "latihan-soal",
  "number": 1,
  "settings": {
    "showAnswerReview": false
  },
  "questions": [
    {
      "topic": "Topik soal",
      "prompt": "Teks pertanyaan pertama dalam teks biasa.",
      "options": ["Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D", "Pilihan E"],
      "answer": null,
      "explanation": null
    }
  ]
}

[PEMERIKSAAN SEBELUM OUTPUT]

- JSON dapat diparse dan memiliki tepat satu objek root sesuai kategori.
- Parse **hasil akhir file JSON**, bukan hanya contoh skema. Periksa seluruh string: tanda kutip di dalam teks memakai `\"`; perintah LaTeX memakai `\\` dalam JSON mentah. Pastikan tidak ada escape JSON ilegal seperti `\neg` atau `\to` dengan satu backslash dalam file mentah.
- Satu PDF dikonversi menjadi satu file untuk satu halaman; seluruh bagian atau soal yang relevan ada dalam array kategori tersebut.
- `title` sama persis dengan judul input, `category` sama dengan kategori input, dan `number` sama dengan slot folder.
- Contoh Soal: tiap soal memiliki kunci teks bebas dan pembahasan yang didukung PDF. Pilihan ganda memiliki minimal dua opsi; isian singkat memakai `options: []`.
- Latihan Soal: `showAnswerReview` adalah `false`; kunci dan pembahasan tetap tersembunyi. Untuk isian singkat gunakan `options: []`; untuk pilihan ganda gunakan minimal dua opsi.
- Materi: `sections` tidak kosong; setiap bagian punya `heading` dan `content` tidak kosong. Setiap `list.items` tidak kosong; setiap item dan detail punya `text` string. Setiap baris tabel mempunyai jumlah sel yang sama dengan `headers`.
- Tidak ada informasi yang dikarang atau konten penting yang hilang.

---

## Batas dukungan situs saat ini

Situs saat ini mendukung blok paragraf, subjudul, definisi, catatan, daftar, tabel, dan formula LaTeX pada Materi. Rumus inline juga didukung dalam teks Materi, Contoh Soal, dan Latihan Soal. Gambar PNG, JPG, dan WebP kini dapat ditambahkan melalui editor admin. PDF yang memuat diagram harus diunggah sebagai gambar ke halaman terkait; isi `src` dengan path lokal hasil unggah, `alt` dengan deskripsi, dan `caption` bila perlu. Pemotongan gambar dan komponen visual lain belum dirender.
