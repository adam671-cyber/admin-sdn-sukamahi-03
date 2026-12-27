// Deploy: supabase functions deploy verify-session
// Rahasia: PORTAL_SECRET (sudah ada -- dipakai generate-modul juga).
//
// Tujuan (audit 27 Des 2026, H2 -- revokasi sesi portal): Flask memanggil
// function ini berkala per UID untuk membaca profiles.is_active + role.
// Query memakai service_role DI DALAM Supabase, sehingga kunci
// service_role TIDAK perlu di-expose ke env Vercel.
//
// Server-to-server: pemanggil sah hanya Flask (header X-Portal-Key), bukan
// browser -- oleh karena itu function ini sengaja TANPA header CORS.

import { createClient } from 'npm:@supabase/supabase-js@2';

function cocokRahasia(a: string, b: string): boolean {
  // Perbandingan constant-time agar tahan timing attack.
  if (a.length !== b.length) return false;
  let selisih = 0;
  for (let i = 0; i < a.length; i++) selisih |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return selisih === 0;
}

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Metode tidak didukung. Gunakan POST.' }, { status: 405 });
  }

  // Gerbang server-to-server: X-Portal-Key harus cocok dengan secret PORTAL_SECRET.
  const portalSecret = Deno.env.get('PORTAL_SECRET') ?? '';
  if (!portalSecret || !cocokRahasia(req.headers.get('X-Portal-Key') ?? '', portalSecret)) {
    return Response.json({ error: 'Ditolak.' }, { status: 401 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Payload tidak valid.' }, { status: 400 });
  }
  const uid = typeof body?.uid === 'string' ? body.uid.trim() : '';
  // Validasi bentuk UID agar nilai tak terduga tidak lolos ke query PostgREST.
  if (!POLA_UUID.test(uid)) {
    return Response.json({ error: 'UID tidak valid.' }, { status: 400 });
  }

  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!serviceKey) {
    console.error('SUPABASE_SERVICE_ROLE_KEY belum tersedia di environment function.');
    return Response.json({ error: 'Konfigurasi service role belum lengkap.' }, { status: 503 });
  }
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey);
  // Hanya dua kolom yang dikembalikan -- tanpa PII lain.
  const { data, error } = await sb
    .from('profiles')
    .select('role, is_active')
    .eq('id', uid)
    .maybeSingle();
  if (error) {
    console.error('verify-session gagal membaca profil:', error.message);
    return Response.json({ error: 'Gagal membaca profil.' }, { status: 502 });
  }
  if (!data) {
    // Profil tak ada = tidak ada alasan sesi bertahan (SSO mewajibkan profil).
    return Response.json({ found: false, is_active: false, role: '' });
  }
  return Response.json({ found: true, is_active: data.is_active === true, role: String(data.role ?? '') });
});
