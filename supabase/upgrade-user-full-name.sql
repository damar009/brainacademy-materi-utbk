-- Tambah nama lengkap tanpa mengubah akun yang sudah ada.
alter table public.editors add column if not exists full_name text;
alter table public.editors drop constraint if exists editors_full_name_check;
alter table public.editors add constraint editors_full_name_check
  check (full_name is null or char_length(trim(full_name)) between 2 and 120);
