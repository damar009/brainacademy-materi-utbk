-- Jalankan setelah upgrade-role-hierarchy.sql. Semua tab tetap tampil secara default.
begin;
create table if not exists public.subtest_navigation (
  subtest text primary key check (subtest in ('pu','ppu','pbm','pk','lbi','lbe','pm')),
  materi boolean not null default true,
  contoh_soal boolean not null default true,
  latihan_soal boolean not null default true
);
alter table public.subtest_navigation enable row level security;
revoke all on public.subtest_navigation from anon, authenticated;
grant select on public.subtest_navigation to anon, authenticated;
grant insert, update on public.subtest_navigation to authenticated;
drop policy if exists "Public can read navigation" on public.subtest_navigation;
create policy "Public can read navigation" on public.subtest_navigation
  for select to anon, authenticated using (true);
drop policy if exists "Admins can create navigation" on public.subtest_navigation;
create policy "Admins can create navigation" on public.subtest_navigation
  for insert to authenticated with check ((select public.role_rank()) >= 4);
drop policy if exists "Admins can update navigation" on public.subtest_navigation;
create policy "Admins can update navigation" on public.subtest_navigation
  for update to authenticated using ((select public.role_rank()) >= 4)
  with check ((select public.role_rank()) >= 4);
commit;
