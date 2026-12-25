-- ===== 024: ABSENSI SISWA MENOLAK TANGGAL MASA DEPAN =====
-- Jalankan di Supabase SQL Editor (idempoten, aman diulang).
-- Prasyarat: 014 (tabel & policy absensi_siswa), 002 (fungsi role).
--
-- MASALAH YANG DIPERBAIKI
-- Batas tanggal isian (tidak boleh melewati hari ini) sebelumnya hanya dicek
-- di UI (asCutoff di js/absensi-siswa.js). Pemanggil API dengan JWT guru/admin
-- bisa menyimpan absensi bertanggal masa depan. Policy RLS sekarang menolak
-- INSERT/UPDATE dengan tanggal > hari ini (zona Asia/Jakarta, sama dengan UI).
--
-- Catatan: USING tidak dibatasi tanggal agar baris lama bertanggal masa depan
-- (bila ada) tetap bisa dibaca/dihapus untuk pembersihan.

drop policy if exists "absensi_siswa admin" on public.absensi_siswa;
create policy "absensi_siswa admin" on public.absensi_siswa
  for all to authenticated
  using (public.is_admin())
  with check (
    public.is_admin()
    and tanggal <= ((now() at time zone 'Asia/Jakarta')::date)
  );

drop policy if exists "absensi_siswa guru tulis" on public.absensi_siswa;
create policy "absensi_siswa guru tulis" on public.absensi_siswa
  for all to authenticated
  using (kelas_id in (select public.kelas_wali_saya()))
  with check (
    kelas_id in (select public.kelas_wali_saya())
    and public.siswa_di_kelas(siswa_id, kelas_id)
    and tanggal <= ((now() at time zone 'Asia/Jakarta')::date)
  );

-- Verifikasi (opsional):
-- select policyname, cmd, qual, with_check
-- from pg_policies
-- where schemaname = 'public' and tablename = 'absensi_siswa'
-- order by policyname;
