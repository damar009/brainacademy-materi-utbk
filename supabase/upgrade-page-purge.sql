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
