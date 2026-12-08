-- Jalankan sekali di SQL Editor pada proyek yang sudah memakai setup lama.
alter table public.editors
  add column role text not null default 'admin'
  check (role in ('admin', 'superadmin'));

create unique index one_superadmin on public.editors (role)
  where role = 'superadmin';

create or replace function public.is_superadmin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.editors
    where user_id = (select auth.uid()) and role = 'superadmin'
  );
$$;
revoke all on function public.is_superadmin() from public, anon;
grant execute on function public.is_superadmin() to authenticated;

grant insert, delete on public.editors to authenticated;
create policy "Superadmin can read editors" on public.editors
  for select to authenticated using ((select public.is_superadmin()));
create policy "Superadmin can add admins" on public.editors
  for insert to authenticated with check (
    role = 'admin' and (select public.is_superadmin())
  );
create policy "Superadmin can remove admins" on public.editors
  for delete to authenticated using (
    role = 'admin' and (select public.is_superadmin())
  );

-- Setelah user baru dibuat di Authentication > Users, jalankan:
-- Ganti placeholder dengan email akun Anda:
-- insert into public.editors (user_id, role)
-- select id, 'superadmin' from auth.users
-- where email = 'email-anda@example.com';
