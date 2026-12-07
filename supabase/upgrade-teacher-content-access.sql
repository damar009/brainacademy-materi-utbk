-- Teacher tetap dapat mengelola user, tetapi tidak dapat mengubah materi atau mengunggah gambar.
drop policy if exists "Editors can create pages" on public.pages;
create policy "Editors can create pages" on public.pages
  for insert to authenticated with check ((select public.role_rank()) >= 3);
drop policy if exists "Editors can update pages" on public.pages;
create policy "Editors can update pages" on public.pages
  for update to authenticated using ((select public.role_rank()) >= 3)
  with check ((select public.role_rank()) >= 3);
drop policy if exists "Editors can upload images" on storage.objects;
create policy "Editors can upload images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'materi-images' and (select public.role_rank()) >= 3
  );
