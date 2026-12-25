-- ===== 019: TMT PERTAMA BEKERJA UNTUK F2 =====
-- Jalankan di Supabase SQL Editor (idempoten, aman diulang).

alter table public.guru
  add column if not exists tmt date;

