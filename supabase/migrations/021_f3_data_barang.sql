-- ===== 021: DATA BARANG UNTUK FORMAT F3 =====
-- Jalankan di Supabase SQL Editor (idempoten, aman diulang).

create table if not exists public.f3_barang (
  id bigint generated always as identity primary key,
  kelompok text not null check (kelompok in (
    'Tanah',
    'Bangunan',
    'Sarana',
    'Buku',
    'Alat Peraga',
    'Alat Elektronik',
    'Alat PIOK',
    'Alat PJK',
    'Alat BHS Inggris',
    'Alat PAI'
  )),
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

alter table public.f3_barang enable row level security;

drop policy if exists "f3_barang baca aktif" on public.f3_barang;
create policy "f3_barang baca aktif" on public.f3_barang
  for select to authenticated
  using (public.am_active());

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

create unique index if not exists f3_barang_kelompok_nama_idx
  on public.f3_barang (kelompok, nama);

alter table public.f3_barang
  drop column if exists status_tidak;

-- Daftar awal F3. Nama dan jumlah disimpan di backend, bukan frontend.
insert into public.f3_barang
  (kelompok,nama,satuan,luas,status_shm,status_akte,harga,jumlah,baik,sedang,rusak,urutan)
values
  ('Tanah','Pemerintah / Kas Desa / Hibah','m²','-', '', '', '-',0,0,0,0,1),
  ('Tanah','Yayasan','m²','-', '', '', '-',0,0,0,0,2),
  ('Tanah','Perorangan','m²','1265', '', 'HIBAH', '-',0,0,0,0,3),
  ('Bangunan','Unit Bangunan','unit','', '', '', '3',3,2,1,0,1),
  ('Bangunan','Ruang Belajar','ruang','', '', '', '6',6,6,0,0,2),
  ('Bangunan','Ruang Dinas Kep. Sek','ruang','', '', '', '-',0,0,0,0,3),
  ('Bangunan','Ruang Dinas Guru','ruang','', '', '', '-',0,0,0,0,4),
  ('Bangunan','Ruang Dinas Penjaga','ruang','', '', '', '-',0,0,0,0,5),
  ('Bangunan','Ruang Guru','ruang','', '', '', '-',0,0,0,0,6),
  ('Bangunan','Ruang Kelas','ruang','', '', '', '1',1,1,0,0,7),
  ('Bangunan','Ruang Perpus','ruang','', '', '', '1',1,0,1,0,8),
  ('Bangunan','Ruang Lab','ruang','', '', '', '-',0,0,0,0,9),
  ('Bangunan','Ruang Kamar Mandi','ruang','', '', '', '2',4,0,2,0,10),
  ('Sarana','Bangku','', '', '', '', '',3,2,1,0,1),
  ('Sarana','Kursi Siswa','', '', '', '', '',352,307,23,22,2),
  ('Sarana','Meja Siswa','', '', '', '', '',360,310,31,19,3),
  ('Sarana','Lemari','', '', '', '', '',14,6,5,3,4),
  ('Sarana','Meja Guru','', '', '', '', '',27,20,4,3,5),
  ('Sarana','Kursi Guru','', '', '', '', '',17,11,4,2,6),
  ('Sarana','Papan Tulis','', '', '', '', '',9,6,3,0,7),
  ('Sarana','Kursi Tamu','', '', '', '', '',1,1,0,0,8),
  ('Buku','Buku Perpustakaan','buku','', '', '', '',300,30,85,63,1),
  ('Buku','Judul Buku Perpustakaan','judul','', '', '', '',175,95,58,22,2),
  ('Alat Peraga','Komputer','unit','', '', '', '',15,15,3,0,1),
  ('Alat Peraga','Note Book','unit','', '', '', '',15,15,0,0,2),
  ('Alat Peraga','Printer','unit','', '', '', '',6,4,0,2,3),
  ('Alat Peraga','Lap Top','unit','', '', '', '',8,7,0,1,4),
  ('Alat PIOK','Alat Peraga PIOK','set','', '', '', '',0,0,0,0,1),
  ('Alat PIOK','Alat Peraga PIOK (Bola Sepak)','set','', '', '', '',5,2,2,1,2),
  ('Alat PIOK','Bola Voly','buah','', '', '', '',5,3,2,0,3),
  ('Alat PIOK','Bola Basket','buah','', '', '', '',2,0,2,0,4),
  ('Alat PIOK','Bola Kasti','buah','', '', '', '',10,6,6,4,5),
  ('Alat PIOK','Net','set','', '', '', '',1,0,1,0,6),
  ('Alat PIOK','Lap. Tenis Meja','set','', '', '', '',1,0,1,0,7),
  ('Alat PIOK','Raket Pustaka','set','', '', '', '',1,0,1,0,8),
  ('Alat PJK','Alat Peraga PJK','set','', '', '', '',1,0,0,1,1),
  ('Alat PJK','Alat Peraga PJK (Matras)','set','', '', '', '',2,0,1,1,2),
  ('Alat PJK','Alat Peraga PJK (Sarana Air Bersih)','set','', '', '', '',14,14,0,0,3),
  ('Alat PJK','Matras','buah','', '', '', '',2,0,1,1,4),
  ('Alat PJK','Sound System','unit','', '', '', '',1,1,0,0,5),
  ('Alat PJK','Sarana Air Bersih','unit','', '', '', '',14,14,0,0,6),
  ('Alat BHS Inggris','ALAT PERAGA BHS INGGRIS','set','', '', '', '',0,0,0,0,1),
  ('Alat PJK','ALAT PERAGA PEMBELAJARAN IPA','set','', '', '', '',1,0,0,1,1),
  ('Alat PJK','KIT IPS','set','', '', '', '',1,0,0,1,1),
  ('Alat PAI','ALAT PERAGA PIOK','set','', '', '', '',2,0,0,2,1),
  ('Alat PAI','ALAT PERAGA SBK','set','', '', '', '',0,0,0,0,1)
on conflict (kelompok, nama) do nothing;

-- Koreksi data lama yang ditempatkan pada kelompok PJK.
update public.f3_barang
set kelompok = 'Alat BHS Inggris'
where nama = 'ALAT PERAGA BHS INGGRIS';

-- Samakan nama dan kelompok dengan format referensi F3.
update public.f3_barang
set nama = 'Ruang Dinas Kep. Sek'
where kelompok = 'Bangunan' and nama = 'Ruang Dinas Kep. Sek';

update public.f3_barang
set nama = 'Ruang Perpustakaan'
where kelompok = 'Bangunan' and nama = 'Ruang Perpus';

-- Hapus duplikasi lama pada tabel Alat Peraga IPS.
update public.f3_barang
set aktif = false
where kelompok = 'Alat PJK' and nama = 'ALAT PERAGA IPS';

update public.f3_barang set jumlah = 3, baik = 2, sedang = 1, rusak = 0
where kelompok = 'Bangunan' and nama = 'Unit Bangunan';
update public.f3_barang set jumlah = 9, baik = 6, sedang = 3, rusak = 0
where kelompok = 'Bangunan' and nama = 'Ruang Belajar';
update public.f3_barang set jumlah = 1, baik = 0, sedang = 1, rusak = 0
where kelompok = 'Bangunan' and nama = 'Ruang Guru';
update public.f3_barang set jumlah = 1, baik = 0, sedang = 1, rusak = 0
where kelompok = 'Bangunan' and nama = 'Ruang Perpustakaan';
update public.f3_barang set jumlah = 4, baik = 0, sedang = 2, rusak = 0
where kelompok = 'Bangunan' and nama = 'Ruang Kamar Mandi';

insert into public.f3_barang
  (kelompok,nama,satuan,luas,status_shm,status_akte,harga,jumlah,baik,sedang,rusak,urutan)
values
  ('Alat BHS Inggris','ALAT PERAGA BHS. INGGRIS','set','', '', '', '',0,0,0,0,1),
  ('Alat PAI','MEDIA PAIKEM IPS (Kelas Rendah & Tinggi)','set','', '', '', '',1,0,0,1,1),
  ('Alat PAI','ALAT PERAGA IPA','set','', '', '', '',2,0,0,2,2),
  ('Alat PAI','ALAT PERAGA PEMBELAJARAN MATEMATIKA','set','', '', '', '',1,0,0,1,3),
  ('Alat PAI','ALAT PERAGA PEMBELAJARAN IPA','set','', '', '', '',1,0,0,1,4),
  ('Alat PAI','ALAT PERAGA IPS','set','', '', '', '',1,0,1,0,5),
  ('Alat PAI','ALAT PERAGA PAKAIAN ALAM','set','', '', '', '',1,0,0,1,6),
  ('Alat PAI','ALAT PERAGA BHS. INDONESIA','set','', '', '', '',0,0,0,0,7),
  ('Alat PIOK','ALAT PERAGA PJOK','set','', '', '', '',2,0,0,2,9),
  ('Alat PAI','ALAT PERAGA SBK','set','', '', '', '',0,0,0,0,10),
  ('Alat PIOK','Bola Sepak','buah','', '', '', '',5,2,2,1,2),
  ('Alat PIOK','Bola Voly','buah','', '', '', '',5,3,2,0,3),
  ('Alat PIOK','Bola Basket','buah','', '', '', '',2,0,2,0,4),
  ('Alat PIOK','Bola Kasti','buah','', '', '', '',10,6,0,4,5),
  ('Alat PIOK','Net','set','', '', '', '',1,0,1,0,6),
  ('Alat PIOK','Lap. Tenis Meja','set','', '', '', '',1,0,1,0,7),
  ('Alat PJK','Sound System','unit','', '', '', '',1,0,1,0,5),
  ('Alat PJK','Matras','buah','', '', '', '',2,0,1,1,4),
  ('Alat PJK','Sarana Air Bersih','unit','', '', '', '',14,14,0,0,6)
on conflict (kelompok, nama) do update set
  satuan = excluded.satuan,
  jumlah = excluded.jumlah,
  baik = excluded.baik,
  sedang = excluded.sedang,
  rusak = excluded.rusak,
  urutan = excluded.urutan,
  aktif = true;

update public.f3_barang
set jumlah = 5, baik = 2, sedang = 2, rusak = 1
where kelompok = 'Alat PIOK' and nama in ('Bola Sepak', 'Alat Peraga PIOK (Bola Sepak)');

update public.f3_barang
set jumlah = 2, baik = 0, sedang = 2, rusak = 0
where kelompok = 'Alat PIOK' and nama = 'Bola Basket';

update public.f3_barang
set jumlah = 10, baik = 6, sedang = 0, rusak = 4
where kelompok = 'Alat PIOK' and nama = 'Bola Kasti';

update public.f3_barang
set jumlah = 2, baik = 0, sedang = 0, rusak = 2
where kelompok = 'Alat PIOK' and nama = 'ALAT PERAGA PJOK';

update public.f3_barang
set jumlah = 0, baik = 0, sedang = 0, rusak = 0
where kelompok = 'Alat PAI' and nama = 'ALAT PERAGA SBK';

