/* Database Siswa (admin): data siswa, kelas & wali kelas, kenaikan kelas, upload batch Excel.
   Akses ditegakkan RLS (migrasi 014); pengecekan adalah di sini hanya pelengkap UI. */
let sKelas = [], sSiswa = [], sGuru = [], sSetelan = {}, sMutasiMasuk = [];
let sTab = 'data', sCari = '', sFilter = '', sPilihId = null;

/* Satu daftar kolom dipakai template batch DAN hasil "Unduh Data Excel"
   agar file unduhan bisa langsung diunggah balik lewat Upload Batch. */
const S_KOLOM_BATCH = ['No', 'Nama Siswa', 'L/P', 'NIS', 'NISN', 'Tempat Lahir', 'Tanggal Lahir', 'NIK', 'Agama', 'Alamat', 'No Hp. Orang Tua', 'Nama Ayah', 'Nama Ibu', 'Pekerjaan Orang Tua', 'Rombel/Kelas', 'Status'];
const S_AGAMA = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];
const S_PEKERJAAN = ['PNS', 'Buruh', 'Pegawai Swasta', 'Wiraswasta', 'Lain-lain'];
/* Samakan penulisan bebas (hasil import lama) ke lima pilihan resmi F1. */
function sNormPekerjaan(v) {
  const t = String(v ?? '').trim().toLowerCase();
  if (!t) return null;
  if (['pns', 'asn', 'pppk', 'pemerintah', 'pegawai negeri'].includes(t)) return 'PNS';
  if (['buruh', 'buruh pabrik', 'buruh tani', 'buruh harian'].includes(t)) return 'Buruh';
  if (['pegawai swasta', 'swasta', 'karyawan swasta', 'karyawan', 'pegawai'].includes(t)) return 'Pegawai Swasta';
  if (['wiraswasta', 'wirausaha', 'pedagang', 'pengusaha', 'dagang'].includes(t)) return 'Wiraswasta';
  return 'Lain-lain';
}
const S_BTN = 'rounded-lg bg-hijau text-white text-xs font-semibold px-3 py-1.5 hover:bg-ink';
const S_BTN_O = 'rounded-lg border border-hijau text-hijau text-xs font-semibold px-3 py-1.5 hover:bg-hijau hover:text-white';
/* Tombol tab berwarna mengikuti contoh: Kelas & Wali Kelas = biru, Kenaikan Kelas = hijau muda */
const S_TAB_KELAS = 'rounded-lg bg-[#2FA8E0] text-white text-xs font-semibold px-3 py-1.5 hover:bg-[#2389BA]';
const S_TAB_KELAS_ON = 'rounded-lg bg-[#2389BA] text-white text-xs font-semibold px-3 py-1.5 shadow-sm';
const S_TAB_NAIK = 'rounded-lg bg-[#8BC34A] text-white text-xs font-semibold px-3 py-1.5 hover:bg-[#71A93B]';
const S_TAB_NAIK_ON = 'rounded-lg bg-[#71A93B] text-white text-xs font-semibold px-3 py-1.5 shadow-sm';
const S_BTN_UNG = 'rounded-lg bg-[#8A6A8A] text-white text-xs font-semibold px-3 py-1.5 hover:bg-[#725572]';
const S_INP = 'rounded-lg border border-ink/20 px-3 py-1.5 text-sm';
const sGalat = (e, p) => {
  console.error(p + ':', e);
  if (e && e.code === '23505') return p + ': NISN sudah dipakai siswa lain.';
  return p + '. Coba lagi atau hubungi admin.';
};
const sNorm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
/* Urutan data siswa berdasarkan NIS (NIPD), bukan abjad nama — mengikuti asCmpNis di absensi-siswa.js:
   NIS numerik bila keduanya angka; tanpa NIS selalu di bawah, lalu diurutkan abjad. */
const sCmpNis = (a, b) => {
  const an = a ? String(a.nis ?? '').trim() : '';
  const bn = b ? String(b.nis ?? '').trim() : '';
  if (!an && !bn) return 0;
  if (!an) return 1;
  if (!bn) return -1;
  const na = Number(an), nb = Number(bn);
  if (!isNaN(na) && !isNaN(nb) && an.match(/^\d+$/) && bn.match(/^\d+$/)) return na - nb;
  return an < bn ? -1 : an > bn ? 1 : 0;
};

async function sAmbilSemua(tabel, urut) {
  const out = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await sb.from(tabel).select('*').order(urut).range(dari, dari + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

async function muatSiswa() {
  const root = $('#ds-root');
  if (!root) return;
  if (!adalahAdmin()) { location.hash = '#absensi-siswa'; return; }
  root.innerHTML = '<p class="text-sm text-ink/60 p-2">Memuat…</p>';
  try {
    const [k, s, g, st, mm] = await Promise.all([
      sb.from('kelas').select('*').order('urut').order('nama'),
      sAmbilSemua('siswa', 'nis, nama'),
      sb.from('guru').select('id,nama').order('nama'),
      sb.from('setelan').select('kunci,nilai'),
      // nama_siswa & nisn dipakai membandingkan siswa dengan mutasi masuk (pengingat kelengkapan data)
      sb.from('mutasi_masuk').select('nama_siswa,nisn'),
    ]);
    if (k.error) throw k.error;
    if (g.error) throw g.error;
    if (st.error) throw st.error;
    sKelas = k.data || []; sSiswa = s || []; sGuru = g.data || [];
    sSetelan = Object.fromEntries((st.data || []).map((x) => [x.kunci, x.nilai]));
    // kegagalan tabel mutasi_masuk tidak menghalangi muat data siswa — pengingatnya saja yang tak tampil
    sMutasiMasuk = mm.error ? [] : (mm.data || []);
    // siswa terpilih mungkin sudah dihapus / tidak lagi ada — lepaskan pilihan agar tombol Ubah tidak menunjuk data lama
    if (sPilihId && !sSiswa.some((x) => String(x.id) === String(sPilihId))) sPilihId = null;
  } catch (e) {
    root.innerHTML = '<p class="text-sm text-red-600 p-2">' + esc(sGalat(e, 'Gagal memuat data siswa (sudah menjalankan migrasi 014?)')) + '</p>';
    return;
  }
  sRender();
}

const sNamaKelas = (id) => (sKelas.find((k) => String(k.id) === String(id)) || {}).nama || '-';
const sTglID = (d) => d ? new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
/* Gaya tombol tab: 'kelas' biru muda, 'naik' hijau muda, sisanya hijau standar */
const sGayaTab = (k) => {
  const aktif = sTab === k;
  if (k === 'kelas') return aktif ? S_TAB_KELAS_ON : S_TAB_KELAS;
  if (k === 'naik') return aktif ? S_TAB_NAIK_ON : S_TAB_NAIK;
  return aktif ? S_BTN : S_BTN_O;
};

function sRender() {
  const tabs = [['data', 'Data Siswa'], ['kelas', 'Kelas & Wali Kelas'], ['naik', 'Kenaikan Kelas']];
  // Tab "Data Siswa" disembunyikan di halaman data siswa itu sendiri (default saat menu dibuka),
  // tetap tampil di tab lain sebagai cara kembali.
  const tampilTabs = sTab === 'data' ? tabs.filter(([k]) => k !== 'data') : tabs;
  $('#ds-root').innerHTML = `
    <article class="rounded-xl bg-white p-4 space-y-3">
      <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <h2 class="col-span-2 font-extrabold text-lg sm:col-span-1 sm:mr-auto">Database Siswa</h2>
        ${tampilTabs.map(([k, l]) => `<button data-stab="${k}" class="${sGayaTab(k)} w-full sm:w-auto">${l}</button>`).join('')}
      </div>
      <div id="ds-isi"></div>
    </article>`;
  sRenderTab();
}

function sRenderTab() {
  if (sTab === 'data') sRenderData();
  else if (sTab === 'kelas') sRenderKelas();
  else sRenderNaik();
}

/* ---------- Tab: Data Siswa ---------- */
function sRenderData() {
  // filter ke rombel yang sudah dihapus/tidak ada akan membuat tabel kosong — kembalikan ke "Semua rombel"
  if (sFilter && !sKelas.some((k) => String(k.id) === sFilter)) sFilter = '';
  const opsiKelas = '<option value="">Semua rombel</option>' + sKelas.map((k) => `<option value="${k.id}" ${String(k.id) === sFilter ? 'selected' : ''}>${esc(k.nama)}</option>`).join('');
  $('#ds-isi').innerHTML = `
    <div class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center mb-3">
      <button data-saksi="tambah" class="${S_BTN} w-full sm:w-auto">+ Tambah Siswa</button>
      <div id="ds-aksi" class="relative w-full sm:w-auto">
        <button type="button" data-saksi="menu-aksi" aria-haspopup="menu" aria-expanded="false" aria-controls="ds-aksi-menu"
          class="${S_BTN_O} w-full sm:w-auto inline-flex items-center justify-center gap-1.5">
          Aksi
          <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
        <div id="ds-aksi-menu" role="menu"
          class="hidden absolute right-0 sm:left-0 sm:right-auto z-20 mt-1 w-56 overflow-hidden rounded-lg border border-ink/10 bg-white shadow-lg">
          <button type="button" role="menuitem" data-saksi="batch" class="block w-full px-3 py-2 text-left text-xs font-semibold text-ink hover:bg-kertas focus:bg-kertas focus:outline-none">Upload Batch Excel</button>
          <button type="button" role="menuitem" data-saksi="unduh" title="Unduh data siswa per rombel (sheet per kelas + rekap semua) dalam satu file .xlsx" class="block w-full px-3 py-2 text-left text-xs font-semibold text-ink hover:bg-kertas focus:bg-kertas focus:outline-none">Unduh Data Excel</button>
          <div class="border-t border-ink/10"></div>
          <button type="button" role="menuitem" data-saksi="hapus-batch" class="block w-full px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 focus:bg-red-50 focus:outline-none">Hapus per Rombel</button>
        </div>
      </div>
      <button data-saksi="ubah" class="${S_BTN_UNG} w-full sm:w-auto">Ubah</button>
      <button data-saksi="peruntukan" class="${S_BTN_O} w-full sm:w-auto">Peruntukan</button>
      <input id="ds-cari" type="search" value="${esc(sCari)}" placeholder="Cari nama / NIS / NISN" class="${S_INP} col-span-2 sm:col-span-1 w-full sm:w-auto sm:min-w-[14rem] sm:ml-auto">
      <select id="ds-filter" class="${S_INP} col-span-2 sm:col-span-1 w-full sm:w-auto">${opsiKelas}</select>
    </div>
    <div class="ds-tabel rounded-lg border border-ink/10">
      <table class="text-left text-xs whitespace-nowrap w-full">
        <thead class="bg-gray-200/80 font-bold"><tr>
          ${['No', 'Rombel', 'NIS', 'NISN', 'Nama', 'L/P', 'Tempat/Tgl Lahir', 'NIK', 'Agama', 'Alamat', 'No HP Ortu', 'Orang Tua', 'Pekerjaan Ortu', 'Status'].map((h) => `<th class="px-2 py-2">${h}</th>`).join('')}
        </tr></thead>
        <tbody id="ds-body"></tbody>
      </table>
    </div>
    <p id="ds-info" class="mt-2 text-xs text-ink/60"></p>
    <div id="ds-ingat" class="mt-2"></div>`;
  sIsiTabel();
  sIsiIngat();
}

/* ---------- Pengingat: siswa mutasi masuk yang data di database belum lengkap ----------
   Cocokan terhadap tabel mutasi_masuk (via NISN atau nama); "belum lengkap" = ada field
   di bawah ini yang masih kosong. Tampil di bawah container Data Siswa. */
const S_FIELD_KURANG = [
  ['nama_ayah', 'Nama Ayah'], ['nama_ibu', 'Nama Ibu'], ['alamat', 'Alamat'],
  ['nik', 'NIK'], ['nis', 'NIS'], ['agama', 'Agama'], ['no_hp_ortu', 'No HP Ortu'],
  ['pekerjaan_ortu', 'Pekerjaan Orang Tua'],
];
function sIsiIngat() {
  const el = $('#ds-ingat');
  if (!el) return;
  if (!sMutasiMasuk.length) { el.innerHTML = ''; return; }
  const nisnMutasi = new Set(sMutasiMasuk.map((m) => sNorm(m.nisn)).filter(Boolean));
  const namaMutasi = new Set(sMutasiMasuk.map((m) => sNorm(m.nama_siswa)).filter(Boolean));
  const daftar = sSiswa.filter((s) =>
    (s.nisn && nisnMutasi.has(sNorm(s.nisn))) || namaMutasi.has(sNorm(s.nama))
  ).filter((s) => S_FIELD_KURANG.some(([k]) => !String(s[k] ?? '').trim()));
  if (!daftar.length) {
    el.innerHTML = '<p class="text-xs font-semibold text-hijau">✓ Data siswa mutasi masuk sudah lengkap di Database Siswa.</p>';
    return;
  }
  el.innerHTML = `<div class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
    <p class="font-bold mb-1">⚠ Pengingat Mutasi Masuk — ${daftar.length} siswa belum lengkap datanya di Database Siswa</p>
    <ul class="space-y-0.5">${daftar.map((s) => `<li><b>${esc(s.nama)}</b> — belum diisi: ${S_FIELD_KURANG.filter(([k]) => !String(s[k] ?? '').trim()).map(([, l]) => l).join(', ')}</li>`).join('')}</ul>
  </div>`;
}

function sIsiTabel() {
  const q = sCari.trim().toLowerCase();
  const cocok = (s) => (!sFilter || String(s.kelas_id) === sFilter)
    && (!q || [s.nama, s.nis, s.nisn].some((x) => String(x || '').toLowerCase().includes(q)));
  const daftar = sSiswa.filter(cocok);
  const barisSiswa = (s, no, namaRombel) => {
    const terpilih = String(s.id) === String(sPilihId);
    return `<tr data-sid="${s.id}" class="border-t border-ink/10 cursor-pointer ${terpilih ? 'baris-pilih' : 'hover:bg-kertas/60'}">
        <td class="px-2 py-1.5">${no}</td><td class="px-2">${esc(namaRombel)}</td>
        <td class="px-2">${esc(s.nis || '')}</td><td class="px-2">${esc(s.nisn || '')}</td>
        <td class="px-2 font-semibold">${esc(s.nama)}</td>
        <td class="px-2">${s.jenis_kelamin === 'Laki-laki' ? 'L' : s.jenis_kelamin === 'Perempuan' ? 'P' : ''}</td>
        <td class="px-2">${esc([s.tempat_lahir, sTglID(s.tgl_lahir)].filter(Boolean).join(', '))}</td>
        <td class="px-2">${esc(s.nik || '')}</td><td class="px-2">${esc(s.agama || '')}</td>
        <td class="px-2 max-w-[14rem] truncate" title="${esc(s.alamat || '')}">${esc(s.alamat || '')}</td>
        <td class="px-2">${esc(s.no_hp_ortu || '')}</td>
        <td class="px-2">${esc([s.nama_ayah, s.nama_ibu].filter(Boolean).join(' / '))}</td>
        <td class="px-2">${esc(s.pekerjaan_ortu || '')}</td>
        <td class="px-2">${esc(s.status)}</td></tr>`;
  };
  let html = '';
  const idKelas = new Set(sKelas.map((k) => String(k.id)));
  sKelas.forEach((k) => {
    const isi = daftar.filter((s) => String(s.kelas_id) === String(k.id)).sort(sCmpNis);
    if (!isi.length) return;
    html += `<tr class="bg-hijau/10 font-bold"><td colspan="14" class="px-2 py-1.5">Rombel ${esc(k.nama)} — ${isi.length} siswa</td></tr>`;
    isi.forEach((s, i) => { html += barisSiswa(s, i + 1, k.nama); });
  });
  // Siswa dengan kelas_id kosong / kelasnya sudah dihapus tetap ditampilkan agar tidak "hilang" dari total
  const tanpaRombel = daftar.filter((s) => !idKelas.has(String(s.kelas_id))).sort(sCmpNis);
  if (tanpaRombel.length) {
    html += `<tr class="bg-amber-100/70 font-bold"><td colspan="14" class="px-2 py-1.5">Tanpa Rombel — ${tanpaRombel.length} siswa</td></tr>`;
    tanpaRombel.forEach((s, i) => { html += barisSiswa(s, i + 1, '-'); });
  }
  $('#ds-body').innerHTML = html || '<tr><td colspan="14" class="px-2 py-4 text-center text-ink/60">Belum ada data siswa.</td></tr>';
  $('#ds-info').textContent = daftar.length + ' siswa ditampilkan dari ' + sSiswa.length + ' total.';
}

/* ---------- Pilih baris siswa (untuk tombol Ubah di toolbar) ---------- */
function sPilihSiswa(id) {
  const s = sSiswa.find((x) => String(x.id) === String(id));
  // klik baris yang sama dua kali = batal pilih, tombol Ubah kembali "kosong"
  sPilihId = (!s || String(sPilihId) === String(s.id)) ? null : s.id;
  document.querySelectorAll('#ds-body tr[data-sid]').forEach((tr) => {
    const aktif = sPilihId !== null && String(tr.dataset.sid) === String(sPilihId);
    tr.classList.toggle('baris-pilih', aktif);
    tr.classList.toggle('hover:bg-kertas/60', !aktif);
  });
}

function sUbahSiswa() {
  const s = sSiswa.find((x) => String(x.id) === String(sPilihId));
  if (!s) return alert('Pilih terlebih dahulu data siswa.');
  sFormSiswa(s.id);
}

function sBukaPeruntukan() {
  const modal = sModal('Peruntukan', `
    <div class="grid gap-3 sm:grid-cols-2">
      <button type="button" data-speruntukan="puskes"
        class="rounded-xl border border-hijau/30 bg-hijau/5 px-4 py-5 text-left hover:bg-hijau/10 hover:border-hijau transition">
        <span class="block font-extrabold text-sm text-hijau">Data untuk Puskes</span>
        <span class="mt-1 block text-xs text-ink/60">Buka peruntukan data untuk Puskes</span>
      </button>
      <button type="button" data-speruntukan="rapot"
        class="rounded-xl border border-hijau/30 bg-hijau/5 px-4 py-5 text-left hover:bg-hijau/10 hover:border-hijau transition">
        <span class="block font-extrabold text-sm text-hijau">Daftar Pengambilan Rapot</span>
        <span class="mt-1 block text-xs text-ink/60">Buka daftar pengambilan rapot</span>
      </button>
    </div>`, 'max-w-xl');
  modal.querySelectorAll('[data-speruntukan]').forEach((button) => {
    button.onclick = () => {
      if (button.dataset.speruntukan === 'puskes') sBukaPuskes();
      else sBukaRapot();
    };
  });
}

function sSiswaPuskes(kelasId) {
  return sSiswa
    .filter((s) => s.status === 'aktif' &&
      (kelasId === 'semua' || String(s.kelas_id) === String(kelasId)))
    .sort(sCmpNis);
}

function sBersihkanPuskes(v) {
  return String(v || '').replace(/\s+/g, ' ').trim();
}

function sTabelPuskes(kelasId, cetak = false) {
  const kelas = kelasId === 'semua'
    ? 'SEMUA ROMBEL'
    : `KELAS ${String(sNamaKelas(kelasId)).toUpperCase()}`;
  const daftar = sSiswaPuskes(kelasId);
  const baris = daftar.map((s, i) => `
    <tr>
      <td>${i + 1}</td>
      <td class="puskes-nama">${esc(sBersihkanPuskes(s.nama))}</td>
      <td>${s.jenis_kelamin === 'Laki-laki' ? 'L' : s.jenis_kelamin === 'Perempuan' ? 'P' : ''}</td>
      <td>${esc(s.nisn || '')}</td>
      <td>${esc(s.tempat_lahir || '')}</td>
      <td>${esc(sTglID(s.tgl_lahir))}</td>
      <td>${esc(s.nik || '')}</td>
      <td>${esc(s.agama || '')}</td>
      <td class="puskes-alamat" title="${esc(s.alamat || '')}">${esc(sBersihkanPuskes(s.alamat))}</td>
      <td>${esc(s.no_hp_ortu || '')}</td>
      <td>${esc(s.nama_ayah || '')}</td>
      <td>${esc(s.nama_ibu || '')}</td>
      <td>${esc(sNamaKelas(s.kelas_id))}</td>
      <td></td>
      <td></td>
    </tr>`).join('');
  const laki = daftar.filter((s) => s.jenis_kelamin === 'Laki-laki').length;
  const perempuan = daftar.filter((s) => s.jenis_kelamin === 'Perempuan').length;
  const ringkas = `
    <table class="puskes-ringkas">
      <tbody>
        <tr><td colspan="2" class="judul">Keterangan:</td></tr>
        <tr><td>Laki-laki</td><td>${laki}</td></tr>
        <tr><td>Perempuan</td><td>${perempuan}</td></tr>
        <tr><td>Total</td><td>${daftar.length}</td></tr>
      </tbody>
    </table>`;
  return `
    <h3 class="puskes-judul">Daftar Peserta Didik ${esc(kelas)}</h3>
    <h4 class="puskes-sekolah">SDN SUKAMAHI 03</h4>
    <div class="${cetak ? 'puskes-cetak-wrap' : 'overflow-x-auto'}">
      <table class="puskes-tabel">
        <thead><tr>
          <th>No</th><th>Nama</th><th>JK</th><th>NISN</th><th>Tempat Lahir</th><th>Tanggal Lahir</th>
          <th>NIK</th><th>Agama</th><th>Alamat</th><th>HP</th><th>Nama Ayah</th><th>Nama Ibu</th>
          <th>Kelas</th><th>BB</th><th>TB</th>
        </tr></thead>
        <tbody>${baris || '<tr><td colspan="15" class="kosong">Tidak ada siswa aktif pada pilihan ini.</td></tr>'}</tbody>
      </table>
    </div>
    ${ringkas}`;
}

let sRapotIdentitasCache = null;

async function sMuatRapotIdentitas(paksa = false) {
  if (sRapotIdentitasCache && !paksa) return sRapotIdentitasCache;
  try {
    const { data, error } = await sb
      .from('identitas_sekolah')
      .select('nama_sekolah,kop_surat_path')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw error;
    sRapotIdentitasCache = data || null;
  } catch (e) {
    sRapotIdentitasCache = null;
  }
  return sRapotIdentitasCache;
}

async function sMuatRapotKopDataUrl(paksa = false) {
  const identitas = await sMuatRapotIdentitas(paksa);
  if (!identitas || !identitas.kop_surat_path) return '';
  try {
    // Bucket kop-surat privat: pakai signed URL, bukan getPublicUrl.
    const { data: signed, error: signErr } = await sb.storage
      .from('kop-surat')
      .createSignedUrl(identitas.kop_surat_path, 600);
    if (signErr || !signed || !signed.signedUrl) return '';
    const url = signed.signedUrl;
    const response = await fetch(url);
    if (!response.ok) return '';
    const blob = await response.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    console.error('Gagal memuat kop surat rapot:', e);
    return '';
  }
}

function sWaliKelas(kelasId) {
  const kelas = sKelas.find((k) => String(k.id) === String(kelasId));
  if (!kelas || !kelas.wali_guru_id) return '';
  const guru = sGuru.find((g) => String(g.id) === String(kelas.wali_guru_id));
  return guru ? (guru.nama || '') : '';
}

function sSiswaRapot(kelasId) {
  return sSiswa
    .filter((s) => String(s.kelas_id) === String(kelasId) && s.status === 'aktif')
    .sort(sCmpNis);
}

function sFormatNisRapot(s) {
  const nisn = String(s.nisn || '').trim();
  const nis = String(s.nis || '').trim();
  if (nisn && nis) return `${nisn} / ${nis}`;
  return nisn || nis;
}

async function sTabelRapot(kelasId, semester, tahunAjaran, bulanCetak = '', tahunCetak = '') {
  const identitas = await sMuatRapotIdentitas();
  const namaSekolah = identitas && identitas.nama_sekolah
    ? identitas.nama_sekolah
    : 'SDN SUKAMAHI 03';
  const kelas = sNamaKelas(kelasId);
  const wali = sWaliKelas(kelasId);
  const daftar = sSiswaRapot(kelasId);
  const baris = daftar.map((s, i) => `
    <tr>
      <td class="col-no">${i + 1}</td>
      <td class="col-nis">${esc(sFormatNisRapot(s))}</td>
      <td class="col-nama">${esc(sBersihkanPuskes(s.nama))}</td>
      <td class="col-ortu"></td>
      <td class="col-ttd"></td>
    </tr>`).join('');

  return `
    <div id="srapot-kop-wrap"></div>
    <div class="rapot-judul">
      <h2>DAFTAR PENGAMBILAN RAPOT SISWA</h2>
      <h3>${esc(namaSekolah)}</h3>
      <h3>SEMESTER ${esc(semester)} TAHUN PELAJARAN ${esc(tahunAjaran)}</h3>
      <p>Jenis Rombel: Kelas Utama - Nama Rombel: ${esc(kelas)} - Semester ${esc(semester)} - Wali Kelas: ${esc(wali)}</p>
    </div>
    <table class="rapot-tabel">
      <colgroup>
        <col style="width:6%">
        <col style="width:22%">
        <col style="width:27%">
        <col style="width:25%">
        <col style="width:20%">
      </colgroup>
      <thead>
        <tr>
          <th colspan="2" class="rapot-nomor">NOMOR</th>
          <th rowspan="2" class="col-nama">NAMA SISWA</th>
          <th rowspan="2" class="col-ortu">NAMA ORANG TUA</th>
          <th rowspan="2" class="col-ttd">TANDA TANGAN</th>
        </tr>
        <tr>
          <th class="col-urut">URUT</th>
          <th class="col-nis">NISN / NIS</th>
        </tr>
      </thead>
      <tbody>${baris}</tbody>
    </table>
    <div class="rapot-footer">
      <div class="rapot-kosong"></div>
      <div class="rapot-ttd">
        <p>Cikarang Pusat, &nbsp;&nbsp;&nbsp; <span class="rapot-tanggal"></span> ${esc(bulanCetak || '')} ${esc(tahunCetak || '')}</p>
        <p>Wali Kelas:</p>
        <div class="rapot-ruang-ttd"></div>
        <p class="rapot-nama-wali">${esc(wali)}</p>
      </div>
    </div>`;
}

function sBukaRapot() {
  const opsi = sKelas.map((k) => `<option value="${k.id}">${esc(k.nama)}</option>`).join('');
  const tahunSekarang = new Date().getFullYear();
  const bulanSekarang = new Date().getMonth();
  const bulanNama = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const opsiBulan = bulanNama.map((nama, i) => `<option value="${esc(nama)}" ${i === bulanSekarang ? 'selected' : ''}>${esc(nama)}</option>`).join('');
  sModal('Daftar Pengambilan Rapot', `
    <div class="space-y-3">
      <div class="flex flex-wrap items-end gap-2">
        <label class="text-xs font-bold text-ink/70">Pilih Rombel
          <select id="srapot-kelas" class="${S_INP} block mt-1 min-w-[12rem]">${opsi}</select>
        </label>
        <label class="text-xs font-bold text-ink/70">Semester
          <select id="srapot-semester" class="${S_INP} block mt-1">
            <option value="1">1</option>
            <option value="2" selected>2</option>
          </select>
        </label>
        <label class="text-xs font-bold text-ink/70">Tahun Pelajaran
          <input id="srapot-tahun" value="${tahunSekarang - 1}/${tahunSekarang}" class="${S_INP} block mt-1 w-32">
        </label>
        <label class="text-xs font-bold text-ink/70">Bulan
          <select id="srapot-bulan" class="${S_INP} block mt-1">${opsiBulan}</select>
        </label>
        <label class="text-xs font-bold text-ink/70">Tahun
          <input id="srapot-tahun-cetak" type="number" value="${tahunSekarang}" class="${S_INP} block mt-1 w-24">
        </label>
        <button type="button" id="srapot-print" class="${S_BTN}">Cetak / Print</button>
        <button type="button" id="srapot-excel" class="${S_BTN_O}">Unduh Excel</button>
      </div>
      <style>
        #srapot-preview{background:#fff;border:1px solid rgba(0,0,0,.15);padding:12px}
        .rapot-judul{text-align:center;color:#000;margin:4px 0 10px}
        .rapot-judul h2,.rapot-judul h3{margin:2px 0}
        .rapot-judul h2{font-size:15px;font-weight:800}.rapot-judul h3{font-size:13px;font-weight:800}
        .rapot-judul p{margin:8px 0 4px;font-size:10px;text-align:left}
        .rapot-tabel{border-collapse:collapse;width:100%;font-size:10px;table-layout:fixed}
        .rapot-tabel th,.rapot-tabel td{border:1px solid #000;padding:4px;height:24px}
        .rapot-tabel th{text-align:center;font-weight:800}.rapot-tabel td.col-no{text-align:center}
        .rapot-tabel .col-nomor{width:28%}.rapot-tabel .col-urut{width:6%}.rapot-tabel .col-nis{width:22%}
        .rapot-tabel td.col-nis{font-size:8.5px;white-space:nowrap;overflow:hidden;text-overflow:clip}
        .rapot-tabel th.col-nis{font-size:9px;white-space:nowrap}
        .rapot-tabel .col-nama{width:28%}.rapot-tabel .col-ortu{width:23%}.rapot-tabel .col-ttd{width:17%}
        .rapot-footer{display:grid;grid-template-columns:55% 45%;margin-top:12px;font-size:10px}
        .rapot-ttd{text-align:left}.rapot-ttd p{margin:3px 0}
        .rapot-tanggal{display:inline-block;width:55px;border-bottom:1px solid #000;vertical-align:baseline;margin-right:4px}
        .rapot-ruang-ttd{height:55px}.rapot-nama-wali{font-weight:700}
      </style>
      <div id="srapot-preview" class="overflow-auto max-h-[70vh]"></div>
    </div>`, 'max-w-[95vw]');

  const refresh = async () => {
    const kelasId = $('#srapot-kelas').value;
    const semester = $('#srapot-semester').value;
    const tahun = $('#srapot-tahun').value.trim();
    const bulan = $('#srapot-bulan').value;
    const tahunCetak = $('#srapot-tahun-cetak').value.trim();
    $('#srapot-preview').innerHTML = await sTabelRapot(kelasId, semester, tahun, bulan, tahunCetak);
    const kopWrap = $('#srapot-preview #srapot-kop-wrap');
    if (kopWrap) {
      const kopDataUrl = await sMuatRapotKopDataUrl();
      if (kopDataUrl) {
        kopWrap.innerHTML = `<img src="${esc(kopDataUrl)}" style="width:100%;max-height:180px;object-fit:contain;display:block;margin:0 auto 8px" alt="Kop Surat">`;
      }
    }
  };
  $('#srapot-kelas').onchange = refresh;
  $('#srapot-semester').onchange = refresh;
  $('#srapot-tahun').oninput = refresh;
  $('#srapot-bulan').onchange = refresh;
  $('#srapot-tahun-cetak').oninput = refresh;
  $('#srapot-print').onclick = () => sCetakRapot(
    $('#srapot-kelas').value,
    $('#srapot-semester').value,
    $('#srapot-tahun').value.trim(),
    $('#srapot-bulan').value,
    $('#srapot-tahun-cetak').value.trim()
  );
  $('#srapot-excel').onclick = () => sUnduhRapotExcel(
    $('#srapot-kelas').value,
    $('#srapot-semester').value,
    $('#srapot-tahun').value.trim(),
    $('#srapot-bulan').value,
    $('#srapot-tahun-cetak').value.trim()
  );
  refresh();
}

async function sUnduhRapotExcel(kelasId, semester, tahunAjaran, bulanCetak = '', tahunCetak = '') {
  let X;
  try {
    X = await muatXlsx();
  } catch (e) {
    return alert(galatXlsx(e));
  }

  const identitas = await sMuatRapotIdentitas();
  const namaSekolah = identitas && identitas.nama_sekolah
    ? identitas.nama_sekolah
    : 'SDN SUKAMAHI 03';
  const kelas = sNamaKelas(kelasId);
  const wali = sWaliKelas(kelasId);
  const daftar = sSiswaRapot(kelasId);

  const wb = X.utils.book_new();
  const aoa = [
    ['DAFTAR PENGAMBILAN RAPOT SISWA'],
    [namaSekolah],
    [`SEMESTER ${semester} TAHUN PELAJARAN ${tahunAjaran}`],
    [`Jenis Rombel: Kelas Utama - Nama Rombel: ${kelas} - Semester ${semester} - Wali Kelas: ${wali}`],
    [],
    ['NOMOR', '', 'NAMA SISWA', 'NAMA ORANG TUA', 'TANDA TANGAN'],
    ['URUT', 'NISN / NIS', '', '', '']
  ];

  daftar.forEach((s, i) => {
    aoa.push([i + 1, sFormatNisRapot(s), sBersihkanPuskes(s.nama), '', '']);
  });

  aoa.push([]);
  aoa.push(['', '', '', `Cikarang Pusat, ${bulanCetak || ''} ${tahunCetak || ''}`, '']);
  aoa.push(['', '', '', 'Wali Kelas:', '']);
  aoa.push([], []);
  aoa.push(['', '', '', wali, '']);

  const ws = X.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 4 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 4 } }
  ];
  ws['!cols'] = [
    { wch: 8 }, { wch: 24 }, { wch: 32 }, { wch: 28 }, { wch: 22 }
  ];
  ws['!freeze'] = { xSplit: 0, ySplit: 7 };
  ws['!autofilter'] = daftar.length ? { ref: `A7:E${7 + daftar.length}` } : undefined;
  ws['!rows'] = [
    { hpx: 30 }, { hpx: 24 }, { hpx: 24 }, { hpx: 22 }, { hpx: 8 },
    { hpx: 28 }, { hpx: 28 },
    ...daftar.map(() => ({ hpx: 24 }))
  ];

  const borderTipis = {
    top: { style: 'thin', color: { rgb: '000000' } },
    bottom: { style: 'thin', color: { rgb: '000000' } },
    left: { style: 'thin', color: { rgb: '000000' } },
    right: { style: 'thin', color: { rgb: '000000' } }
  };
  const titleFont = { bold: true, sz: 16, name: 'Calibri' };
  const headerFont = { bold: true, sz: 11, name: 'Calibri' };
  const dataFont = { sz: 10, name: 'Calibri' };

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      const ref = X.utils.encode_cell({ r, c });
      ws[ref] = ws[ref] || { t: 's', v: '' };
      ws[ref].s = {
        font: titleFont,
        alignment: { horizontal: r === 3 ? 'left' : 'center', vertical: 'center' },
        border: borderTipis
      };
    }
  }

  for (let r = 5; r < 7; r++) {
    for (let c = 0; c < 5; c++) {
      const ref = X.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      ws[ref].s = {
        font: headerFont,
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: borderTipis,
        fill: { fgColor: { rgb: 'E5E7EB' }, patternType: 'solid' }
      };
    }
  }

  for (let r = 7; r < 7 + daftar.length; r++) {
    for (let c = 0; c < 5; c++) {
      const ref = X.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      ws[ref].s = {
        font: dataFont,
        alignment: {
          horizontal: c === 0 ? 'center' : 'left',
          vertical: 'center',
          wrapText: false
        },
        border: borderTipis
      };
    }
  }

  const namaSheet = String(kelas || 'Rombel')
    .replace(/[\\/?*[\]:]/g, '')
    .slice(0, 31) || 'Rombel';
  X.utils.book_append_sheet(wb, ws, namaSheet);

  X.writeFile(wb, `Daftar-Pengambilan-Rapot-${namaSheet}.xlsx`);
}

async function sCetakRapot(kelasId, semester, tahunAjaran, bulanCetak = '', tahunCetak = '') {
  const isi = await sTabelRapot(kelasId, semester, tahunAjaran, bulanCetak, tahunCetak);
  const kopDataUrl = await sMuatRapotKopDataUrl();
  const kop = kopDataUrl
    ? `<img src="${esc(kopDataUrl)}" style="width:100%;max-height:55mm;object-fit:contain;display:block;margin:0 auto 2mm" alt="Kop Surat">`
    : '';
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Daftar Pengambilan Rapot</title>
    <style>
      @page{size:215mm 330mm;margin:10mm 12mm}
      body{font-family:'Times New Roman',serif;font-size:10pt;color:#000;margin:0}
      .rapot-judul{text-align:center;margin:0 0 8mm}
      .rapot-judul h2,.rapot-judul h3{margin:1mm 0}.rapot-judul h2{font-size:13pt}
      .rapot-judul h3{font-size:11pt}.rapot-judul p{margin:5mm 0 2mm;text-align:left;font-size:9pt}
      .rapot-tabel{border-collapse:collapse;width:100%;font-size:9pt;table-layout:fixed}
      .rapot-tabel th,.rapot-tabel td{border:1px solid #000;height:7mm;padding:1.5mm;vertical-align:middle}
      .rapot-tabel th{text-align:center;font-weight:bold}.rapot-tabel td.col-no{text-align:center}
      .rapot-tabel .col-urut{width:6%}.rapot-tabel .col-nis{width:22%;font-size:7.5pt;white-space:nowrap}
      .rapot-tabel .col-nama{width:27%}.rapot-tabel .col-ortu{width:25%}.rapot-tabel .col-ttd{width:20%}
      .rapot-footer{display:grid;grid-template-columns:55% 45%;margin-top:8mm;font-size:9pt}
      .rapot-ttd{text-align:left}.rapot-ttd p{margin:2mm 0}.rapot-ruang-ttd{height:24mm}
      .rapot-tanggal{display:inline-block;width:28mm;border-bottom:1px solid #000;vertical-align:baseline;margin-right:2mm}
      .rapot-nama-wali{font-weight:bold}
    </style></head><body>${kop}${isi}</body></html>`;
  const win = window.open('', '_blank');
  if (!win) return alert('Pop-up diblokir browser. Izinkan pop-up untuk halaman ini, lalu coba lagi.');
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.onload = () => win.print();
}

function sBukaPuskes() {
  const opsi = '<option value="semua">Semua Rombel</option>' +
    sKelas.map((k) => `<option value="${k.id}">${esc(k.nama)}</option>`).join('');
  sModal('Data untuk Puskes', `
    <div class="space-y-3">
      <div class="flex flex-wrap items-end gap-2">
        <label class="text-xs font-bold text-ink/70">Pilih Rombel
          <select id="spuskes-kelas" class="${S_INP} block mt-1 min-w-[12rem]">${opsi}</select>
        </label>
        <button type="button" id="spuskes-print" class="${S_BTN}">Cetak / Print</button>
        <button type="button" id="spuskes-excel" class="${S_BTN_O}">Unduh Excel</button>
      </div>
      <style>
        .puskes-tabel{border-collapse:collapse;width:100%;font-size:11px;white-space:nowrap}
        .puskes-tabel th,.puskes-tabel td{border:1px solid #000;padding:4px 5px;vertical-align:middle;overflow:hidden;text-overflow:ellipsis}
        .puskes-tabel th{text-align:center;background:#f1f5f9;font-weight:700;height:38px;line-height:1.15;padding:6px 5px;font-size:12px}
        .puskes-tabel tbody td{height:26px;line-height:26px;white-space:nowrap}
        .puskes-tabel th:nth-child(2){width:170px}.puskes-tabel th:nth-child(9){width:220px}
        .puskes-nama,.puskes-alamat{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .puskes-tabel td:nth-child(1),.puskes-tabel td:nth-child(3),.puskes-tabel td:nth-child(13),.puskes-tabel td:nth-child(14),.puskes-tabel td:nth-child(15){text-align:center}
        .puskes-judul,.puskes-sekolah{text-align:left;color:#000;margin:0 0 4px}
        .puskes-judul{font-size:16px;font-weight:800}
        .puskes-sekolah{font-size:13px;font-weight:800;margin-bottom:12px}
        .puskes-ringkas{border-collapse:collapse;margin-top:10px;width:150px;font-size:11px}
        .puskes-ringkas td{border:1px solid #000;padding:3px 6px}
        .puskes-ringkas td:last-child{text-align:center;width:60px}
        .puskes-ringkas .judul{font-weight:700}
        .puskes-tabel .kosong{text-align:center;padding:12px}
      </style>
      <div id="spuskes-preview" class="overflow-x-auto border border-ink/10 rounded-lg p-3">${sTabelPuskes('semua')}</div>
    </div>`, 'max-w-[95vw]');

  $('#spuskes-kelas').onchange = () => {
    $('#spuskes-preview').innerHTML = sTabelPuskes($('#spuskes-kelas').value);
  };
  $('#spuskes-print').onclick = () => sCetakPuskes($('#spuskes-kelas').value);
  $('#spuskes-excel').onclick = sUnduhPuskesExcel;
}

function sCetakPuskes(kelasId) {
  const isi = sTabelPuskes(kelasId, true);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Data untuk Puskes</title>
    <style>
      @page{size:330mm 215mm;orientation:landscape;margin:7mm}
      body{font-family:Arial,sans-serif;color:#000;margin:0;font-size:9pt}
      .puskes-tabel{border-collapse:collapse;width:100%;table-layout:fixed;font-size:7.5pt}
      .puskes-tabel th,.puskes-tabel td{border:1px solid #000;padding:3px 2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .puskes-tabel tbody td{height:5.2mm;line-height:5.2mm;max-height:5.2mm}
      .puskes-nama,.puskes-alamat{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .puskes-tabel th{text-align:center;font-weight:bold;background:#fff;height:8mm;line-height:1.15;padding:1.5mm 1.5mm;white-space:normal;font-size:8pt}
      .puskes-tabel td:nth-child(1),.puskes-tabel td:nth-child(3),.puskes-tabel td:nth-child(13),.puskes-tabel td:nth-child(14),.puskes-tabel td:nth-child(15){text-align:center}
      .puskes-tabel th:nth-child(1){width:28px}.puskes-tabel th:nth-child(2){width:110px}.puskes-tabel th:nth-child(3){width:28px}
      .puskes-tabel th:nth-child(4){width:72px}.puskes-tabel th:nth-child(5){width:70px}.puskes-tabel th:nth-child(6){width:72px}
      .puskes-tabel th:nth-child(7){width:92px}.puskes-tabel th:nth-child(8){width:52px}.puskes-tabel th:nth-child(9){width:80px}
      .puskes-tabel th:nth-child(10){width:64px}.puskes-tabel th:nth-child(11){width:82px}.puskes-tabel th:nth-child(12){width:82px}
      .puskes-tabel th:nth-child(13){width:35px}.puskes-tabel th:nth-child(14){width:28px}.puskes-tabel th:nth-child(15){width:28px}
      .puskes-judul,.puskes-sekolah{text-align:left;margin:0 0 3px}
      .puskes-judul{font-size:13pt;font-weight:bold}.puskes-sekolah{font-size:11pt;font-weight:bold;margin-bottom:8px}
      .puskes-ringkas{border-collapse:collapse;margin-top:8px;width:145px;font-size:8pt}
      .puskes-ringkas td{border:1px solid #000;padding:2px 5px}.puskes-ringkas td:last-child{text-align:center;width:50px}
      .puskes-ringkas .judul{font-weight:bold}
      .puskes-tabel .kosong{text-align:center;padding:10px}
    </style></head><body>${isi}</body></html>`;
  const win = window.open('', '_blank');
  if (!win) return alert('Pop-up diblokir browser. Izinkan pop-up untuk halaman ini, lalu coba lagi.');
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.onload = () => win.print();
}

async function sUnduhPuskesExcel() {
  let X;
  try {
    X = await muatXlsx();
  } catch (e) {
    return alert(galatXlsx(e));
  }

  const header = [
    'No', 'Nama', 'JK', 'NISN', 'Tempat Lahir', 'Tanggal Lahir', 'NIK',
    'Agama', 'Alamat', 'HP', 'Nama Ayah', 'Nama Ibu', 'Kelas', 'BB', 'TB'
  ];
  const wb = X.utils.book_new();
  let jumlahSheet = 0;

  sKelas.forEach((kelas) => {
    const daftar = sSiswaPuskes(kelas.id);
    if (!daftar.length) return;
    const namaSheet = String(kelas.nama || 'Rombel')
      .replace(/[\\/?*[\]:]/g, '')
      .slice(0, 31) || 'Rombel';

    const aoa = [
      [`Daftar Peserta Didik KELAS ${String(kelas.nama || '').toUpperCase()}`],
      ['SDN SUKAMAHI 03'],
      [],
      header
    ];

    daftar.forEach((s, i) => {
      aoa.push([
        i + 1,
        sBersihkanPuskes(s.nama),
        s.jenis_kelamin === 'Laki-laki' ? 'L' : s.jenis_kelamin === 'Perempuan' ? 'P' : '',
        s.nisn || '',
        s.tempat_lahir || '',
        s.tgl_lahir ? sTglID(s.tgl_lahir) : '',
        s.nik || '',
        s.agama || '',
        sBersihkanPuskes(s.alamat),
        s.no_hp_ortu || '',
        s.nama_ayah || '',
        s.nama_ibu || '',
        sNamaKelas(s.kelas_id),
        '',
        ''
      ]);
    });

    const laki = daftar.filter((s) => s.jenis_kelamin === 'Laki-laki').length;
    const perempuan = daftar.filter((s) => s.jenis_kelamin === 'Perempuan').length;
    aoa.push([]);
    aoa.push(['Keterangan:', '']);
    aoa.push(['Laki-laki', laki]);
    aoa.push(['Perempuan', perempuan]);
    aoa.push(['Total', daftar.length]);

    const ws = X.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: header.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: header.length - 1 } }
    ];
    ws['!rows'] = [
      { hpx: 30 },
      { hpx: 24 },
      { hpx: 8 },
      { hpx: 34 },
      ...daftar.map(() => ({ hpx: 18 }))
    ];

    const judulFont = { bold: true, sz: 16, name: 'Calibri' };
    const headerFont = { bold: true, sz: 11, name: 'Calibri' };
    const dataFont = { sz: 10, name: 'Calibri' };
    const borderTipis = {
      top: { style: 'thin', color: { rgb: '000000' } },
      bottom: { style: 'thin', color: { rgb: '000000' } },
      left: { style: 'thin', color: { rgb: '000000' } },
      right: { style: 'thin', color: { rgb: '000000' } }
    };

    ws.A1.s = {
      font: judulFont,
      alignment: { horizontal: 'left', vertical: 'center' },
      border: borderTipis
    };
    ws.A2.s = {
      font: judulFont,
      alignment: { horizontal: 'left', vertical: 'center' },
      border: borderTipis
    };
    for (let c = 1; c < header.length; c++) {
      const refJudul = X.utils.encode_cell({ r: 0, c });
      const refSekolah = X.utils.encode_cell({ r: 1, c });
      ws[refJudul] = ws[refJudul] || { t: 's', v: '' };
      ws[refSekolah] = ws[refSekolah] || { t: 's', v: '' };
      ws[refJudul].s = { border: borderTipis };
      ws[refSekolah].s = { border: borderTipis };
    }

    header.forEach((_, c) => {
      const ref = X.utils.encode_cell({ r: 3, c });
      ws[ref].s = {
        font: headerFont,
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: borderTipis,
        fill: { fgColor: { rgb: 'E5E7EB' }, patternType: 'solid' }
      };
    });

    for (let r = 4; r < 4 + daftar.length; r++) {
      for (let c = 0; c < header.length; c++) {
        const ref = X.utils.encode_cell({ r, c });
        if (!ws[ref]) continue;
        ws[ref].s = {
          font: dataFont,
          alignment: {
            horizontal: c === 0 || c === 2 || c === 12 || c === 13 || c === 14 ? 'center' : 'left',
            vertical: 'center',
            wrapText: false
          },
          border: borderTipis
        };
      }
    }

    const ringkasStart = 4 + daftar.length + 1;
    for (let r = ringkasStart; r < aoa.length; r++) {
      for (let c = 0; c < 2; c++) {
        const ref = X.utils.encode_cell({ r, c });
        if (!ws[ref]) continue;
        ws[ref].s = {
          font: c === 0 && r === ringkasStart ? { bold: true, sz: 10, name: 'Calibri' } : dataFont,
          alignment: { horizontal: c === 1 ? 'center' : 'left', vertical: 'center' },
          border: borderTipis
        };
      }
    }
    ws['!cols'] = [
      { wch: 5 }, { wch: 28 }, { wch: 5 }, { wch: 16 }, { wch: 14 }, { wch: 15 },
      { wch: 18 }, { wch: 10 }, { wch: 32 }, { wch: 16 }, { wch: 22 }, { wch: 22 },
      { wch: 10 }, { wch: 8 }, { wch: 8 }
    ];
    ws['!freeze'] = { xSplit: 0, ySplit: 4 };
    ws['!autofilter'] = { ref: `A4:O${4 + daftar.length}` };
    X.utils.book_append_sheet(wb, ws, namaSheet);
    jumlahSheet++;
  });

  if (!jumlahSheet) return alert('Belum ada data siswa aktif pada rombel yang tersedia.');
  X.writeFile(wb, 'Data-Puskes-SDN-Sukamahi-03.xlsx');
}

/* ---------- Dropdown "Aksi" di toolbar Data Siswa ---------- */
function sToggleAksi(paksa) {
  const menu = $('#ds-aksi-menu'), btn = $('[data-saksi="menu-aksi"]');
  if (!menu) return;
  const buka = paksa === undefined ? menu.classList.contains('hidden') : paksa;
  menu.classList.toggle('hidden', !buka);
  if (btn) btn.setAttribute('aria-expanded', String(buka));
}
function sTutupAksi() { sToggleAksi(false); }

/* ---------- Modal umum ---------- */
function sModal(judul, isi, lebar = 'max-w-2xl') {
  sTutupModal();
  const o = document.createElement('div');
  o.id = 's-modal';
  o.className = 'fixed inset-0 z-[60] bg-black/60 p-3 flex items-center justify-center overflow-y-auto';
  o.innerHTML = `<div class="bg-white rounded-2xl w-full ${lebar} shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
    <div class="flex items-center justify-between px-5 py-3 border-b border-ink/10">
      <h3 class="font-extrabold text-base">${esc(judul)}</h3>
      <button type="button" data-smodal-tutup class="rounded-lg px-2 py-1 text-ink/60 hover:bg-ink/10" title="Tutup">✕</button>
    </div>
    <div class="flex-1 overflow-y-auto p-5">${isi}</div></div>`;
  o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-smodal-tutup]')) sTutupModal(); });
  document.body.appendChild(o);
  return o;
}
function sTutupModal() { const o = $('#s-modal'); if (o) o.remove(); }

/* ---------- Form tambah / edit siswa ---------- */
function sFormSiswa(id) {
  const s = id ? sSiswa.find((x) => x.id === id) : null;
  const d = s || { status: 'aktif', kelas_id: sFilter ? Number(sFilter) : (sKelas[0] || {}).id };
  const f = (k, label, tipe = 'text', extra = '') => `<label class="text-sm font-semibold block">${label}
      <input name="${k}" type="${tipe}" value="${esc(d[k] || '')}" ${extra} class="${S_INP} w-full mt-1 font-normal"></label>`;
  const sel = (k, label, opts, nilai) => `<label class="text-sm font-semibold block">${label}
      <select name="${k}" class="${S_INP} w-full mt-1 font-normal">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(nilai ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const o = sModal(s ? 'Edit Siswa' : 'Tambah Siswa', `<form id="s-form" class="grid gap-3 sm:grid-cols-2">
    <div class="sm:col-span-2">${f('nama', 'Nama Siswa *', 'text', 'required')}</div>
    ${sel('jenis_kelamin', 'Jenis Kelamin', [['', '-'], ['Laki-laki', 'Laki-laki'], ['Perempuan', 'Perempuan']], d.jenis_kelamin)}
    ${sel('kelas_id', 'Rombel *', sKelas.map((k) => [k.id, k.nama]), d.kelas_id)}
    ${f('nisn', 'NISN')}${f('nis', 'NIS')}
    ${f('tempat_lahir', 'Tempat Lahir')}${f('tgl_lahir', 'Tanggal Lahir', 'date')}
    ${f('nik', 'NIK')}
    ${sel('agama', 'Agama', [['', '-'], ...S_AGAMA.map((a) => [a, a])], d.agama)}
    <div class="sm:col-span-2">${f('alamat', 'Alamat')}</div>
    ${f('no_hp_ortu', 'No HP Orang Tua')}${sel('status', 'Status', [['aktif', 'aktif'], ['pindah', 'pindah'], ['lulus', 'lulus']], d.status)}
    ${f('nama_ayah', 'Nama Ayah')}${f('nama_ibu', 'Nama Ibu')}
    ${sel('pekerjaan_ortu', 'Pekerjaan Orang Tua', [['', '-'], ...S_PEKERJAAN.map((p) => [p, p])], d.pekerjaan_ortu)}
    <div class="sm:col-span-2 flex items-center gap-2 pt-2 border-t border-ink/10 mt-1">
      ${s ? '<button type="button" id="s-form-hapus" class="rounded-lg bg-red-600 text-white text-xs font-semibold px-3 py-1.5 hover:bg-red-700">Hapus Siswa</button>' : ''}
      <button type="button" data-smodal-tutup class="${S_BTN_O} ml-auto">Batal</button>
      <button type="submit" class="${S_BTN}">Simpan</button>
    </div></form>`);
  // Hapus siswa dari dalam popup edit (kiri bawah) — tutup form lalu tampilkan konfirmasi hapus
  const btnHapus = o.querySelector('#s-form-hapus');
  if (btnHapus) btnHapus.onclick = () => { const idHapus = s.id; sTutupModal(); sHapusSiswa(idHapus); };
  o.querySelector('#s-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const v = (k) => String(fd.get(k) || '').trim() || null;
    const row = {
      nama: v('nama'), jenis_kelamin: v('jenis_kelamin'), kelas_id: Number(fd.get('kelas_id')),
      nisn: v('nisn'), nis: v('nis'), tempat_lahir: v('tempat_lahir'), tgl_lahir: v('tgl_lahir'),
      nik: v('nik'), agama: v('agama'), alamat: v('alamat'), no_hp_ortu: v('no_hp_ortu'),
      nama_ayah: v('nama_ayah'), nama_ibu: v('nama_ibu'),
      pekerjaan_ortu: v('pekerjaan_ortu'), status: v('status') || 'aktif',
    };
    if (!row.nama) return alert('Nama siswa wajib diisi.');
    if (!row.kelas_id) return alert('Rombel wajib dipilih.');
    const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    const { error } = s ? await sb.from('siswa').update(row).eq('id', s.id) : await sb.from('siswa').insert(row);
    btn.disabled = false;
    if (error) return alert(sGalat(error, 'Gagal menyimpan siswa'));
    sTutupModal();
    await muatSiswa();
  };
}

function sHapusSiswa(id) {
  const s = sSiswa.find((x) => x.id === id);
  if (!s) return;
  const o = sModal('Hapus Siswa', `<p class="text-sm">Hapus permanen data siswa <b>${esc(s.nama)}</b> (${esc(s.nisn || 'tanpa NISN')})?
    Gunakan ini jika siswa mutasi keluar atau pindah sekolah. <b>Data absensi siswa ini juga akan terhapus.</b>
    Jika hanya ingin menonaktifkan, ubah statusnya menjadi "pindah" lewat Edit.</p>
    <div class="flex justify-end gap-2 pt-4">
      <button type="button" data-smodal-tutup class="${S_BTN_O}">Batal</button>
      <button type="button" id="s-hapus-ya" class="rounded-lg bg-red-600 text-white text-xs font-semibold px-3 py-1.5 hover:bg-red-700">Hapus Permanen</button>
    </div>`, 'max-w-md');
  o.querySelector('#s-hapus-ya').onclick = async (e) => {
    e.target.disabled = true;
    const { error } = await sb.from('siswa').delete().eq('id', id);
    if (error) { e.target.disabled = false; return alert(sGalat(error, 'Gagal menghapus siswa')); }
    sTutupModal();
    sPilihId = null;
    await muatSiswa();
  };
}

/* ---------- Hapus batch per rombel ---------- */
function sHapusBatch() {
  const jml = (id) => sSiswa.filter((s) => String(s.kelas_id) === String(id)).length;
  const opts = sKelas.map((k) => `<option value="${k.id}">${esc(k.nama)} — ${jml(k.id)} siswa</option>`).join('');
  const o = sModal('Hapus per Rombel', `<p class="text-sm">Pilih rombel, lalu seluruh data siswa rombel tersebut dihapus <b>permanen</b> sekaligus
    agar bisa di-upload ulang lewat Batch Excel. <b>Data absensi siswa rombel ini juga akan terhapus.</b> Tidak bisa dikembalikan.</p>
    <label class="text-sm font-semibold block my-2">Rombel
      <select id="sbh-rombel" class="${S_INP} w-full mt-1 font-normal">${opts}</select></label>
    <div class="flex justify-end gap-2 pt-4">
      <button type="button" data-smodal-tutup class="${S_BTN_O}">Batal</button>
      <button type="button" id="sbh-ya" class="rounded-lg bg-red-600 text-white text-xs font-semibold px-3 py-1.5 hover:bg-red-700">Hapus Permanen</button>
    </div>`, 'max-w-md');
  o.querySelector('#sbh-ya').onclick = async (e) => {
    const kelasId = Number(o.querySelector('#sbh-rombel').value);
    if (!kelasId) return alert('Pilih rombel dulu.');
    const n = jml(kelasId);
    if (!n) return alert('Rombel ini belum punya data siswa.');
    if (!confirm(`Hapus ${n} siswa di ${esc(sNamaKelas(kelasId))}? Data absensinya ikut terhapus dan tidak bisa dikembalikan.`)) return;
    e.target.disabled = true;
    const { error } = await sb.from('siswa').delete().eq('kelas_id', kelasId);
    if (error) { e.target.disabled = false; return alert(sGalat(error, 'Gagal menghapus rombel')); }
    sTutupModal();
    sPilihId = null;
    await muatSiswa();
    alert(n + ' siswa berhasil dihapus dari ' + sNamaKelas(kelasId) + '.');
  };
}

/* ---------- Upload batch Excel ---------- */
let sBatch = { valid: [], invalid: [] };

async function sUnduhTemplate() {
  let X;
  try { X = await muatXlsx(); } catch (e) { return alert(galatXlsx(e)); }
  const contoh = [1, 'Contoh Siswa', 'L', '1234', '0123456789', 'Bekasi', '2018-05-21', '3216000000000001', 'Islam', 'Jl. Contoh No. 1', '081234567890', 'Nama Ayah', 'Nama Ibu', 'PNS', '1a', 'aktif'];
  const ws = X.utils.aoa_to_sheet([S_KOLOM_BATCH, contoh]);
  // NIS/NISN/NIK/No HP sebagai teks agar angka 0 di depan tidak hilang
  [3, 4, 7, 10].forEach((c) => { const a = X.utils.encode_cell({ r: 1, c }); if (ws[a]) { ws[a].t = 's'; ws[a].v = String(ws[a].v); } });
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, ws, 'Siswa');
  X.writeFile(wb, 'Template_Siswa_SDNSukamahi03.xlsx');
}

/* ---------- Unduh data siswa (per rombel, satu file Excel) ---------- */
async function sUnduhExcel() {
  let X;
  try { X = await muatXlsx(); } catch (e) { return alert(galatXlsx(e)); }
  const jkS = (v) => (v === 'Laki-laki' ? 'L' : v === 'Perempuan' ? 'P' : '');
  // NIS/NISN/NIK/No HP dipaksa String agar sel Excel bertipe teks (angka 0 di depan tidak hilang).
  // Urutan kolom = S_KOLOM_BATCH, jadi file ini bisa langsung diunggah balik lewat Upload Batch.
  const barisSiswa = (daftar) => daftar.map((s, i) =>
    [i + 1, String(s.nama ?? ''), jkS(s.jenis_kelamin), String(s.nis ?? ''), String(s.nisn ?? ''), String(s.tempat_lahir ?? ''), String(s.tgl_lahir ?? ''), String(s.nik ?? ''), String(s.agama ?? ''), String(s.alamat ?? ''), String(s.no_hp_ortu ?? ''), String(s.nama_ayah ?? ''), String(s.nama_ibu ?? ''), String(s.pekerjaan_ortu ?? ''), String(sNamaKelas(s.kelas_id)), String(s.status ?? '')]);
  const LEBAR = [{ wch: 4 }, { wch: 26 }, { wch: 5 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 14 }, { wch: 20 }, { wch: 10 }, { wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 8 }];
  const wb = X.utils.book_new();
  // Sheet per rombel mengikuti urutan tabel kelas; siswa dalam satu rombel urut NIS (NIPD), sama seperti tabel di layar
  sKelas.forEach((k) => {
    const isi = sSiswa.filter((s) => String(s.kelas_id) === String(k.id)).sort(sCmpNis);
    if (!isi.length) return;
    const ws = X.utils.aoa_to_sheet([S_KOLOM_BATCH, ...barisSiswa(isi)]);
    ws['!cols'] = LEBAR;
    X.utils.book_append_sheet(wb, ws, String(k.nama).replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'rombel');
  });
  // Sheet "Semua": seluruh siswa (aktif/pindah/lulus, termasuk yang tanpa rombel) dikelompokkan per rombel, urut NIS (NIPD)
  if (sSiswa.length) {
    const aoa = [S_KOLOM_BATCH];
    let no = 0;
    const tambahGrup = (label, isi) => {
      no += isi.length;
      aoa.push([label, ...Array(S_KOLOM_BATCH.length - 1).fill('')]);
      aoa.push(...barisSiswa(isi).map((r, i) => [no - isi.length + i + 1].concat(r.slice(1))));
    };
    sKelas.forEach((k) => {
      const isi = sSiswa.filter((s) => String(s.kelas_id) === String(k.id)).sort(sCmpNis);
      if (isi.length) tambahGrup(`Rombel ${k.nama} — ${isi.length} siswa`, isi);
    });
    const tanpaRombel = sSiswa.filter((s) => !sKelas.some((k) => String(k.id) === String(s.kelas_id))).sort(sCmpNis);
    if (tanpaRombel.length) tambahGrup(`Tanpa Rombel — ${tanpaRombel.length} siswa`, tanpaRombel);
    const ws2 = X.utils.aoa_to_sheet(aoa);
    ws2['!cols'] = LEBAR;
    X.utils.book_append_sheet(wb, ws2, 'Semua');
  }
  X.writeFile(wb, 'DataSiswa_SDNSukamahi03.xlsx');
}

function sParseTgl(v) {
  if (v === '' || v == null) return null;
  const iso = (d) => d.toISOString().slice(0, 10);
  if (v instanceof Date) {
    if (isNaN(v)) return undefined;
    // +12 jam agar selisih detik/zona waktu dari SheetJS tidak menggeser tanggal
    const d = new Date(v.getTime() + 12 * 3600 * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  if (typeof v === 'number') return iso(new Date(Math.round((v - 25569) * 86400000)));
  const t = String(v).trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return undefined;
}

function sParseJK(v) {
  const t = String(v ?? '').trim().toLowerCase();
  if (!t) return null;
  if (['l', 'lk', 'laki-laki', 'laki laki', 'laki'].includes(t)) return 'Laki-laki';
  if (['p', 'pr', 'perempuan'].includes(t)) return 'Perempuan';
  return undefined;
}

/* Kenali kolom dari nama header, bukan dari urutannya — header template batch maupun
   hasil "Unduh Data Excel" sama-sama dikenali, jadi file unduhan bisa diunggah balik. */
function sPetaKolom(header) {
  const ALIAS = {
    nama: ['nama siswa', 'nama'],
    jk: ['l/p', 'jenis kelamin', 'jk'],
    nis: ['nis', 'nipd'],
    nisn: ['nisn'],
    tempat_lahir: ['tempat lahir', 'tempat/tgl lahir'],
    tgl_lahir: ['tanggal lahir', 'tgl lahir'],
    nik: ['nik'],
    agama: ['agama'],
    alamat: ['alamat'],
    no_hp_ortu: ['no hp orang tua', 'no hp ortu', 'no hp'],
    nama_ayah: ['nama ayah'],
    nama_ibu: ['nama ibu'],
    pekerjaan_ortu: ['pekerjaan orang tua', 'pekerjaan ortu', 'pekerjaan'],
    kelas: ['rombel/kelas', 'rombel', 'kelas'],
    status: ['status'],
  };
  const idx = {};
  header.forEach((h, i) => {
    const n = String(h ?? '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
    Object.keys(ALIAS).forEach((k) => {
      if (idx[k] === undefined && ALIAS[k].includes(n)) idx[k] = i;
    });
  });
  return idx;
}

function sValidasiBatch(baris, kol, namaSheet) {
  const peta = new Map(sKelas.map((k) => [sNorm(k.nama), k.id]));
  const nisnAda = new Set(sSiswa.map((s) => String(s.nisn ?? '').trim()).filter(Boolean));
  const nisAda = new Set(sSiswa.map((s) => String(s.nis ?? '').trim()).filter(Boolean));
  const nisnFile = new Set(), nisFile = new Set();
  const str = (v) => String(v ?? '').trim() || null;
  const ambil = (r, k) => (kol[k] === undefined ? null : r[kol[k]]);
  const hasil = { valid: [], invalid: [] };
  baris.forEach((r, i) => {
    const err = [];
    const nama = str(ambil(r, 'nama'));
    if (!nama) err.push('nama kosong');
    const jk = sParseJK(ambil(r, 'jk')); if (jk === undefined) err.push('jenis kelamin tidak dikenal');
    const tgl = sParseTgl(ambil(r, 'tgl_lahir')); if (tgl === undefined) err.push('tanggal lahir tidak valid');
    // Sheet hasil unduhan per rombel tidak punya kolom rombel — pakai nama sheet sebagai rombel
    const kelasNama = str(ambil(r, 'kelas')) || (kol.kelas === undefined ? str(namaSheet) : null);
    const kelasId = peta.get(sNorm(kelasNama));
    if (!kelasId) err.push('rombel "' + (kelasNama || '') + '" tidak terdaftar');
    const nisn = str(ambil(r, 'nisn'));
    if (nisn) {
      if (nisnAda.has(nisn)) err.push('NISN sudah ada di database');
      else if (nisnFile.has(nisn)) err.push('NISN ganda di file');
      nisnFile.add(nisn);
    }
    const nis = str(ambil(r, 'nis'));
    if (nis) {
      if (nisAda.has(nis)) err.push('NIS sudah ada di database');
      else if (nisFile.has(nis)) err.push('NIS ganda di file');
      nisFile.add(nis);
    }
    if (err.length) { hasil.invalid.push({ no: i + 2, nama: nama || '(kosong)', err: err.join(', ') }); return; }
    const status = String(ambil(r, 'status') ?? '').trim().toLowerCase();
    hasil.valid.push({
      nama, jenis_kelamin: jk, nisn, nis, tempat_lahir: str(ambil(r, 'tempat_lahir')), tgl_lahir: tgl,
      nik: str(ambil(r, 'nik')), agama: str(ambil(r, 'agama')), alamat: str(ambil(r, 'alamat')),
      no_hp_ortu: str(ambil(r, 'no_hp_ortu')), nama_ayah: str(ambil(r, 'nama_ayah')), nama_ibu: str(ambil(r, 'nama_ibu')),
      pekerjaan_ortu: sNormPekerjaan(ambil(r, 'pekerjaan_ortu')),
      kelas_id: kelasId, status: ['aktif', 'pindah', 'lulus'].includes(status) ? status : 'aktif',
    });
  });
  return hasil;
}

function sBukaBatch() {
  sBatch = { valid: [], invalid: [] };
  const o = sModal('Upload Batch Siswa', `<div class="space-y-3">
    <p class="text-xs text-ink/70">Unggah file Excel (.xlsx) dengan 15 kolom sesuai template. File hasil "Unduh Data Excel" juga bisa diunggah balik. Rombel harus cocok dengan nama kelas (mis. 1a … 6b).
      <button type="button" id="sb-template" class="font-bold text-hijau hover:underline">Unduh Template Excel</button></p>
    <input id="sb-file" type="file" accept=".xlsx,.xls" class="w-full text-sm">
    <p id="sb-hasil" class="text-sm font-semibold"></p>
    <div id="sb-invalid" class="text-xs text-red-600 max-h-48 overflow-y-auto"></div>
    <div class="flex justify-end gap-2">
      <button type="button" data-smodal-tutup class="${S_BTN_O}">Batal</button>
      <button type="button" id="sb-simpan" class="${S_BTN}" disabled>Simpan</button>
    </div></div>`, 'max-w-xl');
  o.querySelector('#sb-template').onclick = sUnduhTemplate;
  o.querySelector('#sb-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return alert('File terlalu besar (maks 5 MB).');
    let X;
    try { X = await muatXlsx(); } catch (err) { return alert(galatXlsx(err)); }
    let baris, kol, namaSheet;
    try {
      const wb = X.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      namaSheet = String(wb.SheetNames[0] ?? '').trim();
      const semua = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
      kol = sPetaKolom(semua[0] || []);
      if (kol.nama === undefined) return alert('Format file tidak dikenali: kolom "Nama Siswa" tidak ditemukan. Unduh ulang template terbaru.');
      // lewati baris kosong dan baris judul grup ("Rombel 1a — 27 siswa") pada sheet "Semua" hasil unduhan
      baris = semua.slice(1)
        .filter((r) => r.some((c) => String(c).trim() !== ''))
        .filter((r) => !(/^(rombel|tanpa rombel)\b/i.test(String(r[0] ?? '').trim()) && r.slice(1).every((c) => String(c).trim() === '')));
    } catch (err) { console.error('Gagal membaca file upload siswa:', err); return alert('File tidak bisa dibaca. Pastikan formatnya Excel yang valid lalu coba lagi.'); }
    if (baris.length > 2000) return alert('Maksimal 2000 baris per upload.');
    sBatch = sValidasiBatch(baris, kol, namaSheet);
    o.querySelector('#sb-hasil').textContent = `${sBatch.valid.length} baris valid, ${sBatch.invalid.length} baris tidak valid (dilewati)`;
    o.querySelector('#sb-invalid').innerHTML = sBatch.invalid.map((x) => `<div>Baris ${x.no} — ${esc(x.nama)}: ${esc(x.err)}</div>`).join('');
    o.querySelector('#sb-simpan').disabled = !sBatch.valid.length;
  };
  o.querySelector('#sb-simpan').onclick = async (e) => {
    e.target.disabled = true;
    let tersimpan = 0;
    for (let i = 0; i < sBatch.valid.length; i += 100) {
      const { error } = await sb.from('siswa').insert(sBatch.valid.slice(i, i + 100));
      if (error) {
        alert(sGalat(error, `Gagal menyimpan (${tersimpan} baris sebelumnya sudah tersimpan)`));
        await muatSiswa();
        return;
      }
      tersimpan += Math.min(100, sBatch.valid.length - i);
    }
    sTutupModal();
    await muatSiswa();
    alert(tersimpan + ' siswa berhasil disimpan.');
  };
}

/* ---------- Tab: Kelas & Wali Kelas ---------- */
function sRenderKelas() {
  const jml = (id) => sSiswa.filter((s) => s.kelas_id === id && s.status === 'aktif').length;
  const opsiGuru = (pilih) => '<option value="">— belum ada wali —</option>' + sGuru.map((g) => `<option value="${g.id}" ${g.id === pilih ? 'selected' : ''}>${esc(g.nama)}</option>`).join('');
  $('#ds-isi').innerHTML = `
    <div class="flex flex-wrap items-end gap-2 mb-3">
      <label class="text-sm font-semibold">Tahun Pelajaran <input id="st-tahun" value="${esc(sSetelan.tahun_pelajaran || '')}" class="${S_INP} font-normal w-32 ml-1"></label>
      <label class="text-sm font-semibold">Semester
        <select id="st-semester" class="${S_INP} font-normal ml-1">${['Ganjil', 'Genap'].map((x) => `<option ${sSetelan.semester === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <button data-skelas="setelan" class="${S_BTN}">Simpan Setelan</button>
      <button data-skelas="tambah" class="${S_BTN_O} ml-auto">+ Tambah Rombel</button>
    </div>
    <div class="overflow-x-auto rounded-lg border border-ink/10">
      <table class="text-left text-sm w-full">
        <thead class="bg-gray-200/80 font-bold text-xs"><tr><th class="px-2 py-2">Rombel</th><th class="px-2">Siswa aktif</th><th class="px-2">Wali Kelas</th><th class="px-2">Aksi</th></tr></thead>
        <tbody>${sKelas.map((k) => `<tr class="border-t border-ink/10" data-kid="${k.id}">
          <td class="px-2 py-1.5"><input data-f="nama" value="${esc(k.nama)}" class="${S_INP} w-24"></td>
          <td class="px-2">${jml(k.id)}</td>
          <td class="px-2"><select data-f="wali" class="${S_INP} min-w-[14rem]">${opsiGuru(k.wali_guru_id)}</select></td>
          <td class="px-2 space-x-2 whitespace-nowrap">
            <button data-skelas="simpan" data-id="${k.id}" class="font-semibold text-hijau hover:underline">Simpan</button>
            <button data-skelas="hapus" data-id="${k.id}" class="font-semibold text-red-600 hover:underline">Hapus</button>
          </td></tr>`).join('')}</tbody>
      </table>
    </div>
    <p class="mt-2 text-xs text-ink/60">Guru mata pelajaran boleh ditugaskan sebagai wali kelas. Mengganti wali langsung mengubah rombel binaan guru tersebut di Absensi Siswa.</p>`;
}

async function sAksiKelas(aksi, id) {
  if (aksi === 'setelan') {
    const tahun = $('#st-tahun').value.trim(), sem = $('#st-semester').value;
    if (!/^\d{4}\/\d{4}$/.test(tahun)) return alert('Format tahun pelajaran: 2026/2027');
    const { error } = await sb.from('setelan').upsert([{ kunci: 'tahun_pelajaran', nilai: tahun }, { kunci: 'semester', nilai: sem }], { onConflict: 'kunci' });
    if (error) return alert(sGalat(error, 'Gagal menyimpan setelan'));
    sSetelan.tahun_pelajaran = tahun; sSetelan.semester = sem;
    return alert('Setelan tersimpan.');
  }
  if (aksi === 'tambah') {
    const nama = (prompt('Nama rombel baru (mis. 1c):') || '').trim();
    if (!nama) return;
    const { error } = await sb.from('kelas').insert({ nama, urut: Math.max(0, ...sKelas.map((k) => k.urut)) + 1 });
    if (error) return alert(sGalat(error, 'Gagal menambah rombel'));
    return muatSiswa();
  }
  const tr = document.querySelector(`#ds-isi tr[data-kid="${id}"]`);
  if (aksi === 'simpan') {
    const nama = tr.querySelector('[data-f=nama]').value.trim();
    if (!nama) return alert('Nama rombel wajib diisi.');
    const wali = tr.querySelector('[data-f=wali]').value;
    const { error } = await sb.from('kelas').update({ nama, wali_guru_id: wali ? Number(wali) : null }).eq('id', id);
    if (error) return alert(sGalat(error, 'Gagal menyimpan rombel'));
    return muatSiswa();
  }
  if (aksi === 'hapus') {
    const k = sKelas.find((x) => x.id === id);
    if (!confirm('Hapus rombel ' + k.nama + '? Hanya bisa bila tidak ada siswa/arsip absensi di dalamnya.')) return;
    const { error } = await sb.from('kelas').delete().eq('id', id);
    if (error) return alert(error.code === '23503' ? 'Rombel masih berisi siswa atau arsip absensi; pindahkan dulu.' : sGalat(error, 'Gagal menghapus rombel'));
    return muatSiswa();
  }
}

/* ---------- Tab: Kenaikan Kelas ---------- */
let sNaikAsal = '', sNaikTujuan = '';

function sRenderNaik() {
  const opt = (pilih, lulus) => '<option value="">— pilih —</option>' + sKelas.map((k) => `<option value="${k.id}" ${String(k.id) === pilih ? 'selected' : ''}>${esc(k.nama)}</option>`).join('')
    + (lulus ? `<option value="lulus" ${pilih === 'lulus' ? 'selected' : ''}>Lulus</option>` : '');
  $('#ds-isi').innerHTML = `
    <div class="flex flex-wrap items-end gap-2 mb-3">
      <label class="text-sm font-semibold">Rombel asal <select id="nk-asal" class="${S_INP} font-normal ml-1">${opt(sNaikAsal, false)}</select></label>
      <label class="text-sm font-semibold">Tujuan <select id="nk-tujuan" class="${S_INP} font-normal ml-1">${opt(sNaikTujuan, true)}</select></label>
      <button data-snaik="jalan" class="${S_BTN}">Jalankan Kenaikan</button>
    </div>
    <div id="nk-daftar"></div>`;
  sIsiNaik();
}

function sIsiNaik() {
  const box = $('#nk-daftar');
  if (!sNaikAsal) { box.innerHTML = '<p class="text-sm text-ink/60">Pilih rombel asal untuk menampilkan siswa aktif.</p>'; return; }
  const isi = sSiswa.filter((s) => String(s.kelas_id) === sNaikAsal && s.status === 'aktif').sort(sCmpNis);
  box.innerHTML = isi.length
    ? `<label class="text-sm font-semibold block mb-1"><input type="checkbox" id="nk-semua" checked> Pilih semua (${isi.length} siswa)</label>
       <div class="grid gap-1 sm:grid-cols-2 lg:grid-cols-3 text-sm">${isi.map((s) => `<label><input type="checkbox" class="nk-cek" value="${s.id}" checked> ${esc(s.nama)}</label>`).join('')}</div>`
    : '<p class="text-sm text-ink/60">Tidak ada siswa aktif di rombel ini.</p>';
}

async function sJalankanNaik() {
  if (!sNaikAsal || !sNaikTujuan) return alert('Pilih rombel asal dan tujuan.');
  if (sNaikAsal === sNaikTujuan) return alert('Rombel tujuan harus berbeda dari asal.');
  const ids = [...document.querySelectorAll('.nk-cek:checked')].map((c) => Number(c.value));
  if (!ids.length) return alert('Centang minimal satu siswa.');
  const lulus = sNaikTujuan === 'lulus';
  const tujuanNama = lulus ? 'LULUS' : sNamaKelas(Number(sNaikTujuan));
  if (!confirm(`Pindahkan ${ids.length} siswa dari ${sNamaKelas(Number(sNaikAsal))} ke ${tujuanNama}?`)) return;
  const q = sb.from('siswa').update(lulus ? { status: 'lulus' } : { kelas_id: Number(sNaikTujuan) }).in('id', ids);
  const { error } = await q;
  if (error) return alert(sGalat(error, 'Gagal menjalankan kenaikan kelas'));
  sNaikAsal = ''; sNaikTujuan = '';
  await muatSiswa();
  alert(ids.length + ' siswa berhasil diproses.');
}

/* ---------- Event ---------- */
document.addEventListener('click', (e) => {
  const root = $('#ds-root');
  if (!root || !root.contains(e.target)) return;
  // klik baris siswa = pilih siswa (dipakai tombol Ubah di toolbar)
  const baris = e.target.closest('#ds-body tr[data-sid]');
  if (baris) { sPilihSiswa(baris.dataset.sid); sTutupAksi(); return; }
  const t = e.target.closest('[data-stab],[data-saksi],[data-skelas],[data-snaik]');
  if (!t) return;
  if (t.dataset.stab) { sTab = t.dataset.stab; sRender(); return; }
  if (t.dataset.saksi === 'menu-aksi') { sToggleAksi(); return; }
  sTutupAksi(); // menu "Aksi" selalu ditutup setelah salah satu item dijalankan
  const id = t.dataset.id ? Number(t.dataset.id) : null;
  if (t.dataset.saksi === 'tambah') sFormSiswa(null);
  else if (t.dataset.saksi === 'ubah') sUbahSiswa();
  else if (t.dataset.saksi === 'peruntukan') sBukaPeruntukan();
  else if (t.dataset.saksi === 'batch') sBukaBatch();
  else if (t.dataset.saksi === 'unduh') sUnduhExcel();
  else if (t.dataset.saksi === 'hapus-batch') sHapusBatch();
  else if (t.dataset.skelas) sAksiKelas(t.dataset.skelas, id);
  else if (t.dataset.snaik) sJalankanNaik();
});
// klik di luar dropdown "Aksi" menutup menunya
document.addEventListener('click', (e) => {
  const wrap = $('#ds-aksi');
  if (wrap && !wrap.contains(e.target)) sTutupAksi();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') sTutupAksi();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'ds-cari') { sCari = e.target.value; sIsiTabel(); }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'ds-filter') { sFilter = e.target.value; sIsiTabel(); }
  else if (e.target.id === 'nk-asal') { sNaikAsal = e.target.value; sIsiNaik(); }
  else if (e.target.id === 'nk-tujuan') sNaikTujuan = e.target.value;
  else if (e.target.id === 'nk-semua') document.querySelectorAll('.nk-cek').forEach((c) => { c.checked = e.target.checked; });
});
