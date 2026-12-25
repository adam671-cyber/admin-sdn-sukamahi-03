-- ===== 023: BUCKET DOKUMEN GURU =====
-- Jalankan di Supabase SQL Editor (idempoten, aman diulang).
-- Prasyarat: 002 (fungsi public.is_admin()).
--
-- Sebelumnya bucket 'dokumen-guru' harus dibuat manual di Dashboard > Storage,
-- padahal policy RLS-nya sudah dibuat oleh 012. Migrasi ini memastikan bucket
-- ada (privat, maks 7 MB, hanya PDF/JPG/PNG) beserta policy admin aktif.

insert into storage.buckets (id, name, public)
values ('dokumen-guru', 'dokumen-guru', false)
on conflict (id) do update set public = false;

update storage.buckets set file_size_limit = 7340032,
  allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png']
  where id = 'dokumen-guru';

-- Buang policy longgar versi lama (bila ada).
drop policy if exists "staf baca dokumen" on storage.objects;
drop policy if exists "staf tulis dokumen" on storage.objects;

-- Hanya admin aktif yang boleh membaca/menulis berkas data pegawai.
drop policy if exists "dokumen admin baca" on storage.objects;
create policy "dokumen admin baca" on storage.objects
  for select to authenticated
  using (bucket_id = 'dokumen-guru' and public.is_admin());

drop policy if exists "dokumen admin tulis" on storage.objects;
create policy "dokumen admin tulis" on storage.objects
  for all to authenticated
  using (bucket_id = 'dokumen-guru' and public.is_admin())
  with check (bucket_id = 'dokumen-guru' and public.is_admin());

-- Verifikasi (opsional):
-- select id, public, file_size_limit, allowed_mime_types
-- from storage.buckets where id = 'dokumen-guru';
