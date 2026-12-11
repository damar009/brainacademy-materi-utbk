# 02 · Peta kode dan alur eksekusi

## Peta folder

```text
index.html                      beranda publik
404.html                        kompatibilitas URL PU lama
assets/
  css/style.css                 halaman pembaca
  css/site.css                  dasar tampilan halaman akun/editor
  js/catalog.js                 subtes, kategori, ID, route, starter
  js/online.js                  pemilihan backend dan klien Supabase
  js/formatting.js              parser format teks dan KaTeX
  js/site.js                    renderer halaman, kuis, watermark
  vendor/katex/                 aset rumus beserta font dan lisensi
pages/
  belajar/index.html            shell bersama seluruh subtes
  beranda/index.html            jalur beranda tambahan
  pu/.../index.html             entry point/kompatibilitas URL PU
  login/                        formulir masuk
  admin/                        editor, akun, role, aktivasi, preview
scripts/                        mode lokal, generator dummy, migrasi folder
server.mjs                      HTTP server dan API lokal
supabase/                       schema/migrasi SQL dan Edge Function
tests/                          node:test dan harness browser/server
docs/                           dokumentasi ini dan contoh publik
```

`file.json` konten, `.data/`, dan `node_modules/` tidak menjadi bagian salinan Git biasa. Folder bernomor halaman yang kosong setelah pembersihan konten bukan bukti adanya kerusakan: route bersama tidak memerlukan HTML baru untuk setiap halaman baru.

## Jalur siswa

1. `index.html` menetapkan `data-page="beranda"`. Shell belajar menetapkan `data-learning="true"`.
2. Skrip `defer` dimuat berurutan: `formatting.js` → `catalog.js` → `online.js` → `site.js`.
3. `site.js` membaca query `subtes`, `kategori`, `halaman`; entry point lama juga dapat memakai atribut `data-*`.
4. `start()` menunggu `contentStore.ready`, mengecek akun bila halaman isi memerlukannya, lalu meminta data dan visibilitas navigasi.
5. `renderLearningPage()` memilih `renderHome`, `renderHub`, `renderMaterial`, `renderExample`, atau `renderPractice`.
6. `renderMath()` menyiapkan rumus; `initPageInteractions()` memasang navigasi, daftar isi, tombol pembahasan, dan kuis.
7. `mountWatermark()` menambahkan identitas sesuai role pada area isi, bukan header/beranda.

Renderer diekspor melalui `globalThis.learningPageRenderer` agar preview menggunakan renderer yang sama. Hindari menulis renderer kedua khusus preview karena hasilnya mudah berbeda dari halaman siswa.

## Modul bersama

| Berkas | Kontrak yang penting |
| --- | --- |
| [catalog.js](../assets/js/catalog.js) | `pageId`, `parse`, `canonicalId`, `legacyId`, `staticPath`, `url`, `starter`, `cleanContent`, `canRemovePage`, konfigurasi navigasi. |
| [online.js](../assets/js/online.js) | `window.contentStore`: `ready`, `config`, `page`, `summaries`, `editor`, `navigation`, `save`, `trash`, `remove`, `restore`, `purge`, `upload`, `imageUrl`, serta helper Auth/request. |
| [formatting.js](../assets/js/formatting.js) | `globalThis.contentFormat`: `escape`, `inline`, `clear`, `plain`, `edit`, `renderMath`. Dipakai pembaca dan editor. |
| [site.js](../assets/js/site.js) | Renderer konten dan perilaku halaman. Style watermark berada pada `WATERMARK_STYLE`. |

`cleanContent()` hanya menghapus field root `number`; itu bukan validator JSON menyeluruh. Validasi editor dan server lokal memiliki peran tambahan.

## Jalur editor

Urutan skrip pada [editor HTML](../pages/admin/index.html): modul format bersama → katalog → klien data → toolbar format editor → `document.js` → `script.js` → `navigation-settings.js` → `workspace.js` → `full-preview.js`.

Editor memakai skrip klasik yang berbagi variabel pada halaman, bukan modul ES terisolasi. `workspace.js` memakai state/fungsi yang dibuat `script.js`; mengubah urutan ini dapat merusak editor walaupun sintaks JavaScript valid.

| Berkas | Tanggung jawab |
| --- | --- |
| [script.js](../pages/admin/script.js) | Boot akun, pemilih halaman, formulir visual, validasi soal, gambar, Simpan, tambah halaman, Sampah. `api()` memilih Supabase atau API Node. |
| [document.js](../pages/admin/document.js) | `editorDocument.prepare()` untuk struktur, pemindahan blok, dan snapshot preview; fungsi konversi Markdown lama masih ada untuk ditinjau. |
| [workspace.js](../pages/admin/workspace.js) | Satu bagian/soal aktif, Informasi halaman, perpindahan mode, undo, impor JSON, pratinjau bagian. |
| [formatting.js editor](../pages/admin/formatting.js) | Toolbar bold/italic/coret/rumus dan bantuan input. |
| [navigation-settings.js](../pages/admin/navigation-settings.js) | Dialog visibilitas kategori per subtes. Terpisah dari draf materi. |
| [full-preview.js](../pages/admin/full-preview.js) | Membuat salinan isi editor, membuka iframe, dan mengatur viewport 1280/390 piksel. |
| [preview-runtime.js](../pages/admin/preview-runtime.js) | Menerima snapshot melalui pesan same-origin dan merendernya sekali. |

State utama `script.js`: `data` adalah model aktif, `selectedId` adalah identitas halaman yang benar-benar terbuka, `dirty` menandai perubahan, dan `jsonDirty` menandai JSON yang belum diterapkan. `pageLoadVersion` menolak hasil permintaan lama ketika pemilih halaman berubah cepat. Kontrol edit dinonaktifkan selama pemuatan.

Workspace menyimpan undo dalam memori dengan batas 25 checkpoint. Reload atau menutup tab tidak menyimpan draf ini. Jangan menyebut undo sebagai backup atau riwayat versi database.

## Preview

`previewSnapshot()` menyiapkan salinan mandiri, termasuk JSON yang belum diterapkan. `full-preview.js` mengirim snapshot ke [preview.html](../pages/admin/preview.html). Penerima memeriksa `origin`, sumber iframe, ID, dan nomor permintaan. `data-editor-preview="true"` mencegah `site.js` menjalankan boot pembaca biasa.

Preview tidak menyimpan materi, mengubah akun, atau mengunggah gambar. Gambar yang sudah dirujuk tetap perlu dimuat melalui URL-nya. Mengubah viewport mengubah lebar iframe, bukan hanya label ukuran. **Lihat Situs/Buka versi tersimpan** membuka konten backend, sedangkan preview menampilkan draf.

## Server lokal dan alat bantu

`server.mjs` berjalan dari direktori kerja saat ini. Ia memuat akun lokal saat startup, menyajikan aset yang diizinkan, dan menangani `/api/...`. Penulisan JSON menggunakan berkas sementara lalu `rename`; ini mengurangi risiko berkas setengah tertulis, bukan pengganti versioning atau proteksi edit bersamaan.

[start-local.mjs](../scripts/start-local.mjs) hanya mengatur lingkungan proses dan mengimpor server. Dua skrip migrasi folder menjaga kompatibilitas struktur PU; generator dummy adalah alat pengembangan yang diuji. Tidak ada alat ini yang otomatis menulis ke Supabase ketika dijalankan sebagai skrip lokal.

## Cari lokasi perubahan

| Kebutuhan | Titik awal | Area lain yang perlu diperiksa |
| --- | --- | --- |
| Warna, jarak, mobile halaman siswa | `assets/css/style.css` | Semua HTML yang memuat versi stylesheet. |
| Navigasi dan subtes | `catalog.js`, `site.js` | SQL constraint/RPC, editor, server, pengujian route. |
| Jenis blok materi baru | `site.js`, `document.js` | Form visual, validasi lokal, contoh dan tes. |
| Cara menyimpan konten | `script.js`, `online.js` | API Node, RLS, risiko penimpaan, backup. |
| Role/akun | `profile.js`, `roles.js`, Edge Function | SQL RLS, aktivasi, scope `created_by`, tes akses. |
| Preview | `document.js`, `full-preview.js`, `preview-runtime.js` | Renderer bersama dan tes state draf. |
| Rumus/format teks | `assets/js/formatting.js` | Toolbar editor, aset KaTeX, tes format. |

Tautan `../assets/...` pada dokumen merujuk sumber kode. Jangan memindahkan berkas hanya agar folder terlihat rapi tanpa memperbarui HTML, import, preview, tes, dan URL gambar yang tersimpan di database.
