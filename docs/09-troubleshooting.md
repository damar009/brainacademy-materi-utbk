# 09 · Troubleshooting

## Mulai dengan tiga pertanyaan

1. URL yang dibuka lokal atau online, dan backend yang aktif benar-benar yang mana?
2. Masalah terjadi pada satu halaman/akun atau seluruh website?
3. Perubahan terakhir menyentuh kode, konten, Function, atau SQL?

Catat commit, waktu, route, status HTTP, dan pesan konsol yang sudah disamarkan. Jangan menempelkan seluruh response Auth, header `Authorization`, isi localStorage, atau file akun ke tiket.

## Lingkungan lokal

| Gejala | Periksa | Penyelesaian dan hasil yang diharapkan |
| --- | --- | --- |
| `npm ci` menampilkan error engine | Versi Node dan `engines` dependency pada lockfile. | Gunakan LTS didukung yang memenuhi >=22.12.0; tes ulang. Jangan langsung menghapus lockfile. |
| Startup meminta bootstrap | Apakah `.data/admin-users.json` belum ada; apakah kedua variabel tersedia pada proses. | Ikuti prompt bootstrap di dokumen 03. `.env` tidak dibaca otomatis. |
| Bootstrap diisi ulang tetapi login tidak berubah | File akun sudah ada. | Ini perilaku normal; gunakan akun lokal yang tersimpan dan ubah melalui profil bila masih punya akses. |
| Akun lokal terlupa | Bedakan akun lokal dari Supabase dan periksa pengelola/cadangan yang sah. | Minta bantuan pengelola; jangan menghapus `.data` atau mencoba membalik hash sandi. Pada lingkungan demo yang benar-benar boleh dibuat ulang, rencanakan backup/reset akun secara eksplisit. |
| Port terpakai (`EADDRINUSE`) | Proses yang memakai port. | Hentikan server milik sendiri dengan `Ctrl+C` atau pilih `PORT=3001`; jangan membunuh proses yang belum dikenali. |
| Tidak boleh membuka port (`EPERM`) | Batas lingkungan eksekusi/sandbox/OS. | Jalankan melalui terminal atau lingkungan yang mengizinkan loopback sesuai kebijakan; bukan alasan mengubah host ke seluruh jaringan. |
| Beranda lokal gagal pada clone baru | Apakah JSON yang diabaikan Git memang belum ada. | Salin demo beranda dan materi dengan langkah dokumen 03. |
| Materi demo tidak tampil di daftar | Path tepat `pages/pu/materi/page-1/file.json`, JSON valid, kategori benar. | Daftar lokal membaca folder dan JSON. Pengenalan bisa dibuat otomatis; tidak semua halaman bernomor dibuat otomatis. |
| Akun Supabase ditolak pada mode lokal | Respons konfigurasi HTTP harus `{}`. | Gunakan akun server lokal; kedua sistem akun terpisah. |
| Edit di localhost malah mengubah online | Perintah server dan respons konfigurasi. | Hentikan server, jalankan `npm run start:local`, lalu reload tab. Verifikasi `{}` sebelum Simpan. |
| File di disk berubah tetapi browser tetap lama | Cache, proses yang melayani port, dan sumber backend. | Reload/hard reload; restart server bila kode server berubah. Pastikan bukan sedang membaca Supabase. |
| `fetch` gagal saat membuka HTML dari file manager | URL dimulai `file://`. | Jalankan server dan buka `http://127.0.0.1:...`; proyek tidak mendukung membuka HTML langsung. |

## Online, editor, dan konten

| Gejala | Periksa | Langkah berikutnya |
| --- | --- | --- |
| “Konten belum dapat dimuat” | Network: konfigurasi, Auth, REST; console dengan pesan asli. | Pisahkan salah konfigurasi, jaringan, izin, ID tidak ada, dan Sampah. Jangan langsung mengimpor file lama. |
| Beranda tampil tetapi isi meminta login | Sesi dan membership/status akun. | Login dengan akun aktif; beranda/daftar sengaja publik. |
| Login berhasil tetapi tidak mendapat akses | Keberadaan `public.editors`, role, dan `pending`. | Selesaikan aktivasi; pengelola periksa membership dengan akses sah. Jangan memberi role lebih tinggi untuk melewati diagnosis. |
| Kelola akun gagal 401 | Sesi kedaluwarsa, validasi gateway Function, proyek konfigurasi. | Login ulang; periksa Function dan jenis token/signing key bila error bertahan. |
| Kelola akun gagal 403/CORS dari lokal | Origin browser dan allowlist Function. | Online-mode pada `127.0.0.1` tidak termasuk allowlist saat ini; gunakan origin staging yang telah disetujui atau review perubahan allowlist. |
| Email recovery tidak datang | Folder spam, redirect Auth, layanan SMTP, batas kirim, log layanan. | Minta ulang sesuai batas layanan; jangan memublikasikan tautan recovery untuk debugging. |
| Menghapus akun ditolak karena Storage | Kepemilikan objek dan foreign key. | Pemegang akses memeriksa penggunaan/kepemilikan file; jangan menghapus semua gambar untuk memaksa hapus akun. |
| Daftar ada tetapi judul berubah setelah reload | Konten terbaru/backend dan perubahan editor lain. | Muat ulang dari sumber yang benar, koordinasikan pengeditan; tidak ada merge otomatis antar-editor. |
| JSON valid tetapi Simpan ditolak | Kategori, prompt kosong, satu opsi, kunci/pembahasan, tipe field. | Parser JSON hanya memeriksa sintaks; perbaiki kontrak konten sesuai dokumen 04. |
| Tombol Simpan nonaktif saat pindah halaman | Apakah pemuatan masih berjalan/error. | Tunggu hasil permintaan terakhir. Jangan membuka kembali kontrol secara manual di DevTools. |
| Impor/Markdown belum mengubah website | Draf telah diterapkan/disimpan atau hanya dipreview. | Periksa ringkasan, preview, lalu Simpan pada halaman tujuan yang benar. |
| Konten belum disimpan hilang setelah reload | Tidak ada autosave backend. | Cari salinan yang dibuat pengguna; undo hanya selama state tab masih ada. Jangan menjanjikan pemulihan otomatis. |
| Preview salah/tidak menerima isi | Urutan skrip, ID/request, same-origin, error JSON/Markdown. | Buka ulang preview dan periksa error; jangan melemahkan pemeriksaan origin pesan. |
| Gambar hilang | Nilai `src`, origin yang diizinkan, objek Storage/path statis, 404/izin. | Cocokkan backend dan URL; memulihkan JSON saja tidak memulihkan gambar. |
| Rumus tampil mentah | Pembatas/escaping, aset KaTeX/font, error konsol. | Bandingkan penulisan Visual dan JSON; verifikasi aset vendor. |
| Tab kategori hilang | Preferensi `subtest_navigation` untuk subtes tersebut. | Admin periksa pengaturan navigasi. Tab disembunyikan tidak berarti konten dihapus. |
| Halaman tidak ada di daftar | `deleted_at`, ID/kategori/subtes, hasil RPC. | Periksa Sampah sebelum membuat halaman pengganti. |

## Deployment dan migrasi

| Gejala | Diagnosis | Tindakan |
| --- | --- | --- |
| Push berhasil tetapi website lama | Deployment belum selesai, branch/folder salah, atau cache. | Periksa run Pages dan commit yang diterbitkan; tunggu selesai, lalu reload. |
| Frontend baru memanggil kolom/fungsi yang tidak ada | Rilis schema/Function belum lengkap. | Cocokkan matriks rilis dan prasyarat SQL; jangan menjalankan seluruh folder migrasi. |
| Constraint menolak ID `pu/...` | Schema masih menggunakan pola lama atau migrasi lama diterapkan ulang. | Periksa definisi constraint/RPC, backup, lalu rencanakan migrasi prefix yang sesuai. |
| “Konflik ID PU” | ID lama dan ID baru sama-sama ada. | Transaksi dibatalkan; cadangkan dan bandingkan data, jangan pilih versi otomatis. |
| URL lama memberi status awal 404 lalu berpindah | Mekanisme `404.html` berbasis JavaScript. | Ini perilaku kompatibilitas saat ini; bukan redirect HTTP 301. |
| URL gambar lama tidak bisa dialihkan | `<img>` tidak mengeksekusi JavaScript 404. | Perbarui referensi gambar ke path yang benar; halaman redirect tidak dapat memperbaiki embedding gambar. |

## Format laporan insiden publik yang aman

```text
Judul masalah:
Lingkungan: lokal / staging / produksi
Commit/versi:
Route tanpa token atau identitas pengguna:
Langkah reproduksi dengan data demo:
Hasil yang diharapkan:
Hasil aktual dan status HTTP:
Pesan error yang sudah disamarkan:
Cakupan dampak:
Perubahan terakhir yang relevan:
```

Rujuk [maintenance dan backup](08-maintenance-dan-backup.md) sebelum operasi yang dapat menimpa/menghapus data.
