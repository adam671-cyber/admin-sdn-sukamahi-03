-- ===== 017: PEKERJAAN ORANG TUA + LAPORAN BULANAN (MENU DAFTAR 1 / F1) =====
-- Jalankan di Supabase SQL Editor (idempoten, aman diulang).
-- Prasyarat: 002 (fungsi is_admin/am_active), 014 (tabel siswa/kelas + set_diperbarui).
--
-- Perubahan:
--   1. Kolom siswa.pekerjaan_ortu (dipakai kolom "Pekerjaan Orang Tua" pada F1).
--   2. Tabel laporan_bulanan (format F1/F2/F3) untuk menyimpan laporan per bulan.
--   3. RLS: hanya admin aktif yang boleh membaca/menulis laporan.

do $$
begin
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'Fungsi public.is_admin() belum ada. Jalankan 002_jurnal_harian.sql lebih dulu.';
  end if;
  if to_regclass('public.siswa') is null then
    raise exception 'Tabel public.siswa belum ada. Jalankan 014_absensi_siswa.sql lebih dulu.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Pekerjaan orang tua pada data siswa
-- ---------------------------------------------------------------------------
alter table public.siswa add column if not exists pekerjaan_ortu text;

alter table public.siswa drop constraint if exists siswa_pekerjaan_ortu_check;
alter table public.siswa add constraint siswa_pekerjaan_ortu_check
  check (
    pekerjaan_ortu is null
    or pekerjaan_ortu in ('PNS', 'Buruh', 'Pegawai Swasta', 'Wiraswasta', 'Lain-lain')
  );

-- ---------------------------------------------------------------------------
-- 2. Laporan bulanan (Daftar 1)
-- ---------------------------------------------------------------------------
create table if not exists public.laporan_bulanan (
  id bigint generated always as identity primary key,
  format text not null default 'F1' check (format in ('F1', 'F2', 'F3')),
  bulan int not null check (bulan between 1 and 12),
  tahun int not null check (tahun between 2000 and 2100),
  data jsonb not null default '{}'::jsonb,
  dibuat_oleh uuid default auth.uid() references auth.users(id) on delete set null,
  dibuat timestamptz not null default now(),
  diperbarui timestamptz not null default now(),
  unique (format, bulan, tahun)
);

create index if not exists laporan_bulanan_periode_idx
  on public.laporan_bulanan (format, tahun desc, bulan desc);

-- Trigger "diperbarui" (fungsi sudah dibuat 014; dibuat ulang agar migrasi ini mandiri)
create or replace function public.set_diperbarui() returns trigger
language plpgsql as $$
begin
  new.diperbarui := now();
  return new;
end $$;

drop trigger if exists trg_laporan_bulanan_diperbarui on public.laporan_bulanan;
create trigger trg_laporan_bulanan_diperbarui before update on public.laporan_bulanan
  for each row execute function public.set_diperbarui();

-- ---------------------------------------------------------------------------
-- 3. RLS: admin aktif saja
-- ---------------------------------------------------------------------------
alter table public.laporan_bulanan enable row level security;

drop policy if exists "laporan admin" on public.laporan_bulanan;
create policy "laporan admin" on public.laporan_bulanan for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4. Verifikasi
-- ---------------------------------------------------------------------------
select policyname, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'laporan_bulanan'
order by policyname;
