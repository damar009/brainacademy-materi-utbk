-- Jalankan sekali di SQL Editor proyek Supabase.
create table if not exists public.pages (
  id text primary key,
  content jsonb not null,
  updated_at timestamptz not null default now(),
  constraint valid_page_id check (id ~ '^(beranda|((ppu|pbm|pk|lbi|lbe|pm)/)?(materi|contoh-soal|latihan-soal)(/page-[1-9][0-9]{0,8})?|((ppu|pbm|pk|lbi|lbe|pm)/)?materi/pengenalan)$')
);

create table if not exists public.editors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('superadmin','admin','teacher_admin','teacher','user')),
  status text not null default 'active' check (status in ('active', 'pending')),
  full_name text check (full_name is null or char_length(trim(full_name)) between 2 and 120),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists editors_created_by_idx on public.editors(created_by);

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
grant select on public.editors to authenticated;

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
create policy "Members can read pages" on public.pages
  for select to anon, authenticated using (
    id = 'beranda' or id ~ '^((ppu|pbm|pk|lbi|lbe|pm)/)?(materi|contoh-soal|latihan-soal)$'
    or (select public.role_rank()) >= 1
  );
-- Hanya judul dan deskripsi halaman isi yang dibuka untuk daftar publik.
create or replace function public.page_summaries(section_id text, subtest_id text default 'pu')
returns table (id text, title text, description text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.content->>'title', p.content->>'description'
  from public.pages as p
  where section_id in ('materi', 'contoh-soal', 'latihan-soal')
    and subtest_id in ('pu','ppu','pbm','pk','lbi','lbe','pm')
    and p.id ~ ('^' || case when subtest_id='pu' then '' else subtest_id || '/' end || section_id || '/(page-[1-9][0-9]{0,8}|pengenalan)$');
$$;
revoke all on function public.page_summaries(text,text) from public;
grant execute on function public.page_summaries(text,text) to anon, authenticated;
create policy "Editors can create pages" on public.pages
  for insert to authenticated with check ((select public.role_rank()) >= 3);
create policy "Editors can update pages" on public.pages
  for update to authenticated using ((select public.role_rank()) >= 3)
  with check ((select public.role_rank()) >= 3);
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
    and (select public.role_rank()) >= 3
  );

-- Setelah membuat akun melalui Authentication > Users, jalankan secara terpisah:
-- insert into public.editors (user_id)
-- select id from auth.users where email = 'EMAIL_EDITOR_ANDA';

-- Jalankan sebelum menerbitkan editor dengan Sampah halaman.
-- ID halaman dan gambar dipertahankan. Hanya field number pada root JSON yang dibuang.
begin;
alter table public.pages add column if not exists deleted_at timestamptz;
alter table public.pages drop constraint if exists only_content_pages_in_trash;
alter table public.pages add constraint only_content_pages_in_trash check (
  deleted_at is null or id ~ '^((ppu|pbm|pk|lbi|lbe|pm)/)?(materi|contoh-soal|latihan-soal)/page-[1-9][0-9]{0,8}$'
);
create or replace function public.clean_page_number()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.content := new.content - 'number';
  return new;
end;
$$;
drop trigger if exists clean_page_number on public.pages;
create trigger clean_page_number before insert or update of content on public.pages
  for each row execute function public.clean_page_number();
update public.pages set content = content - 'number' where content ? 'number';

drop policy if exists "Members can read pages" on public.pages;
create policy "Members can read pages" on public.pages
  for select to anon, authenticated using (
    (select public.role_rank()) >= 3
    or (deleted_at is null and (
      id = 'beranda' or id ~ '^((ppu|pbm|pk|lbi|lbe|pm)/)?(materi|contoh-soal|latihan-soal)$'
      or (select public.role_rank()) >= 1
    ))
  );
create or replace function public.page_summaries(section_id text, subtest_id text default 'pu')
returns table (id text, title text, description text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.content->>'title', p.content->>'description'
  from public.pages as p
  where p.deleted_at is null
    and section_id in ('materi', 'contoh-soal', 'latihan-soal')
    and subtest_id in ('pu','ppu','pbm','pk','lbi','lbe','pm')
    and p.id ~ ('^' || case when subtest_id='pu' then '' else subtest_id || '/' end || section_id || '/(page-[1-9][0-9]{0,8}|pengenalan)$');
$$;
revoke all on function public.page_summaries(text,text) from public;
grant execute on function public.page_summaries(text,text) to anon, authenticated;
commit;

-- Jalankan setelah upgrade-page-trash.sql. Tidak menghapus halaman saat migrasi.
begin;
create or replace function public.purge_page(page_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select public.role_rank()) < 3 then
    raise exception 'Peran ini tidak dapat menghapus halaman permanen.' using errcode = '42501';
  end if;
  if page_id is null or page_id !~ '^((ppu|pbm|pk|lbi|lbe|pm)/)?(materi|contoh-soal|latihan-soal)/page-[1-9][0-9]{0,8}$' then
    raise exception 'Halaman sistem tidak dapat dihapus permanen.' using errcode = '42501';
  end if;
  delete from public.pages where id = page_id and deleted_at is not null;
  if not found then
    raise exception 'Halaman tidak ditemukan di Sampah. Muat ulang daftar.' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.purge_page(text) from public, anon;
grant execute on function public.purge_page(text) to authenticated;
commit;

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
