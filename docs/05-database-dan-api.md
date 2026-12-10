# 05 · Database dan API

## Schema online

Sumber schema instalasi baru: [setup.sql](../supabase/setup.sql). Schema database yang sudah berjalan dapat berbeda jika migrasi belum diterapkan; keberadaan berkas SQL di Git bukan bukti SQL tersebut sudah dijalankan.

| Tabel/layanan | Field utama | Peran |
| --- | --- | --- |
| `public.pages` | `id text` PK, `content jsonb`, `updated_at`, `deleted_at` | Model satu halaman per baris. `deleted_at` menandai Sampah. |
| `public.editors` | `user_id uuid` PK/FK Auth, `role`, `status`, `full_name`, `created_by` | Keanggotaan seluruh role, termasuk siswa; nama tabel tidak berarti semuanya editor. |
| `public.subtest_navigation` | `subtest` PK, `materi`, `contoh_soal`, `latihan_soal` boolean | Visibilitas tiga tab per subtes. Tidak adanya baris berarti default tampil semua di klien. |
| `auth.users` | Dikelola Supabase Auth | Identitas akun, bukan tabel yang diedit bebas dari frontend. |
| Storage `materi-images` | Objek dengan prefix ID halaman | Gambar. Bucket pada setup bersifat publik. |

`editors.user_id` mengikuti penghapusan akun Auth melalui `ON DELETE CASCADE`. `created_by` memakai `ON DELETE SET NULL`: menghapus pembuat akun tidak menghapus seluruh akun bawahannya. Akun yang kehilangan pembuat perlu dikelola admin/superadmin.

Terdapat constraint role/status, batas nama lengkap, pola ID halaman, dan unique index untuk maksimal satu superadmin. `updated_at` memiliki default saat insert; kode yang diperiksa tidak menyediakan trigger umum yang memperbaruinya pada setiap update. Jangan memakai field ini sebagai bukti versi terakhir atau pengaman edit bersamaan tanpa perubahan implementasi.

## RLS dan fungsi database

| Fungsi/aturan | Perilaku |
| --- | --- |
| `role_rank()` | Menghasilkan rank role aktif; akun nonaktif/tidak beranggota menjadi 0. |
| `is_superadmin()` | Memeriksa superadmin aktif. |
| `page_summaries(section_id, subtest_id)` | Mengembalikan `id`, judul, deskripsi halaman aktif; bisa dipanggil publik. Tidak mengembalikan seluruh JSON. |
| `clean_page_number()` + trigger | Menghapus `number` pada root JSON saat insert/update konten. |
| `purge_page(page_id)` | Memeriksa rank, jenis ID, dan status Sampah sebelum delete permanen. |

RLS membolehkan beranda/daftar aktif dibaca publik, isi aktif oleh anggota aktif, dan Sampah oleh role editor yang sesuai. Insert/update konten membutuhkan rank minimal 3. Pengaturan navigasi membutuhkan rank minimal 4. Pengguna authenticated hanya membaca baris akses miliknya melalui jalur tabel biasa; pengelolaan akun lainnya melalui Edge Function.

JSONB membuat isi fleksibel, tetapi database tidak menerapkan seluruh pemeriksaan struktural editor/server lokal. Akun yang memiliki izin tulis tetap dapat mengirim JSON buruk melalui request langsung. Perubahan kontrak konten harus ditinjau di semua lapisan; RLS mengatur izin, bukan kualitas seluruh isi JSON.

## Endpoint Supabase yang digunakan frontend

Path di bawah relatif terhadap origin proyek Supabase; contoh hanya menunjukkan kontrak, tanpa nilai kredensial.

| Endpoint | Metode | Kegunaan |
| --- | --- | --- |
| `/auth/v1/token?grant_type=password` | POST | Masuk dengan akun online. |
| `/auth/v1/token?grant_type=refresh_token` | POST | Memperbarui sesi. |
| `/auth/v1/user` | GET / PUT pada alur terkait | Membaca pengguna / memperbarui kredensial melalui Auth. |
| `/auth/v1/logout` | POST | Keluar dari sesi online. |
| `/auth/v1/recover` | POST | Meminta email pemulihan. |
| `/rest/v1/pages` | GET / POST / PATCH | Baca halaman, upsert JSON, dan ubah `deleted_at`. Filter ID/status dipasang klien. |
| `/rest/v1/editors` | GET | Baca membership akun yang sedang masuk sesuai RLS. |
| `/rest/v1/subtest_navigation` | GET / POST | Baca/upsert visibilitas kategori. |
| `/rest/v1/rpc/page_summaries` | GET | Ringkasan halaman untuk daftar. |
| `/rest/v1/rpc/get_page` | POST | Baca dengan penyaringan pembahasan menurut role; `for_edit=true` memerlukan pengelola konten aktif. |
| `/rest/v1/rpc/save_page` | POST | Simpan sumber JSON; perubahan role penerima hanya admin/superadmin. |
| `/rest/v1/rpc/purge_page` | POST | Hapus halaman dari Sampah secara permanen. |
| `/storage/v1/object/materi-images/<nama>` | POST | Unggah gambar. |
| `/storage/v1/object/public/materi-images/<nama>` | GET | Muat gambar publik. |
| `/functions/v1/editor-management` | POST / OPTIONS | Pengelolaan akun dan preflight CORS. |

`online.js` memasang `apikey` publik serta `Authorization: Bearer ...` bila sesi diperlukan. Jangan menyalin nilai header nyata ke dokumentasi/tiket. Frontend tidak boleh diberi service-role/secret key untuk mengatasi error izin.

## Edge Function pengelolaan akun

[Sumber](../supabase/functions/editor-management/index.ts) berjalan pada Deno dan mengimpor `npm:@supabase/supabase-js@2`. Kode membaca nama variabel `SUPABASE_URL`, `SUPABASE_SECRET_KEYS` (entry `default`), atau fallback `SUPABASE_SERVICE_ROLE_KEY`. Nilainya hanya berada di lingkungan server/penyimpanan rahasia layanan.

Setiap request divalidasi terhadap token pengguna melalui `admin.auth.getUser()`, membership aktif, hierarki role, dan cakupan akun. Tindakan:

| `action` | Tujuan | Pembatasan penting |
| --- | --- | --- |
| `list` | Daftar akun dalam cakupan | Teacher ke atas; disaring berdasarkan role/pembuat. |
| `create` | Buat Auth + membership | Role tujuan harus di bawah pelaku; user perlu nama lengkap; akun baru pending. |
| `change-role` | Ganti role akun lain | Superadmin; bukan akun sendiri/superadmin. |
| `reset` | Reset sandi dan pending | Teacher admin ke atas, role lebih rendah, dalam cakupan; bukan diri sendiri. |
| `remove` | Hapus akun Auth | Dalam cakupan dan role lebih rendah; dapat gagal bila memiliki objek Storage. |
| `recoverable` | Daftar akun Auth tanpa membership | Hanya superadmin. |
| `recover` | Pulihkan membership akun Auth yang masih ada | Superadmin; validasi role/nama/pengelola; bukan pemulihan akun yang sudah terhapus permanen. |
| `activate` | Ubah sandi pribadi dan status aktif | Akun pending yang sesuai; tidak mengikuti izin manajemen umum. |

Pembuatan berusaha menghapus akun Auth yang baru dibuat jika insert membership gagal. Recovery berusaha membatalkan membership baru jika pengubahan sandi gagal. Ini operasi antar-layanan, bukan transaksi tunggal: kegagalan kompensasi perlu diperiksa manual dengan akses sah.

## API server lokal

API ini ditangani [server.mjs](../server.mjs); GitHub Pages tidak menjalankannya. Mutasi memeriksa origin yang sama. Selain endpoint publik di bawah, request membutuhkan cookie sesi lokal.

| Route | Metode | Kontrak ringkas |
| --- | --- | --- |
| `/api/session` | GET | Publik; status autentikasi dan ringkasan akun saat ini. |
| `/api/login` | POST | Publik; body `email`, `password`; membuat cookie sesi. |
| `/api/logout` | POST | Mengakhiri sesi lokal. |
| `/api/summaries?subtest=...&section=...` | GET | Publik; daftar judul/deskripsi JSON lokal. |
| `/api/navigation/<subtes>` | GET / PUT | GET publik; PUT admin/superadmin, body tiga boolean kategori. |
| `/api/pages/<id>` | GET / PUT | Akun lokal; GET model, PUT JSON tervalidasi. |
| `/api/pages/<id>` | DELETE / PATCH | Masukkan Sampah / pulihkan dengan body `{"restore":true}`. |
| `/api/pages/<id>` | POST | Body `{"action":"purge"}`; purge role yang diizinkan. |
| `/api/trash?subtest=...&section=...` | GET | Daftar Sampah lokal. |
| `/api/uploads/<id>` | POST | Body biner gambar; bukan JSON/multipart. Hasil berisi `src`. |
| `/api/account/email` | PUT | Body `email`, `password` saat ini. |
| `/api/account/password` | PUT | Body `currentPassword`, `newPassword`. |
| `/api/admins` | GET / POST | Superadmin; daftar/buat admin lokal. |
| `/api/admins/<id>/password` | PUT | Superadmin; reset admin lokal dengan body `password` baru. |
| `/api/admins/<id>` | DELETE | Superadmin; hapus admin lokal lain. |

Sistem akun lokal berfokus pada superadmin dan admin; jangan mengasumsikan seluruh aturan lima role online telah diterapkan identik pada setiap endpoint lokal. Local server ditujukan untuk loopback dan pengembangan.

Kode status umum: 400 input tidak valid, 401 belum masuk, 403 origin/izin ditolak, 404 tidak ditemukan, 405 metode tidak didukung, 409 konflik, dan 413 gambar terlalu besar. Sebagian exception server lokal dikembalikan sebagai 400; lihat log server untuk membedakan input buruk dari kegagalan I/O.

## Pemeriksaan schema tanpa menampilkan data privat

Query berikut hanya membaca metadata/count. Jalankan melalui alat database berakses sah:

```sql
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name in ('pages', 'editors', 'subtest_navigation')
order by table_name, ordinal_position;

select count(*) as active_pages
from public.pages where deleted_at is null;

select count(*) as old_pu_ids
from public.pages
where id ~ '^(materi|contoh-soal|latihan-soal)(/|$)';
```

Setelah migrasi prefix yang berhasil, `old_pu_ids` harus 0. Jangan memublikasikan output query yang berisi `content`, email, nama lengkap, atau UUID akun nyata.


Migrasi judul menambahkan `page_aliases(alias,page_id)` tanpa konten, dengan foreign key `ON DELETE CASCADE`. Pembaca non-editor tidak dapat membaca sumber latihan melalui tabel `pages`; gunakan `get_page`. `get_page` memperlakukan `for_edit=null` sebagai false dan menghapus field jawaban/pembahasan yang tidak diizinkan. Server lokal menyediakan kontrak setara pada `GET /api/content/<id>`; query `editing=true` memerlukan pengelola konten. JSON konten statis lokal juga melalui pemeriksaan akses.
