-- Jalankan setelah upgrade-pending-admins.sql. Akun lama tetap aktif.
alter table public.editors drop constraint if exists editors_role_check;
alter table public.editors add constraint editors_role_check
  check (role in ('superadmin','admin','teacher_admin','teacher','user'));

create or replace function public.role_rank()
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select case role
    when 'superadmin' then 5 when 'admin' then 4
    when 'teacher_admin' then 3 when 'teacher' then 2
    when 'user' then 1 else 0 end
    from public.editors where user_id = (select auth.uid()) and status = 'active'), 0);
$$;
revoke all on function public.role_rank() from public, anon;
grant execute on function public.role_rank() to anon, authenticated;

-- Beranda dan daftar setiap kategori dapat dibaca semua pengunjung.
drop policy if exists "Public can read pages" on public.pages;
drop policy if exists "Members can read pages" on public.pages;
create policy "Members can read pages" on public.pages
  for select to anon, authenticated using (
    id in ('beranda', 'materi', 'contoh-soal', 'latihan-soal')
    or (select public.role_rank()) >= 1
  );
create or replace function public.page_summaries(section_id text)
returns table (id text, title text, description text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.content->>'title', p.content->>'description'
  from public.pages as p
  where section_id in ('materi', 'contoh-soal', 'latihan-soal')
    and p.id ~ ('^' || section_id || '/page-([1-9]|1[0-9]|20)$');
$$;
revoke all on function public.page_summaries(text) from public;
grant execute on function public.page_summaries(text) to anon, authenticated;
drop policy if exists "Editors can create pages" on public.pages;
create policy "Editors can create pages" on public.pages
  for insert to authenticated with check ((select public.role_rank()) >= 3);
drop policy if exists "Editors can update pages" on public.pages;
create policy "Editors can update pages" on public.pages
  for update to authenticated using ((select public.role_rank()) >= 3)
  with check ((select public.role_rank()) >= 3);
drop policy if exists "Editors can upload images" on storage.objects;
create policy "Editors can upload images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'materi-images' and (select public.role_rank()) >= 3
  );
-- Semua perubahan keanggotaan hanya melalui Edge Function dengan service key.
drop policy if exists "Superadmin can read editors" on public.editors;
drop policy if exists "Superadmin can add admins" on public.editors;
drop policy if exists "Superadmin can remove admins" on public.editors;
revoke insert, delete on public.editors from authenticated;
