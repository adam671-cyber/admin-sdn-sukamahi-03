-- ===== 021: GAMBAR KOP SURAT =====
-- Menyimpan satu gambar kop surat penuh untuk surat sekolah lintas menu,
-- termasuk mutasi dan database siswa.
-- Bucket privat: dibaca staf aktif lewat signed URL (createSignedUrl).

alter table public.identitas_sekolah
  add column if not exists kop_surat_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kop-surat',
  'kop-surat',
  false,
  1048576,
  array['image/png', 'image/jpeg']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "kop surat baca aktif" on storage.objects;
create policy "kop surat baca aktif" on storage.objects
  for select to authenticated
  using (bucket_id = 'kop-surat' and public.am_active());

drop policy if exists "kop surat admin tulis" on storage.objects;
create policy "kop surat admin tulis" on storage.objects
  for all to authenticated
  using (bucket_id = 'kop-surat' and public.is_admin())
  with check (bucket_id = 'kop-surat' and public.is_admin());
