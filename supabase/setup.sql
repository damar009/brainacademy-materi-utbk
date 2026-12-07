-- Jalankan sekali di SQL Editor proyek Supabase.
create table if not exists public.pages (
  id text primary key,
  content jsonb not null,
  updated_at timestamptz not null default now(),
  constraint valid_page_id check (id ~ '^(beranda|materi|contoh-soal|latihan-soal)(/page-([1-9]|1[0-9]|20))?$')
);

create table if not exists public.editors (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.pages enable row level security;
alter table public.editors enable row level security;
revoke all on public.pages from anon, authenticated;
revoke all on public.editors from anon, authenticated;
grant select on public.pages to anon, authenticated;
grant insert, update on public.pages to authenticated;
grant select on public.editors to authenticated;

create policy "Public can read pages" on public.pages
  for select to anon, authenticated using (true);
create policy "Editors can create pages" on public.pages
  for insert to authenticated with check (
    exists (select 1 from public.editors where user_id = (select auth.uid()))
  );
create policy "Editors can update pages" on public.pages
  for update to authenticated using (
    exists (select 1 from public.editors where user_id = (select auth.uid()))
  ) with check (
    exists (select 1 from public.editors where user_id = (select auth.uid()))
  );
create policy "Editors can read own access" on public.editors
  for select to authenticated using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materi-images', 'materi-images', true, 5242880,
  array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Editors can upload images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'materi-images'
    and exists (select 1 from public.editors where user_id = (select auth.uid()))
  );

-- Setelah membuat akun melalui Authentication > Users, jalankan secara terpisah:
-- insert into public.editors (user_id)
-- select id from auth.users where email = 'EMAIL_EDITOR_ANDA';
