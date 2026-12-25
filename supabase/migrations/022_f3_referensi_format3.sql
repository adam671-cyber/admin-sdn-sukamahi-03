-- ===== 022: SESUAIKAN F3 DENGAN REFERENSI (Format 3 SD) =====
-- Menyelaraskan nama baris + nilai pada f3_barang dengan referensi
-- "Keadaan Sarana dan Prasarana Sekolah" (Format 3 SD),
-- sehingga struktur tabel yang dirender js/f3.js cocok persis:
--   - Bangunan : Rumah Dinas Kep. Sek/Guru/Penjaga, Ruang Kepsek,
--     Ruang Perpus, Ruang Lab.
--   - Alat Peraga (kiri) : IPA, KIT IPS GEJALA ALAM DAN BENTANG ALAM,
--     ALAT PERAGA PJOK (tanpa baris PAKAIAN ALAM / ALAT PERAGA IPS).
--   - Tanah    : luas "1265 m²", status "-" pada baris kosong.
--   - Nilai    : sesuai referensi (Bangku, Komputer, Matras, dsb.).
-- Baris lama/berlebih yang tidak ada di referensi dinonaktifkan.
-- Idempoten, aman diulang. Prasyarat: 021 + 018.

do $$
begin
  if to_regclass('public.f3_barang') is null then
    raise exception 'Tabel public.f3_barang belum ada. Jalankan migrasi 021_f3_data_barang.sql lebih dulu.';
  end if;
  if to_regclass('public.identitas_sekolah') is null then
    raise exception 'Tabel public.identitas_sekolah belum ada. Jalankan migrasi 018_identitas_sekolah.sql lebih dulu.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Nonaktifkan nama lama / baris berlebih yang tidak ada di referensi
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 2. Tanah: nilai kolom teks sesuai referensi
--    (upsert khusus Tanah: kolom teks ikut disamakan)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 3. Nilai & urutan semua baris lainnya sesuai referensi
--    (upsert: hanya angka/urutan yang disamakan, teks lama dibiarkan)
-- ---------------------------------------------------------------------------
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
-- 4. Identitas sekolah (nama/NIP pengawas diisi admin lewat menu Identitas
--    Sekolah — tidak ditanam di migrasi agar repo bebas PII nyata).
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 5. Verifikasi: kondisi akhir baris F3 yang tampil (aktif)
-- ---------------------------------------------------------------------------
select kelompok, nama, luas, status_shm, status_akte, harga,
       jumlah, baik, sedang, rusak, urutan
from public.f3_barang
where aktif
order by kelompok, urutan, nama;

select pengawas_nama, pengawas_nip, kepsek_nama, kepsek_nip
from public.identitas_sekolah
where id = 1;