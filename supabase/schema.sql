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
  tmt date,
  urutan_f2 integer,
  profil jsonb not null default '{}'::jsonb   -- kolom custom (pangkat, status, dsb.)
);
create table if not exists f3_barang (
  id bigint generated always as identity primary key,
  kelompok text not null,
  nama text not null,
  satuan text not null default '',
  luas text not null default '',
  status_shm text not null default '',
  status_akte text not null default '',
  harga text not null default '',
  jumlah integer not null default 0,
  baik integer not null default 0,
  sedang integer not null default 0,
  rusak integer not null default 0,
  urutan integer not null default 0,
  aktif boolean not null default true,
  dibuat timestamptz not null default now(),
  diperbarui timestamptz not null default now()
);
alter table tugas enable row level security;
alter table guru  enable row level security;
-- Staf terdaftar: isi user_id via SQL Editor setelah buat akun di Authentication > Users.
create table if not exists staf (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dibuat timestamptz not null default now()
);
alter table staf enable row level security;
drop policy if exists "staf baca sendiri" on staf;
create policy "staf baca sendiri" on staf for select to authenticated using (user_id = auth.uid());
-- PENTING: policy akses data inti tidak boleh hanya mengecek keanggotaan tabel
-- staf — pengecekan itu tidak melihat role maupun profiles.is_active, sehingga
-- guru/pegawai bisa menulis data sekolah dan akun nonaktif tetap punya akses penuh.
-- Policy yang benar dibuat setelah fungsi role tersedia (migrasi 002) di
-- "full-setup.sql bagian 2c" atau supabase/migrations/012_rls_pisah_role.sql:
--   baca = public.am_active(), tulis = public.is_admin().
drop policy if exists "staf tugas" on tugas;
drop policy if exists "staf guru" on guru;   -- fail-closed: tidak ada policy longgar

-- ===== DOKUMEN GURU (metadata; file di Storage bucket dokumen-guru) =====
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
alter table dokumen_guru enable row level security;
drop policy if exists "staf dokumen_guru" on dokumen_guru;
-- Policy akses: lihat catatan di atas (baca = staf aktif, tulis = admin).
-- Dibuat oleh full-setup.sql bagian 2c / migrasi 012.
-- Bucket privat dokumen-guru (idempoten; aman bila bucket sudah ada).
insert into storage.buckets (id, name, public) values ('dokumen-guru','dokumen-guru', false)
  on conflict (id) do update set public = false;
-- Pertahanan sisi server (tidak bisa dilewati via console browser): maks 7 MB, hanya PDF/JPG/PNG
update storage.buckets set file_size_limit = 7340032,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png']
  where id = 'dokumen-guru';
-- Storage RLS dokumen-guru: admin aktif saja (lihat full-setup bagian 2c / migrasi 012)
drop policy if exists "staf baca dokumen" on storage.objects;
drop policy if exists "staf tulis dokumen" on storage.objects;

-- ===== MUTASI =====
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

-- Menambahkan kolom nisn jika tabel sudah terlanjur dibuat
alter table mutasi_masuk add column if not exists nisn text;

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

alter table mutasi_masuk enable row level security;
alter table mutasi_keluar enable row level security;
drop policy if exists "staf mutasi_masuk" on mutasi_masuk;
drop policy if exists "staf mutasi_keluar" on mutasi_keluar;
-- Policy akses: admin aktif saja (data pribadi siswa). Lihat migrasi 012.

-- ===== ABSENSI PEGAWAI (daftar dari tabel guru) =====
create table if not exists absensi (
  id bigint generated always as identity primary key,
  tanggal date not null default current_date,
  guru_id bigint not null references guru(id) on delete cascade,
  status text not null default 'Hadir' check (status in ('Hadir','Izin','Sakit','Alpa')),
  keterangan text,
  dibuat timestamptz not null default now(),
  unique (tanggal, guru_id)
);
alter table absensi enable row level security;
drop policy if exists "staf absensi" on absensi;
-- Policy akses: admin aktif saja. Lihat migrasi 012.
