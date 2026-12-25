-- FULL RESET AMAN (idempoten): tabel + RLS staf. Jalankan sekaligus di SQL Editor.
create table if not exists tugas (
  id bigint generated always as identity primary key,
  judul text not null,
  tenggat date,
  selesai boolean not null default false,
  dibuat timestamptz not null default now()
);
create table if not exists guru (
  id bigint generated always as identity primary key,
  nama text not null,
  nip text,
  jabatan text,
  profil jsonb not null default '{}'::jsonb
);
create table if not exists dokumen_guru (
  id bigint generated always as identity primary key,
  guru_id bigint not null references guru(id) on delete cascade,
  jenis text not null,
  nama_file text not null,
  path text not null,
  ukuran bigint,
  tipe text,
  dibuat timestamptz not null default now()
);
create table if not exists mutasi_masuk (
  id bigint generated always as identity primary key,
  no_surat text,
  tanggal_surat date default current_date,
  nama_kepsek text default '',
  nip_kepsek text default '',
  pangkat_gol text default 'Pembina Utama Muda / IVc',
  jabatan_kepsek text default 'Kepala Sekolah',
  unit_kerja text default 'Nama Sekolah, Kecamatan',
  nama_siswa text not null,
  ttl text,
  jenis_kelamin text,
  nisn text,
  asal_sekolah text,
  kecamatan_asal text,
  kelas text,
  dibuat timestamptz not null default now(),
  diperbarui timestamptz not null default now()
);
create table if not exists mutasi_keluar (
  id bigint generated always as identity primary key,
  no_surat text,
  tanggal_surat date default current_date,
  lampiran text,
  nama_siswa text not null,
  tempat_tgl_lahir text,
  jenis_kelamin text,
  nisn text,
  kelas text,
  asal_sekolah text default 'Nama Sekolah',
  alamat_sekolah text default 'Alamat sekolah',
  nama_ayah text,
  nama_ibu text,
  alamat_ortu text,
  sekolah_tujuan text,
  kecamatan_tujuan text,
  kabupaten_tujuan text,
  provinsi_tujuan text,
  alasan_pindah text,
  nss_tujuan text,
  nama_sekolah_tujuan text,
  status_sekolah_tujuan text,
  alamat_tujuan text,
  kecamatan_sekolah_tujuan text,
  kabupaten_sekolah_tujuan text,
  nama_siswa_tujuan text,
  diterima_di_kelas text,
  dibuat timestamptz not null default now(),
  diperbarui timestamptz not null default now()
);
create table if not exists absensi (
  id bigint generated always as identity primary key,
  tanggal date not null default current_date,
  guru_id bigint not null references guru(id) on delete cascade,
  status text not null default 'Hadir' check (status in ('Hadir','Izin','Sakit','Alpa')),
  keterangan text,
  dibuat timestamptz not null default now(),
  unique (tanggal, guru_id)
);
alter table mutasi_masuk add column if not exists nisn text;
alter table guru add column if not exists profil jsonb not null default '{}'::jsonb;
alter table guru add column if not exists tmt date;
alter table guru add column if not exists urutan_f2 integer;
alter table guru add column if not exists ttd_path text;

alter table tugas enable row level security;
alter table guru enable row level security;
alter table dokumen_guru enable row level security;
alter table mutasi_masuk enable row level security;
alter table mutasi_keluar enable row level security;
alter table absensi enable row level security;
-- Staf terdaftar: isi user_id via SQL Editor setelah buat akun di Authentication > Users.
create table if not exists staf (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dibuat timestamptz not null default now()
);
alter table staf enable row level security;
drop policy if exists "staf baca sendiri" on staf;
create policy "staf baca sendiri" on staf for select to authenticated using (user_id = auth.uid());
-- PENTING: policy akses data inti TIDAK boleh hanya mengecek keanggotaan tabel
-- staf, tanpa melihat role maupun profiles.is_active — akibatnya guru/pegawai
-- bisa mengubah/menghapus data sekolah dan akun nonaktif tetap punya akses penuh.
-- Policy yang benar (baca = staf aktif, tulis = admin aktif) dibuat di bagian
-- "2c" di bawah, setelah fungsi is_admin()/am_active() didefinisikan.
drop policy if exists "staf tugas" on tugas;
drop policy if exists "staf guru" on guru;
drop policy if exists "staf dokumen_guru" on dokumen_guru;
drop policy if exists "staf mutasi_masuk" on mutasi_masuk;
drop policy if exists "staf mutasi_keluar" on mutasi_keluar;
drop policy if exists "staf absensi" on absensi;
drop policy if exists "staf baca dokumen" on storage.objects;
drop policy if exists "staf tulis dokumen" on storage.objects;
drop policy if exists "staf tulis ttd" on storage.objects;

-- ===== PROFILES + JURNAL HARIAN (lihat supabase/migrations/002_jurnal_harian.sql) =====
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  nama text,
  role text not null default 'guru' check (role in ('admin','kepsek','guru','pegawai')),
  is_active boolean not null default true,
  guru_id bigint references public.guru(id) on delete set null,
  created_at timestamptz default now()
);
create index if not exists profiles_guru_id_idx on public.profiles (guru_id);
alter table public.profiles enable row level security;
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = id);
-- Buang policy kepsek baca-semua versi lama (dibatalkan oleh 008).
drop policy if exists "profiles_select_kepsek" on public.profiles;
-- Policy admin menyusul di bawah (pakai fungsi security definer, anti-rekursi).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, nama, role, is_active)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nama', new.email), 'guru', false)
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as $$
  select p.role from public.profiles p where p.id = auth.uid(); $$;
create or replace function public.am_active() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_active from public.profiles p where p.id = auth.uid()), false); $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.is_active); $$;
create or replace function public.is_kepsek() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','kepsek') and p.is_active); $$;
grant execute on function public.my_role() to authenticated;
grant execute on function public.am_active() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_kepsek() to authenticated;
drop policy if exists "profiles_select_admin" on public.profiles;
create policy "profiles_select_admin" on public.profiles for select to authenticated using (public.is_admin());
drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin" on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 2c. POLICY DATA INTI: baca = staf aktif, tulis = admin aktif.
-- (Menggantikan policy "staf <tabel>" versi lama yang memberi ALL ke semua staf.)
-- ---------------------------------------------------------------------------
drop policy if exists "guru baca aktif" on public.guru;
drop policy if exists "guru admin tulis" on public.guru;
drop policy if exists "tugas admin" on public.tugas;
drop policy if exists "dokumen_guru admin" on public.dokumen_guru;
drop policy if exists "mutasi_masuk admin" on public.mutasi_masuk;
drop policy if exists "mutasi_keluar admin" on public.mutasi_keluar;
drop policy if exists "absensi admin" on public.absensi;
drop policy if exists "dokumen admin baca" on storage.objects;
drop policy if exists "dokumen admin tulis" on storage.objects;
drop policy if exists "ttd admin tulis" on storage.objects;

-- Data guru: staf aktif boleh baca (kop & TTD jurnal), tulis hanya admin.
create policy "guru baca aktif" on public.guru for select to authenticated using (public.am_active());
create policy "guru admin tulis" on public.guru for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "tugas admin" on public.tugas for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "dokumen_guru admin" on public.dokumen_guru for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "mutasi_masuk admin" on public.mutasi_masuk for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "mutasi_keluar admin" on public.mutasi_keluar for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "absensi admin" on public.absensi for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Bucket privat dokumen-guru (maks 7 MB, hanya PDF/JPG/PNG).
insert into storage.buckets (id, name, public) values ('dokumen-guru','dokumen-guru', false)
  on conflict (id) do update set public = false;
update storage.buckets set file_size_limit = 7340032,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png']
  where id = 'dokumen-guru';

create policy "dokumen admin baca" on storage.objects for select to authenticated using (bucket_id = 'dokumen-guru' and public.is_admin());
create policy "dokumen admin tulis" on storage.objects for all to authenticated using (bucket_id = 'dokumen-guru' and public.is_admin()) with check (bucket_id = 'dokumen-guru' and public.is_admin());
-- ttd-guru: baca untuk staf aktif (lihat 006), tulis hanya admin.
insert into storage.buckets (id, name, public) values ('ttd-guru','ttd-guru', false)
  on conflict (id) do update set public = false;
update storage.buckets set file_size_limit = 2097152,
  allowed_mime_types = array['image/png']
  where id = 'ttd-guru';
drop policy if exists "staf baca ttd" on storage.objects;
create policy "staf baca ttd" on storage.objects for select to authenticated
  using (bucket_id = 'ttd-guru' and public.am_active());
create policy "ttd admin tulis" on storage.objects for all to authenticated using (bucket_id = 'ttd-guru' and public.is_admin()) with check (bucket_id = 'ttd-guru' and public.is_admin());

-- Backfill admin awal: HANYA bila profil belum ada. Jangan promote ulang saat
-- file ini dijalankan ulang, supaya role yang sudah diatur di menu Pengguna
-- tidak tertimpa menjadi admin.
insert into public.profiles (id, email, nama, role, is_active)
select u.id, u.email, coalesce(u.raw_user_meta_data->>'nama', u.email), 'admin', true
from auth.users u where exists (select 1 from public.staf s where s.user_id = u.id)
on conflict (id) do nothing;
create table if not exists public.jurnal_harian (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  tanggal date not null default current_date,
  waktu text not null default '',
  kegiatan text not null,
  bukti_dukung text,
  bukti_path text,
  bukti_nama text,
  keterangan text,
  dibuat timestamptz not null default now(),
  diperbarui timestamptz not null default now()
);
create index if not exists jurnal_harian_user_tanggal_idx on public.jurnal_harian (user_id, tanggal desc);
alter table public.jurnal_harian enable row level security;
drop policy if exists "jurnal_owner_select" on public.jurnal_harian;
create policy "jurnal_owner_select" on public.jurnal_harian for select to authenticated using (user_id = auth.uid() and public.am_active());
drop policy if exists "jurnal_owner_insert" on public.jurnal_harian;
create policy "jurnal_owner_insert" on public.jurnal_harian for insert to authenticated with check (user_id = auth.uid() and public.am_active());
drop policy if exists "jurnal_owner_update" on public.jurnal_harian;
create policy "jurnal_owner_update" on public.jurnal_harian for update to authenticated using (user_id = auth.uid() and public.am_active()) with check (user_id = auth.uid() and public.am_active());
drop policy if exists "jurnal_owner_delete" on public.jurnal_harian;
create policy "jurnal_owner_delete" on public.jurnal_harian for delete to authenticated using (user_id = auth.uid() and public.am_active());
create or replace function public.wajib_taut_pegawai() returns trigger language plpgsql as $$
begin
  if (new.role in ('guru','pegawai','kepsek') and new.is_active = true and new.guru_id is null) then
    raise exception 'Tautkan dulu akun % ke Data Pegawai sebelum diaktifkan.', coalesce(new.email, new.id::text);
  end if;
  return new;
end; $$;
drop trigger if exists trg_profiles_wajib_taut on public.profiles;
create trigger trg_profiles_wajib_taut before insert or update of role, is_active, guru_id on public.profiles for each row execute function public.wajib_taut_pegawai();
drop policy if exists "jurnal_kepsek_select" on public.jurnal_harian;
drop policy if exists "jurnal_admin_all" on public.jurnal_harian;
create policy "jurnal_admin_all" on public.jurnal_harian for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- ("guru baca aktif" sudah dibuat di bagian 2c — jangan dibuat ulang di sini.)
insert into storage.buckets (id, name, public) values ('bukti-jurnal','bukti-jurnal', false) on conflict (id) do nothing;
update storage.buckets set file_size_limit = 7340032,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png'] where id = 'bukti-jurnal';
-- Bukti jurnal: hanya pemilik folder (user_id) + admin (sama seperti migrasi 011).
drop policy if exists "staf baca bukti" on storage.objects;
drop policy if exists "staf tulis bukti" on storage.objects;
drop policy if exists "bukti baca pemilik" on storage.objects;
drop policy if exists "bukti tulis pemilik" on storage.objects;
create policy "bukti baca pemilik" on storage.objects for select to authenticated
using (
  bucket_id = 'bukti-jurnal'
  and public.am_active()
  and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
);
create policy "bukti tulis pemilik" on storage.objects for all to authenticated
using (
  bucket_id = 'bukti-jurnal'
  and public.am_active()
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'bukti-jurnal'
  and public.am_active()
  and (storage.foldername(name))[1] = auth.uid()::text
);
-- ===== ARSIP BERKAS SEKOLAH (per tahun) =====
create table if not exists public.arsip (
  id bigint generated always as identity primary key,
  tahun int not null,
  nama_file text not null,
  path text not null,
  ukuran bigint,
  tipe text,
  dibuat timestamptz not null default now()
);
create index if not exists arsip_tahun_idx on public.arsip (tahun desc, dibuat desc);
alter table public.arsip enable row level security;
drop policy if exists "staf arsip" on public.arsip;
create policy "staf arsip" on public.arsip for all to authenticated
using (public.is_admin()) with check (public.is_admin());
insert into storage.buckets (id, name, public) values ('arsip', 'arsip', false) on conflict (id) do nothing;
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array[
    'application/pdf',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ] where id = 'arsip';
drop policy if exists "staf baca arsip" on storage.objects;
create policy "staf baca arsip" on storage.objects for select to authenticated
using (bucket_id = 'arsip' and public.is_admin());
drop policy if exists "staf tulis arsip" on storage.objects;
create policy "staf tulis arsip" on storage.objects for all to authenticated
using (bucket_id = 'arsip' and public.is_admin())
with check (bucket_id = 'arsip' and public.is_admin());


-- ===== 014: DATA SISWA + ABSENSI SISWA PER KELAS =====
-- Jalankan di Supabase SQL Editor (idempoten, aman diulang).
-- Prasyarat: 002 (fungsi role), 004 (profiles.guru_id), 012 (RLS pisah role).
-- Lihat PRD-absensi-siswa.md Â§5.
--
-- Tabel baru : kelas, siswa, absensi_siswa, setelan
-- Tabel yang dipastikan ada : absensi_libur (sudah dipakai js/absensi.js)
-- Akses: admin penuh; guru hanya rombel binaan (kelas.wali_guru_id via
-- profiles.guru_id); pegawai/kepsek/nonaktif = nol.

do $$
begin
  if to_regproc('public.is_admin') is null
     or to_regproc('public.am_active') is null
     or to_regproc('public.my_role') is null then
    raise exception 'Jalankan migrasi 002_jurnal_harian.sql lebih dulu.';
  end if;
  if to_regclass('public.guru') is null then
    raise exception 'Tabel guru belum ada.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Tabel
-- ---------------------------------------------------------------------------
create table if not exists public.kelas (
  id bigint generated always as identity primary key,
  nama text not null unique,
  urut int not null default 0,
  wali_guru_id bigint references public.guru(id) on delete set null,
  dibuat timestamptz not null default now(),
  diperbarui timestamptz not null default now()
);

create table if not exists public.siswa (
  id bigint generated always as identity primary key,
  nis text,
  nisn text,
  nama text not null,
  jenis_kelamin text check (jenis_kelamin in ('Laki-laki','Perempuan')),
  tempat_lahir text,
  tgl_lahir date,
  nik text,
  agama text,
  alamat text,
  no_hp_ortu text,
  nama_ayah text,
  nama_ibu text,
  pekerjaan_ortu text check (pekerjaan_ortu is null or pekerjaan_ortu in ('PNS','Buruh','Pegawai Swasta','Wiraswasta','Lain-lain')),
  kelas_id bigint not null references public.kelas(id) on delete restrict,
  status text not null default 'aktif' check (status in ('aktif','pindah','lulus')),
  dibuat timestamptz not null default now(),
  diperbarui timestamptz not null default now()
);

-- Untuk database yang sudah pernah dibuat sebelum kolom pekerjaan orang tua ada
alter table public.siswa add column if not exists pekerjaan_ortu text;
alter table public.siswa drop constraint if exists siswa_pekerjaan_ortu_check;
alter table public.siswa add constraint siswa_pekerjaan_ortu_check
  check (pekerjaan_ortu is null or pekerjaan_ortu in ('PNS','Buruh','Pegawai Swasta','Wiraswasta','Lain-lain'));

create unique index if not exists siswa_nisn_uq
  on public.siswa (nisn) where nisn is not null and trim(nisn) <> '';
create index if not exists idx_siswa_kelas_status on public.siswa (kelas_id, status);

create table if not exists public.absensi_siswa (
  id bigint generated always as identity primary key,
  tanggal date not null,
  siswa_id bigint not null references public.siswa(id) on delete cascade,
  kelas_id bigint not null references public.kelas(id) on delete restrict,
  status text not null check (status in ('H','S','I','A')),
  keterangan text,
  dibuat timestamptz not null default now(),
  unique (tanggal, siswa_id)
);
create index if not exists idx_absensi_siswa_kelas_tgl on public.absensi_siswa (kelas_id, tanggal);

-- Pastikan constraint status juga benar untuk tabel yang dibuat versi lama (015).
alter table public.absensi_siswa drop constraint if exists absensi_siswa_status_check;
alter table public.absensi_siswa add constraint absensi_siswa_status_check check (status in ('H','S','I','A'));

create table if not exists public.setelan (
  kunci text primary key,
  nilai text not null
);

create table if not exists public.absensi_libur (
  tanggal date primary key,
  keterangan text not null default '',
  dibuat timestamptz not null default now()
);

-- Trigger waktu ubah
create or replace function public.set_diperbarui() returns trigger
language plpgsql as $$
begin
  new.diperbarui := now();
  return new;
end $$;

drop trigger if exists trg_kelas_diperbarui on public.kelas;
create trigger trg_kelas_diperbarui before update on public.kelas
  for each row execute function public.set_diperbarui();
drop trigger if exists trg_siswa_diperbarui on public.siswa;
create trigger trg_siswa_diperbarui before update on public.siswa
  for each row execute function public.set_diperbarui();

-- Laporan bulanan Daftar 1 (F1/F2/F3), disimpan per bulan, admin saja
create table if not exists public.laporan_bulanan (
  id bigint generated always as identity primary key,
  format text not null default 'F1' check (format in ('F1','F2','F3')),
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

alter table public.laporan_bulanan enable row level security;
drop policy if exists "laporan admin" on public.laporan_bulanan;
create policy "laporan admin" on public.laporan_bulanan for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop trigger if exists trg_laporan_bulanan_diperbarui on public.laporan_bulanan;
create trigger trg_laporan_bulanan_diperbarui before update on public.laporan_bulanan
  for each row execute function public.set_diperbarui();

-- Identitas sekolah untuk menu Identitas Sekolah dan data F1 / TTD
create table if not exists public.identitas_sekolah (
  id bigint generated by default as identity primary key,
  npsn text not null default '',
  nss text not null default '',
  nama_sekolah text not null default '',
  status_sekolah text not null default '',
  akreditasi text not null default '',
  yayasan text not null default '',
  izin_operasional text not null default '',
  tahun_berdiri text not null default '',
  alamat text not null default '',
  telepon text not null default '',
  desa text not null default '',
  kecamatan text not null default '',
  kabupaten text not null default '',
  provinsi text not null default '',
  email text not null default '',
  kepsek_nama text not null default '',
  kepsek_nip text not null default '',
  pengawas_nama text not null default '',
  pengawas_nip text not null default '',
  kop_surat_path text,
  diperbarui_oleh uuid default auth.uid() references auth.users(id) on delete set null,
  diperbarui timestamptz not null default now()
);

alter table public.identitas_sekolah
  add column if not exists kop_surat_path text;

alter table public.identitas_sekolah
  alter column id set generated by default;
alter table public.identitas_sekolah
  drop constraint if exists identitas_sekolah_satu_baris;
alter table public.identitas_sekolah
  add constraint identitas_sekolah_satu_baris check (id = 1);

create or replace function public.set_diperbarui_identitas() returns trigger
language plpgsql as $$
begin
  new.diperbarui := now();
  new.diperbarui_oleh := auth.uid();
  return new;
end $$;

drop trigger if exists trg_identitas_sekolah_diperbarui on public.identitas_sekolah;
create trigger trg_identitas_sekolah_diperbarui
  before update on public.identitas_sekolah
  for each row execute function public.set_diperbarui_identitas();

insert into public.identitas_sekolah (
  id, npsn, nss, nama_sekolah, status_sekolah, akreditasi, yayasan,
  izin_operasional, tahun_berdiri, alamat, telepon, desa, kecamatan,
  kabupaten, provinsi, email, kepsek_nama, kepsek_nip,
  pengawas_nama, pengawas_nip
)
select 1,
  '00000000', '00000000000000', 'Nama Sekolah', 'NEGERI',
  'A', '-', '-', '1900',
  'Alamat sekolah', '000000000000', 'Nama Desa',
  'Nama Kecamatan', 'Nama Kabupaten', 'Nama Provinsi', 'sekolah@contoh.id',
  'Nama Kepala Sekolah, S.Pd', '000000000000000000',
  'Nama Pengawas, S.Pd', '000000000000000000'
where not exists (select 1 from public.identitas_sekolah where id = 1);

alter table public.identitas_sekolah enable row level security;
drop policy if exists "identitas_sekolah baca aktif" on public.identitas_sekolah;
create policy "identitas_sekolah baca aktif" on public.identitas_sekolah
  for select to authenticated using (public.am_active());
drop policy if exists "identitas_sekolah admin tulis" on public.identitas_sekolah;
create policy "identitas_sekolah admin tulis" on public.identitas_sekolah
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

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

-- Kop surat bersifat privat: baca untuk staf aktif (URL bertanda tangan),
-- tulis hanya admin.
drop policy if exists "kop surat baca aktif" on storage.objects;
create policy "kop surat baca aktif" on storage.objects
  for select to authenticated
  using (bucket_id = 'kop-surat' and public.am_active());
drop policy if exists "kop surat admin tulis" on storage.objects;
create policy "kop surat admin tulis" on storage.objects
  for all to authenticated
  using (bucket_id = 'kop-surat' and public.is_admin())
  with check (bucket_id = 'kop-surat' and public.is_admin());

-- Data barang untuk Format F3; daftar awal/isi dikelola lewat menu Data Barang.
create table if not exists public.f3_barang (
  id bigint generated always as identity primary key,
  kelompok text not null,
  nama text not null,
  satuan text not null default '',
  luas text not null default '',
  status_shm text not null default '',
  status_akte text not null default '',
  harga text not null default '',
  jumlah integer not null default 0 check (jumlah >= 0),
  baik integer not null default 0 check (baik >= 0),
  sedang integer not null default 0 check (sedang >= 0),
  rusak integer not null default 0 check (rusak >= 0),
  urutan integer not null default 0,
  aktif boolean not null default true,
  dibuat timestamptz not null default now(),
  diperbarui timestamptz not null default now()
);
create unique index if not exists f3_barang_kelompok_nama_idx
  on public.f3_barang (kelompok, nama);

alter table public.f3_barang enable row level security;
drop policy if exists "f3_barang baca aktif" on public.f3_barang;
create policy "f3_barang baca aktif" on public.f3_barang
  for select to authenticated using (public.am_active());
drop policy if exists "f3_barang admin tulis" on public.f3_barang;
create policy "f3_barang admin tulis" on public.f3_barang
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create or replace function public.set_diperbarui_f3_barang()
returns trigger language plpgsql as $$
begin
  new.diperbarui := now();
  return new;
end $$;
drop trigger if exists trg_f3_barang_diperbarui on public.f3_barang;
create trigger trg_f3_barang_diperbarui
  before update on public.f3_barang
  for each row execute function public.set_diperbarui_f3_barang();

alter table public.f3_barang drop column if exists status_tidak;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'f3_barang_kelompok_check'
      and conrelid = 'public.f3_barang'::regclass
  ) then
    alter table public.f3_barang add constraint f3_barang_kelompok_check
      check (kelompok in ('Tanah','Bangunan','Sarana','Buku','Alat Peraga',
        'Alat Elektronik','Alat PIOK','Alat PJK','Alat BHS Inggris','Alat PAI'));
  end if;
end $$;

-- ===== 021 + 022: DATA AWAL F3 (Format 3 SD, idempoten) =====
-- Nonaktifkan nama lama yang tidak ada di referensi Format 3 SD.
update public.f3_barang set aktif = false
 where (kelompok, nama) in (
   ('Alat BHS Inggris','ALAT PERAGA BHS INGGRIS'),
   ('Alat PAI','ALAT PERAGA IPA'),
   ('Alat PAI','ALAT PERAGA IPS'),
   ('Alat PAI','ALAT PERAGA PAKAIAN ALAM'),
   ('Alat PIOK','Alat Peraga PIOK'),
   ('Alat PIOK','Alat Peraga PIOK (Bola Sepak)'),
   ('Alat PJK','Alat Peraga PJK'),
   ('Alat PJK','Alat Peraga PJK (Matras)'),
   ('Alat PJK','Alat Peraga PJK (Sarana Air Bersih)'),
   ('Alat PJK','ALAT PERAGA PEMBELAJARAN IPA'),
   ('Alat PJK','KIT IPS'),
   ('Bangunan','Ruang Dinas Kep. Sek'),
   ('Bangunan','Ruang Dinas Guru'),
   ('Bangunan','Ruang Dinas Penjaga'),
   ('Bangunan','Ruang Kelas'),
   ('Bangunan','Ruang Perpustakaan'),
   ('Bangunan','Ruang Lab')
 );

insert into public.f3_barang
  (kelompok,nama,satuan,luas,status_shm,status_akte,harga,jumlah,baik,sedang,rusak,urutan,aktif)
values
  ('Tanah','Pemerintah / Kas Desa / Hibah','m²','-','-','-','-',0,0,0,0,1,true),
  ('Tanah','Yayasan','m²','-','-','-','-',0,0,0,0,2,true),
  ('Tanah','Perorangan','m²','1265 m²','-','HIBAH','-',0,0,0,0,3,true)
on conflict (kelompok,nama) do update set
  satuan      = excluded.satuan,
  luas        = excluded.luas,
  status_shm  = excluded.status_shm,
  status_akte = excluded.status_akte,
  harga       = excluded.harga,
  jumlah      = excluded.jumlah,
  baik        = excluded.baik,
  sedang      = excluded.sedang,
  rusak       = excluded.rusak,
  urutan      = excluded.urutan,
  aktif       = true;

insert into public.f3_barang
  (kelompok,nama,satuan,jumlah,baik,sedang,rusak,urutan,aktif)
values
  -- Bangunan
  ('Bangunan','Unit Bangunan','unit',3,2,1,0,1,true),
  ('Bangunan','Ruang Belajar','ruang',9,6,3,0,2,true),
  ('Bangunan','Rumah Dinas Kep. Sek','ruang',0,0,0,0,3,true),
  ('Bangunan','Rumah Dinas Guru','ruang',0,0,0,0,4,true),
  ('Bangunan','Rumah Dinas Penjaga','ruang',0,0,0,0,5,true),
  ('Bangunan','Ruang Guru','ruang',1,0,1,0,6,true),
  ('Bangunan','Ruang Kepsek','ruang',1,0,1,0,7,true),
  ('Bangunan','Ruang Perpus','ruang',1,0,1,0,8,true),
  ('Bangunan','Ruang Lab.','ruang',0,0,0,0,9,true),
  ('Bangunan','Ruang Kamar Mandi','ruang',4,0,2,0,10,true),
  -- Sarana
  ('Sarana','Bangku','',3,3,0,0,1,true),
  ('Sarana','Kursi Siswa','',352,307,23,22,2,true),
  ('Sarana','Meja Siswa','',360,310,31,19,3,true),
  ('Sarana','Lemari','',14,6,5,3,4,true),
  ('Sarana','Meja Guru','',27,20,4,3,5,true),
  ('Sarana','Kursi Guru','',17,11,4,2,6,true),
  ('Sarana','Papan Tulis','',9,6,3,0,7,true),
  ('Sarana','Kursi Tamu','',1,1,0,0,8,true),
  -- Buku
  ('Buku','Buku Perpustakaan','buku',300,30,85,63,1,true),
  ('Buku','Judul Buku Perpustakaan','judul',175,95,58,22,2,true),
  -- Alat Peraga (penunjang)
  ('Alat Peraga','Komputer','unit',15,15,0,0,1,true),
  ('Alat Peraga','Note Book','unit',15,15,0,0,2,true),
  ('Alat Peraga','Printer','unit',6,4,0,2,3,true),
  ('Alat Peraga','Lap Top','unit',8,7,0,1,4,true),
  -- Alat PIOK
  ('Alat PIOK','Bola Sepak','buah',5,2,2,1,2,true),
  ('Alat PIOK','Bola Voly','buah',5,3,2,0,3,true),
  ('Alat PIOK','Bola Basket','buah',2,0,2,0,4,true),
  ('Alat PIOK','Bola Kasti','buah',10,0,6,4,5,true),
  ('Alat PIOK','Net','set',1,0,0,1,6,true),
  ('Alat PIOK','Lap. Tenis Meja','set',1,0,1,0,7,true),
  ('Alat PIOK','ALAT PERAGA PJOK','set',0,0,0,0,8,true),
  -- Alat PJK
  ('Alat PJK','Sound System','unit',1,1,0,0,5,true),
  ('Alat PJK','Matras','buah',2,0,2,0,4,true),
  ('Alat PJK','Sarana Air Bersih','unit',14,14,0,0,6,true),
  -- Alat BHS Inggris
  ('Alat BHS Inggris','ALAT PERAGA BHS. INGGRIS','set',0,0,0,0,1,true),
  -- Alat PAI
  ('Alat PAI','IPA','set',2,0,0,2,1,true),
  ('Alat PAI','Media PAIKEM IPS (Kelas Rendah & Tinggi)','set',1,0,0,1,2,true),
  ('Alat PAI','ALAT PERAGA PEMBELAJARAN MATEMATIKA','set',1,0,0,1,3,true),
  ('Alat PAI','ALAT PERAGA PEMBELAJARAN IPA','set',1,0,0,1,4,true),
  ('Alat PAI','KIT IPS GEJALA ALAM DAN BENTANG ALAM','set',1,0,0,1,5,true),
  ('Alat PAI','ALAT PERAGA BHS. INDONESIA','set',2,0,0,2,6,true),
  ('Alat PAI','ALAT PERAGA SBK','set',0,0,0,0,7,true)
on conflict (kelompok,nama) do update set
  jumlah  = excluded.jumlah,
  baik    = excluded.baik,
  sedang  = excluded.sedang,
  rusak   = excluded.rusak,
  urutan  = excluded.urutan,
  aktif   = true;

-- ---------------------------------------------------------------------------
-- 2. Seed (idempoten)
-- ---------------------------------------------------------------------------
insert into public.setelan (kunci, nilai) values
  ('tahun_pelajaran', '2026/2027'),
  ('semester', 'Ganjil')
on conflict (kunci) do nothing;

insert into public.kelas (nama, urut) values
  ('1a',1),('1b',2),('2a',3),('2b',4),('3a',5),('3b',6),
  ('4a',7),('4b',8),('5a',9),('5b',10),('6a',11),('6b',12)
on conflict (nama) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Fungsi akses (security definer: anti-rekursi RLS)
-- ---------------------------------------------------------------------------
-- Rombel binaan akun ini; kosong untuk akun nonaktif / bukan guru.
create or replace function public.kelas_wali_saya()
returns setof bigint language sql stable security definer
set search_path = public as $$
  select k.id
  from public.kelas k
  where public.am_active()
    and public.my_role() = 'guru'
    and k.wali_guru_id is not null
    and k.wali_guru_id = (select p.guru_id from public.profiles p where p.id = auth.uid());
$$;
grant execute on function public.kelas_wali_saya() to authenticated;

-- Siswa yang boleh dibaca guru: siswa rombel binaan + siswa yang punya arsip
-- absensi di rombel binaan (aman pasca kenaikan kelas).
create or replace function public.siswa_boleh_dibaca(p_siswa_id bigint, p_kelas_id bigint)
returns boolean language sql stable security definer
set search_path = public as $$
  select public.is_admin()
    or (
      public.am_active() and public.my_role() = 'guru'
      and (
        p_kelas_id in (select public.kelas_wali_saya())
        or exists (
          select 1 from public.absensi_siswa a
          where a.siswa_id = p_siswa_id
            and a.kelas_id in (select public.kelas_wali_saya())
        )
      )
    );
$$;
grant execute on function public.siswa_boleh_dibaca(bigint, bigint) to authenticated;

-- Siswa memang terdaftar di rombel tsb (dipakai with check tulis absensi).
create or replace function public.siswa_di_kelas(p_siswa_id bigint, p_kelas_id bigint)
returns boolean language sql stable security definer
set search_path = public as $$
  select exists (
    select 1 from public.siswa s
    where s.id = p_siswa_id and s.kelas_id = p_kelas_id
  );
$$;
grant execute on function public.siswa_di_kelas(bigint, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. RLS
-- ---------------------------------------------------------------------------
alter table public.kelas          enable row level security;
alter table public.siswa          enable row level security;
alter table public.absensi_siswa  enable row level security;
alter table public.setelan        enable row level security;
alter table public.absensi_libur  enable row level security;

-- kelas: baca staf aktif admin/guru, tulis admin.
-- Pegawai/kepsek tidak perlu data kelas, jadi baca dibatasi admin + guru.
drop policy if exists "kelas baca" on public.kelas;
drop policy if exists "kelas admin tulis" on public.kelas;
create policy "kelas baca" on public.kelas for select to authenticated
  using (public.is_admin() or (public.am_active() and public.my_role() = 'guru'));
create policy "kelas admin tulis" on public.kelas for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- setelan: baca staf aktif (header cetak), tulis admin.
drop policy if exists "setelan baca" on public.setelan;
drop policy if exists "setelan admin tulis" on public.setelan;
create policy "setelan baca" on public.setelan for select to authenticated
  using (public.am_active());
create policy "setelan admin tulis" on public.setelan for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- absensi_libur: baca staf aktif, tulis HANYA admin.
drop policy if exists "libur baca" on public.absensi_libur;
drop policy if exists "libur tulis" on public.absensi_libur;
create policy "libur baca" on public.absensi_libur for select to authenticated
  using (public.am_active());
create policy "libur tulis" on public.absensi_libur for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- siswa: baca admin / guru wali (lihat fungsi), tulis admin.
drop policy if exists "siswa baca" on public.siswa;
drop policy if exists "siswa admin tulis" on public.siswa;
create policy "siswa baca" on public.siswa for select to authenticated
  using (public.siswa_boleh_dibaca(id, kelas_id));
create policy "siswa admin tulis" on public.siswa for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- absensi_siswa: admin semua; guru hanya rombel binaan + siswa benar-benar di rombel itu.
-- Tanggal masa depan ditolak untuk semua role (batas = tanggal hari ini WIB).
drop policy if exists "absensi_siswa admin" on public.absensi_siswa;
drop policy if exists "absensi_siswa guru baca" on public.absensi_siswa;
drop policy if exists "absensi_siswa guru tulis" on public.absensi_siswa;
create policy "absensi_siswa admin" on public.absensi_siswa for all to authenticated
  using (public.is_admin())
  with check (
    public.is_admin()
    and tanggal <= ((now() at time zone 'Asia/Jakarta')::date)
  );
create policy "absensi_siswa guru baca" on public.absensi_siswa for select to authenticated
  using (kelas_id in (select public.kelas_wali_saya()));
create policy "absensi_siswa guru tulis" on public.absensi_siswa for all to authenticated
  using (kelas_id in (select public.kelas_wali_saya()))
  with check (
    kelas_id in (select public.kelas_wali_saya())
    and public.siswa_di_kelas(siswa_id, kelas_id)
    and tanggal <= ((now() at time zone 'Asia/Jakarta')::date)
  );

-- ===========================================================================
-- OBJEK MIGRASI TAMBAHAN (disamakan dengan supabase/migrations/001, 010)
-- ===========================================================================

-- ===== 001: EMBEDDING VEKTOR UNTUK RAG (pgvector) =====
create extension if not exists vector;

alter table public.mutasi_masuk add column if not exists embedding vector(1536);
alter table public.mutasi_keluar add column if not exists embedding vector(1536);

create index if not exists mutasi_masuk_embedding_idx
  on public.mutasi_masuk using hnsw (embedding vector_cosine_ops);
create index if not exists mutasi_keluar_embedding_idx
  on public.mutasi_keluar using hnsw (embedding vector_cosine_ops);

create or replace function public.match_mutasi(
  query_embedding vector(1536),
  match_table text,
  match_threshold float default 0.7,
  match_count int default 5
)
returns setof record
language plpgsql
as $$
declare
  result record;
  sql text;
begin
  -- Validasi nama tabel agar aman dari SQL injection
  if match_table not in ('mutasi_masuk', 'mutasi_keluar') then
    raise exception 'Invalid table name: %', match_table;
  end if;

  sql := format(
    'SELECT *, 1 - (embedding <=> $1) AS similarity
     FROM %I
     WHERE embedding IS NOT NULL
       AND 1 - (embedding <=> $1) > $2
     ORDER BY embedding <=> $1
     LIMIT $3',
    match_table
  );

  for result in execute sql using query_embedding, match_threshold, match_count loop
    return next result;
  end loop;
end;
$$;

grant execute on function public.match_mutasi(vector, text, float, int) to authenticated;

-- ===== 010: CACHE & ANTREAN GEOCODING (khusus service_role) =====
create table if not exists public.nominatim_geocode_cache (
  cache_key text primary key check (length(cache_key) = 64),
  address text not null,
  fetched_at timestamptz not null default now()
);

alter table public.nominatim_geocode_cache enable row level security;
revoke all on public.nominatim_geocode_cache from anon, authenticated;
grant select, insert, update on public.nominatim_geocode_cache to service_role;

create table if not exists public.nominatim_rate_limit (
  singleton boolean primary key default true check (singleton),
  next_request_at timestamptz not null default now()
);

alter table public.nominatim_rate_limit enable row level security;
revoke all on public.nominatim_rate_limit from anon, authenticated;
grant select, insert, update on public.nominatim_rate_limit to service_role;

create or replace function public.nominatim_reserve_request_slot()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  reserved_at timestamptz;
begin
  insert into public.nominatim_rate_limit (singleton, next_request_at)
  values (true, clock_timestamp())
  on conflict (singleton) do nothing;

  update public.nominatim_rate_limit
  set next_request_at = greatest(next_request_at, clock_timestamp()) + interval '1.1 seconds'
  where singleton = true
  returning next_request_at - interval '1.1 seconds' into reserved_at;

  return reserved_at;
end;
$$;

revoke all on function public.nominatim_reserve_request_slot() from public, anon, authenticated;
grant execute on function public.nominatim_reserve_request_slot() to service_role;
