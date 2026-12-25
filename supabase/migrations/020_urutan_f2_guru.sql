-- ===== 020: URUTAN PEGAWAI PADA FORMAT F2 =====
-- Jalankan di Supabase SQL Editor (idempotent).
-- Tambahan kolom saja; urutan_f2 tiap pegawai diatur lewat menu Data Guru
-- (nama pegawai tidak ditanam di repo agar tidak memuat PII nyata).

alter table public.guru
  add column if not exists urutan_f2 integer;
