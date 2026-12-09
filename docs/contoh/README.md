# Contoh konten publik

Seluruh isi folder ini dibuat khusus untuk dokumentasi dan pengujian. Angka, teks, dan soal adalah data buatan, bukan salinan materi produksi. Contoh tidak berisi akun, token, URL proyek Supabase, atau gambar pengguna.

| Berkas | Tujuan bila disalin ke data lokal |
| --- | --- |
| [beranda.demo.json](beranda.demo.json) | `pages/beranda/file.json` |
| [materi.demo.json](materi.demo.json) | `pages/pu/materi/page-1/file.json` |
| [contoh-soal.demo.json](contoh-soal.demo.json) | `pages/pu/contoh-soal/page-1/file.json` |
| [latihan-soal.demo.json](latihan-soal.demo.json) | `pages/pu/latihan-soal/page-1/file.json` |

Gunakan `npm run start:local` sebelum mencoba Simpan. Salin dengan opsi tidak menimpa, atau impor melalui editor lokal pada halaman tujuan yang kategorinya sesuai. Jangan mengimpor demo ke halaman produksi tanpa maksud mengganti isinya.

Contoh penyiapan tambahan macOS/Linux:

```sh
mkdir -p pages/pu/contoh-soal/page-1 pages/pu/latihan-soal/page-1
cp -n docs/contoh/contoh-soal.demo.json pages/pu/contoh-soal/page-1/file.json
cp -n docs/contoh/latihan-soal.demo.json pages/pu/latihan-soal/page-1/file.json
```

Jika file tujuan ada, `cp -n` membiarkannya tetap utuh. Semua JSON pada `pages/` tersebut diabaikan Git sesuai aturan konten lokal; JSON demo pada `docs/contoh/` sengaja dapat dibagikan bersama repository.

Contoh materi mencakup paragraf, subjudul, definisi, catatan, daftar, tabel, dan rumus. Untuk gambar, unggah berkas buatan sendiri melalui editor lokal agar mendapatkan `src` yang valid. Schema gambar dijelaskan pada [kontrak konten](../04-konten-dan-editor.md).
