# 10 · Kontribusi dan pengujian

## Alur contributor

1. Baca arsitektur, peta kode, dan cara menyiapkan contoh lokal.
2. Periksa status Git sebelum mengubah apa pun. Simpan pekerjaan sendiri dengan jelas dan jangan membatalkan perubahan contributor lain.
3. Buat branch terfokus; gunakan prefix `codex/` untuk pekerjaan melalui agen ini, atau konvensi tim yang disepakati.
4. Reproduksi masalah memakai data demo, kemudian lakukan perubahan sekecil yang memenuhi kebutuhan.
5. Uji jalur terkait, jalankan pemeriksaan proyek, dan perbarui dokumentasi/fixture bila kontraknya berubah.
6. Ajukan pull request untuk review; terapkan ke branch rilis sesuai hak akses tim.

Contoh pembuatan branch (ketika working tree sudah aman):

```sh
git fetch origin
git switch -c codex/perbaikan-terfokus
```

Periksa basis branch dan perubahan remote sebelum memulai. Hindari `reset --hard`, force-push, atau perintah hapus massal sebagai langkah rutin merapikan proyek.

## Konvensi kode proyek

- Gunakan nama/helper route dari `catalog.js`, bukan merakit pola ID baru di banyak tempat.
- Pertahankan urutan skrip klasik editor dan kontrak global sampai ada refactor terencana.
- Gunakan renderer/formatter bersama untuk pembaca dan preview.
- Jangan menambah paket/bundler hanya untuk perubahan tampilan kecil; jelaskan kebutuhan dependensi baru dan dampak runtime.
- Escaping teks, sanitasi URL gambar, pengecekan origin preview, dan RLS adalah bagian kontrak yang harus dipertahankan.
- Pisahkan draf dari isi tersimpan. Tindakan preview atau pengaturan navigasi tidak boleh diam-diam menyimpan materi.
- Jangan memasukkan materi nyata sebagai fixture atau snapshot tes.

## Perintah pengujian

```sh
npm run check
```

Perintah ini melakukan pemeriksaan sintaks pada daftar JavaScript/server, kemudian menjalankan `node --test tests/*.test.mjs`. Saat baseline diperiksa, ada 79 pengujian. Jumlah ini dapat berubah; yang penting seluruh pemeriksaan relevan lulus dan hasilnya dicatat dengan versi Node.

Untuk pengujian terarah:

```sh
node --test tests/local-content-mode.test.mjs
node --test tests/editor-document.test.mjs tests/full-preview.test.mjs
```

Daftar syntax check pada `package.json` ditulis eksplisit. Jika menambah skrip runtime baru, pastikan ia tercakup pemeriksaan yang sesuai. Tidak ada script npm lint/build/end-to-end browser yang terdefinisi pada baseline ini.

## Peta cakupan tes

| File tes | Area utama |
| --- | --- |
| `formatting.test.mjs` | Parsing/toolbar format teks dan rumus. |
| `editor-document.test.mjs` | Struktur JSON, Markdown, dan pemeliharaan blok khusus. |
| `editor-selection.test.mjs` | Pilihan bagian/soal dan state editor. |
| `editor-loading.test.mjs` | Pemuatan asinkron dan permintaan yang kedaluwarsa. |
| `full-preview.test.mjs` | Snapshot laman dan viewport preview. |
| `workspace-preview.test.mjs` | Informasi halaman, preview bagian, dan draf yang belum diterapkan. |
| `auth-flow.test.mjs` | Login, redirect, profil, aktivasi/recovery UI. |
| `account-management.test.mjs` | Hierarki, scope, reset, recovery dan kegagalan operasi akun. |
| `local-bootstrap.test.mjs` | Akun lokal baru, hash, dan perlindungan akun yang sudah ada. |
| `local-content-mode.test.mjs` | Pemisahan lokal/Supabase serta baca/simpan lokal. |
| `multi-subtests.test.mjs` | Route, daftar, starter, konten/Sampah lintas subtes. |
| `navigation-settings.test.mjs` | Visibilitas tab, role, watermark, API lokal dan SQL terkait. |
| `pu-structure.test.mjs` | ID berprefix dan kompatibilitas/migrasi PU. |
| `pu-cleanup.test.mjs` | Path statis, 404 kompatibilitas, finalisasi folder. |
| `dummy-subtests.test.mjs` | Kontrak generator konten buatan. |

Sebagian tes memakai VM dan layanan/DOM tiruan. Tes tersebut bermanfaat untuk logika, tetapi tidak membuktikan konfigurasi produksi, email sungguhan, RLS yang benar-benar sudah terpasang, atau tampilan browser nyata.

## Pemeriksaan manual sesuai perubahan

| Jenis perubahan | Pemeriksaan yang bernilai |
| --- | --- |
| CSS/layout | Desktop/mobile, judul panjang, tabel dan rumus lebar, keyboard/fokus, tombol sentuh. |
| Editor/model | Pindah bagian/halaman, undo, validasi, JSON/Markdown belum diterapkan, impor, preview tanpa Simpan. |
| Data/route | Ketujuh subtes, tiga kategori, pengenalan, tautan lama dan ID salah. |
| Akun/izin | Berbagai role dan pending; request ditolak, scope pembuat, diri sendiri, role setara/lebih tinggi. |
| Upload | Tipe/ukuran berkas, path hasil, Simpan setelah unggah, gambar yang dipakai bersama. |
| Backend/migrasi | Staging, backup/rollback, perbedaan mode lokal, Function dan schema yang dipasang. |

Gunakan halaman/akun uji dan lingkungan terpisah untuk mutasi. Pengujian baca produksi tidak memberi izin untuk membuat, mereset, atau menghapus akun nyata.

## Isi pull request yang membantu reviewer

```text
Masalah dan pemicu:
Perilaku sebelum → sesudah:
File/komponen yang berubah:
Perubahan schema/Function yang diperlukan, bila ada:
Validasi yang dilakukan dan lingkungan/versi Node:
Dampak data dan rencana rollback, bila ada:
Dokumentasi yang diperbarui:
```

Hindari menulis seluruh riwayat percakapan. Jelaskan perubahan final, bukti pengujian, dan batasan yang penting untuk reviewer. Screenshot harus memakai data demo atau identitas yang disamarkan.

## Kriteria selesai

- Perilaku memenuhi kebutuhan dan tidak menimpa konten/pekerjaan lain.
- Tes relevan lulus; masalah yang belum diuji disebutkan dengan jujur.
- Mode lokal tetap terpisah dan konfigurasi produksi tidak berubah tanpa tujuan.
- Path HTML/import/asset serta versi cache konsisten.
- Tidak ada kredensial, file akun, dump produksi, atau materi privat pada diff.
- Dokumen dan contoh tetap cocok dengan implementasi.
- Untuk rilis: hasil deployment serta smoke check dicatat, tidak berhenti pada push sukses.
