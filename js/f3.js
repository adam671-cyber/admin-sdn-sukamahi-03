/* ==================== f3.js ==================== */
/* Format F3 — Keadan Sarana dan Prasarana Sekolah.
   Identitas berasal dari identitas_sekolah; seluruh nama dan jumlah barang
   berasal dari f3_barang melalui backend. */

let f3Periode = '';
let f3Laporan = null;
let f3Identitas = null;
let f3Barang = [];
let f3Tersimpan = false;
let f3TanggalTerakhir = '';

const F3_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const f3Pad = (n) => String(n).padStart(2, '0');
const f3PeriodeKini = () => {
  const d = new Date();
  return `${d.getFullYear()}-${f3Pad(d.getMonth() + 1)}`;
};

/* Daftar baris tetap, mengikuti struktur tabel referensi Format 3 SD.
   Nilai tiap baris diambil dari f3_barang; total dihitung otomatis.
   Struktur: kiri  = Tanah(3+Jumlah) → Sarana(hdr+8+3titik+Jumlah) → Alat Peraga(hdr+9+Jumlah)
              kanan = Bangunan(10+3titik+Jumlah) → Penunjang(hdr+15+Jumlah)
              kedua sisi sama tinggi (33 baris tubuh). */
const F3_TITIK = '................................';
const F3_BANGUNAN = ['Unit Bangunan', 'Ruang Belajar', 'Rumah Dinas Kep. Sek', 'Rumah Dinas Guru', 'Rumah Dinas Penjaga', 'Ruang Guru', 'Ruang Kepsek', 'Ruang Perpus', 'Ruang Lab.', 'Ruang Kamar Mandi'];
const F3_SARANA = ['Bangku', 'Kursi Siswa', 'Meja Siswa', 'Lemari', 'Meja Guru', 'Kursi Guru', 'Papan Tulis', 'Kursi Tamu'];
const F3_ALATPERAGA = [
  ['Alat BHS Inggris', 'ALAT PERAGA BHS. INGGRIS'],
  ['Alat PAI', 'IPA'],
  ['Alat PAI', 'Media PAIKEM IPS (Kelas Rendah & Tinggi)'],
  ['Alat PAI', 'ALAT PERAGA PEMBELAJARAN MATEMATIKA'],
  ['Alat PAI', 'ALAT PERAGA PEMBELAJARAN IPA'],
  ['Alat PAI', 'KIT IPS GEJALA ALAM DAN BENTANG ALAM'],
  ['Alat PAI', 'ALAT PERAGA BHS. INDONESIA'],
  ['Alat PIOK', 'ALAT PERAGA PJOK'],
  ['Alat PAI', 'ALAT PERAGA SBK'],
];
const F3_PENUNJANG = [
  ['Buku', 'Buku Perpustakaan'], ['Buku', 'Judul Buku Perpustakaan'],
  ['Alat Peraga', 'Komputer'], ['Alat Peraga', 'Note Book'], ['Alat Peraga', 'Printer'], ['Alat Peraga', 'Lap Top'],
  ['Alat PIOK', 'Bola Sepak'], ['Alat PIOK', 'Bola Voly'], ['Alat PIOK', 'Bola Basket'], ['Alat PIOK', 'Bola Kasti'],
  ['Alat PIOK', 'Net'], ['Alat PIOK', 'Lap. Tenis Meja'],
  ['Alat PJK', 'Sound System'], ['Alat PJK', 'Matras'], ['Alat PJK', 'Sarana Air Bersih'],
];
function f3Bagian(periode) {
  const m = String(periode || '').match(/^(\d{4})-(\d{2})$/);
  if (m) return { tahun: Number(m[1]), bulan: Number(m[2]) };
  const d = new Date();
  return { tahun: d.getFullYear(), bulan: d.getMonth() + 1 };
}
const f3BulanNama = (b) => F3_BULAN[b - 1] || '';
const f3TanggalDefault = (bulan, tahun) => `${tahun}-${f3Pad(bulan)}-${f3Pad(new Date(tahun, bulan, 0).getDate())}`;
async function f3TanggalKerjaTerakhir(bulan, tahun) {
  const periode = `${tahun}-${f3Pad(bulan)}`;
  let libur = new Map();
  try {
    const semua = JSON.parse(localStorage.getItem('tanggal_merah') || '{}');
    Object.entries(semua).forEach(([iso, ket]) => {
      if (String(iso).startsWith(periode)) libur.set(iso, ket);
    });
  } catch { libur = new Map(); }
  const akhir = new Date(tahun, bulan, 0).getDate();
  for (let d = akhir; d >= 1; d--) {
    const iso = `${tahun}-${f3Pad(bulan)}-${f3Pad(d)}`;
    const hari = new Date(iso + 'T00:00:00').getDay();
    if (libur instanceof Map && libur.has(iso)) continue;
    if (hari !== 0 && hari !== 6) return iso;
  }
  return f3TanggalDefault(bulan, tahun);
}
function f3TanggalID(iso) {
  const s = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  return new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

async function muatF3() {
  const root = $('#f3-root');
  if (!root) return;
  if (!adalahAdmin()) { location.hash = '#dashboard'; return; }
  if (!f3Periode) f3Periode = f3PeriodeKini();
  root.innerHTML = '<p class="p-2 text-sm text-ink/60">Memuat data F3…</p>';
  try {
    const { bulan, tahun } = f3Bagian(f3Periode);
    const [identitas, barang, laporan] = await Promise.all([
      sb.from('identitas_sekolah').select('*').eq('id', 1).maybeSingle(),
      sb.from('f3_barang').select('*').eq('aktif', true).order('kelompok').order('urutan').order('nama'),
      sb.from('laporan_bulanan').select('*').eq('format', 'F3').eq('bulan', bulan).eq('tahun', tahun).maybeSingle(),
    ]);
    if (identitas.error) throw identitas.error;
    if (barang.error) throw barang.error;
    if (laporan.error) throw laporan.error;
    f3Identitas = identitas.data || null;
    f3Barang = barang.data || [];
    f3TanggalTerakhir = await f3TanggalKerjaTerakhir(bulan, tahun);
    f3Laporan = f3Hitung();
    f3Tersimpan = !!laporan.data;
  } catch (e) {
    console.error('Gagal memuat F3:', e);
    const pesan = (e && e.message) || e;
    const belumAda = String((e && e.code) || '') === 'PGRST205' ||
      String(pesan || '').includes('f3_barang') ||
      String(pesan || '').includes('Could not find the table');
    root.innerHTML = belumAda
      ? '<p class="p-2 text-sm text-red-700">Tabel <b>f3_barang</b> belum ada. Jalankan migrasi <b>021_f3_data_barang.sql</b> di Supabase SQL Editor, lalu muat ulang halaman.</p>'
      : '<p class="p-2 text-sm text-red-700">Gagal memuat F3. Coba muat ulang halaman atau hubungi admin.</p>';
    return;
  }
  f3Render();
}

function f3Hitung() {
  const { bulan, tahun } = f3Bagian(f3Periode);
  return {
    periode: `${tahun}-${f3Pad(bulan)}`,
    identitas: f3Identitas || {},
    barang: f3Barang.map((b) => ({
      ...b,
      jumlah: Number(b.jumlah || 0),
      baik: Number(b.baik || 0),
      sedang: Number(b.sedang || 0),
      rusak: Number(b.rusak || 0),
    })),
  };
}

function f3Render() {
  const root = $('#f3-root');
  if (!root) return;
  const { bulan, tahun } = f3Bagian(f3Periode);
  const status = f3Tersimpan ? `Tersimpan untuk ${f3BulanNama(bulan)} ${tahun}` : `Belum disimpan — dihitung untuk ${f3BulanNama(bulan)} ${tahun}`;
  root.innerHTML = `
    <article class="rounded-xl bg-white p-4 space-y-3">
      <div class="flex flex-wrap items-end gap-2">
        <div class="mr-auto">
          <h2 class="font-extrabold text-lg">Daftar 1 — F3 Keadaan Sarana dan Prasarana</h2>
          <p class="text-xs text-ink/60 mt-0.5">${esc(status)}</p>
        </div>
        <label class="text-sm font-semibold">Bulan
          <input id="f3-periode" type="month" value="${esc(f3Periode)}" class="ml-1 rounded-lg border border-ink/20 px-3 py-1.5 text-sm font-normal">
        </label>
        <button id="f3-hitung" class="rounded-lg border border-hijau text-hijau text-sm font-semibold px-3 py-2 hover:bg-hijau hover:text-white">Hitung ulang</button>
        <button id="f3-simpan" class="rounded-lg bg-hijau text-white text-sm font-semibold px-4 py-2 hover:bg-ink">Simpan</button>
        <button id="f3-cetak" class="rounded-lg border border-hijau text-hijau text-sm font-semibold px-4 py-2 hover:bg-hijau hover:text-white">Cetak (F4)</button>
        <button id="f3-excel" class="rounded-lg border border-hijau text-hijau text-sm font-semibold px-4 py-2 hover:bg-hijau hover:text-white">Unduh Excel</button>
      </div>
    </article>
    <div class="f3-wrap rounded-xl bg-white p-2">${f3HtmlPreview(f3Laporan)}</div>`;
  $('#f3-periode').onchange = (e) => { f3Periode = e.target.value || f3PeriodeKini(); muatF3(); };
  $('#f3-hitung').onclick = async () => {
    const { bulan, tahun } = f3Bagian(f3Periode);
    f3TanggalTerakhir = await f3TanggalKerjaTerakhir(bulan, tahun);
    f3Laporan = f3Hitung();
    f3Tersimpan = false;
    f3Render();
  };
  $('#f3-simpan').onclick = f3Simpan;
  $('#f3-cetak').onclick = f3Cetak;
  $('#f3-excel').onclick = f3UnduhExcel;
}

async function f3Simpan() {
  if (!f3Laporan) return;
  const { bulan, tahun } = f3Bagian(f3Periode);
  const btn = $('#f3-simpan');
  if (btn) btn.disabled = true;
  const { error } = await sb.from('laporan_bulanan').upsert({
    format: 'F3', bulan, tahun, data: f3Laporan,
  }, { onConflict: 'format,bulan,tahun' });
  if (btn) btn.disabled = false;
  if (error) { console.error('Gagal menyimpan F3:', error); return alert('Gagal menyimpan F3. Coba lagi atau hubungi admin.'); }
  f3Tersimpan = true;
  f3Render();
  alert(`Laporan F3 ${f3BulanNama(bulan)} ${tahun} tersimpan.`);
}

function f3Sum(rows, key) {
  return rows.reduce((n, r) => n + Number(r[key] || 0), 0);
}

function f3LuasTanahText(tanah) {
  const luas = tanah.reduce((sum, r) => {
    const angka = Number(String(r.luas || '').replace(/[^0-9.,]/g, '').replace(',', '.'));
    return sum + (Number.isFinite(angka) ? angka : 0);
  }, 0);
  return luas ? `${luas} m²` : '-';
}

function f3TableHTML(L) {
  const barang = L.barang || [];
  const cari = (kelompok, nama) => barang.find((r) =>
    r.kelompok === kelompok &&
    r.nama.trim().toLowerCase() === nama.trim().toLowerCase()
  ) || { nama, jumlah: 0, baik: 0, sedang: 0, rusak: 0 };
  const sel = (r) =>
    `<td class="f3-sel-nama">${esc(r.nama)}</td><td>${r.jumlah}</td><td>${r.baik}</td><td>${r.sedang}</td><td>${r.rusak}</td>`;
  const selTotal = (rows) =>
    `<td class="f3-sel-nama">Jumlah</td><td>${f3Sum(rows, 'jumlah')}</td><td>${f3Sum(rows, 'baik')}</td><td>${f3Sum(rows, 'sedang')}</td><td>${f3Sum(rows, 'rusak')}</td>`;
  const selTitik = `<td class="f3-sel-nama">${esc(F3_TITIK)}</td><td>0</td><td>0</td><td>0</td><td>0</td>`;

  const tanah = barang.filter((r) => r.kelompok === 'Tanah');
  const bangunanRows = F3_BANGUNAN.map((n) => cari('Bangunan', n));
  const saranaRows = F3_SARANA.map((n) => cari('Sarana', n));
  const alatRows = F3_ALATPERAGA.map(([k, n]) => cari(k, n));
  const penunjangRows = F3_PENUNJANG.map(([k, n]) => cari(k, n));

  const kiri = [];
  const kanan = [];
  const totIdx = new Set();
  const pushTot = (arr, selIn) => { arr.push(selIn); totIdx.add(arr.length - 1); };

  // ---- Sisi kiri ----
  // Tanah: 3 sumber (baris berpasangan rowspan) + Jumlah
  const selTanah = (t) => t
    ? `<td rowspan="2" class="f3-sel-nama">${esc(t.nama)}</td><td rowspan="2">${esc(t.luas || '')}</td><td rowspan="2">${esc(t.status_shm || '')}</td><td rowspan="2">${esc(t.status_akte || '')}</td><td rowspan="2">${esc(t.harga || '')}</td>`
    : '';
  kiri.push(selTanah(tanah[0]), '', selTanah(tanah[1]), '', selTanah(tanah[2]), '');
  pushTot(kiri, `<td class="f3-sel-nama">Jumlah</td><td>${esc(f3LuasTanahText(tanah))}</td><td>-</td><td>-</td><td>-</td>`);
  // Blok Sarana: header 2 baris + 8 baris + 3 baris titik + Jumlah
  kiri.push('<td rowspan="2" class="f3-kategori">Sarana</td><td rowspan="2">Jumlah</td><td colspan="3" class="f3-kategori">Keadaan</td>');
  kiri.push('<td class="f3-kategori">Baik</td><td class="f3-kategori">Sedang</td><td class="f3-kategori">Rusak</td>');
  saranaRows.forEach((r) => kiri.push(sel(r)));
  for (let i = 0; i < 3; i++) kiri.push(selTitik);
  pushTot(kiri, selTotal(saranaRows));
  // Blok Alat Peraga: header 2 baris + 9 baris + Jumlah
  kiri.push('<td rowspan="2" class="f3-kategori">Alat Peraga</td><td rowspan="2">Jumlah</td><td colspan="3" class="f3-kategori">Keadaan</td>');
  kiri.push('<td class="f3-kategori">Baik</td><td class="f3-kategori">Sedang</td><td class="f3-kategori">Rusak</td>');
  alatRows.forEach((r) => kiri.push(sel(r)));
  pushTot(kiri, selTotal(alatRows));

  // ---- Sisi kanan ----
  // Bangunan: 10 baris + 3 baris titik + Jumlah + 1 baris kosong
  bangunanRows.forEach((r) => kanan.push(sel(r)));
  for (let i = 0; i < 3; i++) kanan.push(selTitik);
  pushTot(kanan, selTotal(bangunanRows));
  kanan.push('<td></td><td></td><td></td><td></td><td></td>');
  // Blok Jenis Sarana Penunjang: header 2 baris + 15 baris + Jumlah
  kanan.push('<td rowspan="2" class="f3-kategori">Jenis Sarana Penunjang</td><td rowspan="2">Jumlah</td><td colspan="3" class="f3-kategori">Keadaan</td>');
  kanan.push('<td class="f3-kategori">Baik</td><td class="f3-kategori">Sedang</td><td class="f3-kategori">Rusak</td>');
  penunjangRows.forEach((r) => kanan.push(sel(r)));
  pushTot(kanan, selTotal(penunjangRows));

  const n = Math.max(kiri.length, kanan.length);
  const rows = [];
  for (let i = 0; i < n; i++) {
    rows.push(`<tr${totIdx.has(i) ? ' class="f3-total"' : ''}>${kiri[i] || ''}${kanan[i] || ''}</tr>`);
  }

  return `
    <table class="f3-table">
      <colgroup>
        <col style="width:19%"><col style="width:8%"><col style="width:7%"><col style="width:7%"><col style="width:10%">
        <col style="width:17%"><col style="width:8%"><col style="width:8%"><col style="width:8%"><col style="width:8%">
      </colgroup>
      <thead>
        <tr>
          <th rowspan="2">TANAH</th>
          <th rowspan="2">LUAS</th>
          <th colspan="2">STATUS</th>
          <th>HARGA</th>
          <th rowspan="2">Bangunan</th>
          <th rowspan="2">Jumlah</th>
          <th colspan="3">Keadaan</th>
        </tr>
        <tr>
          <th>SHM</th><th>Akte</th><th>NJOP</th><th>Baik</th><th>Sedang</th><th>Rusak</th>
        </tr>
      </thead>
      <tbody>${rows.join('')}</tbody>
    </table>`;
}

function f3HtmlPreview(L) {
  const { bulan, tahun } = f3Bagian(f3Periode);
  const id = L.identitas || {};
  return `
    <div class="f3-paper">
      <div class="f3-head">
        <div class="f3-box">NPSN : ${esc(id.npsn || '')}</div>
        <div class="f3-title"><b>KEADAAN SARANA DAN PRASARANA SEKOLAH</b><div>SD NEGERI SUKAMAHI 03 BULAN ${esc(f3BulanNama(bulan).toUpperCase())} TAHUN ${tahun}</div></div>
        <div class="f3-box">Format 3 SD</div>
      </div>
      ${f3TableHTML(L)}
      ${f3TTDHTML(id)}
    </div>`;
}

function f3TTDHTML(id) {
  const { bulan, tahun } = f3Bagian(f3Periode);
  const tanggal = f3TanggalTerakhir || f3TanggalDefault(bulan, tahun);
  return `
    <div class="f3-ttd">
      <div>
        <div>Mengesahkan :</div>
        <div>Pengawas PAUD/SD</div>
        <div class="f3-baris-tengah">Kecamatan ${esc(id.kecamatan || '')}</div>
        <div class="f3-nama">${esc(id.pengawas_nama || '')}</div>
        <div class="f3-nip">NIP. ${esc(id.pengawas_nip || '')}</div>
      </div>
      <div>
        <div>${esc(id.kabupaten || '')},${esc(f3TanggalID(tanggal))}</div>
        <div class="f3-baris-tengah" aria-hidden="true"></div>
        <div class="f3-baris-tengah">Kepala SD Negeri Sukamahi 03,</div>
        <div class="f3-nama">${esc(id.kepsek_nama || '')}</div>
        <div class="f3-nip">NIP. ${esc(id.kepsek_nip || '')}</div>
      </div>
    </div>`;
}

function f3HtmlCetak(L) {
  const { bulan, tahun } = f3Bagian(f3Periode);
  const id = L.identitas || {};
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
    <title>F3 Keadaan Sarana dan Prasarana ${esc(f3BulanNama(bulan))} ${tahun}</title>
    <style>
      /* Ukuran mengikuti .f3-paper di aplikasi (1247px = 330mm pada 96dpi),
         lalu tinggi baris & blok TTD sedikit dirapatkan agar pas 1 lembar F4 landscape. */
      @page { size: 330mm 215mm; margin: 0; }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; width: 330mm; height: 215mm; overflow: hidden; }
      body {
        font-family: 'Times New Roman', Times, serif;
        font-size: 8.25pt;
        line-height: 1.25;
        color: #000;
        background: #fff;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .page {
        width: 330mm;
        height: 215mm;
        overflow: hidden;
        padding: 5.8mm 6.35mm 4.2mm;
        background: #fff;
      }
      .head { display: flex; align-items: center; justify-content: space-between; }
      .box { border: 1px solid #000; padding: 1.32mm 2.65mm; font-weight: 700; white-space: nowrap; }
      .title { text-align: center; font-size: 9pt; font-weight: 700; line-height: 1.2; }
      .title b { display: block; font-size: 12pt; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 4.76mm; font-size: 6.75pt; line-height: 1.1; }
      th, td {
        border: 1px solid #000;
        height: 4.1mm;
        padding: 0.3mm 0.79mm;
        text-align: center;
        vertical-align: middle;
        overflow-wrap: anywhere;
      }
      th { background: #eef3f1; font-weight: 700; }
      tbody tr { height: 4.1mm; }
      tbody td.f3-sel-nama { text-align: left; }
      .f3-total td { font-weight: 700; }
      td.f3-kategori { text-align: center; font-weight: 700; background: #eef3f1; }
      .f3-ttd { display: flex; justify-content: space-between; height: 36mm; margin-top: 4.76mm; font-size: 7.5pt; }
      .f3-ttd > div { position: relative; width: 45%; height: 36mm; text-align: center; }
      .f3-nama { position: absolute; top: 24mm; left: 0; right: 0; font-weight: 700; text-decoration: underline; }
      .f3-nip { position: absolute; top: 28.2mm; left: 0; right: 0; }
      .f3-baris-tengah { height: 4.23mm; line-height: 4.23mm; }
      @media print {
        .page { break-inside: avoid; page-break-inside: avoid; }
      }
    </style></head><body><div class="page">
      <div class="head">
        <div class="box">NPSN : ${esc(id.npsn || '')}</div>
        <div class="title"><b>KEADAAN SARANA DAN PRASARANA SEKOLAH</b><div>SD NEGERI SUKAMAHI 03 BULAN ${esc(f3BulanNama(bulan).toUpperCase())} TAHUN ${tahun}</div></div>
        <div class="box">Format 3 SD</div>
      </div>
      ${f3TableHTML(L)}
      ${f3TTDHTML(id)}
    </div></body></html>`;
}

function f3Cetak() {
  if (!f3Laporan) return;
  const html = f3HtmlCetak(f3Laporan);
  const w = window.open('', '_blank');
  if (!w) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(frame);
    const doc = frame.contentDocument || frame.contentWindow.document;
    doc.open(); doc.write(html); doc.close();
    const cetak = () => { try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch {} };
    if (doc.readyState === 'complete') cetak(); else frame.onload = cetak;
    setTimeout(() => frame.remove(), 60000);
    return;
  }
  w.document.write(html);
  w.document.close();
  w.onload = () => { try { w.focus(); w.print(); } catch {} };
}

async function f3UnduhExcel() {
  if (!f3Laporan) return;
  let X;
  try { X = await muatXlsx(); } catch (e) { return alert(galatXlsx(e)); }
  const { bulan, tahun } = f3Bagian(f3Periode);
  const id = f3Laporan.identitas || {};
  const barang = f3Laporan.barang || [];
  const cari = (kelompok, nama) => barang.find((r) =>
    r.kelompok === kelompok && r.nama.trim().toLowerCase() === nama.trim().toLowerCase()
  ) || { nama, jumlah: 0, baik: 0, sedang: 0, rusak: 0 };
  const total = (rows) =>
    ['Jumlah', f3Sum(rows, 'jumlah'), f3Sum(rows, 'baik'), f3Sum(rows, 'sedang'), f3Sum(rows, 'rusak')];

  // Struktur paralel kiri/kanan, sama persis dengan tabel HTML (33 baris tubuh).
  const kiri = [];
  const kanan = [];
  const tanah = barang.filter((r) => r.kelompok === 'Tanah');
  [tanah[0], tanah[1], tanah[2]].forEach((t) => {
    kiri.push(t ? [t.nama, t.luas || '', t.status_shm || '', t.status_akte || '', t.harga || ''] : ['-', '-', '-', '-', '-']);
    kiri.push(['', '', '', '', '']);
  });
  kiri.push(['Jumlah', f3LuasTanahText(tanah), '-', '-', '-']);

  kiri.push(['Sarana', 'Jumlah', 'Keadaan', '', '']);
  kiri.push(['', '', 'Baik', 'Sedang', 'Rusak']);
  const saranaRows = F3_SARANA.map((n) => cari('Sarana', n));
  saranaRows.forEach((r) => kiri.push([r.nama, r.jumlah, r.baik, r.sedang, r.rusak]));
  for (let i = 0; i < 3; i++) kiri.push([F3_TITIK, 0, 0, 0, 0]);
  kiri.push(total(saranaRows));

  kiri.push(['Alat Peraga', 'Jumlah', 'Keadaan', '', '']);
  kiri.push(['', '', 'Baik', 'Sedang', 'Rusak']);
  const alatRows = F3_ALATPERAGA.map(([k, n]) => cari(k, n));
  alatRows.forEach((r) => kiri.push([r.nama, r.jumlah, r.baik, r.sedang, r.rusak]));
  kiri.push(total(alatRows));

  const bangunanRows = F3_BANGUNAN.map((n) => cari('Bangunan', n));
  bangunanRows.forEach((r) => kanan.push([r.nama, r.jumlah, r.baik, r.sedang, r.rusak]));
  for (let i = 0; i < 3; i++) kanan.push([F3_TITIK, 0, 0, 0, 0]);
  kanan.push(total(bangunanRows));
  kanan.push(['', '', '', '', '']);

  kanan.push(['Jenis Sarana Penunjang', 'Jumlah', 'Keadaan', '', '']);
  kanan.push(['', '', 'Baik', 'Sedang', 'Rusak']);
  const penunjangRows = F3_PENUNJANG.map(([k, n]) => cari(k, n));
  penunjangRows.forEach((r) => kanan.push([r.nama, r.jumlah, r.baik, r.sedang, r.rusak]));
  kanan.push(total(penunjangRows));

  const aoa = [
    [`NPSN : ${id.npsn || ''}`, '', '', '', 'KEADAAN SARANA DAN PRASARANA SEKOLAH', '', '', '', '', '', 'Format 3 SD'],
    ['', '', '', '', `SD NEGERI SUKAMAHI 03 BULAN ${f3BulanNama(bulan).toUpperCase()} TAHUN ${tahun}`],
    [],
    ['TANAH', 'LUAS', 'SHM', 'Akte', 'NJOP', 'Bangunan', 'Jumlah', 'Baik', 'Sedang', 'Rusak'],
  ];
  const n = Math.max(kiri.length, kanan.length);
  for (let i = 0; i < n; i++) {
    aoa.push([...(kiri[i] || ['', '', '', '', '']), ...(kanan[i] || ['', '', '', '', ''])]);
  }
  const tgl = f3TanggalID(f3TanggalTerakhir || f3TanggalDefault(bulan, tahun));
  aoa.push([]);
  aoa.push([`${id.kabupaten || ''},${tgl}`, '', '', '', '', '', '', '', '', '']);
  aoa.push(['Mengesahkan :', '', '', '', '', 'Kepala SD Negeri Sukamahi 03,', '', '', '', '']);
  aoa.push(['Pengawas PAUD/SD', '', '', '', '', '', '', '', '', '']);
  aoa.push([`Kecamatan ${id.kecamatan || ''}`, '', '', '', '', '', '', '', '', '']);
  aoa.push(['', '', '', '', '', '', '', '', '', '']);
  aoa.push([id.pengawas_nama || '', '', '', '', '', id.kepsek_nama || '', '', '', '', '']);
  aoa.push([`NIP. ${id.pengawas_nip || ''}`, '', '', '', '', `NIP. ${id.kepsek_nip || ''}`, '', '', '', '']);
  const ws = X.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 28 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 14 },
    { wch: 34 }, { wch: 10 }, { wch: 8 }, { wch: 8 }, { wch: 8 },
  ];
  ws['!merges'] = [
    { s: { r: 0, c: 4 }, e: { r: 0, c: 9 } },
  ];
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, ws, 'F3');
  X.writeFile(wb, `Laporan-Bulanan-F3-${f3BulanNama(bulan)}-${tahun}.xlsx`);
}
