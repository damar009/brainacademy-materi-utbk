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
