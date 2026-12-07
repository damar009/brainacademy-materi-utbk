-- Jalankan sekali pada proyek yang sudah memakai setup.sql sebelumnya.
-- Akun lama tetap aktif; hanya akun baru dengan sandi sementara yang pending.
alter table public.editors
  add column status text not null default 'active'
  check (status in ('active', 'pending'));

create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.editors
    where user_id = (select auth.uid()) and role = 'superadmin' and status = 'active'
  );
$$;

drop policy if exists "Editors can create pages" on public.pages;
create policy "Editors can create pages" on public.pages
  for insert to authenticated with check (
    exists (select 1 from public.editors
      where user_id = (select auth.uid()) and status = 'active')
  );

drop policy if exists "Editors can update pages" on public.pages;
create policy "Editors can update pages" on public.pages
  for update to authenticated using (
    exists (select 1 from public.editors
      where user_id = (select auth.uid()) and status = 'active')
  ) with check (
    exists (select 1 from public.editors
      where user_id = (select auth.uid()) and status = 'active')
  );

drop policy if exists "Editors can upload images" on storage.objects;
create policy "Editors can upload images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'materi-images'
    and exists (select 1 from public.editors
      where user_id = (select auth.uid()) and status = 'active')
  );
