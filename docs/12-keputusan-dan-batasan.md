# 12 · Keputusan desain dan batasan

Dokumen ini mencatat perilaku yang terlihat pada implementasi dan arah perbaikan. Daftar usulan bukan fitur yang sudah tersedia dan bukan perintah menjalankan migrasi atau mengubah produksi.

## Keputusan desain saat ini

| Keputusan | Manfaat | Konsekuensi maintenance |
| --- | --- | --- |
| Frontend statis tanpa build | Hosting sederhana dan kode dapat diperiksa langsung. | Urutan skrip serta path/versi aset dikelola manual. |
| Konten terpisah di Supabase | Editor dapat memperbarui materi tanpa deployment kode. | Git bukan backup database; developer harus sadar backend yang dipakai localhost. |
| JSON sebagai model konten | Mendukung blok, soal, gambar, dan pengaturan tanpa mengubah HTML setiap materi. | Validator tersebar; perubahan schema perlu lintas renderer/editor/server. |
| Renderer/formatter dipakai bersama | Preview lebih konsisten dengan halaman siswa. | Refactor perlu menjaga kontrak global dan isolasi preview. |
| Mode lokal terpisah | Pengujian materi tidak harus menulis ke produksi. | Fixture dan akun lokal harus dibuat pada clone baru. |
| ID/URL kompatibel | Tautan PU lama masih dapat dipakai. | Alias, prefix, 404, dan URL gambar tidak boleh dibersihkan tanpa analisis. |
| Sampah mempertahankan gambar | Mengurangi risiko gambar bersama terhapus. | Berkas yang tidak lagi digunakan dapat menumpuk dan perlu audit khusus. |

## Batasan yang sudah diketahui

### Data dan penyuntingan

- Tidak ada penggabungan otomatis antar-editor, optimistic locking, atau riwayat revisi per halaman. Simpan menulis model halaman; perubahan baru bisa tertimpa draf lama.
- `updated_at` bukan mekanisme versioning yang lengkap pada kode saat ini.
- Draf/undo berada di memori browser. Tidak ada autosave backend atau pemulihan draf lintas perangkat.
- Konten JSON lokal tidak disinkronkan otomatis dengan Supabase, dan tidak ikut Git.
- Validasi JSON tidak terpusat penuh; RLS bukan pengganti pemeriksaan schema konten.
- Skor/kunci yang disembunyikan UI tidak menjadi rahasia apabila sudah dikirim dalam konten pengguna yang sah.

### Operasi dan deployment

- Migrasi SQL manual; tidak ada ledger migrasi otomatis di repository.
- Tidak ada workflow CI aplikasi kustom pada baseline. Deployment Pages tidak identik dengan menjalankan seluruh pengujian proyek.
- Versi Node belum dipin melalui file runtime; dependency tree saat ini menuntut >=22.12.0.
- File vendor KaTeX dan paket npm perlu dijaga konsistensinya secara manual.
- Konfigurasi origin Function, redirect Auth, dan sebagian path domain memerlukan perubahan saat domain berpindah.
- Backup otomatis, pemantauan rutin, RPO/RTO, dan jadwal restore belum ditetapkan oleh source code; pengelola harus mengatur prosesnya.

### Akses dan keamanan

- Sandi awal/reset deterministik per role masih ada dalam implementasi. Status pending memaksa penggantian, tetapi undangan/sandi acak lebih baik untuk pengembangan berikutnya.
- Sesi online memakai localStorage sehingga keamanan XSS perlu dijaga.
- Gambar pada bucket publik dan metadata daftar dapat diakses publik sesuai desain saat ini.
- Server lokal menyajikan `file.json` melalui path statis. Login halaman bukan perlindungan data lokal terhadap orang yang sudah dapat mengakses server/file tersebut; server harus tetap untuk loopback/pengembangan.
- Sistem akun lokal tidak setara dengan seluruh fitur/hierarki online dan belum menjadi backend hosting publik yang lengkap.
- Watermark mengidentifikasi pengguna, tidak mencegah penyalinan.
- Recovery membership hanya membantu akun Auth yang masih ada; tidak menghidupkan kembali akun yang sudah dihapus permanen.

## Prioritas perbaikan yang disarankan

| Prioritas | Usulan | Bukti selesai yang berguna |
| --- | --- | --- |
| Tinggi | Mekanisme undangan/sandi sementara acak. | Alur baru diuji untuk create/reset/recovery, pending, dan pengiriman privat. |
| Tinggi | Backup database + Storage serta latihan restore terdokumentasi. | Lingkungan terpisah berhasil dipulihkan dan cakupan backup jelas. |
| Tinggi | Pin runtime didukung dan CI yang menjalankan pemeriksaan aplikasi. | Clone bersih memasang dependensi dan tes lulus pada versi yang disepakati. |
| Menengah | Versioning/optimistic locking halaman. | Dua editor bersamaan tidak menimpa versi terbaru tanpa pemberitahuan. |
| Menengah | Schema konten terpusat dan validasi server online. | Input buruk ditolak konsisten dan fixture lintas kategori tetap valid. |
| Menengah | Ledger migrasi dan prosedur rilis lebih otomatis. | Dapat mengetahui versi schema terpasang tanpa menebak dari file SQL. |
| Menengah | Audit log tindakan penting yang mereduksi data pribadi. | Perubahan konten/akun dapat dilacak tanpa menyimpan kredensial/log sensitif. |
| Sesuai kebutuhan | Progres siswa, gambar privat, atau fitur baru lainnya. | Kebutuhan produk, aturan akses, dampak data, dan biaya disepakati lebih dulu. |

Jangan menerapkan seluruh daftar sekaligus sebagai bagian pekerjaan maintenance kecil. Pilih berdasarkan risiko dan kebutuhan, buat perubahan terfokus, lalu perbarui dokumen yang terkait.
