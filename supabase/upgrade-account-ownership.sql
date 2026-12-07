-- Jalankan sebelum deploy ulang editor-management.
begin;
alter table public.editors
  add column if not exists created_by uuid references auth.users(id) on delete set null;
create index if not exists editors_created_by_idx on public.editors(created_by);
commit;

-- Akun lama tanpa riwayat pembuat tetap tersedia untuk admin/superadmin.
-- Jangan menebak kepemilikan akun lama berdasarkan role atau tanggal dibuat.
