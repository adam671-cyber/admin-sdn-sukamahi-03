/* ==================== f2.js ==================== */
/* Format F2 — Identitas kepala sekolah, guru, dan pegawai.
   Semua data pegawai diambil dari tabel guru; TMT disimpan di guru.tmt.
   Laporan disimpan per bulan pada laporan_bulanan format F2. */

let f2Periode = '';
let f2Laporan = null;
let f2Identitas = null;
let f2Guru = [];
let f2Tersimpan = false;
let f2TanggalTerakhir = '';

const F2_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const f2Pad = (n) => String(n).padStart(2, '0');
const f2PeriodeKini = () => {
  const d = new Date();
  return `${d.getFullYear()}-${f2Pad(d.getMonth() + 1)}`;
};
function f2Bagian(periode) {
  const m = String(periode || '').match(/^(\d{4})-(\d{2})$/);
  if (m) return { tahun: Number(m[1]), bulan: Number(m[2]) };
  const d = new Date();
  return { tahun: d.getFullYear(), bulan: d.getMonth() + 1 };
}
const f2BulanNama = (b) => F2_BULAN[b - 1] || '';
const f2TanggalDefault = (bulan, tahun) => `${tahun}-${f2Pad(bulan)}-${f2Pad(new Date(tahun, bulan, 0).getDate())}`;
async function f2CariHariKerjaTerakhir(bulan, tahun) {
  const periode = `${tahun}-${f2Pad(bulan)}`;
  let libur = new Map();
  if (typeof liburBulan === 'function') {
    try { libur = await liburBulan(periode); } catch { libur = new Map(); }
  }
  const akhir = new Date(tahun, bulan, 0).getDate();
  for (let d = akhir; d >= 1; d--) {
    const iso = `${periode}-${f2Pad(d)}`;
    const hari = new Date(iso + 'T00:00:00').getDay();
    if (hari === 0 || hari === 6) continue;
    if (libur instanceof Map && libur.has(iso)) continue;
    return iso;
  }
  return f2TanggalDefault(bulan, tahun);
}
async function f2MuatTanggalTerakhir() {
  const { bulan, tahun } = f2Bagian(f2Periode);
  f2TanggalTerakhir = await f2CariHariKerjaTerakhir(bulan, tahun);
}
function f2TanggalID(iso) {
  const s = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  return new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function f2Nilai(g, k) {
  return g[k] ?? (g.profil && g.profil[k]) ?? '';
}
function f2TglID(iso) {
  if (!iso) return '-';
  const s = String(iso).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return s.split('-').reverse().join('/');
}
function f2MasaKerja(tmt, bulan, tahun) {
  const s = String(tmt || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '-';
  const [y, m, d] = s.split('-').map(Number);
  const mulai = new Date(y, m - 1, d);
  const sampai = new Date(tahun, bulan, 0);
  if (sampai < mulai) return '-';
  let tahunKerja = sampai.getFullYear() - mulai.getFullYear();
  let bulanKerja = sampai.getMonth() - mulai.getMonth();
  if (sampai.getDate() < mulai.getDate()) bulanKerja--;
  if (bulanKerja < 0) {
    tahunKerja--;
    bulanKerja += 12;
  }
  return `${tahunKerja} Thn ${bulanKerja} Bln`;
}
function f2JK(v) {
  const s = String(v || '').trim().toLowerCase();
  if (s.startsWith('l')) return 'L';
  if (s.startsWith('p')) return 'P';
  return '';
}
function f2StatusPegawai(g) {
  const s = String(f2Nilai(g, 'status') || '').trim().toUpperCase();
  if (s === 'PNS') return { tetap: '√', tidak: '-', non: '-' };
  if (['PPPK', 'PPPK PW'].includes(s)) return { tetap: '-', tidak: '√', non: '-' };
  if (['HONORER', 'OUTSOURCING'].includes(s)) return { tetap: '-', tidak: '-', non: '√' };
  return { tetap: '-', tidak: '-', non: '-' };
}
function f2TTL(g) {
  const tempat = f2Nilai(g, 'tempat_lahir');
  const lahir = f2TglID(f2Nilai(g, 'tgl_lahir'));
  return tempat && lahir !== '-' ? `${tempat}, ${lahir}` : (tempat || (lahir !== '-' ? lahir : '-'));
}

async function muatF2() {
  const root = $('#f2-root');
  if (!root) return;
  if (!adalahAdmin()) { location.hash = '#dashboard'; return; }
  if (!f2Periode) f2Periode = f2PeriodeKini();
  root.innerHTML = '<p class="p-2 text-sm text-ink/60">Memuat data F2…</p>';

  try {
    const [identitas, guru, laporan] = await Promise.all([
      sb.from('identitas_sekolah').select('*').eq('id', 1).maybeSingle(),
      sb.from('guru').select('*').order('nama'),
      sb.from('laporan_bulanan').select('*').eq('format', 'F2').eq('bulan', f2Bagian(f2Periode).bulan).eq('tahun', f2Bagian(f2Periode).tahun).maybeSingle(),
    ]);
    if (identitas.error) throw identitas.error;
    if (guru.error) throw guru.error;
    if (laporan.error) throw laporan.error;
    f2Identitas = identitas.data || null;
    f2Guru = (guru.data || []).slice().sort((a, b) => {
      const ao = Number(a.urutan_f2);
      const bo = Number(b.urutan_f2);
      if (Number.isFinite(ao) && ao > 0 && Number.isFinite(bo) && bo > 0) return ao - bo;
      if (Number.isFinite(ao) && ao > 0) return -1;
      if (Number.isFinite(bo) && bo > 0) return 1;
      return String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
    });
    await f2MuatTanggalTerakhir();
    f2Laporan = f2Hitung();
    f2Tersimpan = !!laporan.data;
  } catch (e) {
    console.error('Gagal memuat F2:', e);
    root.innerHTML = '<p class="p-2 text-sm text-red-700">Gagal memuat F2. Coba muat ulang halaman atau hubungi admin.</p>';
    return;
  }
  f2Render();
}

function f2Hitung() {
  const { bulan, tahun } = f2Bagian(f2Periode);
  const baris = f2Guru.map((g) => {
    const status = f2StatusPegawai(g);
    return {
      nama: g.nama || '',
      nip: g.nip || '',
      jk: f2JK(f2Nilai(g, 'jk')),
      ttl: f2TTL(g),
      agama: f2Nilai(g, 'agama') || '-',
      tetap: status.tetap,
      tidak_tetap: status.tidak,
      non_pns: status.non,
      gol: f2Nilai(g, 'pangkat') || '-',
      perkawinan: f2Nilai(g, 'status_perkawinan') || '-',
      anak: f2Nilai(g, 'jumlah_anak') || '-',
      masa_kerja: f2MasaKerja(g.tmt, bulan, tahun),
      tmt: f2TglID(g.tmt),
      program: f2Nilai(g, 'program') || '-',
      jurusan: f2Nilai(g, 'jurusan') || (f2Nilai(g, 'pendidikan') || '-'),
      tahun_lulus: f2Nilai(g, 'tahun_lulus') || '-',
      tugas: f2Nilai(g, 'tugas_mengajar') || g.jabatan || '-',
      jam: f2Nilai(g, 'jam_minggu') || '-',
    };
  });
  return {
    periode: `${tahun}-${f2Pad(bulan)}`,
    identitas: f2Identitas || {},
    baris,
  };
}

function f2Render() {
  const root = $('#f2-root');
  if (!root) return;
  const { bulan, tahun } = f2Bagian(f2Periode);
  const status = f2Tersimpan ? `Tersimpan untuk ${f2BulanNama(bulan)} ${tahun}` : `Belum disimpan — dihitung untuk ${f2BulanNama(bulan)} ${tahun}`;
  root.innerHTML = `
    <article class="rounded-xl bg-white p-4 space-y-3">
      <div class="flex flex-wrap items-end gap-2">
        <div class="mr-auto">
          <h2 class="font-extrabold text-lg">Daftar 1 — F2 Identitas Pegawai</h2>
          <p class="text-xs text-ink/60 mt-0.5">${esc(status)}</p>
        </div>
        <label class="text-sm font-semibold">Bulan
          <input id="f2-periode" type="month" value="${esc(f2Periode)}" class="ml-1 rounded-lg border border-ink/20 px-3 py-1.5 text-sm font-normal">
        </label>
        <button id="f2-hitung" class="rounded-lg border border-hijau text-hijau text-sm font-semibold px-3 py-2 hover:bg-hijau hover:text-white">Hitung ulang</button>
        <button id="f2-simpan" class="rounded-lg bg-hijau text-white text-sm font-semibold px-4 py-2 hover:bg-ink">Simpan</button>
        <button id="f2-cetak" class="rounded-lg border border-hijau text-hijau text-sm font-semibold px-4 py-2 hover:bg-hijau hover:text-white">Cetak (F4)</button>
        <button id="f2-pdf" class="rounded-lg bg-hijau text-white text-sm font-semibold px-4 py-2 hover:bg-ink">Unduh PDF (F4)</button>
        <button id="f2-excel" class="rounded-lg border border-hijau text-hijau text-sm font-semibold px-4 py-2 hover:bg-hijau hover:text-white">Unduh Excel</button>
      </div>
    </article>
    <div class="f2-wrap rounded-xl bg-white p-2">
      ${f2HtmlPreview(f2Laporan)}
    </div>`;
  $('#f2-periode').onchange = (e) => {
    f2Periode = e.target.value || f2PeriodeKini();
    muatF2();
  };
  $('#f2-hitung').onclick = async () => {
    await f2MuatTanggalTerakhir();
    f2Laporan = f2Hitung();
    f2Tersimpan = false;
    f2Render();
  };
  $('#f2-simpan').onclick = f2Simpan;
  $('#f2-cetak').onclick = f2Cetak;
  $('#f2-pdf').onclick = f2UnduhPDF;
  $('#f2-excel').onclick = f2UnduhExcel;
}

function f2IdentRows(id) {
  const kiri = [
    ['1. Nomor Statistik Sekolah (NSS)', id.nss],
    ['2. Nama Sekolah Dasar', id.nama_sekolah],
    ['3. Status Sekolah Dasar', id.status_sekolah],
    ['4. Akreditasi', id.akreditasi],
    ['5. Yayasan Pengelola', id.yayasan],
    ['6. No. Izin Operasional', id.izin_operasional],
    ['7. Tahun Berdiri', id.tahun_berdiri],
  ];
  const kanan = [
    ['Alamat', id.alamat],
    ['Nomor Telepon', id.telepon],
    ['Desa', id.desa],
    ['Kecamatan', id.kecamatan],
    ['Kabupaten', id.kabupaten],
    ['Provinsi', id.provinsi],
    ['E-mail', id.email],
  ];
  return { kiri, kanan };
}

function f2TableHTML(L) {
  return `
    <table class="f2-table">
      <colgroup>
        <col style="width:24px"><col style="width:205px"><col style="width:118px">
        <col style="width:38px"><col style="width:112px"><col style="width:42px">
        <col style="width:30px"><col style="width:30px"><col style="width:32px">
        <col style="width:38px"><col style="width:52px"><col style="width:28px">
        <col style="width:58px"><col style="width:58px"><col style="width:38px">
        <col style="width:68px"><col style="width:30px"><col style="width:64px">
        <col style="width:48px">
      </colgroup>
      <thead>
        <tr>
          <th rowspan="2">No</th><th rowspan="2">Nama</th><th rowspan="2">NIP</th><th rowspan="2">Jenis<br>Kelamin</th>
          <th rowspan="2">Tempat / Tanggal Lahir</th><th rowspan="2">Agama</th>
          <th colspan="3">Status Pegawai</th><th rowspan="2">Gol.</th><th rowspan="2">Status<br>Perkawinan</th>
          <th rowspan="2">Jml<br>Anak</th><th rowspan="2">Masa Kerja</th><th rowspan="2">TMT di TK ini</th>
          <th colspan="3">Ijazah</th><th rowspan="2">Tugas<br>Mengajar di<br>Kelas</th><th rowspan="2">Jam /<br>Minggu</th>
        </tr>
        <tr>
          <th>Tetap</th><th>Tidak<br>Tetap</th><th>Non PNS</th>
          <th>Program</th><th>Jurusan</th><th>Thn<br>Lulus</th>
        </tr>
      </thead>
      <tbody>
        ${(L.baris || []).map((r, i) => `
          <tr>
            <td>${i + 1}</td><td class="f2-left">${esc(r.nama)}</td><td>${esc(r.nip)}</td><td>${esc(r.jk)}</td>
            <td>${esc(r.ttl)}</td><td>${esc(r.agama)}</td><td>${esc(r.tetap)}</td><td>${esc(r.tidak_tetap)}</td><td>${esc(r.non_pns)}</td>
            <td>${esc(r.gol)}</td><td>${esc(r.perkawinan)}</td><td>${esc(r.anak)}</td><td>${esc(r.masa_kerja)}</td><td>${esc(r.tmt)}</td>
            <td>${esc(r.program)}</td><td>${esc(r.jurusan)}</td><td>${esc(r.tahun_lulus)}</td><td>${esc(r.tugas)}</td><td>${esc(r.jam)}</td>
          </tr>`).join('') || '<tr><td colspan="19" class="f2-empty">Belum ada data pegawai.</td></tr>'}
      </tbody>
    </table>`;
}

function f2HtmlPreview(L) {
  const { bulan, tahun } = f2Bagian(f2Periode);
  const id = L.identitas || {};
  const ident = f2IdentRows(id);
  const kiri = ident.kiri.map(([label, value]) =>
    `<div class="f2-id-row"><span>${esc(label)}</span><span>:</span><span>${esc(value || '')}</span></div>`).join('');
  const kanan = ident.kanan.map(([label, value]) =>
    `<div class="f2-id-row"><span>${esc(label)}</span><span>:</span><span>${esc(value || '')}</span></div>`).join('');
  return `
    <div class="f2-paper">
      <div class="f2-head">
        <div class="f2-box">NPSN : ${esc(id.npsn || '')}</div>
        <div class="f2-title"><b>LAPORAN BULANAN</b><div>BULAN ${esc(f2BulanNama(bulan).toUpperCase())} ${tahun} TAHUN ${tahun}</div></div>
        <div class="f2-box">Format 2 SD</div>
      </div>
      <p class="f2-sec">A. IDENTITAS SEKOLAH</p>
      <div class="f2-ident"><div>${kiri}</div><div>${kanan}</div></div>
      <p class="f2-sec">B. IDENTITAS KEPALA SEKOLAH, GURU, DAN PEGAWAI</p>
      <div class="f2-table-wrap">${f2TableHTML(L)}</div>
      ${f2TTDHTML(id)}
    </div>`;
}

function f2TTDHTML(id) {
  const { bulan, tahun } = f2Bagian(f2Periode);
  const tanggal = f2TanggalTerakhir || f2TanggalDefault(bulan, tahun);
  return `
    <div class="f2-ttd">
      <div>
        <div>Mengetahui :</div>
        <div>Pengawas PAUD/SD</div>
        <div class="f2-baris-tengah">${esc(id.kecamatan || '')}</div>
        <div class="f2-nama">${esc(id.pengawas_nama || '')}</div>
        <div class="f2-nip">NIP. ${esc(id.pengawas_nip || '')}</div>
      </div>
      <div>
        <div>${esc(id.kecamatan || '')}, ${esc(f2TanggalID(tanggal))}</div>
        <div class="f2-baris-tengah" aria-hidden="true"></div>
        <div class="f2-baris-tengah">Kepala ${esc(id.nama_sekolah || '')}</div>
        <div class="f2-nama">${esc(id.kepsek_nama || '')}</div>
        <div class="f2-nip">NIP. ${esc(id.kepsek_nip || '')}</div>
      </div>
    </div>`;
}

async function f2Simpan() {
  if (!f2Laporan) return;
  const { bulan, tahun } = f2Bagian(f2Periode);
  const btn = $('#f2-simpan');
  if (btn) btn.disabled = true;
  const { error } = await sb.from('laporan_bulanan').upsert({
    format: 'F2', bulan, tahun, data: f2Laporan,
  }, { onConflict: 'format,bulan,tahun' });
  if (btn) btn.disabled = false;
  if (error) { console.error('Gagal menyimpan F2:', error); return alert('Gagal menyimpan F2. Coba lagi atau hubungi admin.'); }
  f2Tersimpan = true;
  f2Render();
  alert(`Laporan F2 ${f2BulanNama(bulan)} ${tahun} tersimpan.`);
}

function f2HtmlCetak(L) {
  const { bulan, tahun } = f2Bagian(f2Periode);
  const id = L.identitas || {};
  const ident = f2IdentRows(id);
  const idRow = (label, value) => `<div class="idrow"><span>${esc(label)}</span><span>:</span><span>${esc(value || '')}</span></div>`;
  const kiri = ident.kiri.map(([l, v]) => idRow(l, v)).join('');
  const kanan = ident.kanan.map(([l, v]) => idRow(l, v)).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
    <title>F2 Laporan Bulanan ${esc(f2BulanNama(bulan))} ${tahun}</title>
    <style>
      @page { size: 330mm 215mm; margin: 0; }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; }
      body { font-family: 'Times New Roman', serif; font-size: 7pt; color: #000; }
      .page { width: 330mm; height: 215mm; min-height: 215mm; padding: 8mm 8mm 5mm; }
      .head { display: flex; justify-content: space-between; align-items: center; }
      .box { border: 1.5px solid #000; padding: 2mm 3mm; font-weight: 700; white-space: nowrap; }
      .title { text-align: center; font-size: 10pt; font-weight: 700; line-height: 1.2; }
      .title b { font-size: 14pt; }
      .sec { font-weight: 700; margin: 1.5mm 0 .5mm; }
      .ident { display: flex; gap: 12mm; }
      .ident > div { flex: 1; }
      .idrow { display: grid; grid-template-columns: 58mm 3mm 1fr; height: 5mm; line-height: 5mm; font-size: 9pt; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      th, td { border: 1px solid #000; padding: .25mm; text-align: center; vertical-align: middle; font-size: 7pt; }
      td:nth-child(2) { text-align: left; }
      td:nth-child(5) { text-align: left; }
      td:nth-child(2), td:nth-child(5) { padding-left: 1.5mm; }
      tbody tr { height: 6.1mm; }
      thead tr:first-child { height: 7mm; }
      thead tr:nth-child(2) { height: 5mm; }
      th { background: #eef3f1; font-weight: 700; }
      .table { margin-top: 1mm; }
      .table th:nth-child(10), .table td:nth-child(10) { width: 10mm; }
      .table th:nth-child(19), .table td:nth-child(19) { width: 16mm; }
      .table th:nth-child(16), .table td:nth-child(16) { width: 34mm; }
      .ttd { display: flex; justify-content: space-between; margin-top: 8mm; font-size: 7.5pt; }
      .ttd > div { width: 45%; text-align: center; }
      .ttd .nama { margin-top: 12mm; font-weight: 700; text-decoration: underline; }
      .f2-ttd { display: flex; justify-content: space-between; height: 38mm; margin-top: 5mm; font-size: 7.5pt; }
      .f2-ttd > div { position: relative; width: 45%; height: 38mm; text-align: center; }
      .f2-nama { position: absolute; top: 26mm; left: 0; right: 0;
        font-weight: 700; text-decoration: underline; }
      .f2-nip { position: absolute; top: 30mm; left: 0; right: 0; }
      .f2-baris-tengah { height: 4mm; line-height: 4mm; }
    </style></head><body><div class="page">
      <div class="head">
        <div class="box">NPSN : ${esc(id.npsn || '')}</div>
        <div class="title"><b>LAPORAN BULANAN</b><div>BULAN ${esc(f2BulanNama(bulan).toUpperCase())} ${tahun} TAHUN ${tahun}</div></div>
        <div class="box">Format 2 SD</div>
      </div>
      <div class="sec">A. IDENTITAS SEKOLAH</div>
      <div class="ident"><div>${kiri}</div><div>${kanan}</div></div>
      <div class="sec">B. IDENTITAS KEPALA SEKOLAH, GURU, DAN PEGAWAI</div>
      <div class="table">${f2TableHTML(L)}</div>
      ${f2TTDHTML(id)}
    </div></body></html>`;
}

function f2Cetak() {
  if (!f2Laporan) return;
  const w = window.open('', '_blank');
  const html = f2HtmlCetak(f2Laporan);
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

async function f2UnduhPDF() {
  if (!f2Laporan) return;
  const jsPDF = window.jspdf && window.jspdf.jsPDF;
  if (!jsPDF) return alert('Pustaka PDF belum termuat.');
  const { bulan, tahun } = f2Bagian(f2Periode);
  const pdf = new jsPDF({ unit: 'mm', format: [330, 215], orientation: 'landscape', compress: true });
  if (typeof pdf.autoTable !== 'function') return alert('Plugin tabel PDF belum termuat.');
  const L = f2Laporan;
  const id = L.identitas || {};

  pdf.setFont('times', 'normal');
  pdf.setFontSize(7);
  pdf.rect(9, 10, 58, 9);
  pdf.text(`NPSN : ${id.npsn || ''}`, 11, 15);
  pdf.setFont('times', 'bold');
  pdf.setFontSize(13);
  pdf.text('LAPORAN BULANAN', 165, 12, { align: 'center' });
  pdf.setFontSize(8);
  pdf.text(`BULAN ${f2BulanNama(bulan).toUpperCase()} ${tahun} TAHUN ${tahun}`, 165, 17, { align: 'center' });
  pdf.rect(263, 10, 58, 9);
  pdf.setFontSize(7);
  pdf.text('Format 2 SD', 265, 15);

  pdf.setFontSize(8);
  pdf.text('A. IDENTITAS SEKOLAH', 9, 27);
  pdf.setFont('times', 'normal');
  pdf.setFontSize(6.5);
  const ident = f2IdentRows(id);
  ident.kiri.forEach((r, i) => {
    pdf.setFontSize(8);
    pdf.text(r[0], 9, 31 + i * 3.5);
    pdf.text(':', 69, 31 + i * 3.5);
    pdf.text(String(r[1] || ''), 72, 31 + i * 3.5);
  });
  ident.kanan.forEach((r, i) => {
    pdf.setFontSize(8);
    pdf.text(r[0], 170, 31 + i * 3.5);
    pdf.text(':', 194, 31 + i * 3.5);
    pdf.text(String(r[1] || ''), 197, 31 + i * 3.5);
  });

  pdf.setFont('times', 'bold');
  pdf.setFontSize(8);
  pdf.text('B. IDENTITAS KEPALA SEKOLAH, GURU, DAN PEGAWAI', 9, 57);
  const body = (L.baris || []).map((r, i) => [
    i + 1, r.nama, r.nip, r.jk, r.ttl, r.agama, r.tetap, r.tidak_tetap, r.non_pns,
    r.gol, r.perkawinan, r.anak, r.masa_kerja, r.tmt, r.program, r.jurusan, r.tahun_lulus, r.tugas, r.jam,
  ]);
  pdf.autoTable({
    startY: 58,
    margin: { left: 9, right: 9 },
    tableWidth: 312,
    theme: 'grid',
    head: [[
      { content: 'No', rowSpan: 2 }, { content: 'Nama', rowSpan: 2 }, { content: 'NIP', rowSpan: 2 },
      { content: 'Jenis Kelamin', rowSpan: 2 }, { content: 'Tempat / Tanggal Lahir', rowSpan: 2 },
      { content: 'Agama', rowSpan: 2 }, { content: 'Status Pegawai', colSpan: 3 },
      { content: 'Gol.', rowSpan: 2 }, { content: 'Status Perkawinan', rowSpan: 2 },
      { content: 'Jml Anak', rowSpan: 2 }, { content: 'Masa Kerja', rowSpan: 2 },
      { content: 'TMT di TK ini', rowSpan: 2 }, { content: 'Ijazah', colSpan: 3 },
      { content: 'Tugas Mengajar di Kelas', rowSpan: 2 }, { content: 'Jam / Minggu', rowSpan: 2 },
    ], [
      'Tetap', 'Tidak Tetap', 'Non PNS', 'Program', 'Jurusan', 'Thn Lulus',
    ]],
    body,
    styles: { font: 'times', fontSize: 6.4, lineWidth: 0.2, lineColor: [0, 0, 0], textColor: [0, 0, 0], halign: 'center', valign: 'middle', cellPadding: 0.08, minCellHeight: 5.8, overflow: 'linebreak' },
    headStyles: { fillColor: [238, 243, 241], fontStyle: 'bold', halign: 'center', valign: 'middle' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' }, 1: { cellWidth: 46, halign: 'left' }, 2: { cellWidth: 38, halign: 'center' }, 3: { cellWidth: 10, halign: 'center' },
      4: { cellWidth: 38, halign: 'left' }, 5: { cellWidth: 12, halign: 'center' }, 6: { cellWidth: 8, halign: 'center' }, 7: { cellWidth: 8, halign: 'center' },
      8: { cellWidth: 8, halign: 'center' }, 9: { cellWidth: 10, halign: 'center' }, 10: { cellWidth: 15, halign: 'center' }, 11: { cellWidth: 7, halign: 'center' },
      12: { cellWidth: 17, halign: 'center' }, 13: { cellWidth: 17, halign: 'center' }, 14: { cellWidth: 10, halign: 'center' }, 15: { cellWidth: 18, halign: 'center' },
      16: { cellWidth: 8, halign: 'center' }, 17: { cellWidth: 18, halign: 'center' }, 18: { cellWidth: 16, halign: 'center' },
    },
  });

  const y = 160;
  pdf.setFont('times', 'normal');
  pdf.setFontSize(7);
  pdf.text('Mengetahui :', 70, y, { align: 'center' });
  pdf.text('Pengawas PAUD/SD', 70, y + 3, { align: 'center' });
  pdf.text(id.kecamatan || '', 70, y + 6, { align: 'center' });
  pdf.setFont('times', 'bold');
  pdf.text(id.pengawas_nama || '', 70, y + 28, { align: 'center' });
  pdf.setFont('times', 'normal');
  pdf.text(`NIP. ${id.pengawas_nip || ''}`, 70, y + 32, { align: 'center' });
  pdf.text(`${id.kecamatan || ''}, ${f2TanggalID(f2TanggalTerakhir || f2TanggalDefault(bulan, tahun))}`, 257, y, { align: 'center' });
  pdf.text(`Kepala ${id.nama_sekolah || ''}`, 257, y + 6, { align: 'center' });
  pdf.setFont('times', 'bold');
  pdf.text(id.kepsek_nama || '', 257, y + 28, { align: 'center' });
  pdf.setFont('times', 'normal');
  pdf.text(`NIP. ${id.kepsek_nip || ''}`, 257, y + 32, { align: 'center' });
  pdf.save(`Laporan-Bulanan-F2-${f2BulanNama(bulan)}-${tahun}.pdf`);
}

async function f2UnduhExcel() {
  if (!f2Laporan) return;
  let X;
  try { X = await muatXlsx(); } catch (e) { return alert(galatXlsx(e)); }
  const { bulan, tahun } = f2Bagian(f2Periode);
  const id = f2Laporan.identitas || {};
  const aoa = [];
  aoa.push([`NPSN : ${id.npsn || ''}`, '', '', '', 'LAPORAN BULANAN', '', '', '', 'Format 2 SD']);
  aoa.push(['', '', '', '', `BULAN ${f2BulanNama(bulan).toUpperCase()} ${tahun} TAHUN ${tahun}`]);
  aoa.push([]);
  aoa.push(['A. IDENTITAS SEKOLAH']);
  const ident = f2IdentRows(id);
  for (let i = 0; i < 7; i++) {
    aoa.push([ident.kiri[i]?.[0] || '', ident.kiri[i]?.[1] || '', '', ident.kanan[i]?.[0] || '', ident.kanan[i]?.[1] || '']);
  }
  aoa.push([], ['B. IDENTITAS KEPALA SEKOLAH, GURU, DAN PEGAWAI']);
  aoa.push(['No', 'Nama', 'NIP', 'Jenis Kelamin', 'Tempat / Tanggal Lahir', 'Agama', 'Tetap', 'Tidak Tetap', 'Non PNS', 'Gol.', 'Status Perkawinan', 'Jml Anak', 'Masa Kerja', 'TMT di TK ini', 'Program', 'Jurusan', 'Thn Lulus', 'Tugas Mengajar di Kelas', 'Jam / Minggu']);
  (f2Laporan.baris || []).forEach((r, i) => aoa.push([
    i + 1, r.nama, r.nip, r.jk, r.ttl, r.agama, r.tetap, r.tidak_tetap, r.non_pns,
    r.gol, r.perkawinan, r.anak, r.masa_kerja, r.tmt, r.program, r.jurusan, r.tahun_lulus, r.tugas, r.jam,
  ]));
  aoa.push([], ['Mengetahui :', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', `Kepala ${id.nama_sekolah || ''}`]);
  aoa.push(['Pengawas PAUD/SD', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
  aoa.push([id.kecamatan || '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
  aoa.push([], [id.pengawas_nama || '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', id.kepsek_nama || '']);
  aoa.push([`NIP. ${id.pengawas_nip || ''}`, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', `NIP. ${id.kepsek_nip || ''}`]);
  const ws = X.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 5 }, { wch: 28 }, { wch: 21 }, { wch: 12 }, { wch: 25 }, { wch: 12 }, ...Array(13).fill({ wch: 9 })];
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, ws, 'F2');
  X.writeFile(wb, `Laporan-Bulanan-F2-${f2BulanNama(bulan)}-${tahun}.xlsx`);
}
