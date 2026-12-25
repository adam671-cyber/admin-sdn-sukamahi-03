-- ===== 025: KOP SURAT PRIVAT (SIGNED URL) =====
-- Jalankan di Supabase SQL Editor (idempoten, aman diulang).
-- Prasyarat: 018 (tabel identitas_sekolah) dan 002 (is_admin/am_active).
--
-- MASALAH YANG DIPERBAIKI
-- Bucket 'kop-surat' sebelumnya public = true sehingga gambar kop bisa diakses
-- siapa pun yang menebak/mengetahui URL objek (getPublicUrl). Sekarang bucket
-- privat: staf aktif membaca lewat createSignedUrl (policy select), admin
-- mengunggah/menghapus (policy tulis).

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
  public = false,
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

-- Verifikasi (opsional):
-- select id, public from storage.buckets where id = 'kop-surat';
-- select policyname, cmd, qual, with_check from pg_policies
-- where schemaname = 'storage' and tablename = 'objects'
--   and (qual like '%kop-surat%' or with_check like '%kop-surat%');
