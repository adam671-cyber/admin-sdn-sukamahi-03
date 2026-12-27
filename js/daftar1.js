/* ==================== daftar1.js ==================== */
/* Menu Daftar 1 (khusus admin).
   F1 — Laporan Bulanan: angka dihitung dari Database Siswa (aktif) dan data
   Mutasi Masuk/Keluar pada bulan terpilih. Laporan disimpan per bulan di
   public.laporan_bulanan (migrasi 017) dan bisa dicetak F4 landscape / Excel. */

const F1_GRADES = [
  { n: 1, romawi: 'I', label: 'Kelas I' },
  { n: 2, romawi: 'II', label: 'Kelas II' },
  { n: 3, romawi: 'III', label: 'Kelas III' },
  { n: 4, romawi: 'IV', label: 'Kelas IV' },
  { n: 5, romawi: 'V', label: 'Kelas V' },
  { n: 6, romawi: 'VI', label: 'Kelas VI' },
];
const F1_AGAMA = ['Islam', 'Katolik', 'Protestan', 'Hindu', 'Budha'];
const F1_PEKERJAAN = ['PNS', 'Buruh', 'Pegawai Swasta', 'Wiraswasta', 'Lain-lain'];
const F1_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/* Sumber identitas sekolah dari backend: tabel public.identitas_sekolah
   (migrasi 018). f1Identitas diisi oleh muatF1() sebelum hitung/simpan.
   Nilai di bawah ini hanyalah fallback kosong bila tabel backend belum
   ada atau belum terisi — tidak lagi menyimpan data sekolah. */
const F1_IDENTITAS = {
  npsn: '', nss: '', nama_sekolah: '', status_sekolah: '', akreditasi: '',
  yayasan: '-', izin_operasional: '-', tahun_berdiri: '',
  alamat: '', telepon: '', desa: '', kecamatan: '', kabupaten: '', provinsi: '', email: '',
};
const F1_FOOTER = {
  tempat: '',
  tanggal: '',
  pengawas_nama: '',
  pengawas_nip: '',
  kepsek_nama: '',
  kepsek_nip: '',
};
let f1Identitas = null;   // baris identitas_sekolah terakhir (null = belum ada)

let f1Periode = '';
let f1Laporan = null;
let f1Sumber = null;
let f1Tersimpan = false;
let f1Memuat = false;
let f1Peringatan = '';
let f1AdaKolomPekerjaan = true;
let f1TanggalTerakhir = '';

/* ---------- util ---------- */
const f1Pad = (n) => String(n).padStart(2, '0');
const f1Galat = (e, p) => {
  console.error((p || 'Gagal memuat F1') + ':', e);
  return (p ? p + '.' : 'Gagal memuat F1.') + ' Coba lagi atau hubungi admin.';
};
const f1PeriodeKini = () => {
  const d = new Date();
  return `${d.getFullYear()}-${f1Pad(d.getMonth() + 1)}`;
};
function f1Bagian(periode) {
  const m = String(periode || '').match(/^(\d{4})-(\d{2})$/);
  if (m) return { tahun: Number(m[1]), bulan: Number(m[2]) };
  const d = new Date();
  return { tahun: d.getFullYear(), bulan: d.getMonth() + 1 };
}
const f1BulanNama = (b) => F1_BULAN[b - 1] || '';
function f1TanggalDefault(bulan, tahun) {
  const akhir = new Date(tahun, bulan, 0).getDate();
  return `${tahun}-${f1Pad(bulan)}-${f1Pad(akhir)}`;
}
async function f1CariHariKerjaTerakhir(bulan, tahun) {
  const periode = `${tahun}-${f1Pad(bulan)}`;
  let libur = new Map();
  if (typeof liburBulan === 'function') {
    try { libur = await liburBulan(periode); } catch { libur = new Map(); }
  }
  const akhir = new Date(tahun, bulan, 0).getDate();
  for (let d = akhir; d >= 1; d--) {
    const iso = `${periode}-${f1Pad(d)}`;
    const hari = new Date(iso + 'T00:00:00').getDay();
    if (hari === 0 || hari === 6) continue;
    if (libur instanceof Map && libur.has(iso)) continue;
    return iso;
  }
  return f1TanggalDefault(bulan, tahun);
}
async function f1MuatTanggalTerakhir() {
  const { bulan, tahun } = f1Bagian(f1Periode);
  f1TanggalTerakhir = await f1CariHariKerjaTerakhir(bulan, tahun);
}
function f1TanggalID(iso) {
  const s = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  return new Date(s + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function f1GradeDariKelas(nama) {
  const t = String(nama || '').trim().toUpperCase();
  const d = t.match(/^([1-6])(?![0-9])/);
  if (d) return Number(d[1]);
  const m = t.match(/^(VI|V|IV|III|II|I)(?![A-Z])/);
  return m ? ['', 'I', 'II', 'III', 'IV', 'V', 'VI'].indexOf(m[1]) : 0;
}
function f1RomawiDariKelas(kelas) {
  const t = String(kelas || '').trim().toUpperCase();
  const m = t.match(/^(VI|V|IV|III|II|I)(?![A-Z])/);
  if (m) return m[1];
  const d = t.match(/^([1-6])(?![0-9])/);
  return d ? ['', 'I', 'II', 'III', 'IV', 'V', 'VI'][Number(d[1])] : '';
}
function f1JK(v) {
  const t = String(v || '').trim().toLowerCase();
  if (t.startsWith('l')) return 'L';
  if (t.startsWith('p')) return 'P';
  return '';
}
function f1Agama(v) {
  const t = String(v || '').trim().toLowerCase();
  if (t === 'islam') return 'Islam';
  if (t === 'katolik') return 'Katolik';
  if (['kristen', 'protestan', 'kristen protestan'].includes(t)) return 'Protestan';
  if (t === 'hindu') return 'Hindu';
  if (['buddha', 'budha'].includes(t)) return 'Budha';
  return '';
}
function f1Pekerjaan(v) {
  const t = String(v || '').trim().toLowerCase();
  if (!t) return '';
  if (['pns', 'asn', 'pppk', 'pemerintah', 'pegawai negeri'].includes(t)) return 'PNS';
  if (['buruh', 'buruh pabrik', 'buruh tani', 'buruh harian'].includes(t)) return 'Buruh';
  if (['pegawai swasta', 'swasta', 'karyawan swasta', 'karyawan', 'pegawai'].includes(t)) return 'Pegawai Swasta';
  if (['wiraswasta', 'wirausaha', 'pedagang', 'pengusaha', 'dagang'].includes(t)) return 'Wiraswasta';
  return 'Lain-lain';
}

/* ---------- muat data ---------- */
async function muatF1() {
  const root = $('#f1-root');
  if (!root) return;
  if (!adalahAdmin()) { location.hash = '#dashboard'; return; }
  if (!f1Periode) f1Periode = f1PeriodeKini();
  if (f1Memuat) return;
  f1Memuat = true;
  root.innerHTML = '<p class="p-2 text-sm text-ink/60">Memuat data F1…</p>';
  try {
    const [siswa, kelas, masuk, keluar, identitas] = await Promise.all([
      sAmbilSemua('siswa', 'nis, nama'),
      sb.from('kelas').select('id,nama,urut').order('urut').order('nama'),
      sb.from('mutasi_masuk').select('tanggal_surat,kelas,jenis_kelamin'),
      sb.from('mutasi_keluar').select('tanggal_surat,kelas,jenis_kelamin'),
      sb.from('identitas_sekolah').select('*').eq('id', 1).maybeSingle(),
    ]);
    if (kelas.error) throw kelas.error;
    if (masuk.error) throw masuk.error;
    if (keluar.error) throw keluar.error;
    if (identitas.error) {
      // Tabel identitas_sekolah belum ada (migrasi 018 belum dijalankan):
      // tampilkan peringatan, tetap lanjut dengan nilai kosong.
      if (String(identitas.error.code || '') !== '42P01' &&
          !/identitas_sekolah/i.test(String(identitas.error.message))) {
        throw identitas.error;
      }
    }
    f1Identitas = (identitas && identitas.data) || null;
    f1AdaKolomPekerjaan = !siswa.length || ('pekerjaan_ortu' in siswa[0]);
    f1Sumber = { siswa, kelas: kelas.data || [], masuk: masuk.data || [], keluar: keluar.data || [] };
  } catch (e) {
    f1Memuat = false;
    root.innerHTML = `<p class="p-2 text-sm text-red-700">${esc(f1Galat(e, 'Gagal memuat data F1'))}</p>`;
    return;
  }
  f1Memuat = false;
  await f1MuatPeriode();
}

async function f1MuatPeriode(paksaHitung = false) {
  const { bulan, tahun } = f1Bagian(f1Periode);
  await f1MuatTanggalTerakhir();
  f1Peringatan = '';
  let data = null;
  try {
    const r = await sb.from('laporan_bulanan').select('*')
      .eq('format', 'F1').eq('bulan', bulan).eq('tahun', tahun).maybeSingle();
    if (r.error && r.error.code !== 'PGRST116') throw r.error;
    data = r.data;
  } catch (e) {
    console.error('Gagal membaca laporan tersimpan:', e);
    const pesan = String((e && e.message) || e);
    if (String((e && e.code) || '') === '42P01' || /laporan_bulanan/i.test(pesan)) {
      f1Peringatan = 'Tabel laporan_bulanan belum ada. Jalankan migrasi 017_pekerjaan_ortu_laporan_f1.sql agar laporan bisa disimpan.';
    } else {
      f1Peringatan = 'Gagal membaca laporan tersimpan. Coba muat ulang halaman atau hubungi admin.';
    }
  }
  if (data && !paksaHitung) {
    f1Laporan = f1Normalisasi(data.data, bulan, tahun);
    f1Tersimpan = true;
  } else {
    f1Laporan = f1Hitung(bulan, tahun);
    f1Tersimpan = false;
  }
  f1Render();
}

/* Snapshot laporan lama bisa punya distribusi agama/pekerjaan kosong (semua 0),
   misalnya laporan disimpan sebelum data pekerjaan orang tua diisi. Kalau begitu
   pakai hasil hitung terbaru supaya kolom tidak kembali kosong setelah refresh. */
function f1DistribusiAdaIsi(obj) {
  if (!obj || typeof obj !== 'object') return false;
  return Object.values(obj).some((baris) => {
    if (!baris || typeof baris !== 'object') return Number(baris) > 0;
    return Object.values(baris).some((n) => Number(n) > 0);
  });
}

function f1Normalisasi(data, bulan, tahun) {
  const dasar = f1Hitung(bulan, tahun);
  const d = data && typeof data === 'object' ? data : {};
  const footerTersimpan = d.footer || {};
  const footerBackend = footerDariIdentitas(f1Identitas);
  const agamaTersimpan = f1DistribusiAdaIsi(d.agama);
  const pekerjaanTersimpan = f1DistribusiAdaIsi(d.pekerjaan);
  const tanggalKerja = f1TanggalTerakhir || f1TanggalDefault(bulan, tahun);
  const tanggalAkhirKalender = f1TanggalDefault(bulan, tahun);
  let tanggalTtd = footerTersimpan.tanggal || tanggalKerja;
  if (!footerTersimpan.tanggal || footerTersimpan.tanggal === tanggalAkhirKalender) {
    tanggalTtd = tanggalKerja;
  }
  let tempatTtd = footerTersimpan.tempat || footerBackend.tempat || '';
  if (!tempatTtd || tempatTtd.trim().toLowerCase() === 'bekasi') {
    tempatTtd = footerBackend.tempat || 'Cikarang Pusat';
  }
  return {
    versi: 1,
    periode: `${tahun}-${f1Pad(bulan)}`,
    // Data identitas dan TTD selalu mengambil nilai terbaru dari backend.
    // Hanya tempat/tanggal tetap berasal dari snapshot laporan lama.
    identitas: { ...F1_IDENTITAS, ...(d.identitas || {}), ...(f1Identitas || {}) },
    footer: {
      ...F1_FOOTER,
      tempat: tempatTtd,
      tanggal: tanggalTtd,
      kepsek_nama: footerBackend.kepsek_nama || '',
      kepsek_nip: footerBackend.kepsek_nip || '',
      pengawas_nama: footerBackend.pengawas_nama || '',
      pengawas_nip: footerBackend.pengawas_nip || '',
    },
    baris: d.baris || dasar.baris,
    agama: agamaTersimpan ? d.agama : dasar.agama,
    pekerjaan: pekerjaanTersimpan ? d.pekerjaan : dasar.pekerjaan,
    tanpa_agama: agamaTersimpan ? (d.tanpa_agama ?? dasar.tanpa_agama) : dasar.tanpa_agama,
    tanpa_pekerjaan: pekerjaanTersimpan ? (d.tanpa_pekerjaan ?? dasar.tanpa_pekerjaan) : dasar.tanpa_pekerjaan,
    dihitung_pada: d.dihitung_pada || dasar.dihitung_pada,
  };
}

/* Ambil footer (pengawas/kepsek) dari baris identitas_sekolah backend.
   Tempat default dari kolom kecamatan bila ada. */
function footerDariIdentitas(identitas) {
  if (!identitas || typeof identitas !== 'object') return {};
  const o = {};
  if (identitas.kepsek_nama) o.kepsek_nama = identitas.kepsek_nama;
  if (identitas.kepsek_nip) o.kepsek_nip = identitas.kepsek_nip;
  if (identitas.pengawas_nama) o.pengawas_nama = identitas.pengawas_nama;
  if (identitas.pengawas_nip) o.pengawas_nip = identitas.pengawas_nip;
  if (identitas.kecamatan) o.tempat = identitas.kecamatan;
  return o;
}

/* ---------- hitung ---------- */
function f1Hitung(bulan, tahun) {
  const sumber = f1Sumber || { siswa: [], kelas: [], masuk: [], keluar: [] };
  const prefix = `${tahun}-${f1Pad(bulan)}`;
  const aktif = (sumber.siswa || []).filter((s) => s.status === 'aktif');
  const kelas = sumber.kelas || [];
  const masuk = (sumber.masuk || []).filter((m) => String(m.tanggal_surat || '').slice(0, 7) === prefix);
  const keluar = (sumber.keluar || []).filter((m) => String(m.tanggal_surat || '').slice(0, 7) === prefix);

  const baris = { lalu: {}, masuk: {}, keluar: {}, kini: {} };
  const totalBaris = {
    lalu: { l: 0, p: 0, jml: 0, rb: 0 },
    masuk: { l: 0, p: 0, jml: 0, rb: 0 },
    keluar: { l: 0, p: 0, jml: 0, rb: 0 },
    kini: { l: 0, p: 0, jml: 0, rb: 0 },
  };
  const agama = {};
  const pekerjaan = {};
  const totalAgama = Object.fromEntries(F1_AGAMA.map((a) => [a, 0]));
  const totalPekerjaan = Object.fromEntries(F1_PEKERJAAN.map((p) => [p, 0]));
  let tanpaAgama = 0;
  let tanpaPekerjaan = 0;

  F1_GRADES.forEach((g) => {
    const kls = kelas.filter((k) => f1GradeDariKelas(k.nama) === g.n);
    const ids = new Set(kls.map((k) => String(k.id)));
    const siswaKelas = aktif.filter((s) => ids.has(String(s.kelas_id)));

    const kini = { l: 0, p: 0, jml: siswaKelas.length, rb: kls.length };
    siswaKelas.forEach((s) => {
      const jk = f1JK(s.jenis_kelamin);
      if (jk === 'L') kini.l++;
      else if (jk === 'P') kini.p++;
    });

    const hitungMutasi = (daftar) => {
      const x = { l: 0, p: 0, jml: 0, rb: kls.length };
      daftar.filter((m) => f1RomawiDariKelas(m.kelas) === g.romawi).forEach((m) => {
        const jk = f1JK(m.jenis_kelamin);
        x.jml++;
        if (jk === 'L') x.l++;
        else if (jk === 'P') x.p++;
      });
      return x;
    };
    const masukG = hitungMutasi(masuk);
    const keluarG = hitungMutasi(keluar);
    const lalu = {
      l: Math.max(0, kini.l - masukG.l + keluarG.l),
      p: Math.max(0, kini.p - masukG.p + keluarG.p),
      jml: 0,
      rb: kls.length,
    };
    lalu.jml = lalu.l + lalu.p;

    baris.kini[g.romawi] = kini;
    baris.masuk[g.romawi] = masukG;
    baris.keluar[g.romawi] = keluarG;
    baris.lalu[g.romawi] = lalu;

    ['lalu', 'masuk', 'keluar', 'kini'].forEach((k) => {
      const x = baris[k][g.romawi];
      const t = totalBaris[k];
      t.l += x.l; t.p += x.p; t.jml += x.jml; t.rb += x.rb;
    });

    const a = Object.fromEntries(F1_AGAMA.map((k) => [k, 0]));
    const p = Object.fromEntries(F1_PEKERJAAN.map((k) => [k, 0]));
    siswaKelas.forEach((s) => {
      const ag = f1Agama(s.agama);
      if (ag) a[ag]++; else tanpaAgama++;
      const pk = f1Pekerjaan(s.pekerjaan_ortu);
      if (pk) p[pk]++; else tanpaPekerjaan++;
    });
    agama[g.romawi] = a;
    pekerjaan[g.romawi] = p;
    F1_AGAMA.forEach((k) => { totalAgama[k] += a[k]; });
    F1_PEKERJAAN.forEach((k) => { totalPekerjaan[k] += p[k]; });
  });

  baris.lalu.total = totalBaris.lalu;
  baris.masuk.total = totalBaris.masuk;
  baris.keluar.total = totalBaris.keluar;
  baris.kini.total = totalBaris.kini;
  agama.total = totalAgama;
  pekerjaan.total = totalPekerjaan;

  return {
    versi: 1,
    periode: prefix,
    // Sumber utama: identitas sekolah dari backend (f1Identitas).
    // Fallback ke F1_IDENTITAS (kosong) bila tabel belum ada.
    identitas: { ...F1_IDENTITAS, ...(f1Identitas || {}) },
    footer: { ...F1_FOOTER, ...footerDariIdentitas(f1Identitas), tanggal: f1TanggalTerakhir || f1TanggalDefault(bulan, tahun) },
    baris,
    agama,
    pekerjaan,
    tanpa_agama: tanpaAgama,
    tanpa_pekerjaan: tanpaPekerjaan,
    dihitung_pada: new Date().toISOString(),
  };
}

/* ---------- render layar ---------- */
/* Identitas sekolah (A. IDENTITAS SEKOLAH) diambil dari backend
   tabel identitas_sekolah — tampil read-only di pratinjau F1 agar
   tidak bisa diedit langsung di laporan. Nama/NIP pengawas dan kepsek
   juga read-only dan diambil dari tabel identitas_sekolah. */
const f1IdRow = (label, nilai) =>
  `<div class="f1-id-row"><span>${esc(label)}</span><span>:</span><span>${esc(nilai ?? '')}</span></div>`;

function f1Render() {
  const root = $('#f1-root');
  if (!root || !f1Laporan) return;
  const { bulan, tahun } = f1Bagian(f1Periode);
  const status = f1Tersimpan
    ? `Tersimpan untuk ${f1BulanNama(bulan)} ${tahun}`
    : `Belum disimpan — angka dihitung dari data saat ini (${f1BulanNama(bulan)} ${tahun})`;
  let catatan = '';
  if (!f1AdaKolomPekerjaan && f1Sumber && f1Sumber.siswa.length) {
    catatan += 'Kolom pekerjaan orang tua belum ada di database. Jalankan migrasi 017_pekerjaan_ortu_laporan_f1.sql lalu isi lewat Database Siswa. ';
  }
  if (f1Laporan.tanpa_pekerjaan) {
    catatan += `${f1Laporan.tanpa_pekerjaan} siswa belum diisi pekerjaan orang tua. `;
  }
  if (f1Laporan.tanpa_agama) {
    catatan += `${f1Laporan.tanpa_agama} siswa agamanya kosong atau di luar lima kolom laporan. `;
  }
  if (!f1Identitas) {
    catatan += 'Identitas sekolah belum diisi di backend. Buka menu "Identitas Sekolah" dan isikan data sekolah (NPSN, NSS, dll) serta NIP/nama kepsek & pengawas, lalu Simpan. ';
  }
  root.innerHTML = `
    <article class="rounded-xl bg-white p-4 space-y-3">
      <div class="flex flex-wrap items-end gap-2">
        <div class="mr-auto">
          <h2 class="font-extrabold text-lg">Daftar 1 — F1 Laporan Bulanan</h2>
          <p class="text-xs text-ink/60 mt-0.5">${esc(status)}
            ${f1Identitas ? ` · Identitas dari database (diperbarui ${new Date(f1Identitas.diperbarui || Date.now()).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' })})` : ' · Identitas belum ada di database'}</p>
        </div>
        <label class="text-sm font-semibold">Bulan
          <input id="f1-periode" type="month" value="${esc(f1Periode)}"
            class="ml-1 rounded-lg border border-ink/20 px-3 py-1.5 text-sm font-normal"></label>
        <button id="f1-hitung" title="Hitung ulang dari Database Siswa dan data Mutasi"
          class="${S_TAB_KELAS}">Hitung ulang</button>
        <button id="f1-simpan"
          class="${S_BTN}">Simpan</button>
        <button id="f1-cetak"
          class="${S_TAB_NAIK}">Cetak (F4)</button>
        <button id="f1-unduh-pdf"
          class="${S_BTN_UNG}">Unduh PDF (F4)</button>
        <button id="f1-excel"
          class="${S_BTN_O}">Unduh Excel</button>
      </div>
      ${f1Peringatan ? `<p class="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">${esc(f1Peringatan)}</p>` : ''}
      ${catatan ? `<p class="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">${esc(catatan)}</p>` : ''}
    </article>
    <div class="f1-wrap rounded-xl bg-white p-2">
      ${f1HtmlKertas(f1Laporan)}
    </div>`;

  const periode = $('#f1-periode');
  if (periode) periode.onchange = () => { f1Periode = periode.value || f1PeriodeKini(); f1MuatPeriode(); };
  $('#f1-hitung').onclick = () => f1MuatPeriode(true);
  $('#f1-simpan').onclick = f1Simpan;
  $('#f1-cetak').onclick = f1Cetak;
  $('#f1-unduh-pdf').onclick = f1UnduhPDF;
  $('#f1-excel').onclick = f1UnduhExcel;
  requestAnimationFrame(f1PasSkala);
}

/* Perkecil pratinjau kertas agar seluruh lebar F4 terlihat di layar.
   Pada layar sempit skala dibatasi 0.55 dan sisa lebarnya bisa digeser. */
function f1PasSkala() {
  const wrap = document.querySelector('#f1-root .f1-wrap');
  const paper = wrap && wrap.querySelector('.f1-paper');
  if (!wrap || !paper) return;
  paper.style.zoom = '1';
  const alami = paper.offsetWidth || 1247;
  const tersedia = wrap.clientWidth;
  if (!tersedia) return;
  const skala = Math.min(1, Math.max(0.55, tersedia / alami));
  paper.style.zoom = String(Math.round(skala * 1000) / 1000);
}

addEventListener('resize', () => {
  if (document.querySelector('#view-f1:not(.hidden)')) f1PasSkala();
});

function f1HtmlKertas(L) {
  const { bulan, tahun } = f1Bagian(f1Periode);
  const id = L.identitas;
  const ft = L.footer;

  const kiri = [
    ['1. Nomor Statistik Sekolah (NSS)', id.nss],
    ['2. Nama Sekolah Dasar', id.nama_sekolah],
    ['3. Status Sekolah Dasar', id.status_sekolah],
    ['4. Akreditasi', id.akreditasi],
    ['5. Yayasan Pengelola', id.yayasan],
    ['6. No. Izin Operasional', id.izin_operasional],
    ['7. Tahun Berdiri', id.tahun_berdiri],
  ].map(([label, v]) => f1IdRow(label, v)).join('');

  const kanan = [
    ['Alamat', id.alamat],
    ['Nomor Telepon', id.telepon],
    ['Desa', id.desa],
    ['Kecamatan', id.kecamatan],
    ['Kabupaten', id.kabupaten],
    ['Provinsi', id.provinsi],
    ['E-mail', id.email],
  ].map(([label, v]) => f1IdRow(label, v)).join('');

  return `
    <div class="f1-paper">
      <div class="f1-head">
        <div class="f1-box">NPSN : ${esc(id.npsn || '')}</div>
        <div class="f1-title">
          <b>LAPORAN BULANAN</b>
          <div class="f1-sub">BULAN ${esc(f1BulanNama(bulan).toUpperCase())} ${tahun} TAHUN ${tahun}</div>
        </div>
        <div class="f1-box">Format 1 SD</div>
      </div>

      <p class="font-bold mt-2">A. IDENTITAS SEKOLAH <span class="text-[10px] font-normal text-ink/50">(dari database — edit lewat menu Identitas Sekolah)</span></p>
      <div class="f1-id"><div>${kiri}</div><div>${kanan}</div></div>

      <p class="font-bold mt-2">B. KOMPONEN SISWA</p>
      <div class="f1-tabel-dua">
        <div class="f1-kiri-wrap">${f1TabelKiri(L)}</div>
        <div class="f1-kanan-wrap">${f1TabelKanan(L)}</div>
      </div>

      <div class="f1-ttd">
        <div>
          <div>Mengetahui :</div>
          <div>Pengawas PAUD/SD</div>
          <div class="f1-ttd-baris-tengah">${esc(id.kecamatan || '')}</div>
          <div class="f1-ttd-nama">${esc(ft.pengawas_nama || '')}</div>
          <div class="f1-ttd-baris"><span>NIP.</span> ${esc(ft.pengawas_nip || '')}</div>
        </div>
        <div>
          <div>${esc(ft.tempat || id.kecamatan || '')}, ${esc(f1TanggalID(ft.tanggal || f1TanggalTerakhir || f1TanggalDefault(bulan, tahun)))}</div>
          <div class="f1-ttd-baris-tengah" aria-hidden="true"></div>
          <div class="f1-ttd-baris-tengah">Kepala ${esc(id.nama_sekolah || '')}</div>
          <div class="f1-ttd-nama">${esc(ft.kepsek_nama || '')}</div>
          <div class="f1-ttd-baris"><span>NIP.</span> ${esc(ft.kepsek_nip || '')}</div>
        </div>
      </div>
    </div>`;
}

function f1TabelKiri(L) {
  const head1 = `<tr><th rowspan="3">Keterangan</th><th colspan="${F1_GRADES.length * 4}">Banyak Siswa</th><th colspan="4">Jumlah Total</th></tr>`;
  const head2 = `<tr>${F1_GRADES.map((g) => `<th colspan="4">${g.label}</th>`).join('')}<th rowspan="2">L</th><th rowspan="2">P</th><th rowspan="2">Jml</th><th rowspan="2">Rb</th></tr>`;
  const head3 = `<tr>${F1_GRADES.map(() => '<th>L</th><th>P</th><th>Jml</th><th>Rb</th>').join('')}</tr>`;
  const label = {
    lalu: 'Jumlah Siswa<br>Bulan lalu',
    masuk: 'Siswa Masuk<br>Bulan ini',
    keluar: 'Siswa Keluar<br>Bulan ini',
    kini: 'Jumlah Siswa<br>Bulan ini',
  };
  const nol = { l: 0, p: 0, jml: 0, rb: 0 };
  const rows = ['lalu', 'masuk', 'keluar', 'kini'].map((k) => `<tr>
    <td>${label[k]}</td>
    ${F1_GRADES.map((g) => {
      const x = (L.baris[k] && L.baris[k][g.romawi]) || nol;
      return `<td>${x.l}</td><td>${x.p}</td><td>${x.jml}</td><td>${x.rb}</td>`;
    }).join('')}
    ${['l', 'p', 'jml', 'rb'].map((f) => `<td>${(L.baris[k] && L.baris[k].total && L.baris[k].total[f]) || 0}</td>`).join('')}
  </tr>`).join('');
  return `<table class="f1-kiri"><colgroup><col class="ket"><col span="${F1_GRADES.length * 4 + 4}"></colgroup><thead>${head1}${head2}${head3}</thead><tbody>${rows}</tbody></table>`;
}

function f1TabelKanan(L) {
  const head = `<tr><th rowspan="2">Kelas</th><th colspan="${F1_AGAMA.length}">Siswa Menurut Agama</th><th colspan="${F1_PEKERJAAN.length}">Pekerjaan Orang Tua</th></tr>
    <tr>${F1_AGAMA.map((a) => `<th>${a}</th>`).join('')}${F1_PEKERJAAN.map((p) => `<th>${p}</th>`).join('')}</tr>`;
  const angka = (obj, kunci, kolom) => (obj && obj[kunci] && obj[kunci][kolom]) || 0;
  const body = F1_GRADES.map((g) => `<tr><td>${g.label}</td>${F1_AGAMA.map((a) => `<td>${angka(L.agama, g.romawi, a)}</td>`).join('')}${F1_PEKERJAAN.map((p) => `<td>${angka(L.pekerjaan, g.romawi, p)}</td>`).join('')}</tr>`).join('');
  const total = `<tr><td>Jumlah</td>${F1_AGAMA.map((a) => `<td>${angka(L.agama, 'total', a)}</td>`).join('')}${F1_PEKERJAAN.map((p) => `<td>${angka(L.pekerjaan, 'total', p)}</td>`).join('')}</tr>`;
  return `<table class="f1-kanan"><colgroup><col class="ket"><col span="${F1_AGAMA.length + F1_PEKERJAAN.length}"></colgroup><thead>${head}</thead><tbody>${body}${total}</tbody></table>`;
}

/* ---------- kumpulkan isian & simpan ---------- */
function f1Kumpulkan() {
  if (!f1Laporan) return;
  document.querySelectorAll('#f1-root [data-f1]').forEach((el) => {
    const jalur = String(el.dataset.f1 || '').split('.');
    if (!jalur.length) return;
    let obj = f1Laporan;
    for (let i = 0; i < jalur.length - 1; i++) {
      obj[jalur[i]] = obj[jalur[i]] || {};
      obj = obj[jalur[i]];
    }
    obj[jalur[jalur.length - 1]] = el.value;
  });
  // Nama/NIP kepsek dan pengawas berasal dari backend, bukan input laporan.
  const ttd = footerDariIdentitas(f1Identitas);
  f1Laporan.footer.kepsek_nama = ttd.kepsek_nama || '';
  f1Laporan.footer.kepsek_nip = ttd.kepsek_nip || '';
  f1Laporan.footer.pengawas_nama = ttd.pengawas_nama || '';
  f1Laporan.footer.pengawas_nip = ttd.pengawas_nip || '';
}

async function f1Simpan() {
  if (!f1Laporan) return;
  f1Kumpulkan();
  const { bulan, tahun } = f1Bagian(f1Periode);
  const btn = $('#f1-simpan');
  if (btn) btn.disabled = true;
  const { error } = await sb.from('laporan_bulanan').upsert({
    format: 'F1', bulan, tahun, data: f1Laporan,
  }, { onConflict: 'format,bulan,tahun' });
  if (btn) btn.disabled = false;
  if (error) {
    console.error('Gagal menyimpan F1:', error);
    return alert('Gagal menyimpan F1.'
      + (String(error.code || '') === '42P01' ? '\nJalankan migrasi 017_pekerjaan_ortu_laporan_f1.sql lebih dulu.' : ' Coba lagi atau hubungi admin.'));
  }
  f1Tersimpan = true;
  f1Peringatan = '';
  f1Render();
  alert(`Laporan F1 ${f1BulanNama(bulan)} ${tahun} tersimpan.`);
}

/* ---------- cetak / PDF F4 landscape ---------- */
function f1HtmlCetak(L) {
  const { bulan, tahun } = f1Bagian(f1Periode);
  const id = L.identitas;
  const ft = L.footer;
  const idRow = (label, nilai) =>
    `<div class="idrow"><span>${esc(label)}</span><span>:</span><span>${esc(nilai || '')}</span></div>`;

  const kiri = [
    ['1. Nomor Statistik Sekolah (NSS)', id.nss],
    ['2. Nama Sekolah Dasar', id.nama_sekolah],
    ['3. Status Sekolah Dasar', id.status_sekolah],
    ['4. Akreditasi', id.akreditasi],
    ['5. Yayasan Pengelola', id.yayasan],
    ['6. No. Izin Operasional', id.izin_operasional],
    ['7. Tahun Berdiri', id.tahun_berdiri],
  ].map(([label, nilai]) => idRow(label, nilai)).join('');
  const kanan = [
    ['Alamat', id.alamat],
    ['Nomor Telepon', id.telepon],
    ['Desa', id.desa],
    ['Kecamatan', id.kecamatan],
    ['Kabupaten', id.kabupaten],
    ['Provinsi', id.provinsi],
    ['E-mail', id.email],
  ].map(([label, nilai]) => idRow(label, nilai)).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
  <title>F1 Laporan Bulanan ${esc(f1BulanNama(bulan))} ${tahun}</title>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <style>
    /* Margin halaman dibuat lewat padding .page, bukan @page, supaya tetap ada
       walau dialog cetak diset "Margins: None". @page margin 0 menghindari
       header/footer bawaan browser. */
    @page { size: 330mm 215mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body { font-family: 'Times New Roman', serif; font-size: 7.5pt; color: #000; line-height: 1.18; }
    .page {
      width: 100%; min-height: 100vh;
      padding: 15mm 9mm 5mm 9mm;
      display: flex; flex-direction: column;
    }
    table { border-collapse: collapse; width: 100%; table-layout: fixed; }
    th, td {
      border: 1px solid #000; padding: .65mm .4mm;
      text-align: center; vertical-align: middle;
      overflow-wrap: anywhere; word-break: break-word;
    }
    th { background: #eef3f1; font-weight: 700; line-height: 1.08; }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 4px; }
    .box { border: 1.5px solid #000; padding: 2px 6px; font-weight: 700; white-space: nowrap; }
    .title { text-align: center; font-weight: 700; line-height: 1.1; }
    .title b { font-size: 13pt; letter-spacing: .4px; }
    .sub { font-size: 8.5pt; }
    .sec { font-weight: 700; margin: 5px 0 3px; }
    .ident { display: flex; gap: 12px; }
    .ident .kol { flex: 1 1 50%; min-width: 0; }
    .idrow { display: grid; grid-template-columns: 210px 6px 1fr; height: 5mm; line-height: 5mm; font-size: 9pt; }
    .idrow span:first-child { white-space: nowrap; }
    .dua { display: flex; justify-content: space-between; gap: 2mm; align-items: flex-start; }
    .dua .kiri { flex: 0 0 58%; min-width: 0; }
    .dua .kanan { flex: 0 0 41.3%; min-width: 0; }
    /* Lebar kolom tetap: kolom keterangan lebih lebar, sisanya dibagi rata
       sehingga kedua tabel tidak melewati tepi kertas. */
    .kiri th:first-child, .kiri td:first-child { width: 24mm; text-align: left; white-space: normal; }
    .kanan th:first-child, .kanan td:first-child { width: 12mm; text-align: left; white-space: nowrap; }
    .kiri th { font-size: 7.3pt; }
    .kanan th { font-size: 6.5pt; }
    .kiri td { font-size: 7.2pt; }
    .kanan td { font-size: 7pt; }
    /* Selaras dengan pembagian tabel di atasnya: kiri 57%, kanan 41% */
    .ttd { display: flex; justify-content: space-between; height: 38mm; margin-top: 5mm; font-size: 8pt; }
    .ttd > div { position: relative; height: 38mm; text-align: center; min-width: 0; }
    .ttd > div:first-child { flex: 0 0 57%; }
    .ttd > div:last-child { flex: 0 0 41%; }
    .kiri col.ket { width: 24mm; }
    .kanan col.ket { width: 12mm; }
    .ttd .nama { position: absolute; top: 26mm; left: 0; right: 0;
      font-weight: 700; text-decoration: underline; }
    .ttd .nip { position: absolute; top: 30mm; left: 0; right: 0; }
    .ttd-baris-tengah { height: 4mm; line-height: 4mm; }
    tr { page-break-inside: avoid; }
  </style></head><body>
    <div class="page">
    <div class="head">
      <div class="box">NPSN : ${esc(id.npsn)}</div>
      <div class="title"><b>LAPORAN BULANAN</b><div class="sub">BULAN ${esc(f1BulanNama(bulan).toUpperCase())} ${tahun} TAHUN ${tahun}</div></div>
      <div class="box">Format 1 SD</div>
    </div>
    <div class="sec">A. IDENTITAS SEKOLAH</div>
    <div class="ident"><div class="kol">${kiri}</div><div class="kol">${kanan}</div></div>
    <div class="sec">B. KOMPONEN SISWA</div>
    <div class="dua">
      <div class="kiri">${f1TabelKiri(L)}</div>
      <div class="kanan">${f1TabelKanan(L)}</div>
    </div>
    <div class="ttd">
      <div>
        <div>Mengetahui :</div><div>Pengawas PAUD/SD</div><div class="ttd-baris-tengah">${esc(id.kecamatan || '')}</div>
        <div class="nama">${esc(ft.pengawas_nama || '')}</div>
        <div class="nip">NIP. ${esc(ft.pengawas_nip || '')}</div>
      </div>
      <div>
        <div>${esc(ft.tempat || id.kecamatan || '')}, ${esc(f1TanggalID(ft.tanggal || f1TanggalTerakhir || f1TanggalDefault(bulan, tahun)))}</div>
        <div class="ttd-baris-tengah" aria-hidden="true"></div>
        <div class="ttd-baris-tengah">Kepala ${esc(id.nama_sekolah || '')}</div>
        <div class="nama">${esc(ft.kepsek_nama || '')}</div>
        <div class="nip">NIP. ${esc(ft.kepsek_nip || '')}</div>
      </div>
    </div>
    </div>
  </body></html>`;
}

function f1Cetak() {
  if (!f1Laporan) return;
  f1Kumpulkan();
  const html = f1HtmlCetak(f1Laporan);
  const w = window.open('', '_blank');
  if (!w) {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    const doc = f.contentDocument || f.contentWindow.document;
    doc.open(); doc.write(html); doc.close();
    const cetak = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { /* abaikan */ } };
    if (doc.readyState === 'complete') cetak();
    else f.onload = cetak;
    setTimeout(() => f.remove(), 60000);
    return;
  }
  w.document.write(html);
  w.document.close();
  w.onload = () => { try { w.focus(); w.print(); } catch { /* abaikan */ } };
}

/* Unduh PDF langsung sebagai dokumen vektor: teks dan tabel dirender
   memakai jsPDF + autotable pada ukuran F4 landscape 330 × 215 mm. */
async function f1UnduhPDF() {
  if (!f1Laporan) return;
  f1Kumpulkan();
  const jsPDF = window.jspdf && window.jspdf.jsPDF;
  if (!jsPDF) return alert('Pustaka PDF belum termuat. Periksa koneksi lalu muat ulang halaman.');

  const btn = $('#f1-unduh-pdf');
  const teksTombol = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Menyiapkan PDF…'; }

  const { bulan, tahun } = f1Bagian(f1Periode);
  const L = f1Laporan;
  try {
    const pdf = new jsPDF({ unit: 'mm', format: [330, 215], orientation: 'landscape', compress: true });
    if (typeof pdf.autoTable !== 'function') {
      throw new Error('Plugin tabel PDF belum termuat.');
    }

    pdf.setProperties({
      title: `Laporan Bulanan F1 ${f1BulanNama(bulan)} ${tahun}`,
      subject: 'Laporan Bulanan F1 SD',
      author: L.identitas.nama_sekolah || '',
    });
    pdf.setTextColor(0, 0, 0);
    pdf.setDrawColor(0, 0, 0);
    pdf.setLineWidth(0.25);
    pdf.setFont('times', 'normal');

    const margin = 9;
    pdf.setFontSize(7);
    pdf.rect(margin, 14, 55, 9);
    pdf.text(`NPSN : ${L.identitas.npsn || ''}`, margin + 2, 19.5);
    pdf.setFont('times', 'bold');
    pdf.setFontSize(13);
    pdf.text('LAPORAN BULANAN', 165, 17, { align: 'center' });
    pdf.setFont('times', 'normal');
    pdf.setFontSize(8);
    pdf.text(`BULAN ${f1BulanNama(bulan).toUpperCase()} ${tahun} TAHUN ${tahun}`, 165, 21.5, { align: 'center' });
    pdf.rect(266, 14, 55, 9);
    pdf.setFontSize(7);
    pdf.text('Format 1 SD', 267, 19.5);

    pdf.setFont('times', 'bold');
    pdf.setFontSize(8);
    pdf.text('A. IDENTITAS SEKOLAH', margin, 31);
    pdf.setFont('times', 'normal');
    pdf.setFontSize(7);

    const identKiri = [
      ['1. Nomor Statistik Sekolah (NSS)', L.identitas.nss],
      ['2. Nama Sekolah Dasar', L.identitas.nama_sekolah],
      ['3. Status Sekolah Dasar', L.identitas.status_sekolah],
      ['4. Akreditasi', L.identitas.akreditasi],
      ['5. Yayasan Pengelola', L.identitas.yayasan],
      ['6. No. Izin Operasional', L.identitas.izin_operasional],
      ['7. Tahun Berdiri', L.identitas.tahun_berdiri],
    ];
    const identKanan = [
      ['Alamat', L.identitas.alamat],
      ['Nomor Telepon', L.identitas.telepon],
      ['Desa', L.identitas.desa],
      ['Kecamatan', L.identitas.kecamatan],
      ['Kabupaten', L.identitas.kabupaten],
      ['Provinsi', L.identitas.provinsi],
      ['E-mail', L.identitas.email],
    ];
    identKiri.forEach((row, i) => {
      pdf.setFontSize(8);
      const y = 35 + i * 4.2;
      pdf.text(row[0], margin, y);
      pdf.text(':', margin + 70, y);
      pdf.text(String(row[1] || ''), margin + 74, y);
    });
    identKanan.forEach((row, i) => {
      pdf.setFontSize(8);
      const y = 35 + i * 4.2;
      pdf.text(row[0], 168, y);
      pdf.text(':', 191, y);
      pdf.text(String(row[1] || ''), 194, y);
    });

    pdf.setFont('times', 'bold');
    pdf.setFontSize(8);
    pdf.text('B. KOMPONEN SISWA', margin, 68);

    const headKiri = [
      [
        { content: 'Keterangan', rowSpan: 3, styles: { halign: 'left' } },
        { content: 'Banyak Siswa', colSpan: 24 },
        { content: 'Jumlah Total', colSpan: 4 },
      ],
      [
        ...F1_GRADES.map((g) => ({ content: g.label, colSpan: 4 })),
        { content: 'L', rowSpan: 2 },
        { content: 'P', rowSpan: 2 },
        { content: 'Jml', rowSpan: 2 },
        { content: 'Rb', rowSpan: 2 },
      ],
      F1_GRADES.flatMap(() => ['L', 'P', 'Jml', 'Rb']),
    ];
    const bodyKiri = ['lalu', 'masuk', 'keluar', 'kini'].map((k) => {
      const nol = { l: 0, p: 0, jml: 0, rb: 0 };
      const label = {
        lalu: 'Jumlah Siswa\nBulan lalu',
        masuk: 'Siswa Masuk\nBulan ini',
        keluar: 'Siswa Keluar\nBulan ini',
        kini: 'Jumlah Siswa\nBulan ini',
      };
      const row = [label[k]];
      F1_GRADES.forEach((g) => {
        const x = (L.baris[k] && L.baris[k][g.romawi]) || nol;
        row.push(x.l, x.p, x.jml, x.rb);
      });
      const t = (L.baris[k] && L.baris[k].total) || nol;
      row.push(t.l, t.p, t.jml, t.rb);
      return row;
    });

    const headKanan = [
      [
        { content: 'Kelas', rowSpan: 2 },
        { content: 'Siswa Menurut Agama', colSpan: F1_AGAMA.length },
        { content: 'Pekerjaan Orang Tua', colSpan: F1_PEKERJAAN.length },
      ],
      [
        ...F1_AGAMA,
        ...F1_PEKERJAAN,
      ],
    ];
    const angka = (obj, kunci, kolom) => (obj && obj[kunci] && obj[kunci][kolom]) || 0;
    const bodyKanan = F1_GRADES.map((g) => [
      g.label,
      ...F1_AGAMA.map((a) => angka(L.agama, g.romawi, a)),
      ...F1_PEKERJAAN.map((p) => angka(L.pekerjaan, g.romawi, p)),
    ]);
    bodyKanan.push([
      'Jumlah',
      ...F1_AGAMA.map((a) => angka(L.agama, 'total', a)),
      ...F1_PEKERJAAN.map((p) => angka(L.pekerjaan, 'total', p)),
    ]);

    const tableBase = {
      startY: 72,
      theme: 'grid',
      showHead: 'everyPage',
      styles: {
        font: 'times',
        fontSize: 6.2,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
        halign: 'center',
        valign: 'middle',
        cellPadding: 0.6,
        minCellHeight: 6,
      },
      headStyles: {
        fillColor: [238, 243, 241],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
      },
    };

    pdf.autoTable({
      ...tableBase,
      tableWidth: 181,
      margin: { left: margin, right: 0 },
      head: headKiri,
      body: bodyKiri,
      columnStyles: { 0: { cellWidth: 24, halign: 'left' } },
    });
    pdf.autoTable({
      ...tableBase,
      tableWidth: 129,
      margin: { left: 192, right: 0 },
      head: headKanan,
      body: bodyKanan,
      columnStyles: { 0: { cellWidth: 12, halign: 'left' } },
    });

    const ttdY = 150;
    pdf.setFont('times', 'normal');
    pdf.setFontSize(8);
    pdf.text('Mengetahui :', 97, ttdY, { align: 'center' });
    pdf.text('Pengawas PAUD/SD', 97, ttdY + 4, { align: 'center' });
    pdf.text(L.identitas.kecamatan || '', 97, ttdY + 6, { align: 'center' });
    pdf.setFont('times', 'bold');
    pdf.text(L.footer.pengawas_nama || '', 97, ttdY + 26, { align: 'center' });
    pdf.setFont('times', 'normal');
    pdf.text(`NIP. ${L.footer.pengawas_nip || ''}`, 97, ttdY + 30, { align: 'center' });

    pdf.text(`${L.footer.tempat || ''}, ${f1TanggalID(L.footer.tanggal || f1TanggalTerakhir || f1TanggalDefault(bulan, tahun))}`, 257, ttdY, { align: 'center' });
    pdf.text(`Kepala ${L.identitas.nama_sekolah || ''}`, 257, ttdY + 6, { align: 'center' });
    pdf.setFont('times', 'bold');
    pdf.text(L.footer.kepsek_nama || '', 257, ttdY + 26, { align: 'center' });
    pdf.setFont('times', 'normal');
    pdf.text(`NIP. ${L.footer.kepsek_nip || ''}`, 257, ttdY + 30, { align: 'center' });

    pdf.save(`Laporan-Bulanan-F1-${f1BulanNama(bulan)}-${tahun}.pdf`);
  } catch (e) {
    console.error('Gagal membuat PDF F1:', e);
    alert('Gagal membuat PDF. Coba lagi atau hubungi admin.');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = teksTombol; }
  }
}

/* ---------- unduh Excel ---------- */
async function f1UnduhExcel() {
  if (!f1Laporan) return;
  f1Kumpulkan();
  let X;
  try { X = await muatXlsx(); } catch (e) { return alert(galatXlsx(e)); }
  const L = f1Laporan;
  const { bulan, tahun } = f1Bagian(f1Periode);
  const nb = f1BulanNama(bulan).toUpperCase();
  const aoa = [];

  aoa.push(['NPSN : ' + L.identitas.npsn, '', '', '', 'LAPORAN BULANAN', '', '', '', 'Format 1 SD']);
  aoa.push(['', '', '', '', `BULAN ${nb} ${tahun} TAHUN ${tahun}`]);
  aoa.push([]);
  aoa.push(['A. IDENTITAS SEKOLAH']);
  const kiri = [
    ['1. Nomor Statistik Sekolah (NSS)', L.identitas.nss],
    ['2. Nama Sekolah Dasar', L.identitas.nama_sekolah],
    ['3. Status Sekolah Dasar', L.identitas.status_sekolah],
    ['4. Akreditasi', L.identitas.akreditasi],
    ['5. Yayasan Pengelola', L.identitas.yayasan],
    ['6. No. Izin Operasional', L.identitas.izin_operasional],
    ['7. Tahun Berdiri', L.identitas.tahun_berdiri],
  ];
  const kanan = [
    ['Alamat', L.identitas.alamat],
    ['Nomor Telepon', L.identitas.telepon],
    ['Desa', L.identitas.desa],
    ['Kecamatan', L.identitas.kecamatan],
    ['Kabupaten', L.identitas.kabupaten],
    ['Provinsi', L.identitas.provinsi],
    ['E-mail', L.identitas.email],
  ];
  for (let i = 0; i < Math.max(kiri.length, kanan.length); i++) {
    aoa.push([kiri[i] ? kiri[i][0] : '', kiri[i] ? kiri[i][1] : '', '', kanan[i] ? kanan[i][0] : '', kanan[i] ? kanan[i][1] : '']);
  }

  aoa.push([]);
  aoa.push(['B. KOMPONEN SISWA']);
  const judulKiri = ['Keterangan'];
  F1_GRADES.forEach((g) => {
    judulKiri.push(`Kelas ${g.romawi} L`, `Kelas ${g.romawi} P`, `Kelas ${g.romawi} Jml`, `Kelas ${g.romawi} Rb`);
  });
  judulKiri.push('Total L', 'Total P', 'Total Jml', 'Total Rb');
  aoa.push(judulKiri);

  const label = {
    lalu: 'Jumlah Siswa Bulan lalu',
    masuk: 'Siswa Masuk Bulan ini',
    keluar: 'Siswa Keluar Bulan ini',
    kini: 'Jumlah Siswa Bulan ini',
  };
  const nol = { l: 0, p: 0, jml: 0, rb: 0 };
  const angka = (obj, kunci, kolom) => (obj && obj[kunci] && obj[kunci][kolom]) || 0;
  ['lalu', 'masuk', 'keluar', 'kini'].forEach((k) => {
    const r = [label[k]];
    F1_GRADES.forEach((g) => {
      const x = (L.baris[k] && L.baris[k][g.romawi]) || nol;
      r.push(x.l, x.p, x.jml, x.rb);
    });
    const t = (L.baris[k] && L.baris[k].total) || nol;
    r.push(t.l, t.p, t.jml, t.rb);
    aoa.push(r);
  });

  aoa.push([]);
  aoa.push(['Siswa Menurut Agama & Pekerjaan Orang Tua']);
  aoa.push(['Kelas', ...F1_AGAMA, ...F1_PEKERJAAN]);
  F1_GRADES.forEach((g) => {
    aoa.push([
      `Kelas ${g.romawi}`,
      ...F1_AGAMA.map((a) => angka(L.agama, g.romawi, a)),
      ...F1_PEKERJAAN.map((p) => angka(L.pekerjaan, g.romawi, p)),
    ]);
  });
  aoa.push([
    'Jumlah',
    ...F1_AGAMA.map((a) => angka(L.agama, 'total', a)),
    ...F1_PEKERJAAN.map((p) => angka(L.pekerjaan, 'total', p)),
  ]);

  aoa.push([]);
  aoa.push([`${L.footer.tempat}, ${f1TanggalID(L.footer.tanggal || f1TanggalTerakhir || f1TanggalDefault(bulan, tahun))}`]);
  aoa.push(['Mengetahui :', '', '', '', '', '', `Kepala ${L.identitas.nama_sekolah || ''}`]);
  aoa.push(['Pengawas PAUD/SD', '', '', '', '', '', '']);
  aoa.push([L.identitas.kecamatan || '', '', '', '', '', '', '']);
  aoa.push([]);
  aoa.push([L.footer.pengawas_nama, '', '', '', '', '', L.footer.kepsek_nama]);
  aoa.push(['NIP. ' + L.footer.pengawas_nip, '', '', '', '', '', 'NIP. ' + L.footer.kepsek_nip]);

  const ws = X.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 34 },
    ...Array(10).fill({ wch: 11 }),
    ...Array(18).fill({ wch: 7 }),
  ];
  ws['!merges'] = [
    { s: { r: 0, c: 4 }, e: { r: 0, c: 8 } },
    { s: { r: 1, c: 4 }, e: { r: 1, c: 8 } },
  ];
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, ws, 'F1');
  X.writeFile(wb, `Laporan-Bulanan-F1-${f1BulanNama(bulan)}-${tahun}.xlsx`);
}
