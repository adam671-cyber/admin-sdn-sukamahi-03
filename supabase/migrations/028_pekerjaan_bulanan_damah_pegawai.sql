-- ===== 028: AKSES PEKERJAAN BULANAN MENGENALI DAMAH DARI DATA PEGAWAI =====
-- Jalankan di Supabase SQL Editor (idempoten, aman diulang).
-- Prasyarat: 002 (profiles + fungsi role), 004 (profiles.guru_id),
--            026 (tabel + fungsi pekerjaan bulanan).
--
-- MASALAH YANG DIPERBAIKI
-- Akun yang dibuat lewat Supabase Auth sering memiliki profiles.nama berisi
-- email (bukan nama orang). Nama petugas yang sebenarnya ("Damah") tersimpan
-- di tabel public.guru dan ditautkan lewat profiles.guru_id (menu Pengguna >
-- Data Pegawai). Sebelumnya fungsi hanya mencocokkan profiles.nama.
--
-- ATURAN SESUDAH MIGRASI INI
-- Fungsi public.boleh_pekerjaan_bulanan() bernilai true untuk profil aktif:
--   * role = 'admin', ATAU
--   * role = 'pegawai' dan nama profil ATAU nama Data Pegawai tertaut = 'Damah'
--     (huruf besar/kecil dan spasi diabaikan).
-- Policy RLS di 026 sudah memanggil fungsi ini, jadi ikut otomatis berlaku.

do $$
begin
  if to_regclass('public.profiles') is null or to_regclass('public.guru') is null then
    raise exception 'Jalankan migrasi 002_jurnal_harian.sql lebih dulu.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'guru_id'
  ) then
    raise exception 'Jalankan migrasi 004_profiles_guru_link.sql lebih dulu.';
  end if;
end $$;

create or replace function public.boleh_pekerjaan_bulanan()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    left join public.guru g on g.id = p.guru_id
    where p.id = auth.uid()
      and p.is_active
      and (
        p.role = 'admin'
        or (
          p.role = 'pegawai'
          and (
            lower(btrim(coalesce(p.nama, ''))) = 'damah'
            or lower(btrim(coalesce(g.nama, ''))) = 'damah'
          )
        )
      )
  );
$$;

revoke all on function public.boleh_pekerjaan_bulanan() from public, anon;
grant execute on function public.boleh_pekerjaan_bulanan() to authenticated;

-- Verifikasi (opsional):
-- select public.boleh_pekerjaan_bulanan();
