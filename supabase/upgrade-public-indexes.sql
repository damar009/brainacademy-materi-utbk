-- Jalankan pada proyek Supabase yang sudah terpasang agar daftar kategori terbuka untuk semua pengunjung.
drop policy if exists "Public can read pages" on public.pages;
drop policy if exists "Members can read pages" on public.pages;
create policy "Members can read pages" on public.pages
  for select to anon, authenticated using (
    id in ('beranda', 'materi', 'contoh-soal', 'latihan-soal')
    or (select public.role_rank()) >= 1
  );

-- Daftar publik hanya menerima metadata, bukan isi soal atau materi.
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
