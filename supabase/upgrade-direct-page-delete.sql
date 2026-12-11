-- Jalankan setelah upgrade-title-pages-review.sql. Tidak menghapus laman saat migrasi.
-- purge_page kini menerima laman aktif maupun arsip lama dalam satu transaksi.
begin;
create or replace function public.purge_page(page_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare old_ids text[];
begin
  if (select public.role_rank())<3 then raise exception 'Peran ini tidak dapat menghapus halaman permanen.' using errcode='42501'; end if;
  if page_id is null or page_id !~ '^(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)/[a-z0-9]+(-[a-z0-9]+)*$' or page_id ~ '/pengenalan$' then
    raise exception 'Halaman sistem tidak dapat dihapus permanen.' using errcode='42501';
  end if;
  select array_agg(alias) into old_ids from public.page_aliases where page_aliases.page_id=purge_page.page_id;
  old_ids := coalesce(old_ids,array[]::text[]) || page_id;
  -- Termasuk ID PU sebelum prefix pada cadangan migrasi lama.
  old_ids := old_ids || array(select substr(x,4) from unnest(old_ids) x where x like 'pu/%');
  delete from public.pages where id=purge_page.page_id;
  if not found then raise exception 'Laman tidak ditemukan. Muat ulang daftar.' using errcode='P0002'; end if;
  -- Remove identifiers from category ordering in the same transaction.
  update public.pages p set content=jsonb_set(p.content,'{pageOrder}',
    coalesce((select jsonb_agg(item.value order by item.ordinality)
      from jsonb_array_elements(p.content->'pageOrder') with ordinality item(value,ordinality)
      where not (item.value #>> '{}'=any(old_ids))),'[]'::jsonb)),updated_at=now()
    where p.id=split_part(purge_page.page_id,'/',1)||'/'||split_part(purge_page.page_id,'/',2)
      and jsonb_typeof(p.content->'pageOrder')='array';
  if to_regclass('migration_backups.pu_assets_before_20261208') is not null then
    execute 'delete from migration_backups.pu_assets_before_20261208 where id=any($1)' using old_ids;
  end if;
end;
$$;
revoke all on function public.purge_page(text) from public,anon;
grant execute on function public.purge_page(text) to authenticated;

commit;
