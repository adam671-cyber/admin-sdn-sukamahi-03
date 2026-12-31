/* ==================== pekerjaan-bulanan.js ==================== */
/* Menu "Daftar Pekerjaan Bulanan" (OB / Petugas Kebersihan).
   Akses: admin aktif + pegawai aktif bernama "Damah" (ditegakkan juga di RLS
   lewat fungsi public.boleh_pekerjaan_bulanan() pada migrasi 026).
   Centang per pekerjaan per tanggal disimpan di tabel pekerjaan_bulanan.
   Tanggal merah manual disimpan di tabel pekerjaan_bulanan_libur — terpisah
   total dari absensi_libur (absensi siswa) maupun absensi_libur_pegawai
   (absensi pegawai/guru).
   Sabtu-Minggu + libur nasional tetap otomatis dari kalender. */

const PB_JOBS = [
  'Membuka dan mengunci Pintu dan Gerbang',
  'Menyapu Koridor dan Halaman Sekolah',
  'Membersihkan WC / Toilet',
  'Membersihkan Kaca',
  'Mencuci Piring dan Peralatan Kantor',
  'Menyediakan Air Minum untuk Tamu',
  'Membuang Sampah',
  'Memonitor Penampungan Air',
  'Merawat Taman'
];
const PB_TABLE = 'pekerjaan_bulanan';
const PB_LIBUR_TABLE = 'pekerjaan_bulanan_libur';
const PB_NAMA_PEGAWAI = 'DAMAH';
const PB_KEPSEK_DEF = { nama: 'KASWIN KARTAWIJAYA, M.Pd', nip: '19720506 199903 1 007' };

let pbBulan = '';
let pbCentang = new Set();
let pbLiburManual = new Map();
let pbLiburNasional = new Map();
let pbIdentitas = null;
let pbSibuk = new Set();
let pbGalatTabel = null;
let pbDataSiap = true;
let pbMuatToken = 0;
const pbLiburNasionalCache = new Map();

const pbBulanIni = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }).slice(0, 7);
const pbHariIni = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
/* Cutoff centang: bulan lampau = seluruh bulan; bulan berjalan = s.d. hari ini;
   bulan mendatang = tidak ada yang bisa diisi. */
function pbCutoff(bln) {
  if (bln > pbBulanIni()) return null;
  if (bln < pbBulanIni()) return tglKey(bln, hariDiBulan(bln));
  return pbHariIni();
}
const pbTabelBelumAda = (e) => !!e && (
  e.code === '42P01' || e.code === 'PGRST205' ||
  /does not exist|schema cache|Could not find the table/i.test(e.message || '')
);
const pbFormatNip = (n) => {
  const asli = String(n || '').trim();
  const d = asli.replace(/\D/g, '');
  return d.length === 18 ? `${d.slice(0, 8)} ${d.slice(8, 14)} ${d[14]} ${d.slice(15)}` : asli;
};
const pbPesanTabel = (e) => {
  if (e && pbTabelBelumAda(e)) {
    return 'Tabel menu Daftar Pekerjaan Bulanan belum ada. Jalankan migrasi 026_pekerjaan_bulanan.sql di Supabase SQL Editor lebih dulu.';
  }
  if (e && (e.code === '42501' || /row-level security|permission denied|akses ditolak/i.test(e.message || ''))) {
    return 'Akses ditolak. Menu ini hanya untuk admin aktif dan pegawai aktif bernama Damah.';
  }
  return 'Gagal memuat atau menyimpan data Daftar Pekerjaan Bulanan. Coba lagi atau hubungi admin.';
};

/* ---------- Tanggal merah KHUSUS menu ini ---------- */
const pbHariLibur = (tgl) => {
  if (pbLiburManual.has(tgl)) return true;
  if (pbLiburNasional.has(tgl)) return true;
  const wd = new Date(tgl + 'T00:00:00').getDay();
  return wd === 0 || wd === 6;
};
const pbLabelLibur = (tgl) => {
  if (pbLiburManual.has(tgl)) return pbLiburManual.get(tgl);
  if (pbLiburNasional.has(tgl)) return pbLiburNasional.get(tgl);
  const wd = new Date(tgl + 'T00:00:00').getDay();
  if (wd === 0) return 'Hari Minggu';
  if (wd === 6) return 'Hari Sabtu';
  return '';
};

async function pbLiburNasionalTahun(tahun) {
  if (pbLiburNasionalCache.has(tahun)) return pbLiburNasionalCache.get(tahun);
  const janji = (async () => {
    const m = new Map();
    try {
      const r = await fetch(`https://date.nager.at/api/v3/publicholidays/${tahun}/ID`);
      if (r.ok) {
        (await r.json()).forEach((h) => {
          const iso = String(h.date || '').slice(0, 10);
          if (iso) m.set(iso, h.localName || h.name || 'Libur nasional');
        });
      }
    } catch { /* offline: tetap jalan dengan Sabtu-Minggu + tanggal merah manual */ }
    return m;
  })();
  pbLiburNasionalCache.set(tahun, janji);
  return janji;
}

function pbMeta() {
  const [y, m] = pbBulan.split('-').map(Number);
  const id = pbIdentitas || {};
  const namaSekolah = String(id.nama_sekolah || 'SDN SUKAMAHI 03').trim() || 'SDN SUKAMAHI 03';
  const kec = String(id.kecamatan || 'CIKARANG PUSAT').trim().replace(/^kecamatan\s+/i, '') || 'CIKARANG PUSAT';
  const kepsekNama = String(id.kepsek_nama || PB_KEPSEK_DEF.nama).trim() || PB_KEPSEK_DEF.nama;
  const kepsekNip = pbFormatNip(id.kepsek_nip || PB_KEPSEK_DEF.nip) || PB_KEPSEK_DEF.nip;
  const n = hariDiBulan(pbBulan);
  const tanggalTtd = `${n} ${BULAN_ID[m - 1]} ${y}`;
  return { y, m, n, namaSekolah, kec, kepsekNama, kepsekNip, tanggalTtd };
}

async function pbMuatIdentitas() {
  try {
    const { data, error } = await sb.from('identitas_sekolah')
      .select('nama_sekolah,kecamatan,kepsek_nama,kepsek_nip')
      .eq('id', 1).maybeSingle();
    if (error) throw error;
    if (data) pbIdentitas = data;
  } catch (e) {
    console.warn('Identitas sekolah tidak terbaca untuk Daftar Pekerjaan Bulanan:', e && e.message);
  }
}

/* ---------- Render kerangka halaman ---------- */
function pbRenderShell() {
  const root = $('#pb-root');
  if (!root) return;
  root.innerHTML = `
    <article class="rounded-xl bg-white p-4">
      <div class="flex flex-wrap items-end gap-2">
        <div class="mr-auto">
          <h2 class="font-extrabold text-lg">Daftar Pekerjaan Bulanan</h2>
          <p class="text-xs text-ink/60 mt-0.5">Kontrol pekerjaan OB / Petugas Kebersihan. Klik kotak tanggal sampai hari ini untuk memberi centang, klik lagi untuk menghapus. Tanggal setelah hari ini belum bisa diisi.</p>
        </div>
        <label class="text-sm font-semibold">Bulan
          <input id="pb-bulan" type="month" value="${esc(pbBulan)}"
            class="ml-1 rounded-lg border border-ink/20 px-3 py-1.5 text-sm font-normal"></label>
        <button type="button" data-pb="cetak"
          class="rounded-lg border border-hijau text-hijau text-sm font-semibold px-4 py-2 hover:bg-hijau hover:text-white">Cetak</button>
        <button type="button" data-pb="pdf"
          class="rounded-lg bg-hijau text-white text-sm font-semibold px-4 py-2 hover:bg-ink">Unduh PDF</button>
        <button type="button" data-pb="xlsx"
          class="rounded-lg bg-hijau text-white text-sm font-semibold px-4 py-2 hover:bg-ink">Unduh Excel</button>
      </div>
      <p id="pb-status" class="mt-1 text-xs text-ink/60"></p>
    </article>
    <div id="pb-peringatan"></div>
    <article class="rounded-xl bg-white p-4 min-w-0">
      <div id="pb-tabel"></div>
      <details class="mt-3 text-sm">
        <summary class="cursor-pointer font-semibold">Input tanggal merah (khusus menu ini)</summary>
        <p class="text-xs text-ink/60 mt-1">Tanggal merah di sini terpisah dari Absensi Pegawai &amp; Absensi Siswa. Sabtu-Minggu tidak perlu ditambah karena sudah otomatis merah.</p>
        <div class="mt-2 flex flex-wrap items-end gap-2">
          <label class="text-sm font-semibold">Tanggal
            <input id="pb-m-tanggal" type="date"
              class="ml-1 rounded-lg border border-ink/20 px-3 py-1.5 text-sm font-normal"></label>
          <label class="text-sm font-semibold">Keterangan
            <input id="pb-m-ket" type="text" placeholder="cth: Libur sekolah"
              class="ml-1 rounded-lg border border-ink/20 px-3 py-1.5 text-sm font-normal min-w-[16rem]"></label>
          <button type="button" data-pb="libur-tambah"
            class="rounded-lg bg-hijau text-white text-sm font-semibold px-4 py-2 hover:bg-ink">Tambah</button>
        </div>
        <ul id="pb-m-daftar" class="mt-2 grid gap-1.5 sm:grid-cols-2"></ul>
      </details>
    </article>`;
}

function pbStatus(msg, jenis) {
  const el = $('#pb-status');
  if (!el) return;
  el.textContent = msg || '';
  el.className = 'mt-1 text-xs ' + (jenis === 'ok' ? 'text-hijau font-semibold' : jenis === 'err' ? 'text-red-700' : 'text-ink/60');
}

function pbRenderPeringatan() {
  const el = $('#pb-peringatan');
  if (!el) return;
  if (pbDataSiap) { el.innerHTML = ''; return; }
  el.innerHTML = `<p class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">${esc(pbPesanTabel(pbGalatTabel))}</p>`;
}

/* ---------- Tabel utama ---------- */
function pbRenderTabel() {
  const el = $('#pb-tabel');
  if (!el) return;
  const meta = pbMeta();
  const n = meta.n;
  const cut = pbCutoff(pbBulan);
  const liburHari = (d) => pbHariLibur(tglKey(pbBulan, d));
  const headHari = Array.from({ length: n }, (_, i) => {
    const d = i + 1;
    const libur = liburHari(d);
    return `<th class="pb-hari${libur ? ' pb-merah' : ''}">${d}</th>`;
  }).join('');
  const body = PB_JOBS.map((nama, i) => {
    let hari = '';
    for (let d = 1; d <= n; d++) {
      const tgl = tglKey(pbBulan, d);
      if (pbHariLibur(tgl)) {
        if (i === 0) {
          hari += `<td rowspan="${PB_JOBS.length}" class="pb-merah"><div class="pb-vert">${esc(pbLabelLibur(tgl))}</div></td>`;
        }
        continue;
      }
      const key = (i + 1) + '|' + tgl;
      const cek = pbCentang.has(key);
      const bisa = !!cut && tgl <= cut;
      const label = `Pekerjaan ${esc(nama)}, tanggal ${d} ${BULAN_ID[meta.m - 1]} ${meta.y}`;
      if (bisa) {
        hari += `<td class="pb-sel pb-bisa${cek ? ' pb-cek' : ''}" data-pb-tgl="${tgl}" data-pb-job="${i + 1}" title="Pekerjaan ${i + 1} · ${d} ${BULAN_ID[meta.m - 1]} ${meta.y}" aria-label="${label}">${cek ? '✓' : ''}</td>`;
      } else {
        hari += `<td class="pb-sel pb-kunci${cek ? ' pb-cek' : ''}" title="Belum bisa diisi (setelah hari ini) · ${d} ${BULAN_ID[meta.m - 1]} ${meta.y}" aria-label="${label}, belum bisa diisi" aria-disabled="true">${cek ? '✓' : ''}</td>`;
      }
    }
    return `<tr>
      <td class="pb-no">${i + 1}</td>
      <td class="pb-nama">${esc(nama)}</td>
      ${hari}
      <td></td>
    </tr>`;
  }).join('');

  el.innerHTML = `<div class="pb-wrap"><div class="pb-paper">
    <p class="pb-judul">DAFTAR KONTROL PEKERJAAN BULANAN</p>
    <p class="pb-judul pb-sub">OB / PETUGAS KEBERSIHAN</p>
    <p class="pb-judul pb-sub">${esc(meta.namaSekolah.toUpperCase())} KECAMATAN ${esc(meta.kec.toUpperCase())}</p>
    <div class="pb-info">
      <p class="pb-bulan">BULAN: ${esc(BULAN_ID[meta.m - 1].toUpperCase())}</p>
      <p class="pb-bulan">NAMA: ${esc(PB_NAMA_PEGAWAI)}</p>
    </div>
    <table>
      <colgroup>
        <col style="width:34px"><col style="width:220px">
        ${Array.from({ length: n }, () => '<col>').join('')}
        <col style="width:72px">
      </colgroup>
      <thead>
        <tr>
          <th rowspan="2" class="pb-no">NO</th>
          <th rowspan="2">NAMA PEKERJAAN</th>
          <th colspan="${n}" class="pb-hari">TANGGAL</th>
          <th rowspan="2" class="pb-ket">KET</th>
        </tr>
        <tr>${headHari}</tr>
      </thead>
      <tbody>${body}</tbody>
    </table>
    <div class="pb-ttd">
      <div class="pb-ttd-inner">
        <p>Cikarang Pusat, ${esc(meta.tanggalTtd)}</p>
        <p>Kepala ${esc(meta.namaSekolah.toUpperCase())},</p>
        <p class="pb-ttd-nama">${esc(meta.kepsekNama)}</p>
        <p>NIP. ${esc(meta.kepsekNip)}</p>
      </div>
    </div>
  </div></div>`;

  pbStatus(`${BULAN_ID[meta.m - 1]} ${meta.y} · ${n} hari · merah = Sabtu-Minggu + libur nasional + tanggal merah menu ini · klik kotak tanggal sampai hari ini untuk centang (✓), klik lagi untuk menghapus. Kotak setelah hari ini terkunci.`);
}

function pbRenderManual() {
  const ul = $('#pb-m-daftar');
  if (!ul) return;
  const rows = Array.from(pbLiburManual.entries()).sort(([a], [b]) => (a < b ? -1 : 1));
  ul.innerHTML = rows.length
    ? rows.map(([k, ket]) => `<li class="flex items-center gap-2 rounded-lg border border-ink/10 px-2 py-1.5 text-xs">
        <span class="font-semibold whitespace-nowrap">${esc(k.split('-').reverse().join('/'))}</span>
        <span class="flex-1 truncate">${esc(ket)}</span>
        <button type="button" data-pb="libur-hapus" data-pb-hapus="${esc(k)}" class="text-red-700 hover:underline">Hapus</button>
      </li>`).join('')
    : '<li class="text-xs text-ink/50 sm:col-span-2">Belum ada tanggal merah manual khusus bulan ini.</li>';
}

/* ---------- Muat data bulan terpilih ---------- */
async function pbMuatData() {
  const token = ++pbMuatToken;
  const [y] = pbBulan.split('-').map(Number);
  const akhir = tglKey(pbBulan, hariDiBulan(pbBulan));
  const [cRes, lRes, nasional] = await Promise.all([
    sb.from(PB_TABLE).select('tanggal,pekerjaan')
      .gte('tanggal', pbBulan + '-01').lte('tanggal', akhir),
    sb.from(PB_LIBUR_TABLE).select('tanggal,keterangan')
      .gte('tanggal', pbBulan + '-01').lte('tanggal', akhir).order('tanggal'),
    pbLiburNasionalTahun(y)
  ]);
  if (token !== pbMuatToken) return;

  pbCentang = new Set();
  pbLiburManual = new Map();
  pbLiburNasional = nasional || new Map();
  pbGalatTabel = null;

  if (cRes.error) pbGalatTabel = cRes.error;
  else (cRes.data || []).forEach((r) => {
    pbCentang.add(String(r.pekerjaan) + '|' + String(r.tanggal).slice(0, 10));
  });

  if (lRes.error) pbGalatTabel = pbGalatTabel || lRes.error;
  else (lRes.data || []).forEach((r) => {
    pbLiburManual.set(String(r.tanggal).slice(0, 10), r.keterangan || 'Libur');
  });

  pbDataSiap = !pbGalatTabel;
  pbRenderTabel();
  pbRenderManual();
  pbRenderPeringatan();
}

async function muatPekerjaanBulanan() {
  if (typeof bolehPekerjaanBulanan !== 'function' || !bolehPekerjaanBulanan()) {
    location.hash = '#dashboard';
    return;
  }
  const root = $('#pb-root');
  if (!root) return;
  if (!pbBulan) pbBulan = pbBulanIni();
  pbRenderShell();
  await pbMuatIdentitas();
  await pbMuatData();
}

/* ---------- Klik centang (satu centang per kotak, klik lagi kosong) ---------- */
async function pbKlikSel(td) {
  if (!pbDataSiap) return alert(pbPesanTabel(pbGalatTabel));
  const tgl = td.dataset.pbTgl;
  if (!tgl || tgl > pbHariIni()) return;
  const job = Number(td.dataset.pbJob);
  const key = job + '|' + tgl;
  if (pbSibuk.has(key)) return;

  const sudah = pbCentang.has(key);
  if (sudah) {
    pbCentang.delete(key);
    td.textContent = '';
    td.classList.remove('pb-cek');
  } else {
    pbCentang.add(key);
    td.textContent = '✓';
    td.classList.add('pb-cek');
  }
  pbSibuk.add(key);
  try {
    const { error } = sudah
      ? await sb.from(PB_TABLE).delete().eq('tanggal', tgl).eq('pekerjaan', job)
      : await sb.from(PB_TABLE).upsert({ tanggal: tgl, pekerjaan: job }, { onConflict: 'tanggal,pekerjaan' });
    if (error) throw error;
    pbStatus('Tersimpan otomatis.', 'ok');
  } catch (e) {
    // Kembalikan tampilan bila gagal simpan.
    if (sudah) {
      pbCentang.add(key);
      td.textContent = '✓';
      td.classList.add('pb-cek');
    } else {
      pbCentang.delete(key);
      td.textContent = '';
      td.classList.remove('pb-cek');
    }
    if (pbTabelBelumAda(e)) { pbDataSiap = false; pbGalatTabel = e; pbRenderPeringatan(); }
    else console.error('Gagal menyimpan centang pekerjaan:', e);
    alert(pbPesanTabel(e));
  } finally {
    pbSibuk.delete(key);
  }
}

/* ---------- Tanggal merah manual menu ini ---------- */
async function pbLiburTambah() {
  const elT = $('#pb-m-tanggal'), elK = $('#pb-m-ket');
  if (!elT) return;
  const tanggal = elT.value, ket = (elK.value || '').trim();
  if (!tanggal) return alert('Pilih tanggal dulu.');
  if (!ket) return alert('Isi keterangan tanggal merah.');
  if (tanggal.slice(0, 7) !== pbBulan) {
    return alert('Tanggal di luar bulan yang sedang ditampilkan (' + pbBulan + ').');
  }
  const d = new Date(tanggal + 'T00:00:00');
  if (d.getDay() === 0 || d.getDay() === 6) {
    return alert('Sabtu-Minggu sudah otomatis merah, tidak perlu ditambah.');
  }
  const { error } = await sb.from(PB_LIBUR_TABLE).upsert({ tanggal, keterangan: ket }, { onConflict: 'tanggal' });
  if (error) {
    if (pbTabelBelumAda(error)) { pbDataSiap = false; pbGalatTabel = error; pbRenderPeringatan(); }
    else console.error('Gagal menyimpan tanggal merah pekerjaan bulanan:', error);
    return alert(pbPesanTabel(error));
  }
  elT.value = ''; elK.value = '';
  await pbMuatData();
  pbStatus('Tanggal merah menu ini tersimpan.', 'ok');
}

async function pbLiburHapus(k) {
  if (!k) return;
  if (!confirm('Hapus tanggal merah ' + k.split('-').reverse().join('/') + '?')) return;
  const { error } = await sb.from(PB_LIBUR_TABLE).delete().eq('tanggal', k);
  if (error) {
    if (pbTabelBelumAda(error)) { pbDataSiap = false; pbGalatTabel = error; pbRenderPeringatan(); }
    else console.error('Gagal menghapus tanggal merah pekerjaan bulanan:', error);
    return alert(pbPesanTabel(error));
  }
  await pbMuatData();
  pbStatus('Tanggal merah menu ini dihapus.', 'ok');
}

/* ---------- PDF / Cetak ---------- */
function pbBuatPdf(format) {
  const meta = pbMeta();
  const n = meta.n;
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format, orientation: 'landscape', compress: true });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const ML = 8, MR = 8, MERAH = [255, 0, 0];

  doc.setFont('times', 'bold'); doc.setFontSize(10);
  [
    'DAFTAR KONTROL PEKERJAAN BULANAN',
    'OB / PETUGAS KEBERSIHAN',
    `${meta.namaSekolah.toUpperCase()} KECAMATAN ${meta.kec.toUpperCase()}`
  ].forEach((t, i) => doc.text(t, W / 2, 10 + i * 4.5, { align: 'center' }));
  doc.setFontSize(9);
  doc.text(`BULAN: ${BULAN_ID[meta.m - 1].toUpperCase()}`, ML, 25);
  doc.text(`NAMA: ${PB_NAMA_PEGAWAI}`, W - MR, 25, { align: 'right' });

  const fixNo = 8, fixNama = 68, fixKet = 22;
  const dayW = (W - ML - MR - fixNo - fixNama - fixKet) / n;
  const columnStyles = {
    0: { cellWidth: fixNo },
    1: { cellWidth: fixNama, halign: 'left' },
    [2 + n]: { cellWidth: fixKet }
  };
  for (let i = 0; i < n; i++) columnStyles[2 + i] = { cellWidth: dayW };

  const head = [
    [
      { content: 'NO', rowSpan: 2 },
      { content: 'NAMA PEKERJAAN', rowSpan: 2 },
      { content: 'TANGGAL', colSpan: n },
      { content: 'KET', rowSpan: 2 }
    ],
    Array.from({ length: n }, (_, i) => String(i + 1))
  ];
  const body = PB_JOBS.map((nama, i) => {
    const row = [String(i + 1), nama];
    for (let d = 1; d <= n; d++) row.push('');
    row.push('');
    return row;
  });

  const posisi = new Map();
  let atas = 0;
  doc.autoTable({
    startY: 28, theme: 'grid', head, body, columnStyles, margin: { left: ML, right: MR },
    styles: {
      font: 'helvetica', fontSize: 6.5, cellPadding: 0.8, textColor: 0,
      halign: 'center', valign: 'middle', lineColor: 0, lineWidth: 0.1, minCellHeight: 7.5
    },
    headStyles: { fillColor: [235, 235, 235], textColor: 0, fontStyle: 'bold' },
    didParseCell: (d) => {
      if (d.section === 'head') {
        d.cell.styles.fillColor = [235, 235, 235];
        d.cell.styles.textColor = 0;
        if (d.row.index === 1) {
          const day = d.column.index - 1;
          if (day >= 1 && day <= n && pbHariLibur(tglKey(pbBulan, day))) {
            d.cell.styles.fillColor = MERAH;
            d.cell.styles.textColor = [255, 255, 255];
          }
        }
        return;
      }
      if (d.section === 'body') {
        const day = d.column.index - 1;
        if (day >= 1 && day <= n && pbHariLibur(tglKey(pbBulan, day))) {
          d.cell.styles.fillColor = MERAH;
          d.cell.styles.textColor = [255, 255, 255];
        }
      }
    },
    didDrawCell: (d) => {
      if (d.section !== 'body') return;
      if (d.row.index === 0) {
        posisi.set(d.column.index, { x: d.cell.x, w: d.cell.width });
        atas = d.cell.y;
      }
      const job = d.row.index + 1;
      const day = d.column.index - 1;
      if (job >= 1 && job <= PB_JOBS.length && day >= 1 && day <= n) {
        const tgl = tglKey(pbBulan, day);
        if (!pbHariLibur(tgl) && pbCentang.has(job + '|' + tgl)) {
          const cx = d.cell.x + d.cell.width / 2;
          const cy = d.cell.y + d.cell.height / 2;
          doc.setDrawColor(0, 0, 0);
          doc.setLineWidth(0.35);
          doc.line(cx - 1.0, cy, cx - 0.25, cy + 0.75);
          doc.line(cx - 0.25, cy + 0.75, cx + 1.1, cy - 0.85);
        }
      }
    }
  });

  const bawah = doc.lastAutoTable.finalY;
  if (doc.getNumberOfPages() === 1) {
    for (let d = 1; d <= n; d++) {
      const tgl = tglKey(pbBulan, d);
      if (!pbHariLibur(tgl)) continue;
      const p = posisi.get(1 + d);
      if (!p) continue;
      const label = pbLabelLibur(tgl) || 'Libur';
      doc.setFillColor(...MERAH);
      doc.rect(p.x, atas, p.w, bawah - atas, 'F');
      doc.setDrawColor(0); doc.setLineWidth(0.1);
      doc.line(p.x, atas, p.x, bawah);
      doc.line(p.x + p.w, atas, p.x + p.w, bawah);
      const fs = label.length > 26 ? 4 : label.length > 18 ? 4.8 : 5.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(fs);
      doc.setTextColor(255, 255, 255);
      doc.text(label, p.x + p.w / 2 + 0.7, (atas + bawah) / 2 + doc.getTextWidth(label) / 2, { angle: 90 });
    }
    doc.setTextColor(0);
  }

  let yy = bawah + 6;
  if (yy + 34 > H) { doc.addPage(); yy = 16; }
  const tx = W - MR - 75;
  doc.setFont('times', 'normal'); doc.setFontSize(9); doc.setTextColor(0);
  doc.text(`Cikarang Pusat, ${meta.tanggalTtd}`, tx, yy);
  doc.text(`Kepala ${meta.namaSekolah.toUpperCase()},`, tx, yy + 4.5);
  doc.setFont('times', 'bold');
  doc.text(meta.kepsekNama, tx, yy + 20.5);
  const wn = doc.getTextWidth(meta.kepsekNama);
  doc.setDrawColor(0); doc.setLineWidth(0.2);
  doc.line(tx, yy + 21.2, tx + wn, yy + 21.2);
  doc.setFont('times', 'normal');
  doc.text('NIP. ' + meta.kepsekNip, tx, yy + 25);
  return { doc, meta };
}

function pbUnduhPdf() {
  const { doc } = pbBuatPdf('a4');
  doc.save('Daftar-Pekerjaan-Bulanan-' + pbBulan + '.pdf');
}
function pbCetak() {
  const { doc } = pbBuatPdf([215, 330]);
  doc.autoPrint();
  if (!window.open(doc.output('bloburl'), '_blank')) {
    alert('Pop-up diblokir browser. Izinkan pop-up untuk halaman ini, lalu coba lagi.');
  }
}

/* ---------- Excel ---------- */
async function pbUnduhExcel() {
  try {
    const X = await muatXlsx();
    const meta = pbMeta();
    const n = meta.n;
    const lastCol = 2 + n;
    const rows = [];
    rows[0] = ['DAFTAR KONTROL PEKERJAAN BULANAN'];
    rows[1] = ['OB / PETUGAS KEBERSIHAN'];
    rows[2] = [`${meta.namaSekolah.toUpperCase()} KECAMATAN ${meta.kec.toUpperCase()}`];
    rows[3] = [`BULAN: ${BULAN_ID[meta.m - 1].toUpperCase()}`];
    rows[3][lastCol] = `NAMA: ${PB_NAMA_PEGAWAI}`;
    rows[4] = [];
    rows[5] = ['NO', 'NAMA PEKERJAAN'];
    rows[5][2] = 'TANGGAL';
    rows[5][lastCol] = 'KET';
    rows[6] = ['', '', ...Array.from({ length: n }, (_, i) => String(i + 1)), ''];
    PB_JOBS.forEach((nama, i) => {
      const row = [i + 1, nama];
      for (let d = 1; d <= n; d++) {
        const tgl = tglKey(pbBulan, d);
        row.push(pbHariLibur(tgl) ? '' : (pbCentang.has((i + 1) + '|' + tgl) ? '✓' : ''));
      }
      row.push('');
      rows[7 + i] = row;
    });
    const sigRow = 7 + PB_JOBS.length + 1;
    const sigCol = Math.max(2, lastCol - 5);
    const setCell = (r, c, v) => {
      if (!rows[r]) rows[r] = Array(lastCol + 1).fill('');
      while (rows[r].length <= lastCol) rows[r].push('');
      rows[r][c] = v;
    };
    setCell(sigRow, sigCol, `Cikarang Pusat, ${meta.tanggalTtd}`);
    setCell(sigRow + 1, sigCol, `Kepala ${meta.namaSekolah.toUpperCase()},`);
    setCell(sigRow + 4, sigCol, meta.kepsekNama);
    setCell(sigRow + 5, sigCol, 'NIP. ' + meta.kepsekNip);
    for (let r = 0; r <= sigRow + 6; r++) {
      if (!rows[r]) rows[r] = [];
      while (rows[r].length <= lastCol) rows[r].push('');
    }

    const ws = X.utils.aoa_to_sheet(rows);
    const merges = [];
    [0, 1, 2].forEach((r) => merges.push({ s: { r, c: 0 }, e: { r, c: lastCol } }));
    merges.push({ s: { r: 5, c: 0 }, e: { r: 6, c: 0 } });
    merges.push({ s: { r: 5, c: 1 }, e: { r: 6, c: 1 } });
    merges.push({ s: { r: 5, c: 2 }, e: { r: 5, c: 1 + n } });
    merges.push({ s: { r: 5, c: lastCol }, e: { r: 6, c: lastCol } });
    for (let d = 1; d <= n; d++) {
      const tgl = tglKey(pbBulan, d);
      if (pbHariLibur(tgl)) {
        merges.push({ s: { r: 7, c: 1 + d }, e: { r: 7 + PB_JOBS.length - 1, c: 1 + d } });
      }
    }
    ws['!merges'] = merges;

    const cellStyle = (r, c, s) => {
      const alamat = X.utils.encode_cell({ r, c });
      if (!ws[alamat]) ws[alamat] = { t: 's', v: '' };
      ws[alamat].s = Object.assign({}, ws[alamat].s || {}, s);
    };
    [0, 1, 2, 3].forEach((r) => cellStyle(r, 0, {
      font: { bold: true, sz: r === 0 ? 14 : 11 },
      alignment: { horizontal: r === 3 ? 'left' : 'center', vertical: 'center' }
    }));
    cellStyle(3, lastCol, {
      font: { bold: true, sz: 11 },
      alignment: { horizontal: 'right', vertical: 'center' }
    });
    for (let r = 5; r <= 6; r++) {
      for (let c = 0; c <= lastCol; c++) {
        cellStyle(r, c, {
          font: { bold: true, color: { rgb: '000000' } },
          fill: { fgColor: { rgb: 'EBEBEB' } },
          alignment: { horizontal: 'center', vertical: 'center', wrapText: true }
        });
      }
    }
    for (let i = 0; i < PB_JOBS.length; i++) {
      for (let c = 0; c <= lastCol; c++) {
        const alamat = X.utils.encode_cell({ r: 7 + i, c });
        const ada = ws[alamat];
        if (ada && ada.v === '✓') {
          cellStyle(7 + i, c, { font: { bold: true }, alignment: { horizontal: 'center', vertical: 'center' } });
        } else {
          cellStyle(7 + i, c, { alignment: { horizontal: c === 1 ? 'left' : 'center', vertical: 'center', wrapText: c === 1 } });
        }
      }
    }
    for (let d = 1; d <= n; d++) {
      const tgl = tglKey(pbBulan, d);
      if (!pbHariLibur(tgl)) continue;
      const c = 1 + d;
      const alamat = X.utils.encode_cell({ r: 7, c });
      if (ws[alamat]) { ws[alamat].t = 's'; ws[alamat].v = pbLabelLibur(tgl); }
      const gayaMerah = {
        fill: { fgColor: { rgb: 'DC2626' } },
        font: { bold: true, color: { rgb: 'FFFFFF' } },
        alignment: { horizontal: 'center', vertical: 'center', textRotation: 90, wrapText: true }
      };
      cellStyle(6, c, {
        font: { bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: 'DC2626' } },
        alignment: { horizontal: 'center', vertical: 'center' }
      });
      for (let r = 7; r < 7 + PB_JOBS.length; r++) cellStyle(r, c, gayaMerah);
    }
    cellStyle(sigRow + 4, sigCol, { font: { bold: true }, alignment: { horizontal: 'left' } });
    for (let r = sigRow; r <= sigRow + 5; r++) {
      if (r === sigRow + 4) continue;
      cellStyle(r, sigCol, { alignment: { horizontal: 'left' } });
    }

    ws['!cols'] = [
      { wch: 5 }, { wch: 32 },
      ...Array.from({ length: n }, () => ({ wch: 4 })),
      { wch: 12 }
    ];
    const rowMeta = [{ hpt: 20 }, { hpt: 16 }, { hpt: 16 }, { hpt: 14 }];
    for (let r = 7; r < 7 + PB_JOBS.length; r++) rowMeta[r] = { hpt: 20 };
    ws['!rows'] = rowMeta;

    const wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, ws, 'Pekerjaan Bulanan');
    X.writeFile(wb, 'Daftar-Pekerjaan-Bulanan-' + pbBulan + '.xlsx');
  } catch (e) {
    console.error('Gagal membuat Excel Daftar Pekerjaan Bulanan:', e);
    alert(typeof galatXlsx === 'function' ? galatXlsx(e) : 'Gagal membuat file Excel. Coba lagi.');
  }
}

/* ---------- Event (delegasi, hanya area #pb-root) ---------- */
document.addEventListener('click', (e) => {
  const root = $('#pb-root');
  if (!root || !root.contains(e.target)) return;
  const aksi = e.target.closest('[data-pb]');
  if (aksi) {
    const a = aksi.dataset.pb;
    if (a === 'cetak') pbCetak();
    else if (a === 'pdf') pbUnduhPdf();
    else if (a === 'xlsx') pbUnduhExcel();
    else if (a === 'libur-tambah') pbLiburTambah();
    else if (a === 'libur-hapus') pbLiburHapus(aksi.dataset.pbHapus);
    return;
  }
  const td = e.target.closest('td[data-pb-tgl]');
  if (td) pbKlikSel(td);
});

document.addEventListener('change', (e) => {
  if (e.target && e.target.id === 'pb-bulan') {
    pbBulan = e.target.value || pbBulanIni();
    pbMuatData();
  }
});
