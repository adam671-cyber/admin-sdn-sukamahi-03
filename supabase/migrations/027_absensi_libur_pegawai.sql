-- ===== 027: TANGGAL MERAH MANUAL ABSENSI PEGAWAI DIPISAH DARI SISWA =====
-- Jalankan di Supabase SQL Editor (idempoten, aman diulang).
-- Prasyarat: 002 (is_admin/am_active), 012 (RLS pisah role), 014 (absensi siswa).
--
-- MASALAH YANG DIPERBAIKI
-- Sebelumnya js/absensi.js (pegawai/guru) dan js/absensi-siswa.js (siswa)
-- sama-sama membaca/menulis tabel public.absensi_libur. Akibatnya tanggal
-- libur siswa (mis. 27-31 Desember) ikut membuat kolom pegawai/guru merah.
--
-- ATURAN SESUDAH MIGRASI INI
--   * public.absensi_libur         : tanggal merah manual ABSENSI SISWA
--                                    (libur sekolah / semester).
--   * public.absensi_libur_pegawai : tanggal merah manual ABSENSI PEGAWAI/GURU.
--     (Tabel baru ini sengaja mulai kosong; data lama di absensi_libur tidak
--      disalin otomatis karena bisa berisi libur siswa.)
--   * Libur nasional dan Sabtu-Minggu tetap otomatis di kedua absensi.
--   * RLS sama seperti absensi_libur: baca semua staf aktif, tulis admin aktif.

do $$
begin
  if to_regproc('public.is_admin') is null or to_regproc('public.am_active') is null then
    raise exception 'Jalankan migrasi 002_jurnal_harian.sql dan 012_rls_pisah_role.sql lebih dulu.';
  end if;
end $$;

create table if not exists public.absensi_libur_pegawai (
  tanggal date primary key,
  keterangan text not null default '',
  dibuat timestamptz not null default now()
);

alter table public.absensi_libur_pegawai enable row level security;

grant select, insert, update, delete on public.absensi_libur_pegawai to authenticated;

drop policy if exists "libur pegawai baca" on public.absensi_libur_pegawai;
drop policy if exists "libur pegawai tulis" on public.absensi_libur_pegawai;

create policy "libur pegawai baca" on public.absensi_libur_pegawai
  for select to authenticated
  using (public.am_active());

create policy "libur pegawai tulis" on public.absensi_libur_pegawai
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Verifikasi (opsional):
-- select tablename, policyname, cmd, qual, with_check
-- from pg_policies
-- where schemaname = 'public'
--   and tablename in ('absensi_libur', 'absensi_libur_pegawai')
-- order by tablename, policyname;
