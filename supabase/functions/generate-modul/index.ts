// Deploy: supabase functions deploy generate-modul
// Secrets: supabase secrets set AGNES_API_KEY=... AGNES_BASE_URL=https://apihub.agnes-ai.com/v1
//          supabase secrets set AGNES_MODEL=agnes-3.0-flash AGNES_IMAGE_MODEL=agnes-image-2.5-flash
//          supabase secrets set PORTAL_SECRET=<sama dengan env PORTAL_SECRET di Flask>
// Edge Function untuk generate modul/RPP - dipanggil oleh Python Flask (Vercel)
// Teks & gambar memakai Agnes AI (OpenAI-compatible). Gemini tidak dipakai.
// Autentikasi: menerima (1) JWT user Supabase yang valid, atau (2) header
// X-Portal-Key yang cocok dengan secret PORTAL_SECRET (skenario Flask server-to-server).

import { createClient } from 'npm:@supabase/supabase-js@2';

// Bentuk respons Agnes yang dipakai di bawah (OpenAI-compatible).
type GalatApi = { error?: { message?: string } };

interface ResponsGambar extends GalatApi {
  data?: Array<{ b64_json?: string }>;
}

interface ResponsTeks extends GalatApi {
  choices?: Array<{
    message?: { content?: string };
    text?: string;
  }>;
  text?: string;
  usage?: unknown;
}

// Domain yang boleh memanggil function ini. Domain lokal sengaja tidak
// dimasukkan ke produksi; bila perlu (mis. staging), isi secret
// ALLOWED_ORIGINS dengan daftar origin dipisah koma.
const ORIGIN_DIIZINKAN = [
  'https://admin-sdn-sukamahi-03.vercel.app',
  'https://admin-sdn-sukamahi-03-bdlh.vercel.app',
  ...(Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
];

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  if (!ORIGIN_DIIZINKAN.includes(origin)) {
    // Asal tak dikenal: JANGAN ikutkan Access-Control-Allow-Origin apa pun.
    return { 'Vary': 'Origin' };
  }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version, x-portal-key',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function cocokRahasia(a: string, b: string): boolean {
  // Perbandingan constant-time agar tahan timing attack
  if (a.length !== b.length) return false;
  let selisih = 0;
  for (let i = 0; i < a.length; i++) selisih |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return selisih === 0;
}

const rateBuckets = new Map<string, number[]>();
function allowRate(key: string, max = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}

async function terautorisasi(req: Request): Promise<string | null> {
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  // Jalur 1: secret bersama dari Flask (server-to-server)
  const portalSecret = Deno.env.get('PORTAL_SECRET') ?? '';
  if (portalSecret) {
    const dikirim = req.headers.get('X-Portal-Key') ?? '';
    if (cocokRahasia(dikirim, portalSecret)) return 'portal';
  }
  // Jalur 2: JWT user login Supabase (pemanggil dari aplikasi admin)
  if (bearer) {
    const sbAuth = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: `Bearer ${bearer}` } } },
    );
    const { data: { user } } = await sbAuth.auth.getUser();
    if (!user) return null;
    // Akun yang dinonaktifkan admin tidak boleh memakai kuota AI meskipun
    // JWT-nya masih valid (Supabase Auth tidak tahu kolom profiles.is_active).
    const { data: profil, error: profilErr } = await sbAuth
      .from('profiles')
      .select('role,is_active')
      .eq('id', user.id)
      .maybeSingle();
    if (profilErr || !profil || profil.is_active !== true) return null;
    if (!['admin', 'guru'].includes(profil.role)) return null;
    // Hanya staf terdaftar yang boleh memakai kuota AI lewat jalur JWT —
    // tanpa ini akun apa pun yang login bisa menguras kuota/biaya API.
    const { data: staf } = await sbAuth.from('staf').select('user_id').eq('user_id', user.id).maybeSingle();
    return staf ? user.id : null;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  const headers = cors(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers });

  if (req.method !== 'POST') {
    return Response.json({ error: 'Metode tidak didukung. Gunakan POST.' }, { status: 405, headers });
  }

  // Gerbang autentikasi — tanpa ini fungsi bisa dipakai siapa pun dengan anon key.
  const caller = await terautorisasi(req);
  if (!caller) {
    return Response.json({ error: 'Belum login. Kirim JWT user atau header X-Portal-Key yang sah.' }, { status: 401, headers });
  }
  const maxPerMin = caller === 'portal' ? 60 : 30;
  if (!allowRate(caller, maxPerMin)) {
    return Response.json({ error: 'Terlalu banyak permintaan. Silakan tunggu sebentar.' }, { status: 429, headers });
  }

  try {
    const body = await req.json();
    const { prompt, temperature, maxOutputTokens, generateImage } = body;

    if (typeof prompt !== 'string' || !prompt.trim()) {
      return Response.json({ error: 'Prompt diperlukan' }, { status: 400, headers });
    }
    if (prompt.length > 500_000) {
      return Response.json({ error: 'Prompt terlalu panjang (maks 500.000 karakter).' }, { status: 413, headers });
    }

    // Batasi parameter agar pemanggil tidak bisa memicu biaya tak terbatas.
    const gambar = generateImage === true;
    const suhu = typeof temperature === 'number' && Number.isFinite(temperature)
      ? Math.min(Math.max(temperature, 0), 2)
      : 0.7;
    const batasToken = typeof maxOutputTokens === 'number' && Number.isFinite(maxOutputTokens)
      ? Math.floor(Math.min(Math.max(maxOutputTokens, 1), 8192))
      : 8192;

    // ==== AGNES AI (OpenAI-compatible) — satu-satunya provider ====
    const agnesKey = (Deno.env.get('AGNES_API_KEY') ?? '').trim();
    if (!agnesKey) {
      console.error('AGNES_API_KEY belum dikonfigurasi di Supabase Secrets.');
      return Response.json({ error: 'Layanan AI belum dikonfigurasi. Hubungi admin sistem.' }, { status: 503, headers });
    }
    const agnesBase = (Deno.env.get('AGNES_BASE_URL') ?? 'https://apihub.agnes-ai.com/v1').replace(/\/+$/, '');

    // ---- Gambar: Agnes /images/generations ----
    if (gambar) {
      const agnesImageModel = Deno.env.get('AGNES_IMAGE_MODEL') || 'agnes-image-2.5-flash';
      const response = await fetch(`${agnesBase}/images/generations`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${agnesKey}`,
        },
        body: JSON.stringify({
          model: agnesImageModel,
          prompt,
          // Tier + rasio sesuai dokumentasi Agnes (lebih stabil daripada
          // ukuran exact seperti 1024x768 yang bisa dinormalisasi).
          size: '1K',
          ratio: '4:3',
          return_base64: true,
        }),
      });
      const ctype = response.headers.get('content-type') ?? '';
      const raw = await response.text();
      let data: ResponsGambar;
      try {
        data = JSON.parse(raw);
      } catch {
        console.error('Agnes image non-JSON:', response.status, ctype, raw.slice(0, 300));
        return Response.json({ error: 'Layanan gambar AI mengembalikan respons tidak valid. Coba lagi nanti.' }, { status: 502, headers });
      }
      if (!response.ok) {
        console.error('Agnes image error:', response.status, data?.error?.message ?? data);
        return Response.json({ error: 'Layanan gambar AI menolak permintaan. Coba lagi nanti.' }, { status: 502, headers });
      }
      const b64 = data?.data?.[0]?.b64_json;
      if (!b64) {
        console.error('Agnes image tanpa data:', data);
        return Response.json({ error: 'Layanan gambar AI tidak mengembalikan gambar.' }, { status: 502, headers });
      }
      return Response.json({
        images: [{ mimeType: 'image/png', data: b64 }],
        model: agnesImageModel,
      }, { headers });
    }

    // ---- Teks: Agnes /chat/completions ----
    // Agnes 2.5 Flash sudah dijadwalkan pensiun (30 Nov 2026); default ke 3.0.
    const agnesModel = Deno.env.get('AGNES_MODEL') || 'agnes-3.0-flash';
    const response = await fetch(`${agnesBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${agnesKey}`,
      },
      body: JSON.stringify({
        model: agnesModel,
        messages: [{ role: 'user', content: prompt }],
        temperature: suhu,
        max_tokens: batasToken,
      }),
    });
    const ctype = response.headers.get('content-type') ?? '';
    const raw = await response.text();
    let data: ResponsTeks;
    try {
      data = JSON.parse(raw);
    } catch {
      // HTML/konten non-JSON = base URL kemungkinan menunjuk halaman web, bukan API
      console.error('Agnes text non-JSON:', response.status, ctype, raw.slice(0, 300));
      return Response.json({ error: 'Layanan AI mengembalikan respons tidak valid. Coba lagi nanti.' }, { status: 502, headers });
    }
    if (!response.ok) {
      console.error('Agnes text error:', response.status, data?.error?.message ?? data);
      return Response.json({ error: 'Layanan AI menolak permintaan. Coba lagi nanti.' }, { status: 502, headers });
    }
    // Toleransi format: OpenAI klasik (choices[].message.content),
    // gateway yang membalas `choices[].text`, atau payload sederhana `{ text }`.
    const text = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? data?.text ?? '';
    if (!text) {
      console.error('Agnes text kosong:', data);
      return Response.json({ error: 'Layanan AI tidak menghasilkan teks. Coba lagi nanti.' }, { status: 502, headers });
    }
    return Response.json({ text, model: agnesModel, usage: data?.usage }, { headers });

  } catch (error) {
    console.error('Error:', error);
    return Response.json({ error: 'Terjadi kesalahan saat menghubungi layanan AI. Coba lagi nanti.' }, { status: 500, headers });
  }
});