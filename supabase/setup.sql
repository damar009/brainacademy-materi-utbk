-- Jalankan sekali di SQL Editor proyek Supabase.
create table if not exists public.pages (
  id text primary key,
  content jsonb not null,
  updated_at timestamptz not null default now(),
  constraint valid_page_id check (id ~ '^(beranda|materi|contoh-soal|latihan-soal)(/page-([1-9]|1[0-9]|20))?$')
);

create table if not exists public.editors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin', 'superadmin')),
  status text not null default 'active' check (status in ('active', 'pending'))
);

create unique index if not exists one_superadmin on public.editors (role)
  where role = 'superadmin';

create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.editors
    where user_id = (select auth.uid()) and role = 'superadmin' and status = 'active'
  );
$$;
revoke all on function public.is_superadmin() from public, anon;
grant execute on function public.is_superadmin() to authenticated;

alter table public.pages enable row level security;
alter table public.editors enable row level security;
revoke all on public.pages from anon, authenticated;
revoke all on public.editors from anon, authenticated;
grant select on public.pages to anon, authenticated;
grant insert, update on public.pages to authenticated;
grant select, insert, delete on public.editors to authenticated;

create policy "Public can read pages" on public.pages
  for select to anon, authenticated using (true);
create policy "Editors can create pages" on public.pages
  for insert to authenticated with check (
    exists (select 1 from public.editors where user_id = (select auth.uid()) and status = 'active')
  );
create policy "Editors can update pages" on public.pages
  for update to authenticated using (
    exists (select 1 from public.editors where user_id = (select auth.uid()) and status = 'active')
  ) with check (
    exists (select 1 from public.editors where user_id = (select auth.uid()) and status = 'active')
  );
create policy "Editors can read own access" on public.editors
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Superadmin can read editors" on public.editors
  for select to authenticated using ((select public.is_superadmin()));
create policy "Superadmin can add admins" on public.editors
  for insert to authenticated with check (
    role = 'admin' and (select public.is_superadmin())
  );
create policy "Superadmin can remove admins" on public.editors
  for delete to authenticated using (
    role = 'admin' and (select public.is_superadmin())
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materi-images', 'materi-images', true, 5242880,
  array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Editors can upload images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'materi-images'
    and exists (select 1 from public.editors where user_id = (select auth.uid()) and status = 'active')
  );

-- Setelah membuat akun melalui Authentication > Users, jalankan secara terpisah:
-- insert into public.editors (user_id)
-- select id from auth.users where email = 'EMAIL_EDITOR_ANDA';
