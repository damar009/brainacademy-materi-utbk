-- Jalankan setelah upgrade-page-purge.sql dan upgrade-multi-subtests.sql.
-- Migrasikan ID saja. content, deleted_at, dan semua URL gambar dipertahankan.
begin;
lock table public.pages in access exclusive mode;
do $$
begin
  if exists (
    select 1 from public.pages old join public.pages target on target.id = 'pu/' || old.id
    where old.id ~ '^(materi|contoh-soal|latihan-soal)(/|$)'
  ) then
    raise exception 'Konflik ID PU: ID lama dan pu/ sama-sama ada. Migrasi dibatalkan tanpa menimpa konten. Periksa kedua halaman terlebih dahulu.';
  end if;
end;
$$;
alter table public.pages drop constraint if exists valid_page_id;
alter table public.pages drop constraint if exists only_content_pages_in_trash;
update public.pages set id = 'pu/' || id
where id ~ '^(materi|contoh-soal|latihan-soal)(/|$)';
alter table public.pages add constraint valid_page_id check (id ~ '^(beranda|(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)(/page-[1-9][0-9]{0,8})?|(pu|ppu|pbm|pk|lbi|lbe|pm)/materi/pengenalan)$');
alter table public.pages add constraint only_content_pages_in_trash check (deleted_at is null or id ~ '^(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)/page-[1-9][0-9]{0,8}$');
drop policy if exists "Members can read pages" on public.pages;
create policy "Members can read pages" on public.pages
  for select to anon, authenticated using (
    (select public.role_rank()) >= 3
    or (deleted_at is null and (
      id = 'beranda' or id ~ '^(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)$'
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
    and p.id ~ ('^' || subtest_id || '/' || section_id || '/(page-[1-9][0-9]{0,8}|pengenalan)$');
$$;
revoke all on function public.page_summaries(text,text) from public;
grant execute on function public.page_summaries(text,text) to anon, authenticated;
create or replace function public.purge_page(page_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select public.role_rank()) < 3 then
    raise exception 'Peran ini tidak dapat menghapus halaman permanen.' using errcode = '42501';
  end if;
  if page_id is null or page_id !~ '^(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)/page-[1-9][0-9]{0,8}$' then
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
notify pgrst, 'reload schema';
commit;
