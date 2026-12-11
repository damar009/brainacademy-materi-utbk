-- Setelah upgrade-pu-prefix.sql dan upgrade-page-trash.sql.
-- Jalankan sebelum menerbitkan frontend versi slug + akses pembahasan.
-- Transaksi ini mempertahankan isi, status Sampah, dan URL gambar.
begin;
lock table public.pages in share row exclusive mode;

create or replace function public.page_title_slug(title text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(trim(both '-' from left(trim(both '-' from regexp_replace(lower(title), '[^a-z0-9]+', '-', 'g')),120)),''),'halaman');
$$;
revoke all on function public.page_title_slug(text) from public;

alter table public.pages drop constraint if exists valid_page_id;
alter table public.pages add constraint valid_page_id check (
  id = 'beranda' or id ~ '^(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)(/[a-z0-9]+(-[a-z0-9]+)*)?$'
);
alter table public.pages drop constraint if exists only_content_pages_in_trash;
alter table public.pages add constraint only_content_pages_in_trash check (
  deleted_at is null or (id ~ '^(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)/[a-z0-9]+(-[a-z0-9]+)*$' and id !~ '/pengenalan$')
);

-- Peta URL lama saja, tanpa salinan konten; ikut hilang saat halaman di-purge.
create table if not exists public.page_aliases (
  alias text primary key,
  page_id text not null references public.pages(id) on update cascade on delete cascade
);
alter table public.page_aliases enable row level security;
revoke all on public.page_aliases from public, anon, authenticated;

do $$
declare p record; base text; target text; name text;
begin
  for p in select id,content from public.pages where id ~ '/page-[0-9]+$' order by id loop
    name := public.page_title_slug(p.content->>'title');
    if name='pengenalan' or name like 'page-%' then name := 'halaman-' || name; end if;
    base := regexp_replace(p.id,'/page-[0-9]+$','/') || name;
    target := base;
    while exists(select 1 from public.pages where id=target) or exists(select 1 from public.page_aliases where alias=target) loop
      target := base || '-' || substr(md5(p.id || target),1,8);
    end loop;
    update public.pages set id=target where id=p.id;
    insert into public.page_aliases(alias,page_id) values(p.id,target);
  end loop;
end $$;

-- ID nomor hanya diterima sebagai alias; halaman baru wajib memakai slug.
alter table public.pages drop constraint if exists valid_page_id;
alter table public.pages add constraint valid_page_id check (
  (id='beranda' or id ~ '^(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)(/[a-z0-9]+(-[a-z0-9]+)*)?$')
  and split_part(id,'/',3) !~ '^page-'
  and char_length(split_part(id,'/',3))<=160
  and (id !~ '/pengenalan$' or id ~ '/materi/pengenalan$')
);

create or replace function public.page_review_roles(page_content jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(page_content#>'{settings,answerReviewRoles}')='array'
    then page_content#>'{settings,answerReviewRoles}'
    when page_content#>'{settings,showAnswerReview}'='true'::jsonb
    then '["superadmin","admin","teacher_admin","teacher","user"]'::jsonb
    else '[]'::jsonb end;
$$;
revoke all on function public.page_review_roles(jsonb) from public;

create or replace function public.guard_page_review_roles()
returns trigger language plpgsql security definer set search_path = '' as $$
declare chosen jsonb;
begin
  if new.id like '%/latihan-soal/%' then
    chosen := public.page_review_roles(new.content);
    if exists(select 1 from jsonb_array_elements(chosen) as r(value)
      where jsonb_typeof(value)<>'string' or value#>>'{}' not in ('superadmin','admin','teacher_admin','teacher','user')) then
      raise exception 'Daftar role pembahasan tidak valid.' using errcode='22023';
    end if;
    if new.content#>'{settings,answerReviewRoles}' is not null and jsonb_typeof(new.content#>'{settings,answerReviewRoles}')<>'array' then
      raise exception 'Daftar role pembahasan harus berupa array.' using errcode='22023';
    end if;
    -- SQL Editor/service migrations have no auth.uid(); application requests do.
    if (select auth.uid()) is not null and (select public.role_rank())<4 then
      if tg_op='INSERT' then
        if chosen<>'[]'::jsonb then raise exception 'Hanya admin dan superadmin dapat mengatur pembahasan.' using errcode='42501'; end if;
      elsif chosen is distinct from public.page_review_roles(old.content) then
        raise exception 'Hanya admin dan superadmin dapat mengatur pembahasan.' using errcode='42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_page_review_roles on public.pages;
create trigger guard_page_review_roles before insert or update on public.pages
  for each row execute function public.guard_page_review_roles();

-- RLS tidak dapat menyaring field JSON. Pembaca memakai get_page yang membuang
-- kunci/pembahasan sebelum response dikirim; editor tetap dapat menyunting sumber.
drop policy if exists "Public can read pages" on public.pages;
drop policy if exists "Members can read pages" on public.pages;
create policy "Members can read pages" on public.pages for select to anon, authenticated using (
  (select public.role_rank())>=3 or (deleted_at is null and (id='beranda' or id ~ '^(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)$'))
);

create or replace function public.get_page(page_id text, for_edit boolean default false)
returns table(id text, content jsonb, deleted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare p public.pages%rowtype; actor_role text; allowed boolean;
begin
  for_edit := coalesce(for_edit,false);
  if for_edit and (select public.role_rank())<3 then raise exception 'Akses editor ditolak.' using errcode='42501'; end if;
  select * into p from public.pages where pages.id=page_id;
  if not found then
    select pages.* into p from public.pages join public.page_aliases a on a.page_id=pages.id where a.alias=get_page.page_id;
  end if;
  if not found then return; end if;
  if p.id<>'beranda' and p.id !~ '^(pu|ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)$' and (select public.role_rank())<1 then
    raise exception 'Masuk untuk mengakses materi.' using errcode='42501';
  end if;
  if p.deleted_at is not null and not for_edit then return; end if;
  if p.id like '%/latihan-soal/%' and not for_edit then
    select e.role into actor_role from public.editors e where e.user_id=(select auth.uid()) and e.status='active';
    allowed := coalesce(public.page_review_roles(p.content) ? actor_role,false);
    p.content := jsonb_set(p.content,'{settings}',coalesce(p.content->'settings','{}'::jsonb)||jsonb_build_object('showAnswerReview',allowed));
    if not allowed then
      p.content := jsonb_set(p.content,'{questions}',coalesce((select jsonb_agg(q.value - 'answer' - 'explanation' - 'explanationRichText' order by q.ordinality) from jsonb_array_elements(p.content->'questions') with ordinality q(value,ordinality)),'[]'::jsonb));
    end if;
  end if;
  return query select p.id,p.content,p.deleted_at;
end;
$$;
revoke all on function public.get_page(text,boolean) from public;
grant execute on function public.get_page(text,boolean) to anon, authenticated;

create or replace function public.save_page(page_id text, page_content jsonb, create_only boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if (select public.role_rank())<3 then raise exception 'Akses editor ditolak.' using errcode='42501'; end if;
  if jsonb_typeof(page_content)<>'object' or coalesce(trim(page_content->>'title'),'')='' then raise exception 'Judul halaman wajib diisi.'; end if;
  if exists(select 1 from public.page_aliases where alias=save_page.page_id) then raise exception 'URL halaman telah berubah. Muat ulang editor.'; end if;
  if create_only then
    insert into public.pages(id,content) values(page_id,page_content-'number');
  else
    update public.pages set content=page_content-'number',updated_at=now() where id=save_page.page_id and deleted_at is null;
    if not found then
      if exists(select 1 from public.pages where id=save_page.page_id) then raise exception 'Halaman ada di Sampah. Pulihkan terlebih dahulu.'; end if;
      insert into public.pages(id,content) values(page_id,page_content-'number');
    end if;
  end if;
  return page_id;
end;
$$;
revoke all on function public.save_page(text,jsonb,boolean) from public,anon;
grant execute on function public.save_page(text,jsonb,boolean) to authenticated;

create or replace function public.page_summaries(section_id text, subtest_id text default 'pu')
returns table(id text,title text,description text)
language sql stable security definer set search_path = '' as $$
  select p.id,p.content->>'title',p.content->>'description' from public.pages p
  where p.deleted_at is null and section_id in ('materi','contoh-soal','latihan-soal')
    and subtest_id in ('pu','ppu','pbm','pk','lbi','lbe','pm')
    and p.id ~ ('^' || subtest_id || '/' || section_id || '/[a-z0-9]+(-[a-z0-9]+)*$');
$$;
revoke all on function public.page_summaries(text,text) from public;
grant execute on function public.page_summaries(text,text) to anon,authenticated;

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
  delete from public.pages where id=page_id and deleted_at is not null;
  if not found then raise exception 'Halaman tidak ditemukan di Sampah. Muat ulang daftar.' using errcode='P0002'; end if;
  if to_regclass('migration_backups.pu_assets_before_20261208') is not null then
    execute 'delete from migration_backups.pu_assets_before_20261208 where id=any($1)' using old_ids;
  end if;
end;
$$;
revoke all on function public.purge_page(text) from public,anon;
grant execute on function public.purge_page(text) to authenticated;

-- Bersihkan snapshot halaman yang sudah di-purge sebelum migrasi ini.
-- Baris aktif dan Sampah tetap dipertahankan melalui pencocokan alias.
do $$
begin
  if to_regclass('migration_backups.pu_assets_before_20261208') is not null then
    execute $cleanup$
      delete from migration_backups.pu_assets_before_20261208 b
      where b.id ~ '^((pu|ppu|pbm|pk|lbi|lbe|pm)/)?(materi|contoh-soal|latihan-soal)/page-[0-9]+$'
        and not exists(select 1 from public.pages p where p.id=b.id or p.id='pu/'||b.id)
        and not exists(select 1 from public.page_aliases a where a.alias=b.id or a.alias='pu/'||b.id)
    $cleanup$;
  end if;
end $$;
commit;
