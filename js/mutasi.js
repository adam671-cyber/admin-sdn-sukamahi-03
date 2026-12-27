/* ==================== mutasi.js ==================== */
/* Mutasi Masuk & Keluar: Dashboard Table, Donut Chart, Modal Detail & Form, PDF (F4), Word (F4), Print (F4 - Fit Page) */

/* ========== PILIHAN KELAS (ROMAWI + TEKS) ========== */
const PILIHAN_KELAS = [
  'I (Satu)',
  'II (Dua)',
  'III (Tiga)',
  'IV (Empat)',
  'V (Lima)',
  'VI (Enam)'
];
let identitasMutasiCache = null;

async function muatIdentitasMutasi(paksa = false) {
  if (identitasMutasiCache && !paksa) return identitasMutasiCache;
  try {
    const { data, error } = await sb
      .from('identitas_sekolah')
      .select('kepsek_nama,kepsek_nip,kop_surat_path')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw error;
    identitasMutasiCache = data || null;
  } catch (e) {
    identitasMutasiCache = null;
  }
  return identitasMutasiCache;
}

function namaKepsekMutasi() {
  return identitasMutasiCache ? (identitasMutasiCache.kepsek_nama || '') : '';
}

function nipKepsekMutasi() {
  return identitasMutasiCache ? (identitasMutasiCache.kepsek_nip || '') : '';
}

/* ========== FIELD DEFINITIONS ========== */
const FIELD_MASUK = [
  { k: 'no_surat', label: 'No. Surat', placeholder: '400.7.22.1/___/SDN.SKM.03/___/___' },
  { k: 'tanggal_surat', label: 'Tanggal Surat', type: 'date' },
  { k: 'pangkat_gol', label: 'Pangkat / Golongan', def: 'Pembina Utama Muda / IVc' },
  { k: 'jabatan_kepsek', label: 'Jabatan', def: 'Kepala Sekolah' },
  { k: 'unit_kerja', label: 'Unit Kerja', def: 'SDN Sukamahi 03, Kec. Cikarang Pusat' },
  { k: 'nama_siswa', label: 'Nama Siswa', req: true, group: 'Data Siswa Pindahan' },
  { k: 'ttl', label: 'Tempat, Tanggal Lahir' },
  { k: 'jenis_kelamin', label: 'Jenis Kelamin', type: 'select', opts: ['Laki-laki', 'Perempuan'] },
  { k: 'nisn', label: 'NISN (Opsional)' },
  { k: 'asal_sekolah', label: 'Asal Sekolah' },
  { k: 'kelas', label: 'Kelas', type: 'select', opts: PILIHAN_KELAS },
];

const FIELD_KELUAR = [
  { k: 'no_surat', label: 'No. Surat', placeholder: '400.3.12.1/___/SDN.SKM.03/___/___' },
  { k: 'tanggal_surat', label: 'Tanggal Surat', type: 'date' },
  { k: 'lampiran', label: 'Lampiran', def: '-' },
  { k: 'nama_siswa', label: 'Nama Siswa', req: true, group: 'Data Siswa' },
  { k: 'tempat_tgl_lahir', label: 'Tempat, Tgl. Lahir' },
  { k: 'jenis_kelamin', label: 'Jenis Kelamin', type: 'select', opts: ['Laki-laki', 'Perempuan'] },
  { k: 'nisn', label: 'NISN (Opsional)' },
  { k: 'kelas', label: 'Kelas', type: 'select', opts: PILIHAN_KELAS },
  { k: 'asal_sekolah', label: 'Asal Sekolah', def: 'SDN SUKAMAHI 03' },
  { k: 'alamat_sekolah', label: 'Alamat Sekolah', def: 'Jl. Raya Sukamahi Kp. Cimahi Rt. 007/004 Ds. Sukamahi Kec. Cikarang Pusat Kab. Bekasi' },
  { k: 'nama_ayah', label: 'Nama Ayah', group: 'Data Orang Tua' },
  { k: 'nama_ibu', label: 'Nama Ibu' },
  { k: 'alamat_ortu', label: 'Alamat Orang Tua' },
  { k: 'sekolah_tujuan', label: 'Nama Sekolah Tujuan', group: 'Melanjutkan / Pindah ke' },
  { k: 'kecamatan_tujuan', label: 'Kecamatan' },
  { k: 'kabupaten_tujuan', label: 'Kabupaten / Kota' },
  { k: 'provinsi_tujuan', label: 'Provinsi' },
  { k: 'alasan_pindah', label: 'Alasan' },
];

/* ========== STATE ========== */
let daftarMM = [];
let daftarMK = [];
let pilihMM = null, pilihMK = null;
let currentModalItem = null, currentModalType = null;
let itemSuratKeluar = null;
/* Integrasi database siswa:
   - daftarRombel = rombel (tabel kelas) untuk pilihan rombel form Mutasi Masuk
   - daftarSiswaDB = siswa aktif untuk modal pemilihan Mutasi Keluar
   - mkLinked = baris siswa terkait form mutasi keluar (dihapus permanen setelah simpan) */
let daftarRombel = [];
let daftarSiswaDB = [];
let mkLinked = null;
let rombelPromise = null;

/* ========== HELPER ========== */
const galat = (e, prefix) => {
  console.error(prefix + ':', e);
  return prefix + '. Coba lagi atau hubungi admin.';
};
const v = (d, k) => (d && d[k]) ?? '';
const inputKolom = (f, val) => {
  const base = 'mt-1 w-full rounded-lg border border-ink/20 px-3 py-2 text-sm font-normal';
  const value = val || f.def || '';
  if (f.type === 'select')
    return `<select name="${f.k}" class="${base}"><option value="">Pilih...</option>${f.opts.map(o => `<option value="${esc(o)}" ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  return `<input name="${f.k}" type="${f.type || 'text'}" value="${esc(value)}" ${f.req ? 'required' : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''} class="${base}">`;
};

/* ========== SELEKSI BARIS & MENU AKSI (pola sama dengan Database Siswa) ========== */
const daftarMutasi = (type) => (type === 'masuk' ? daftarMM : daftarMK);
const idPilihMutasi = (type) => (type === 'masuk' ? pilihMM : pilihMK);
const prefixAksiMutasi = (type) => (type === 'masuk' ? 'mm' : 'mk');

function tutupAksiMutasi(type) {
  const p = prefixAksiMutasi(type);
  const menu = document.getElementById(p + '-aksi-menu');
  const btn = document.getElementById(p + '-aksi-btn');
  if (menu) menu.classList.add('hidden');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function toggleAksiMutasi(type) {
  const p = prefixAksiMutasi(type);
  const menu = document.getElementById(p + '-aksi-menu');
  const btn = document.getElementById(p + '-aksi-btn');
  if (!menu || !btn || btn.disabled) return;
  const buka = menu.classList.contains('hidden');
  menu.classList.toggle('hidden', !buka);
  btn.setAttribute('aria-expanded', String(buka));
}

function perbaruiAksiMutasi(type) {
  const p = prefixAksiMutasi(type);
  const btn = document.getElementById(p + '-aksi-btn');
  if (!btn) return;
  const id = idPilihMutasi(type);
  const ada = id != null && daftarMutasi(type).some((d) => String(d.id) === String(id));
  btn.disabled = !ada;
  if (!ada) tutupAksiMutasi(type);
}

function pilihBarisMutasi(type, id) {
  const sekarang = idPilihMutasi(type);
  // klik baris yang sama dua kali = batal pilih; menu Aksi kembali non-aktif
  const baru = (!id || String(sekarang) === String(id)) ? null : id;
  if (type === 'masuk') pilihMM = baru; else pilihMK = baru;
  const p = prefixAksiMutasi(type);
  document.querySelectorAll('#' + p + '-tabel-body tr[data-mid]').forEach((tr) => {
    const aktif = baru !== null && String(tr.dataset.mid) === String(baru);
    tr.classList.toggle('baris-pilih', aktif);
    tr.classList.toggle('hover:bg-kertas/60', !aktif);
  });
  tutupAksiMutasi(type);
  perbaruiAksiMutasi(type);
}

async function jalankanAksiMutasi(type, aksi) {
  const item = daftarMutasi(type).find((d) => String(d.id) === String(idPilihMutasi(type)));
  if (!item) return;
  const masuk = type === 'masuk';
  if (aksi === 'detail') bukaModalDetail(item, type);
  else if (aksi === 'edit') bukaModalForm(item, type);
  else if (aksi === 'surat' && !masuk) bukaModalCetakSurat(item);
  else if (aksi === 'pdf' && masuk) generatePdfMasuk(item);
  else if (aksi === 'word' && masuk) generateWordMasuk(item);
  else if (aksi === 'print' && masuk) printMasuk(item);
  else if (aksi === 'hapus' && confirm('Hapus data mutasi ' + (masuk ? 'masuk' : 'keluar') + ' siswa ' + item.nama_siswa + '?')) {
    const { error } = await sb.from(masuk ? MUTASI_MASUK_TABLE : MUTASI_KELUAR_TABLE).delete().eq('id', item.id);
    if (error) return alert(galat(error, 'Gagal menghapus'));
    if (masuk) pilihMM = null; else pilihMK = null;
    if (masuk) await loadMutasiMasuk(); else await loadMutasiKeluar();
  }
}

function pasangMenuAksiMutasi(type) {
  const p = prefixAksiMutasi(type);
  const root = document.getElementById('view-mutasi-' + type);
  if (!root) return;
  root.onclick = async (e) => {
    if (e.target.closest('#' + p + '-aksi-btn')) { toggleAksiMutasi(type); return; }
    const aksiBtn = e.target.closest('[data-maksi]');
    if (aksiBtn) {
      tutupAksiMutasi(type);
      await jalankanAksiMutasi(type, aksiBtn.dataset.maksi);
      return;
    }
    const baris = e.target.closest('#' + p + '-tabel-body tr[data-mid]');
    if (baris) pilihBarisMutasi(type, baris.dataset.mid);
  };
}
pasangMenuAksiMutasi('masuk');
pasangMenuAksiMutasi('keluar');

/* ========== ROMBEL & DATABASE SISWA ========== */
/* Petunjuk rombel (1a, 4b, ...) → nilai kelas romawi yang dipakai FIELD_* */
const ROMAWI = { '1': 'I (Satu)', '2': 'II (Dua)', '3': 'III (Tiga)', '4': 'IV (Empat)', '5': 'V (Lima)', '6': 'VI (Enam)' };
window.kopSuratMutasiUrl = window.kopSuratMutasiUrl || '';
let kopSuratMutasiKedaluwarsa = 0;

async function muatIdentitasKop(paksa = false) {
  if (window.kopSuratMutasiUrl && !paksa && Date.now() < kopSuratMutasiKedaluwarsa - 60000) return window.kopSuratMutasiUrl;
  try {
    const { data, error } = await sb
      .from('identitas_sekolah')
      .select('kop_surat_path')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw error;
    if (data && data.kop_surat_path) {
      // Bucket kop-surat privat: pakai signed URL, bukan getPublicUrl.
      const { data: signed, error: signErr } = await sb.storage
        .from('kop-surat')
        .createSignedUrl(data.kop_surat_path, 3600);
      if (signErr) throw signErr;
      window.kopSuratMutasiUrl = (signed && signed.signedUrl) || '';
      kopSuratMutasiKedaluwarsa = window.kopSuratMutasiUrl ? Date.now() + 3600 * 1000 : 0;
    } else {
      window.kopSuratMutasiUrl = '';
      kopSuratMutasiKedaluwarsa = 0;
    }
  } catch (e) {
    console.error('Gagal memuat kop surat mutasi:', e);
    window.kopSuratMutasiUrl = '';
    kopSuratMutasiKedaluwarsa = 0;
  }
  return window.kopSuratMutasiUrl;
}
const romawiDariRombel = (nama) => {
  const m = String(nama || '').trim().match(/^([1-6])\D*/);
  return m ? ROMAWI[m[1]] : '';
};
const namaRombel = (id) => (daftarRombel.find((k) => String(k.id) === String(id)) || {}).nama || '';

/* Muat daftar rombel dari tabel kelas + pasang field "Rombel" dinamis di form Mutasi Masuk
   (pilihan mengikuti rombel aktif 1a…6b; nilai tersimpan sebagai teks di mutasi_masuk.rombel). */
async function muatRombel() {
  if (!rombelPromise) {
    rombelPromise = (async () => {
      const { data, error } = await sb.from('kelas').select('id,nama').order('urut').order('nama');
      if (error) throw error;
      daftarRombel = data || [];
      let f = FIELD_MASUK.find((x) => x.k === 'rombel');
      if (!f) {
        f = { k: 'rombel', label: 'Rombel', type: 'select', opts: [] };
        FIELD_MASUK.splice(FIELD_MASUK.findIndex((x) => x.k === 'kelas') + 1, 0, f);
      }
      f.opts = daftarRombel.map((k) => String(k.nama));
    })().catch((e) => { rombelPromise = null; throw e; });
  }
  return rombelPromise;
}

/* Ambil siswa aktif dari database siswa (paginasi 1000 baris, pola sama dengan siswa.js) */
async function muatSiswaAktif() {
  const out = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await sb.from('siswa')
      .select('id,nama,nis,nisn,tempat_lahir,tgl_lahir,jenis_kelamin,kelas_id,nama_ayah,nama_ibu,alamat')
      .eq('status', 'aktif')
      .order('nis').order('nama').range(dari, dari + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

/* ========== MUTASI MASUK → DATABASE SISWA ========== */
/* Petunjuk nama bulan pendek → nomor, untuk mengurai tanggal lahir berformat
   "21 Mei 2018" (bukan BULAN_ID milik absensi.js — jangan bentrok global). */
const BULAN_PETAK = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, jun: 6, jul: 7, agu: 8, agustus: 8, sep: 9, okt: 10, nov: 11, des: 12 };
/* Pecah field "Tempat, Tanggal Lahir" (teks bebas) menjadi [tempat, tgl ISO].
   Format dikenal: "Bekasi, 2018-05-21", "Bekasi, 21/05/2018", "Bekasi, 21 Mei 2018".
   Kalau tanggal tidak bisa diurai, nilai mentah tetap disimpan di tempat lahir agar data tidak hilang. */
function pisahTTL(nilai) {
  const t = String(nilai || '').trim();
  if (!t) return ['', null];
  const m = t.match(/^(.*?)\s*,\s*(.+)$/);
  const tempat = m ? m[1].trim() : t;
  const sisa = m ? m[2].trim() : '';
  let tgl = null;
  const d1 = sisa.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const d2 = sisa.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  const d3 = sisa.match(/^(\d{1,2})\s*([A-Za-z]+)\.?\s*(\d{4})$/);
  if (d1) tgl = `${d1[1]}-${d1[2].padStart(2, '0')}-${d1[3].padStart(2, '0')}`;
  else if (d2) tgl = `${d2[3]}-${d2[2].padStart(2, '0')}-${d2[1].padStart(2, '0')}`;
  else if (d3 && BULAN_PETAK[d3[2].toLowerCase()]) tgl = `${d3[3]}-${String(BULAN_PETAK[d3[2].toLowerCase()]).padStart(2, '0')}-${d3[1].padStart(2, '0')}`;
  if (tgl) return [tempat, tgl];
  return [t, null];
}
/* Baris insert tabel siswa dari data mutasi masuk — field yang belum ada
   (NIK, NIS, agama, alamat, ortu, dsb.) dibiarkan kosong untuk diisi menyusul. */
function siswaRowDariMasuk(m) {
  const [tempat, tgl] = pisahTTL(m.ttl);
  const rombel = daftarRombel.find((k) => String(k.nama).trim().toLowerCase() === String(m.rombel || '').trim().toLowerCase());
  return {
    nama: m.nama_siswa || null,
    jenis_kelamin: m.jenis_kelamin || null,
    nisn: m.nisn || null,
    tempat_lahir: tempat || null,
    tgl_lahir: tgl || null,
    kelas_id: rombel ? rombel.id : null,
    status: 'aktif',
  };
}

/* ========== KOP SURAT HTML (LOGO KABUPATEN BEKASI) ========== */
/* ========== MODAL PILIH SISWA MUTASI KELUAR (DARI DATABASE SISWA) ========== */
function bukaModalPilihSiswa() {
  const o = document.createElement('div');
  o.id = 'modal-mk-pilih';
  o.className = 'fixed inset-0 z-[60] bg-black/60 p-3 sm:p-4 flex items-center justify-center overflow-y-auto';
  o.innerHTML = `
    <div class="bg-white rounded-2xl w-full max-w-xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-ink/10 bg-kertas/50">
        <h3 class="font-extrabold text-base text-ink">Pilih Siswa Mutasi Keluar</h3>
        <button type="button" id="mks-tutup" class="rounded-lg p-1.5 text-ink/60 hover:bg-ink/10 shrink-0" title="Tutup">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      </div>
      <div class="flex-1 overflow-y-auto p-5 space-y-3 chat-scroll">
        <p class="text-xs text-ink/70">Pencarian berbasis <b>Database Siswa</b>. Nama, TTL, jenis kelamin, NISN, kelas &amp; data orang tua
          terisi otomatis — tinggal lengkapi No. Surat, Lampiran, Tanggal Surat, dan data sekolah tujuan.</p>
        <input id="mks-cari" type="search" placeholder="Cari nama / NIS / NISN..." class="w-full rounded-lg border border-ink/20 px-3 py-2 text-sm font-normal">
        <p id="mks-jumlah" class="text-xs text-ink/60"></p>
        <div id="mks-list" class="space-y-1"></div>
        <button type="button" id="mks-manual" class="w-full rounded-lg border border-ink/20 px-3 py-2 text-xs font-semibold hover:bg-kertas">Input Manual (tanpa data dari database)</button>
      </div>
    </div>`;
  document.body.appendChild(o);
  const tutup = () => o.remove();
  o.onclick = (e) => { if (e.target === o || e.target.closest('#mks-tutup')) tutup(); };
  o.querySelector('#mks-manual').onclick = () => { tutup(); mkLinked = null; bukaModalForm(null, 'keluar'); };
  o.querySelector('#mks-cari').oninput = renderPilihSiswa;
  renderPilihSiswa();
  Promise.all([muatRombel().catch(() => {}), muatSiswaAktif()])
    .then((hasil) => { daftarSiswaDB = hasil[1]; renderPilihSiswa(); })
    .catch((e) => {
      const list = document.querySelector('#mks-list');
      if (list) list.innerHTML = '<p class="text-sm text-red-600">Gagal memuat data siswa. Coba lagi atau hubungi admin.</p>';
      console.error('Gagal memuat data siswa untuk mutasi:', e);
    });
}

function renderPilihSiswa() {
  const list = document.querySelector('#mks-list'), jum = document.querySelector('#mks-jumlah');
  if (!list) return;
  if (!daftarSiswaDB.length) {
    jum.textContent = '';
    list.innerHTML = '<p class="text-xs text-ink/50">Memuat data siswa…</p>';
    return;
  }
  const q = ((document.querySelector('#mks-cari') || {}).value || '').trim().toLowerCase();
  const hasil = daftarSiswaDB.filter((s) => !q || [s.nama, s.nis, s.nisn].some((x) => String(x || '').toLowerCase().includes(q)));
  jum.textContent = hasil.length + ' dari ' + daftarSiswaDB.length + ' siswa aktif';
  list.innerHTML = hasil.length
    ? hasil.map((s) => `<button type="button" data-sid="${s.id}" class="mks-baris w-full text-left rounded-lg border border-ink/10 hover:bg-kertas px-3 py-2 transition">
        <span class="block text-sm font-bold">${esc(s.nama)}</span>
        <span class="block text-[11px] text-ink/60">${esc([namaRombel(s.kelas_id), s.nis ? 'NIS ' + s.nis : '', s.nisn ? 'NISN ' + s.nisn : ''].filter(Boolean).join(' • ') || '—')}</span>
      </button>`).join('')
    : '<p class="text-xs text-ink/50">Tidak ada siswa yang cocok.</p>';
  list.querySelectorAll('.mks-baris').forEach((b) => { b.onclick = () => pilihSiswaKeluar(Number(b.dataset.sid)); });
}

/* Pilih siswa dari database → popup berganti ke form mutasi keluar dengan data terprefill */
function pilihSiswaKeluar(id) {
  const s = daftarSiswaDB.find((x) => x.id === id);
  if (!s) return;
  const tgl = s.tgl_lahir ? tglID(new Date(s.tgl_lahir + 'T00:00:00')) : '';
  mkLinked = s;
  const pre = {
    nama_siswa: s.nama || '',
    tempat_tgl_lahir: [s.tempat_lahir, tgl].filter(Boolean).join(', '),
    jenis_kelamin: s.jenis_kelamin || '',
    nisn: s.nisn || '',
    kelas: romawiDariRombel(namaRombel(s.kelas_id)),
    asal_sekolah: 'SDN SUKAMAHI 03',
    nama_ayah: s.nama_ayah || '',
    nama_ibu: s.nama_ibu || '',
    alamat_ortu: s.alamat || '',
  };
  document.querySelector('#modal-mk-pilih')?.remove();
  bukaModalForm(pre, 'keluar');
}

function kopSuratHTML() {
  if (window.kopSuratMutasiUrl) {
    return `
      <table style="width:100%;padding-bottom:0;border-collapse:collapse;font-family:Tahoma,sans-serif;">
        <tr>
          <td style="text-align:center;vertical-align:middle;">
            <img src="${esc(window.kopSuratMutasiUrl)}" alt="Kop surat sekolah"
              style="width:100%;max-width:175mm;height:auto;display:block;margin:0 auto;">
          </td>
        </tr>
      </table>`;
  }
  return '';
}

/* Nomor surat: bila ada garis miring ganda (nomor manual belum diisi),
   sisipkan satu spasi tak-putus (nbsp) sebagai ruang penulisan manual —
   tetap 1 baris, mis. 400.3.12.11/ /SDN.SKM.03/X/2026 */
function nomorSurat(nilai, bawaan) {
  const raw = String(nilai || bawaan || "");
  return esc(raw.replace(/^(.+?\/)\s*\/(.+)$/, "$1\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0/$2"));
}

/* ==========================================================
   DONUT CHART GENERATOR (SVG)
   ========================================================== */
function renderDonutChart(containerId, dataList, titlePrefix, colors) {
  const el = $('#' + containerId);
  if (!el) return;
  const total = dataList.length;
  if (!total) {
    el.innerHTML = '<div class="py-10 text-center text-xs text-ink/50">Belum ada data untuk grafik.</div>';
    return;
  }

  let lCount = 0, pCount = 0;
  dataList.forEach(d => {
    const jk = (d.jenis_kelamin || '').toLowerCase();
    if (jk.includes('perempuan') || jk === 'p') pCount++;
    else if (jk.includes('laki') || jk === 'l') lCount++;
    else lCount++;
  });

  const slices = [
    { label: `${titlePrefix} Laki-laki`, count: lCount, color: colors.l },
    { label: `${titlePrefix} Perempuan`, count: pCount, color: colors.p }
  ].filter(s => s.count > 0);

  let acc = 0;
  const ring = slices.map(s => {
    const pct = (s.count / total) * 100;
    const len = Math.max(pct - (slices.length > 1 ? 0.6 : 0), 0.1);
    const c = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${s.color}" stroke-width="6" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${25 - acc}">
      <title>${esc(s.label)}: ${s.count} siswa (${Math.round(pct)}%)</title>
    </circle>`;
    acc += pct;
    return c;
  }).join('');

  const legend = slices.map(s => {
    const pct = Math.round((s.count / total) * 100);
    return `
      <li class="flex items-center gap-2 py-1 text-xs">
        <span class="size-3 rounded-full shrink-0" style="background:${s.color}"></span>
        <span class="flex-1 truncate font-medium text-ink/80">${esc(s.label)}</span>
        <span class="font-bold tabular-nums text-ink">${s.count} (${pct}%)</span>
      </li>`;
  }).join('');

  el.innerHTML = `
    <div class="relative flex items-center justify-center my-2">
      <svg viewBox="0 0 42 42" class="w-36 h-36 transform -rotate-90 block">
        <circle cx="21" cy="21" r="15.9155" fill="none" stroke="#E3E9E6" stroke-width="6"/>
        ${ring}
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span class="text-2xl font-black text-ink leading-none">${total}</span>
        <span class="text-[10px] text-ink/60 font-semibold uppercase tracking-wider mt-0.5">Siswa</span>
      </div>
    </div>
    <ul class="mt-3 divide-y divide-ink/10">${legend}</ul>`;
}

/* ==========================================================
   MUTASI MASUK
   ========================================================== */

async function loadMutasiMasuk() {
  await muatIdentitasMutasi().catch(() => {});
  await muatIdentitasKop().catch(() => {});
  muatRombel().catch(() => {}); // pilihan rombel form mutasi masuk + template batch
  const { data, error } = await sb.from(MUTASI_MASUK_TABLE).select('*').order('dibuat', { ascending: false });
  if (error) return alert(galat(error, 'Gagal memuat mutasi masuk'));
  daftarMM = data;
  renderTableMM();
  renderGrafikMM();
}

function hasilCariMM() {
  const q = ($('#mm-cari').value || '').trim().toLowerCase();
  return daftarMM.filter(d => 
    (d.nama_siswa || '').toLowerCase().includes(q) ||
    (d.asal_sekolah || '').toLowerCase().includes(q) ||
    (d.no_surat || '').toLowerCase().includes(q)
  );
}

function renderGrafikMM() {
  renderDonutChart('mm-grafik', daftarMM, 'Mutasi Masuk', {
    l: '#65a30d',
    p: '#a3e635'
  });
}

function renderTableMM() {
  tutupAksiMutasi('masuk');
  const tbody = $('#mm-tabel-body');
  if (!tbody) return;
  const hasil = hasilCariMM();
  if (pilihMM && !hasil.some((d) => String(d.id) === String(pilihMM))) pilihMM = null;
  $('#mm-jumlah').textContent = hasil.length + ' dari ' + daftarMM.length + ' siswa';

  if (!hasil.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="py-8 text-center text-xs text-ink/50">
          ${daftarMM.length ? 'Tidak ada data yang sesuai pencarian.' : 'Belum ada data siswa mutasi masuk. Klik tombol hijau di kiri untuk input.'}
        </td>
      </tr>`;
    perbaruiAksiMutasi('masuk');
    return;
  }

  tbody.innerHTML = hasil.map((d) => {
    const terpilih = String(pilihMM) === String(d.id);
    return `
    <tr data-mid="${d.id}" class="transition text-xs whitespace-nowrap ${terpilih ? 'baris-pilih' : 'hover:bg-kertas/60'}">
      <td class="px-2.5 py-2 whitespace-nowrap">
        <span class="text-left font-bold text-hijau whitespace-nowrap">${esc(d.nama_siswa)}</span>
      </td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/80">${esc(d.ttl || '-')}</td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/80">${esc(d.jenis_kelamin || '-')}</td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/80 tabular-nums">${esc(d.nisn || '-')}</td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/70 text-[11px]">${esc(d.no_surat || '-')}</td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/80">${esc(d.asal_sekolah || '-')}</td>
    </tr>`;
  }).join('');
  perbaruiAksiMutasi('masuk');
}

/* ==========================================================
   MUTASI KELUAR
   ========================================================== */

async function loadMutasiKeluar() {
  await muatIdentitasMutasi().catch(() => {});
  await muatIdentitasKop().catch(() => {});
  muatRombel().catch(() => {}); // nama rombel untuk modal pilih siswa mutasi keluar
  const { data, error } = await sb.from(MUTASI_KELUAR_TABLE).select('*').order('dibuat', { ascending: false });
  if (error) return alert(galat(error, 'Gagal memuat mutasi keluar'));
  daftarMK = data;
  renderTableMK();
  renderGrafikMK();
}

function hasilCariMK() {
  const q = ($('#mk-cari').value || '').trim().toLowerCase();
  return daftarMK.filter(d => 
    (d.nama_siswa || '').toLowerCase().includes(q) ||
    (d.sekolah_tujuan || '').toLowerCase().includes(q) ||
    (d.no_surat || '').toLowerCase().includes(q)
  );
}

function renderGrafikMK() {
  renderDonutChart('mk-grafik', daftarMK, 'Mutasi Keluar', {
    l: '#dc2626',
    p: '#851336'
  });
}

function renderTableMK() {
  tutupAksiMutasi('keluar');
  const tbody = $('#mk-tabel-body');
  if (!tbody) return;
  const hasil = hasilCariMK();
  if (pilihMK && !hasil.some((d) => String(d.id) === String(pilihMK))) pilihMK = null;
  $('#mk-jumlah').textContent = hasil.length + ' dari ' + daftarMK.length + ' siswa';

  if (!hasil.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="py-8 text-center text-xs text-ink/50">
          ${daftarMK.length ? 'Tidak ada data yang sesuai pencarian.' : 'Belum ada data siswa mutasi keluar. Klik tombol merah di kiri untuk input.'}
        </td>
      </tr>`;
    perbaruiAksiMutasi('keluar');
    return;
  }

  tbody.innerHTML = hasil.map((d) => {
    const terpilih = String(pilihMK) === String(d.id);
    return `
    <tr data-mid="${d.id}" class="transition text-xs whitespace-nowrap ${terpilih ? 'baris-pilih' : 'hover:bg-kertas/60'}">
      <td class="px-2.5 py-2 whitespace-nowrap">
        <span class="text-left font-bold text-[#851336] whitespace-nowrap">${esc(d.nama_siswa)}</span>
      </td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/80">${esc(d.tempat_tgl_lahir || '-')}</td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/80">${esc(d.jenis_kelamin || '-')}</td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/80 tabular-nums">${esc(d.nisn || '-')}</td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/70 text-[11px]">${esc(d.no_surat || '-')}</td>
      <td class="px-2.5 py-2 whitespace-nowrap text-ink/80">${esc(d.sekolah_tujuan || '-')}</td>
    </tr>`;
  }).join('');
  perbaruiAksiMutasi('keluar');
}

/* ==========================================================
   MODAL DETAIL SISWA (Compact Pop-up)
   ========================================================== */
function bukaModalDetail(d, type) {
  currentModalItem = d;
  currentModalType = type;
  const isMasuk = type === 'masuk';
  const fields = isMasuk ? FIELD_MASUK : FIELD_KELUAR;

  $('#md-nama').textContent = d.nama_siswa || 'Detail Siswa';
  $('#md-sub').textContent = (isMasuk ? 'Mutasi Masuk' : 'Mutasi Keluar') + (d.no_surat ? ' • No. ' + d.no_surat : '');

  let lastGroup = '';
  $('#md-isi').innerHTML = `
    <dl class="grid gap-x-4 gap-y-2 sm:grid-cols-2">
      ${fields.map(f => {
        let groupHdr = '';
        if (f.group && f.group !== lastGroup) {
          lastGroup = f.group;
          groupHdr = `<div class="sm:col-span-2 pt-2 border-t border-ink/10"><h4 class="font-extrabold text-xs uppercase tracking-wider ${isMasuk ? 'text-hijau' : 'text-[#851336]'}">${esc(f.group)}</h4></div>`;
        }
        return groupHdr + `
          <div>
            <dt class="text-[11px] font-semibold text-ink/60">${esc(f.label)}</dt>
            <dd class="text-xs font-bold text-ink break-words">${esc(v(d, f.k) || '-')}</dd>
          </div>`;
      }).join('')}
    </dl>`;

  const tombolSurat = isMasuk
    ? `<button id="mda-pdf" class="rounded-lg bg-hijau px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink shadow-sm transition">Unduh PDF</button>
       <button id="mda-word" class="rounded-lg border border-ink/20 bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-kertas shadow-sm transition">Unduh Word</button>
       <button id="mda-print" class="rounded-lg border border-ink/20 bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-kertas shadow-sm transition">Print</button>`
    : `<button id="mda-surat" class="rounded-lg bg-hijau px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink shadow-sm transition">Cetak / Unduh Surat</button>`;

  $('#md-actions').innerHTML = `
    <button id="mda-edit" class="rounded-lg border border-ink/20 bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-kertas shadow-sm transition">Edit</button>
    ${tombolSurat}
    <button id="mda-tutup" class="rounded-lg bg-ink/10 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-ink/20 transition">Tutup</button>`;

  $('#modal-mutasi-detail').classList.remove('hidden');
}

function tutupModalDetail() {
  $('#modal-mutasi-detail').classList.add('hidden');
  currentModalItem = null;
}

/* ==========================================================
   MODAL PILIHAN SURAT MUTASI KELUAR (Surat Pindah & Rekomendasi Dinas)
   ========================================================== */
function bukaModalCetakSurat(item) {
  if (!item) return;
  itemSuratKeluar = item;
  $('#mksurat-sub').textContent = (item.nama_siswa || '') + (item.no_surat ? ' • No. ' + item.no_surat : '');
  $('#mksurat-tujuan').textContent = item.sekolah_tujuan || 'Sekolah tujuan';
  $('#modal-mk-surat').classList.remove('hidden');
}

function tutupModalCetakSurat() {
  $('#modal-mk-surat').classList.add('hidden');
  itemSuratKeluar = null;
}

/* ==========================================================
   MODAL FORM INPUT / EDIT
   ========================================================== */
function bukaModalForm(d, type) {
  currentModalType = type;
  /* Mutasi keluar: baris tanpa "d" = input manual (tanpa siswa terkaitan);
     baris dengan "d" + mkLinked = prefill dari database siswa (rekaman baru). */
  if (type === 'keluar' && !d) mkLinked = null;
  currentModalItem = (d && !mkLinked) ? d : null;
  const isMasuk = type === 'masuk';
  const fields = isMasuk ? FIELD_MASUK : FIELD_KELUAR;

  $('#mf-judul').textContent = ((d && !mkLinked) ? 'Edit ' : 'Tambah ') + (isMasuk ? 'Siswa Mutasi Masuk' : 'Siswa Mutasi Keluar');
  /* Peringatan siswa yang diprefill dari database — akan dihapus setelah disimpan */
  const peringatan = mkLinked ? `
    <div class="sm:col-span-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
      Data <b>${esc(mkLinked.nama)}</b> (rombel ${esc(namaRombel(mkLinked.kelas_id)) || '—'}) terprefill dari <b>Database Siswa</b> —
      tinggal lengkapi No. Surat, Lampiran, Tanggal Surat &amp; data sekolah tujuan.
      <b>Setelah disimpan, siswa ini dihapus permanen dari Database Siswa (termasuk data absensinya).</b>
    </div>` : '';

  let lastGroup = '';
  const fieldsHtml = fields.map(f => {
    let groupHdr = '';
    if (f.group && f.group !== lastGroup) {
      lastGroup = f.group;
      groupHdr = `<div class="sm:col-span-2 pt-2 border-t border-ink/10"><h4 class="font-extrabold text-xs uppercase tracking-wider ${isMasuk ? 'text-hijau' : 'text-[#851336]'}">${esc(f.group)}</h4></div>`;
    }
    return groupHdr + `<label class="block text-xs font-bold text-ink">${esc(f.label)}${inputKolom(f, d ? v(d, f.k) : '')}</label>`;
  }).join('');

  $('#mf-form').innerHTML = `
    ${peringatan}
    ${fieldsHtml}
    <div class="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-ink/10 mt-2">
      <button type="button" id="mf-batal" class="rounded-lg border border-ink/20 px-4 py-2 text-xs font-semibold hover:bg-kertas">Batal</button>
      <button type="submit" class="rounded-lg ${isMasuk ? 'bg-hijau' : 'bg-[#851336]'} text-white px-5 py-2 text-xs font-bold hover:opacity-90 shadow transition">Simpan</button>
    </div>`;

  $('#modal-mutasi-form').classList.remove('hidden');
}

function tutupModalForm() {
  $('#modal-mutasi-form').classList.add('hidden');
  currentModalItem = null;
  mkLinked = null;
}

/* ==========================================================
   EVENT HANDLERS
   ========================================================== */

$('#mm-cari').oninput = renderTableMM;
$('#mm-tambah').onclick = () => bukaModalForm(null, 'masuk');

$('#mk-cari').oninput = renderTableMK;
/* Tombol input mutasi keluar: pilih dari database siswa, atau input manual */
$('#mk-tambah').onclick = () => bukaModalPilihSiswa();

/* Tutup menu Aksi saat klik di luar atau pindah menu */
document.addEventListener('click', (e) => {
  if (!e.target.closest('#mm-aksi')) tutupAksiMutasi('masuk');
  if (!e.target.closest('#mk-aksi')) tutupAksiMutasi('keluar');
});

$('#modal-mutasi-detail').onclick = e => {
  // satu jalur tutup untuk backdrop, tombol X header (md-tutup), dan tombol Tutup footer (mda-tutup)
  // pakai closest() agar klik pada ikon SVG di dalam tombol X tetap terdeteksi
  if (e.target.id === 'modal-mutasi-detail' || e.target.closest('#md-tutup, #mda-tutup')) tutupModalDetail();
  else if (e.target.id === 'mda-edit') {
    const item = currentModalItem, type = currentModalType;
    tutupModalDetail();
    bukaModalForm(item, type);
  }
  else if (e.target.id === 'mda-surat') {
    if (currentModalType === 'keluar' && currentModalItem) bukaModalCetakSurat(currentModalItem);
  }
  else if (e.target.id === 'mda-pdf') generatePdfMasuk(currentModalItem);
  else if (e.target.id === 'mda-word') generateWordMasuk(currentModalItem);
  else if (e.target.id === 'mda-print') printMasuk(currentModalItem);
};

$('#modal-mk-surat').onclick = e => {
  if (e.target.id === 'modal-mk-surat' || e.target.closest('#mksurat-tutup, #mksurat-batal')) {
    tutupModalCetakSurat();
    return;
  }
  const btn = e.target.closest('[data-surat-format]');
  if (!btn || !itemSuratKeluar) return;
  const item = itemSuratKeluar;
  const jenis = btn.dataset.suratJenis;
  const format = btn.dataset.suratFormat;
  tutupModalCetakSurat();
  if (format === 'pdf') generatePdfKeluar(item, jenis);
  else if (format === 'word') generateWordKeluar(item, jenis);
  else if (format === 'print') printKeluar(item, jenis);
};

$('#mf-tutup').onclick = tutupModalForm;
$('#modal-mutasi-form').onclick = e => {
  if (e.target.id === 'modal-mutasi-form' || e.target.id === 'mf-batal') tutupModalForm();
};

$('#mf-form').addEventListener('submit', async e => {
  e.preventDefault();
  const fd = new FormData(e.target), row = {};
  const isMasuk = currentModalType === 'masuk';
  const fields = isMasuk ? FIELD_MASUK : FIELD_KELUAR;
  const table = isMasuk ? MUTASI_MASUK_TABLE : MUTASI_KELUAR_TABLE;

  fields.forEach(f => {
    const val = (fd.get(f.k) || '').toString().trim();
    if (val) row[f.k] = val;
    else row[f.k] = null;
  });

  if (!row.nama_siswa) return alert('Nama siswa wajib diisi!');
  row.diperbarui = new Date().toISOString();

  // Jika nisn kosong pada mutasi masuk, hapus dari payload agar tidak error bila kolom belum di-alter di Supabase
  if (isMasuk && !row.nisn) delete row.nisn;
  // rombel (kolom baru) sama — dihapus dari payload saat kosong
  if (isMasuk && !row.rombel) delete row.rombel;

  const isEdit = !!currentModalItem;
  const { data, error } = await (isEdit
    ? sb.from(table).update(row).eq('id', currentModalItem.id).select().single()
    : sb.from(table).insert(row).select().single());

  if (error) {
    if (error.message && error.message.includes('nisn')) {
      alert('Kolom NISN belum ada di tabel mutasi_masuk Supabase. Silakan jalankan query: ALTER TABLE mutasi_masuk ADD COLUMN IF NOT EXISTS nisn text; di Supabase SQL Editor.');
    } else if (error.message && error.message.includes('rombel')) {
      alert('Kolom rombel belum ada di tabel mutasi_masuk Supabase. Silakan jalankan query: ALTER TABLE mutasi_masuk ADD COLUMN IF NOT EXISTS rombel text; di Supabase SQL Editor.');
    } else {
      alert(galat(error, 'Gagal menyimpan data'));
    }
    return;
  }

  /* Efek samping ke database siswa:
     - mutasi masuk BARU: siswa otomatis ditambah ke database siswa (field lain menyusul)
     - mutasi keluar terkait siswa database: siswa dihapus permanen dari database siswa */
  let pesan = '';
  if (isMasuk && !isEdit) {
    const { error: eSiswa } = await sb.from('siswa').insert(siswaRowDariMasuk(row));
    if (eSiswa) console.error('Gagal menambah siswa ke Database Siswa:', eSiswa);
    pesan = 'Mutasi masuk tersimpan. Data siswa ditambahkan ke Database Siswa (field yang belum ada bisa diisi menyusul).'
      + (eSiswa ? '\nNamun gagal menambah ke Database Siswa: ' + (eSiswa.code === '23505' ? 'NISN sudah dipakai siswa lain.' : 'coba tambahkan manual lewat menu Database Siswa.') : '');
  } else if (mkLinked) {
    const { error: eSiswa } = await sb.from('siswa').delete().eq('id', mkLinked.id);
    daftarSiswaDB = daftarSiswaDB.filter((x) => x.id !== mkLinked.id);
    if (eSiswa) console.error('Gagal menghapus siswa dari Database Siswa:', eSiswa);
    pesan = 'Mutasi keluar tersimpan. '
      + (eSiswa
        ? 'Namun gagal menghapus ' + mkLinked.nama + ' dari Database Siswa. Hapus manual lewat menu Database Siswa.'
        : mkLinked.nama + ' telah dihapus dari Database Siswa (termasuk data absensinya).');
  }

  // Selesai simpan: langsung tutup modal form dan refresh tabel tanpa memunculkan pop-up detail
  tutupModalForm();
  if (isMasuk) await loadMutasiMasuk();
  else await loadMutasiKeluar();
  if (pesan) alert(pesan);
});

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    tutupAksiMutasi('masuk');
    tutupAksiMutasi('keluar');
    // modal pilihan surat bisa bertumpuk di atas modal Detail: Esc tutup yang paling atas dulu
    if (!$('#modal-mk-surat').classList.contains('hidden')) {
      tutupModalCetakSurat();
      return;
    }
    tutupModalDetail();
    tutupModalForm();
    if (typeof tutupModalBatch === 'function') tutupModalBatch();
    document.querySelector('#modal-mk-pilih')?.remove();
  }
});

addEventListener('hashchange', () => {
  if (location.hash === '#mutasi-masuk') loadMutasiMasuk();
  else if (location.hash === '#mutasi-keluar') loadMutasiKeluar();
});
sb.auth.getSession().then(({ data }) => {
  if (data.session) {
    muatIdentitasMutasi().catch(() => {});
    muatIdentitasKop().catch(() => {});
    if (location.hash === '#mutasi-masuk') loadMutasiMasuk();
    else if (location.hash === '#mutasi-keluar') loadMutasiKeluar();
  }
});

/* ==========================================================
   PDF — file .pdf langsung unduh, dirender dari HTML surat
   yang SAMA PERSIS dengan format cetak (215x330mm F4)
   ========================================================== */
function bangunCetakDiv(html) {
  const div = document.createElement('div');
  div.className = 'cetak-f4';
  div.style.cssText = 'position:fixed;left:-10000px;top:0;background:#fff;';
  div.innerHTML = `<style>
    .cetak-f4 { width: 215mm; font-family:'Times New Roman',serif; font-size:11pt; line-height:1.25; color:#000;
                padding:12mm 15mm 12mm 20mm; box-sizing:border-box; }
    .cetak-f4 table { border-collapse:collapse; width:100%; margin:2px 0; }
    .cetak-f4 td, .cetak-f4 th { padding:1px 4px; vertical-align:top; font-size:11pt; }
    .cetak-f4 p { margin:2px 0; }
    .cetak-f4 .center { text-align:center; }
    .cetak-f4 .justify { text-align:justify; text-justify:inter-word; }
    .cetak-f4 .bold { font-weight:bold; }
    .cetak-f4 .underline { text-decoration:underline; }
    .cetak-f4 img { max-width:75px; height:auto; }
  </style>` + html;
  document.body.appendChild(div);
  return div;
}

async function buatPdfMutasi(html, namaFile) {
  const kopEsc = window.kopSuratMutasiUrl ? esc(window.kopSuratMutasiUrl) : '';
  if (kopEsc && html.includes(kopEsc)) {
    try {
      const response = await fetch(window.kopSuratMutasiUrl);
      if (response.ok) {
        const blob = await response.blob();
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        html = html.split(kopEsc).join(dataUrl);
      }
    } catch (e) {
      console.warn('Gambar kop surat tidak dapat disematkan ke PDF:', e);
    }
  }
  const div = bangunCetakDiv(html);
  try {
    // tunggu semua gambar (logo) benar-benar termuat sebelum digambar
    await Promise.all([...div.querySelectorAll('img')].map(img => img.decode().catch(() => {})));
    await new Promise(r => setTimeout(r, 80));
    const canvas = await html2canvas(div, { scale: 2, backgroundColor: '#ffffff' });
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: [215, 330], orientation: 'portrait' });
    const L = 215, T = 330;
    const tinggiMM = L * (canvas.height / canvas.width);
    if (tinggiMM <= T) {
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, L, tinggiMM);
    } else {
      // isi melebihi 1 lembar: potong per halaman
      const pxPerMM = canvas.width / L;
      const pxTinggiLembar = T * pxPerMM;
      let sisa = canvas.height, hal = 0;
      while (sisa > 0) {
        const ambil = Math.min(pxTinggiLembar, sisa);
        const pot = document.createElement('canvas');
        pot.width = canvas.width; pot.height = ambil;
        pot.getContext('2d').drawImage(canvas, 0, hal * pxTinggiLembar, canvas.width, ambil, 0, 0, canvas.width, ambil);
        if (hal > 0) pdf.addPage([215, 330], 'portrait');
        pdf.addImage(pot.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, L, ambil / pxPerMM);
        sisa -= ambil; hal++;
      }
    }
    pdf.save(namaFile);
  } catch (err) {
    console.error('Gagal membuat PDF:', err);
    alert('Gagal membuat PDF. Coba lagi atau hubungi admin.');
  } finally {
    div.remove();
  }
}

const namaAman = (d) => ('-' + ((d && d.nama_siswa) || 'siswa')).replace(/[^\w-]+/g, '-');

function generatePdfMasuk(d) {
  buatPdfMutasi(htmlSuratMasuk(d), 'Surat-Mutasi-Masuk' + namaAman(d) + '.pdf');
}

function generatePdfKeluar(d, jenis = 'pindah') {
  if (jenis === 'rekomendasi') {
    buatPdfMutasi(htmlSuratRekomendasiKeluar(d), 'Surat-Rekomendasi-Dinas' + namaAman(d) + '.pdf');
    return;
  }
  buatPdfMutasi(htmlSuratKeluar(d), 'Surat-Mutasi-Keluar' + namaAman(d) + '.pdf');
}

/* ==========================================================
   GENERATE WORD (.doc) — FORMAT F4 & TANPA PROMPT CONVERT
   ========================================================== */
function downloadAsWord(html, filename) {
  /* HTML biasa ber-prefix BOM — Word membukanya langsung sebagai dokumen
     (tanpa dialog konversi/Protected View) dengan kertas F4 pada Print Layout. */
  const fullHtml = `<html xmlns:v="urn:schemas-microsoft-com:vml"
xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns:m="http://schemas.microsoft.com/office/2004/12/omml"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<title>${esc(filename)}</title>
<!--[if gte mso 9]>
<xml>
<w:WordDocument>
<w:View>Print</w:View>
<w:Zoom>100</w:Zoom>
<w:DoNotOptimizeForBrowser/>
</w:WordDocument>
</xml>
<![endif]-->
<style>
@page WordSection1 {
  size: 215.9mm 330.2mm; /* F4 / Folio */
  margin: 8mm 15mm 6mm 20mm;
  mso-header-margin: .5in;
  mso-footer-margin: .5in;
  mso-paper-source: 0;
}
div.WordSection1 { page: WordSection1; }
body { font-family: 'Times New Roman', serif; font-size: 11pt; color: #000; line-height: 1.25; }
table { border-collapse: collapse; width: 100%; margin: 2px 0; }
td, th { padding: 1px 4px; vertical-align: top; font-size: 11pt; }
p { margin: 2px 0; }
tr { page-break-inside: avoid; }
.center { text-align: center; }
.justify { text-align: justify; }
.bold { font-weight: bold; }
.underline { text-decoration: underline; }
img { max-width: 75px; height: auto; }
</style>
</head>
<body>
<div class="WordSection1">
${html}
</div>
</body>
</html>`;

  const blob = new Blob(['\ufeff' + fullHtml], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function htmlSuratMasuk(d) {
  const tanggalStr = d.tanggal_surat ? tglID(new Date(d.tanggal_surat + 'T00:00:00')) : '_______________';
  return `
    ${kopSuratHTML()}
    <p class="center bold underline" style="font-size:13pt;margin-top:12px;">SURAT KETERANGAN MENERIMA SISWA PINDAHAN</p>
    <p class="center" style="margin-bottom:14px;">No. : ${nomorSurat(d.no_surat, '400.7.22.1/____/SDN.SKM.03/____/____')}</p>

    <p>Yang bertanda tangan di bawah ini :</p>
    <table>
      <tr><td style="width:25px;"></td><td style="width:140px;">Nama</td><td style="width:10px;">:</td><td class="bold">${esc(namaKepsekMutasi())}</td></tr>
      <tr><td></td><td>NIP</td><td>:</td><td>${esc(nipKepsekMutasi())}</td></tr>
      <tr><td></td><td>Pangkat/Gol</td><td>:</td><td>${esc(d.pangkat_gol || 'Pembina Utama Muda / IVc')}</td></tr>
      <tr><td></td><td>Jabatan</td><td>:</td><td>${esc(d.jabatan_kepsek || 'Kepala Sekolah')}</td></tr>
      <tr><td></td><td>Unit Kerja</td><td>:</td><td class="justify">${esc(d.unit_kerja || 'SDN Sukamahi 03, Kec. Cikarang Pusat')}</td></tr>
    </table>

    <p style="margin-top:12px;">Menerangkan bahwa siap menerima siswa pindahan :</p>
    <table>
      <tr><td style="width:25px;"></td><td style="width:140px;">Nama</td><td style="width:10px;">:</td><td class="bold">${esc(d.nama_siswa || '')}</td></tr>
      <tr><td></td><td>TTL</td><td>:</td><td>${esc(d.ttl || '')}</td></tr>
      <tr><td></td><td>Jenis Kelamin</td><td>:</td><td>${esc(d.jenis_kelamin || '')}</td></tr>
      ${d.nisn ? `<tr><td></td><td>NISN</td><td>:</td><td>${esc(d.nisn)}</td></tr>` : ''}
      <tr><td></td><td>Asal Sekolah</td><td>:</td><td class="justify">${esc(d.asal_sekolah || '')}</td></tr>
      <tr><td></td><td>Kelas</td><td>:</td><td>${esc(d.kelas || '')}</td></tr>
    </table>

    <p class="bold" style="margin-top:12px;">Dengan Persyaratan :</p>
    <table style="margin-left:15px;">
      <tr><td style="width:25px;">1.</td><td>Membawa Surat Pindah/mutasi dari Sekolah asal.</td></tr>
      <tr><td>2.</td><td>Membawa Surat Mutasi Dapodik dari Sekolah asal.</td></tr>
      <tr><td>3.</td><td>Membawa Fotocopy Raport (dari sekolah asal).</td></tr>
      <tr><td>4.</td><td>Menyerahkan fotocopy KK (Kartu Keluarga).</td></tr>
      <tr><td>5.</td><td>Menyerahkan Fotocopy Akta Kelahiran.</td></tr>
      <tr><td>6.</td><td>Menyerahkan Fotocopy KTP kedua orang tua.</td></tr>
    </table>

    <p class="justify" style="margin-top:14px;">Demikian surat keterangan ini dibuat untuk dipergunakan dan dipatuhi sebagaimana mestinya.</p>

    <br/><br/>
    <table style="width:100%;">
      <tr><td style="width:55%;"></td><td>Cikarang Pusat, ${esc(tanggalStr)}</td></tr>
      <tr><td></td><td>Kepala SDN Sukamahi 03,</td></tr>
      <tr><td></td><td><br/><br/><br/><br/><br/></td></tr>
      <tr><td></td><td class="bold underline">${esc(namaKepsekMutasi())}</td></tr>
      <tr><td></td><td>NIP. ${esc(nipKepsekMutasi())}</td></tr>
    </table>`;
}

function generateWordMasuk(d) {
  downloadAsWord(htmlSuratMasuk(d), 'Surat-Mutasi-Masuk-' + (d.nama_siswa || 'siswa').replace(/[^\w]+/g, '-') + '.doc');
}

function htmlSuratKeluar(d) {
  const tanggalSurat = d.tanggal_surat ? tglID(new Date(d.tanggal_surat + 'T00:00:00')) : '_______________';
  return `
    ${kopSuratHTML()}
    <table style="width:100%;">
      <tr>
        <td style="width:60px;"></td><td></td><td></td>
        <td style="width:11mm;"></td>
        <td style="width:44%;vertical-align:top;">Cikarang Pusat, ${esc(tanggalSurat)}</td>
      </tr>
      <tr>
        <td>Nomor</td><td>:</td>
        <td style="white-space:nowrap;">${nomorSurat(d.no_surat, '400.3.12.1/____/SDN.SKM.03/____/____')}</td>
        <td></td><td style="vertical-align:top;">Kepada Yth.</td>
      </tr>
      <tr>
        <td>Lampiran</td><td>:</td><td>${esc(d.lampiran || '-')}</td>
        <td></td>
        <td style="vertical-align:top;">${d.sekolah_tujuan ? 'Kepala <span class="bold">' + esc(d.sekolah_tujuan) + '.</span>' : 'Kepala _______________'}</td>
      </tr>
      <tr>
        <td>Perihal</td><td>:</td><td>Surat Mutasi/Pindah Sekolah</td>
        <td></td><td style="vertical-align:top;">di</td>
      </tr>
      <tr>
        <td></td><td></td><td></td>
        <td></td><td style="vertical-align:top;">Tempat</td>
      </tr>
    </table>

    <p class="justify" style="margin-top:8px;">Kepala Sekolah Dasar Negeri Sukamahi 03 Kecamatan Cikarang Pusat Kabupaten Bekasi, dengan ini memberikan izin pindah sekolah/rayon kepada:</p>

    <table>
      <tr><td style="width:25px;"></td><td style="width:140px;">Nama</td><td style="width:10px;">:</td><td class="bold">${esc(d.nama_siswa || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Tempat, Tgl. Lahir</td><td>:</td><td>${esc(d.tempat_tgl_lahir || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Jenis Kelamin</td><td>:</td><td>${esc(d.jenis_kelamin || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>NISN</td><td>:</td><td>${esc(d.nisn || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Kelas</td><td>:</td><td>${esc(d.kelas || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Asal Sekolah</td><td>:</td><td>${esc(d.asal_sekolah || 'SDN SUKAMAHI 03')}</td></tr>
      <tr><td style="width:25px;"></td><td>Alamat Sekolah</td><td>:</td><td class="justify">${esc(d.alamat_sekolah || 'Jl. Raya Sukamahi Kp. Cimahi Rt. 007/004 Ds. Sukamahi Kec. Cikarang Pusat Kab. Bekasi')}</td></tr>
    </table>

    <table style="margin-top:4px;">
      <tr><td style="width:25px;"></td><td style="width:140px;">Nama Orang Tua</td><td style="width:10px;">:</td><td>Ayah : ${esc(d.nama_ayah || '_______________')}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Ibu : ${esc(d.nama_ibu || '_______________')}</td></tr>
      <tr><td style="width:25px;"></td><td>Alamat Orang Tua</td><td>:</td><td class="justify">${esc(d.alamat_ortu || '_______________')}</td></tr>
    </table>

    <p class="bold" style="margin-top:8px;">Melanjutkan / Pindah ke :</p>
    <table>
      <tr><td style="width:25px;"></td><td style="width:140px;">Nama Sekolah</td><td style="width:10px;">:</td><td class="bold">${esc(d.sekolah_tujuan || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Kecamatan</td><td>:</td><td>${esc(d.kecamatan_tujuan || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Kabupaten / Kota</td><td>:</td><td>${esc(d.kabupaten_tujuan || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Provinsi</td><td>:</td><td>${esc(d.provinsi_tujuan || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Alasan</td><td>:</td><td class="justify">${esc(d.alasan_pindah || '')}</td></tr>
    </table>

    <p class="justify" style="margin-top:8px;">Demikian surat ini kami buat untuk dipergunakan sebagaimana mestinya dan agar menjadi maklum adanya.</p>

    <table style="width:100%;margin-top:6px;">
      <tr><td style="width:55%;"></td><td>Kepala SDN Sukamahi 03,</td></tr>
      <tr><td></td><td><br/><br/><br/><br/><br/></td></tr>
      <tr><td></td><td class="bold underline">${esc(namaKepsekMutasi())}</td></tr>
      <tr><td></td><td>NIP. ${esc(nipKepsekMutasi())}</td></tr>
    </table>

    <hr style="border:0;border-top:1px solid #000;margin:10px 0 8px 0;"/>

    <p>NSS : __________________________________________________</p>
    <table>
      <tr><td style="width:140px;">Nama Sekolah</td><td style="width:10px;">:</td><td>________________________________________________</td></tr>
      <tr><td>Status Sekolah</td><td>:</td><td>________________________________________________</td></tr>
      <tr><td>Alamat</td><td>:</td><td>________________________________________________</td></tr>
      <tr><td>Kecamatan</td><td>:</td><td>________________________________________________</td></tr>
      <tr><td>Kabupaten</td><td>:</td><td>________________________________________________</td></tr>
      <tr><td>Nama Siswa</td><td>:</td><td>________________________________________________</td></tr>
      <tr><td>Diterima di Kelas</td><td>:</td><td>________________________________________________</td></tr>
    </table>

    <table style="width:100%;margin-top:6px;">
      <tr><td style="width:55%;"></td><td>____________________, __________________</td></tr>
      <tr><td></td><td>Kepala Sekolah,</td></tr>
      <tr><td></td><td><br/><br/><br/></td></tr>
      <tr><td></td><td>________________________________________</td></tr>
      <tr><td></td><td>NIP.</td></tr>
    </table>`;
}

function htmlSuratRekomendasiKeluar(d) {
  const tanggalSurat = d.tanggal_surat ? tglID(new Date(d.tanggal_surat + 'T00:00:00')) : '_______________';
  return `
    <div style="line-height:150%;">
    ${kopSuratHTML()}
    <table style="width:100%;margin:0;line-height:100%;">
      <tr>
        <td style="width:60px;"></td><td></td><td></td>
        <td style="width:11mm;"></td>
        <td style="width:44%;vertical-align:top;">Cikarang Pusat, ${esc(tanggalSurat)}</td>
      </tr>
      <tr>
        <td>Nomor</td><td>:</td>
        <td style="white-space:nowrap;">${nomorSurat(d.no_surat, '400.3.12.1/____/SDN.SKM.03/____/____')}</td>
        <td></td><td style="vertical-align:top;">Kepada Yth.</td>
      </tr>
      <tr>
        <td>Lampiran</td><td>:</td><td>${esc(d.lampiran || '-')}</td>
        <td></td>
        <td style="vertical-align:top;">Kepala Dinas Pendidikan Kab. Bekasi</td>
      </tr>
      <tr>
        <td>Perihal</td><td>:</td><td>Permohonan Rekomendasi Surat Keterangan Pindah</td>
        <td></td><td style="vertical-align:top;">di<br/>Bekasi</td>
      </tr>
    </table>

    <p class="justify" style="margin-top:20pt;">Kepala Sekolah Dasar Negeri Sukamahi 03 Kecamatan Cikarang Pusat Kabupaten Bekasi, dengan ini melaporkan bahwa :</p>

    <table>
      <tr><td style="width:25px;"></td><td style="width:140px;">Nama</td><td style="width:10px;">:</td><td class="bold">${esc(d.nama_siswa || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Tempat, Tgl. Lahir</td><td>:</td><td>${esc(d.tempat_tgl_lahir || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Jenis Kelamin</td><td>:</td><td>${esc(d.jenis_kelamin || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>NISN</td><td>:</td><td>${esc(d.nisn || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Kelas</td><td>:</td><td>${esc(d.kelas || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Asal Sekolah</td><td>:</td><td>${esc(d.asal_sekolah || 'SDN SUKAMAHI 03')}</td></tr>
      <tr><td style="width:25px;"></td><td>Alamat Sekolah</td><td>:</td><td class="justify">${esc(d.alamat_sekolah || 'Jl. Raya Sukamahi Kp. Cimahi Rt. 007/004 Ds. Sukamahi Kec. Cikarang Pusat Kab. Bekasi')}</td></tr>
    </table>

    <table style="margin-top:4px;">
      <tr><td style="width:25px;"></td><td style="width:140px;">Nama Orang Tua</td><td style="width:10px;">:</td><td>Ayah : ${esc(d.nama_ayah || '_______________')}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Ibu : ${esc(d.nama_ibu || '_______________')}</td></tr>
      <tr><td style="width:25px;"></td><td>Alamat Orang Tua</td><td>:</td><td class="justify">${esc(d.alamat_ortu || '_______________')}</td></tr>
    </table>

    <p class="bold" style="margin-top:8px;">Melanjutkan / Pindah ke :</p>
    <table>
      <tr><td style="width:25px;"></td><td style="width:140px;">Nama Sekolah</td><td style="width:10px;">:</td><td class="bold">${esc(d.sekolah_tujuan || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Kecamatan</td><td>:</td><td>${esc(d.kecamatan_tujuan || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Kabupaten / Kota</td><td>:</td><td>${esc(d.kabupaten_tujuan || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Provinsi</td><td>:</td><td>${esc(d.provinsi_tujuan || '')}</td></tr>
      <tr><td style="width:25px;"></td><td>Alasan</td><td>:</td><td class="justify">${esc(d.alasan_pindah || '')}</td></tr>
    </table>

    <p class="justify" style="margin-top:8px;">Demikian surat ini kami buat dengan sebenar-benarnya dan mohon diperhatikan, atas rekomendasi pindah rayon dari wilayah Dapodik (Dinas Pendidikan) Kabupaten Bekasi.</p>

    <table style="width:100%;margin-top:24pt;">
      <tr><td style="width:55%;padding:0 4px;"></td><td style="padding:0 4px;">Kepala SDN Sukamahi 03,</td></tr>
      <tr><td style="padding:0 4px;"></td><td style="padding:0 4px;"><br/><br/><br/><br/><br/></td></tr>
      <tr>
        <td style="padding:0 4px;"></td>
        <td style="padding:0 4px;">
          <div class="bold underline" style="line-height:100%;margin:0;padding:0;">${esc(namaKepsekMutasi())}</div>
          <div style="line-height:100%;margin:0;padding:0;">NIP. ${esc(nipKepsekMutasi())}</div>
        </td>
      </tr>
    </table>
    </div>`;
}

function generateWordKeluar(d, jenis = 'pindah') {
  const rekomendasi = jenis === 'rekomendasi';
  const html = rekomendasi ? htmlSuratRekomendasiKeluar(d) : htmlSuratKeluar(d);
  const nama = (d.nama_siswa || 'siswa').replace(/[^\w]+/g, '-');
  downloadAsWord(html, (rekomendasi ? 'Surat-Rekomendasi-Dinas-' : 'Surat-Mutasi-Keluar-') + nama + '.doc');
}

/* ==========================================================
   PRINT — FORMAT F4 FOLIO (FIT PROPOSIONAL 1 LEMBAR)
   ========================================================== */
function openPrintWindow(html, title) {
  const win = window.open('', '_blank');
  if (!win) return alert('Pop-up diblokir browser. Izinkan pop-up untuk halaman ini, lalu coba lagi.');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob: https:">
    <style>
      @page {
        size: 215mm 330mm; /* Standar F4 / Folio */
        margin: 0; /* margin 0 = Chrome tidak menggambar header/footer (tanggal, judul, about:blank) */
      }
      @media print {
        html, body {
          width: 215mm;
          margin: 0 auto;
          padding: 0;
        }
        .page-container {
          padding: 8mm 15mm 6mm 20mm; /* atas kanan bawah kiri — hemat, isi lebih memenuhi kertas */
          page-break-after: avoid;
          page-break-inside: avoid;
        }
      }
      body {
        font-family: 'Times New Roman', serif;
        font-size: 12pt;
        color: #000;
        margin: 0 auto;
        padding: 0; /* margin diatur @page saja — jangan ditumpuk lagi */
        line-height: 1.25;
      }
      table { border-collapse: collapse; width: 100%; margin: 2px 0; }
      td, th { padding: 1px 4px; vertical-align: top; font-size: 11pt; }
      p { margin: 2px 0; }
      .center { text-align: center; }
      .justify { text-align: justify; text-justify: inter-word; }
      .bold { font-weight: bold; }
      .underline { text-decoration: underline; }
    </style></head><body><div class="page-container">${html}</div></body></html>`);
  win.document.close();
  win.onload = () => { win.print(); };
}

function printMasuk(d) {
  openPrintWindow(htmlSuratMasuk(d), 'Surat Mutasi Masuk - ' + (d.nama_siswa || ''));
}

function printKeluar(d, jenis = 'pindah') {
  const rekomendasi = jenis === 'rekomendasi';
  const html = rekomendasi ? htmlSuratRekomendasiKeluar(d) : htmlSuratKeluar(d);
  openPrintWindow(html, (rekomendasi ? 'Surat Permohonan Rekomendasi - ' : 'Surat Mutasi Keluar - ') + (d.nama_siswa || ''));
}

/* ==========================================================
   UPLOAD BATCH (Excel) — header kolom = key FIELD_*
   ========================================================== */
let batchType = 'masuk', batchRows = [];
const batchFields = () => batchType === 'masuk' ? FIELD_MASUK : FIELD_KELUAR;
const batchTable = () => batchType === 'masuk' ? MUTASI_MASUK_TABLE : MUTASI_KELUAR_TABLE;
/* Batas per request insert Supabase — file besar dipecah agar tidak kena limit payload/timeout */
const UKURAN_CHUNK_BATCH = 200;

async function unduhTemplateBatch(type) {
  await muatRombel().catch(() => {}); // pastikan opsi kolom rombel sudah termuat
  let X;
  try { X = await muatXlsx(); } catch (e) { return alert(galatXlsx(e)); }
  const fields = type === 'masuk' ? FIELD_MASUK : FIELD_KELUAR;
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([fields.map((f) => f.k)]), 'data');
  X.writeFile(wb, 'template-mutasi-' + type + '.xlsx');
}

function bukaModalBatch(type) {
  batchType = type; batchRows = [];
  $('#mb-judul').textContent = 'Upload Batch Mutasi ' + (type === 'masuk' ? 'Masuk' : 'Keluar');
  $('#mb-file').value = ''; $('#mb-preview').innerHTML = ''; $('#mb-hasil').textContent = '';
  $('#modal-mutasi-batch').classList.remove('hidden');
}

function tutupModalBatch() { $('#modal-mutasi-batch').classList.add('hidden'); batchRows = []; }

$('#mm-batch').onclick = () => bukaModalBatch('masuk');
$('#mk-batch').onclick = () => bukaModalBatch('keluar');
$('#mm-template').onclick = () => unduhTemplateBatch('masuk');
$('#mk-template').onclick = () => unduhTemplateBatch('keluar');
$('#mb-template-link').onclick = () => unduhTemplateBatch(batchType);
$('#mb-tutup').onclick = tutupModalBatch;
$('#mb-batal').onclick = tutupModalBatch;
$('#modal-mutasi-batch').onclick = (e) => { if (e.target.id === 'modal-mutasi-batch') tutupModalBatch(); };

$('#mb-file').onchange = async (e) => {
  let X;
  try { X = await muatXlsx(); } catch (err) { return alert(galatXlsx(err)); }
  await muatRombel().catch(() => {}); // pastikan kolom rombel ikut pada kunci field (mutasi masuk)
  const file = e.target.files[0];
  if (!file) return;
  const wb = X.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  const json = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  const keys = batchFields().map((f) => f.k);
  batchRows = json.map((r) => {
    const row = {};
    keys.forEach((k) => {
      const val = r[k];
      row[k] = (val instanceof Date ? val.toISOString().slice(0, 10) : String(val ?? '').trim()) || null;
    });
    return row;
  }).filter((r) => r.nama_siswa);
  const lewati = json.length - batchRows.length;
  $('#mb-hasil').textContent = batchRows.length + ' baris siap diunggah' + (lewati ? ', ' + lewati + ' baris dilewati (nama kosong)' : '');
  $('#mb-preview').innerHTML = batchRows.length ? `<table class="w-full text-left"><thead><tr><th class="px-2 py-1">Nama Siswa</th><th class="px-2 py-1">NISN</th><th class="px-2 py-1">No. Surat</th></tr></thead><tbody>${batchRows.slice(0, 5).map((r) => `<tr class="border-t border-ink/10"><td class="px-2 py-1 font-semibold">${esc(r.nama_siswa)}</td><td class="px-2 py-1">${esc(r.nisn || '-')}</td><td class="px-2 py-1">${esc(r.no_surat || '-')}</td></tr>`).join('')}</tbody></table>${batchRows.length > 5 ? `<p class="px-2 py-1 text-ink/60">...dan ${batchRows.length - 5} baris lagi</p>` : ''}` : '';
};

$('#mb-simpan').onclick = async () => {
  if (!batchRows.length) return alert('Belum ada data. Pilih file Excel sesuai format dulu.');
  const type = batchType;
  const table = batchTable();
  const rows = batchRows.map((r) => ({ ...r, diperbarui: new Date().toISOString() }));
  if (type === 'masuk') rows.forEach((r) => { if (!r.nisn) delete r.nisn; if (!r.rombel) delete r.rombel; });

  const btn = $('#mb-simpan');
  btn.disabled = true;
  let tersimpan = 0;
  try {
    for (let i = 0; i < rows.length; i += UKURAN_CHUNK_BATCH) {
      const potongan = rows.slice(i, i + UKURAN_CHUNK_BATCH);
      $('#mb-hasil').textContent = `Menyimpan ${tersimpan}/${rows.length} baris...`;
      const { error } = await sb.from(table).insert(potongan);
      if (error) throw error;
      tersimpan += potongan.length;
    }
  } catch (error) {
    // sebagian chunk mungkin sudah masuk — refresh tabel agar data yang tersimpan tetap terlihat
    $('#mb-hasil').textContent = '';
    let pesan = galat(error, `Gagal menyimpan batch (${tersimpan}/${rows.length} baris tersimpan)`);
    if (error.message && error.message.includes('rombel')) pesan = 'Kolom rombel belum ada di tabel mutasi_masuk Supabase. Silakan jalankan query: ALTER TABLE mutasi_masuk ADD COLUMN IF NOT EXISTS rombel text; di Supabase SQL Editor, lalu ulangi upload.';
    alert(pesan);
    if (tersimpan) {
      if (type === 'masuk') await loadMutasiMasuk();
      else await loadMutasiKeluar();
    }
    return;
  } finally {
    btn.disabled = false;
  }

  /* Mutasi masuk: setiap baris yang valid juga ditambahkan ke database siswa
     (nama, TTL, jenis kelamin, NISN, rombel — field lain menyusul lewat Database Siswa). */
  let pesan = rows.length + ' data berhasil disimpan.';
  if (type === 'masuk') {
    await muatRombel().catch(() => {});
    const calon = rows.filter((r) => r.nama_siswa).map((r) => siswaRowDariMasuk(r));
    let tersimpanS = 0;
    let galatS = null;
    for (let i = 0; i < calon.length; i += 100) {
      const potongan = calon.slice(i, i + 100);
      const { error } = await sb.from('siswa').insert(potongan);
      if (error) { galatS = error; break; }
      tersimpanS += potongan.length;
    }
    if (calon.length) {
      if (galatS) console.error('Gagal menambah siswa hasil import mutasi:', galatS);
      pesan += '\n\nDatabase Siswa: ' + tersimpanS + ' dari ' + calon.length + ' siswa ditambahkan'
        + (galatS ? ' (gagal: ' + (galatS.code === '23505' ? 'NISN sudah dipakai siswa lain.' : 'coba tambahkan manual lewat menu Database Siswa.') + ')' : ' - field yang belum ada bisa diisi menyusul.');
    }
  }

  tutupModalBatch();
  if (type === 'masuk') await loadMutasiMasuk(); else await loadMutasiKeluar();
  alert(pesan);
};

/* ==========================================================
   RAG CHAT — Tanya Jawab Data Mutasi (via Gemini + pgvector)
   ========================================================== */
let ragChatHistory = [];

function bukaModalRAG() {
  $('#rag-chat-messages').innerHTML = '';
  ragChatHistory = [];
  $('#modal-rag-chat').classList.remove('hidden');
  $('#rag-input').focus();
  tambahPesanRAG('assistant', 'Halo! Saya siap menjawab pertanyaan tentang data mutasi masuk/keluar. Contoh: "Berapa siswa pindah ke Bekasi tahun ini?" atau "Siapa siswa yang pindah dari SDN Sukamahi 03?"');
}

function tutupModalRAG() {
  $('#modal-rag-chat').classList.add('hidden');
}

function tambahPesanRAG(role, content) {
  const el = document.createElement('div');
  el.className = `mb-3 p-3 rounded-lg ${role === 'user' ? 'bg-hijau/10 ml-8 text-right' : 'bg-ink/5 mr-8'}`;
  el.innerHTML = `<div class="text-xs font-semibold ${role === 'user' ? 'text-hijau' : 'text-ink/60'}">${role === 'user' ? 'Anda' : 'Asisten'}</div><div class="text-sm whitespace-pre-wrap">${esc(content)}</div>`;
  $('#rag-chat-messages').appendChild(el);
  $('#rag-chat-messages').scrollTop = $('#rag-chat-messages').scrollHeight;
}

async function kirimPesanRAG() {
  const input = $('#rag-input');
  const query = input.value.trim();
  if (!query) return;

  input.value = '';
  input.disabled = true;
  $('#rag-kirim').disabled = true;

  tambahPesanRAG('user', query);
  ragChatHistory.push({ role: 'user', content: query });

  const loadingEl = document.createElement('div');
  loadingEl.id = 'rag-loading';
  loadingEl.className = 'mb-3 p-3 rounded-lg bg-ink/5 mr-8 text-sm text-ink/60 animate-pulse';
  loadingEl.textContent = 'Mencari data dan memproses...';
  $('#rag-chat-messages').appendChild(loadingEl);
  $('#rag-chat-messages').scrollTop = $('#rag-chat-messages').scrollHeight;

  try {
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch(`${SUPABASE_URL}/functions/v1/rag`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + session.access_token,
        'apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ action: 'ask', query, history: ragChatHistory.slice(-10) }),
    });
    const data = await res.json();
    loadingEl.remove();

    if (data.error) throw new Error(data.error);

    tambahPesanRAG('assistant', data.answer);
    ragChatHistory.push({ role: 'assistant', content: data.answer });

    // Show sources if any
    if (data.sources?.length) {
      const srcEl = document.createElement('div');
      srcEl.className = 'mb-3 p-2 rounded bg-ink/5 text-[11px] text-ink/70 border border-ink/10';
      srcEl.innerHTML = '<strong>Sumber:</strong><br>' + data.sources.map((s, i) =>
        `${i + 1}. ${esc(s.nama_siswa)} (${s._table === 'mutasi_masuk' ? 'Masuk' : 'Keluar'}) — ${Math.round(s.similarity * 100)}%`
      ).join('<br>');
      $('#rag-chat-messages').appendChild(srcEl);
    }
  } catch (e) {
    loadingEl.remove();
    console.error('Chat RAG gagal:', e);
    tambahPesanRAG('assistant', 'Maaf, terjadi kesalahan. Coba lagi nanti.');
  } finally {
    input.disabled = false;
    $('#rag-kirim').disabled = false;
    input.focus();
  }
}

async function generateEmbeddingsRAG(type) {
  const btn = type === 'masuk' ? $('#rag-embed-masuk') : $('#rag-embed-keluar');
  const original = btn.textContent;
  btn.textContent = 'Memproses...';
  btn.disabled = true;

  try {
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch(`${SUPABASE_URL}/functions/v1/rag`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + session.access_token,
        'apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ action: 'embed', type }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    alert(`Berhasil generate embedding untuk ${data.embedded} data mutasi ${type}.`);
  } catch (e) {
    console.error('Gagal generate embedding RAG:', e);
    alert('Gagal membuat embedding. Coba lagi atau hubungi admin.');
  } finally {
    btn.textContent = original;
    btn.disabled = false;
  }
}

// Event listeners for RAG
$('#rag-tutup').onclick = tutupModalRAG;
$('#rag-kirim').onclick = kirimPesanRAG;
$('#rag-input').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); kirimPesanRAG(); } };
$('#rag-embed-masuk').onclick = () => generateEmbeddingsRAG('masuk');
$('#rag-embed-keluar').onclick = () => generateEmbeddingsRAG('keluar');
$('#btn-rag-chat').onclick = bukaModalRAG;
