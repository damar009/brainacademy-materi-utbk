-- Jalankan satu kali pada proyek Supabase sebelum menerbitkan versi multi-subtes.
-- Tidak memindahkan atau menimpa konten yang sudah tersimpan.
begin;
alter table public.pages drop constraint if exists valid_page_id;
alter table public.pages add constraint valid_page_id check (id ~ '^(beranda|((ppu|pbm|pk|lbi|lbe|pm)/)?(materi|contoh-soal|latihan-soal)(/page-[1-9][0-9]{0,8})?|((ppu|pbm|pk|lbi|lbe|pm)/)?materi/pengenalan)$');
drop policy if exists "Members can read pages" on public.pages;
create policy "Members can read pages" on public.pages
  for select to anon, authenticated using (
    id = 'beranda' or id ~ '^((ppu|pbm|pk|lbi|lbe|pm)/)?(materi|contoh-soal|latihan-soal)$'
    or (select public.role_rank()) >= 1
  );
drop function if exists public.page_summaries(text);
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
commit;
