-- Lanjutan upgrade-pu-prefix.sql. Hanya URL statis website yang dipindahkan.
-- Objek dan URL Supabase Storage tidak dipindah atau dihapus.
begin;
lock table public.pages in share row exclusive mode;
create schema if not exists migration_backups;
revoke all on schema migration_backups from public, anon, authenticated;
create table if not exists migration_backups.pu_assets_before_20261208 as table public.pages;
revoke all on migration_backups.pu_assets_before_20261208 from public, anon, authenticated;
alter table migration_backups.pu_assets_before_20261208 enable row level security;
create or replace function pg_temp.canonical_pu_static(value jsonb)
returns jsonb language plpgsql as $$
declare result jsonb;
begin
  case jsonb_typeof(value)
    when 'string' then
      return to_jsonb(regexp_replace(value #>> '{}',
        '^(pages|/pages|/brainacademy-materi-utbk/pages|https://damar009[.]github[.]io/brainacademy-materi-utbk/pages)/(materi|contoh-soal|latihan-soal)/',
        '\1/pu/\2/'));
    when 'array' then
      select coalesce(jsonb_agg(pg_temp.canonical_pu_static(item) order by n),'[]'::jsonb)
      into result from jsonb_array_elements(value) with ordinality as a(item,n);
      return result;
    when 'object' then
      select coalesce(jsonb_object_agg(key,pg_temp.canonical_pu_static(item)),'{}'::jsonb)
      into result from jsonb_each(value) as o(key,item);
      return result;
    else return value;
  end case;
end;
$$;
update public.pages set content=pg_temp.canonical_pu_static(content)
where content is distinct from pg_temp.canonical_pu_static(content);
notify pgrst, 'reload schema';
commit;
