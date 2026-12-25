/* ==================== barang.js ==================== */
/* Data Barang — khusus admin.
   Semua nama, jumlah, kondisi, luas, dan harga F3 diambil dari tabel f3_barang.
   Modul F3 hanya membaca data ini dan tidak menyimpan daftar barang di frontend. */

const BARANG_TABLE = 'f3_barang';
const BARANG_KELOMPOK = [
  'Tanah', 'Bangunan', 'Sarana', 'Buku', 'Alat Peraga',
  'Alat PIOK', 'Alat PJK', 'Alat BHS Inggris', 'Alat PAI'
];

let barangData = [];
let barangPilihId = null;
let barangCari = '';
let barangKelompok = '';

async function muatDataBarang() {
  const root = $('#barang-root');
  if (!root) return;
  if (!adalahAdmin()) { location.hash = '#dashboard'; return; }
  root.innerHTML = '<p class="text-sm text-ink/60 p-2">Memuat data barang…</p>';
  try {
    const { data, error } = await sb.from(BARANG_TABLE)
      .select('*').eq('aktif', true).order('kelompok').order('urutan').order('nama');
    if (error) throw error;
    barangData = data || [];
    if (barangPilihId && !barangData.some((x) => String(x.id) === String(barangPilihId))) barangPilihId = null;
  } catch (e) {
    console.error('Gagal memuat data barang:', e);
    const pesan = (e && e.message) || e;
    const belumAda = String((e && e.code) || '') === 'PGRST205' ||
      String(pesan || '').includes('f3_barang') ||
      String(pesan || '').includes('Could not find the table');
    root.innerHTML = belumAda
      ? '<p class="text-sm text-red-700 p-2">Tabel <b>f3_barang</b> belum ada. Jalankan migrasi <b>021_f3_data_barang.sql</b> di Supabase SQL Editor, lalu muat ulang halaman.</p>'
      : '<p class="text-sm text-red-700 p-2">Gagal memuat data barang. Coba muat ulang halaman atau hubungi admin.</p>';
    return;
  }
  renderDataBarang();
}

function renderDataBarang() {
  const root = $('#barang-root');
  if (!root) return;
  const opsi = BARANG_KELOMPOK.map((k) =>
    `<option value="${esc(k)}" ${barangKelompok === k ? 'selected' : ''}>${esc(k)}</option>`
  ).join('');
  root.innerHTML = `
    <article class="rounded-xl bg-white p-4 space-y-3">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="font-extrabold text-lg mr-auto">Data Barang</h2>
        <button id="barang-tambah" class="rounded-lg bg-hijau text-white text-xs font-semibold px-3 py-2 hover:bg-ink">+ Tambah Barang</button>
        <button id="barang-ubah" class="rounded-lg border border-hijau text-hijau text-xs font-semibold px-3 py-2 hover:bg-hijau hover:text-white">Ubah</button>
      </div>
      <div class="flex flex-wrap gap-2">
        <input id="barang-cari" type="search" value="${esc(barangCari)}" placeholder="Cari nama barang"
          class="rounded-lg border border-ink/20 px-3 py-1.5 text-sm sm:min-w-[18rem]">
        <select id="barang-filter" class="rounded-lg border border-ink/20 px-3 py-1.5 text-sm">
          <option value="">Semua kelompok</option>${opsi}
        </select>
      </div>
      <div class="overflow-x-auto rounded-lg border border-ink/10">
        <table class="w-full text-xs whitespace-nowrap">
          <thead class="bg-gray-200/80 font-bold">
            <tr>
              <th class="px-2 py-2 text-left">Kelompok</th>
              <th class="px-2 py-2 text-left">Nama Barang</th>
              <th class="px-2 py-2">Satuan atau Luas</th>
              <th class="px-2 py-2">Jumlah</th>
              <th class="px-2 py-2">Baik</th>
              <th class="px-2 py-2">Sedang</th>
              <th class="px-2 py-2">Rusak</th>
              <th class="px-2 py-2">Urutan</th>
            </tr>
          </thead>
          <tbody id="barang-body"></tbody>
        </table>
      </div>
    </article>`;

  $('#barang-cari').oninput = (e) => { barangCari = e.target.value; isiTabelBarang(); };
  $('#barang-filter').onchange = (e) => { barangKelompok = e.target.value; isiTabelBarang(); };
  $('#barang-tambah').onclick = () => formDataBarang();
  $('#barang-ubah').onclick = () => {
    const b = barangData.find((x) => String(x.id) === String(barangPilihId));
    if (!b) return alert('Pilih terlebih dahulu data barang.');
    formDataBarang(b);
  };
  isiTabelBarang();
}

function isiTabelBarang() {
  const q = barangCari.trim().toLowerCase();
  const daftar = barangData.filter((b) =>
    (!barangKelompok || b.kelompok === barangKelompok)
    && (!q || String(b.nama || '').toLowerCase().includes(q))
  );
  const body = $('#barang-body');
  if (!body) return;
  body.innerHTML = daftar.length ? daftar.map((b) => `
    <tr data-barang-id="${b.id}" class="border-t border-ink/10 cursor-pointer ${String(barangPilihId) === String(b.id) ? 'bg-hijau/10' : 'hover:bg-kertas/60'}">
      <td class="px-2 py-2">${esc(b.kelompok)}</td>
      <td class="px-2 py-2 font-semibold">${esc(b.nama)}</td>
      <td class="px-2 py-2 text-center">${esc(b.satuan || b.luas || '-')}</td>
      <td class="px-2 py-2 text-center">${Number(b.jumlah || 0)}</td>
      <td class="px-2 py-2 text-center">${Number(b.baik || 0)}</td>
      <td class="px-2 py-2 text-center">${Number(b.sedang || 0)}</td>
      <td class="px-2 py-2 text-center">${Number(b.rusak || 0)}</td>
      <td class="px-2 py-2 text-center">${Number(b.urutan || 0)}</td>
    </tr>`).join('') :
    '<tr><td colspan="8" class="px-2 py-4 text-center text-ink/60">Belum ada data barang.</td></tr>';
  body.onclick = (e) => {
    const tr = e.target.closest('[data-barang-id]');
    if (!tr) return;
    barangPilihId = String(barangPilihId) === tr.dataset.barangId ? null : tr.dataset.barangId;
    isiTabelBarang();
  };
}

function formDataBarang(barang = null) {
  const b = barang || null;
  const modal = document.createElement('div');
  modal.id = 'barang-modal';
  modal.className = 'fixed inset-0 z-[70] bg-black/60 p-3 flex items-center justify-center overflow-y-auto';
  modal.innerHTML = `
    <div class="w-full max-w-3xl rounded-2xl bg-white shadow-2xl max-h-[92vh] overflow-y-auto">
      <div class="sticky top-0 bg-white flex items-center justify-between px-4 py-3 border-b border-ink/10">
        <h3 class="font-extrabold">${b ? 'Edit Barang' : 'Tambah Barang'}</h3>
        <button type="button" id="barang-modal-close" class="rounded px-2 py-1">✕</button>
      </div>
      <form id="barang-form" class="p-4 grid md:grid-cols-2 gap-3">
        <label class="text-sm font-semibold">Kelompok
          <select name="kelompok" required ${b ? 'disabled' : ''} class="mt-1 w-full rounded-lg border border-ink/20 px-3 py-2 text-sm">
            ${BARANG_KELOMPOK.map((k) => `<option ${b?.kelompok === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
          </select>
        </label>
        <label class="text-sm font-semibold">Nama Barang
          <input name="nama" required value="${esc(b?.nama || '')}" class="mt-1 w-full rounded-lg border border-ink/20 px-3 py-2 text-sm">
        </label>
        <label class="text-sm font-semibold">Satuan
          <input name="satuan" value="${esc(b?.satuan || '')}" class="mt-1 w-full rounded-lg border border-ink/20 px-3 py-2 text-sm">
        </label>
        <label class="text-sm font-semibold">Luas
          <input name="luas" value="${esc(b?.luas || '')}" class="mt-1 w-full rounded-lg border border-ink/20 px-3 py-2 text-sm">
        </label>
        <label class="text-sm font-semibold">Harga NJOP
          <input name="harga" value="${esc(b?.harga || '')}" class="mt-1 w-full rounded-lg border border-ink/20 px-3 py-2 text-sm">
        </label>
        <label class="text-sm font-semibold">Status SHM
          <input name="status_shm" value="${esc(b?.status_shm || '')}" class="mt-1 w-full rounded-lg border border-ink/20 px-3 py-2 text-sm">
        </label>
        <label class="text-sm font-semibold">Status Akte
          <input name="status_akte" value="${esc(b?.status_akte || '')}" class="mt-1 w-full rounded-lg border border-ink/20 px-3 py-2 text-sm">
        </label>
        ${[['jumlah', 'Jumlah'], ['baik', 'Baik'], ['sedang', 'Sedang'], ['rusak', 'Rusak'], ['urutan', 'Urutan']].map(([k, l]) =>
          `<label class="text-sm font-semibold">${l}<input name="${k}" type="number" min="0" value="${Number(b?.[k] || 0)}" class="mt-1 w-full rounded-lg border border-ink/20 px-3 py-2 text-sm"></label>`
        ).join('')}
        <div class="md:col-span-2 flex justify-end gap-2 mt-2">
          ${b ? '<button type="button" id="barang-hapus" class="rounded-lg border border-red-300 text-red-700 text-sm font-semibold px-4 py-2">Hapus</button>' : ''}
          <button type="button" id="barang-batal" class="rounded-lg border border-ink/20 text-sm font-semibold px-4 py-2">Batal</button>
          <button type="submit" class="rounded-lg bg-hijau text-white text-sm font-semibold px-4 py-2">Simpan</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(modal);
  $('#barang-modal-close').onclick = () => modal.remove();
  $('#barang-batal').onclick = () => modal.remove();
  if ($('#barang-hapus')) $('#barang-hapus').onclick = () => hapusDataBarang(b.id, modal);
  $('#barang-form').onsubmit = (e) => simpanDataBarang(e, b?.id || null, modal);
}

async function simpanDataBarang(e, id, modal) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const row = {
    kelompok: id
      ? barangData.find((x) => String(x.id) === String(id))?.kelompok || fd.get('kelompok')
      : fd.get('kelompok'),
    nama: String(fd.get('nama') || '').trim(),
    satuan: String(fd.get('satuan') || '').trim(),
    luas: String(fd.get('luas') || '').trim(),
    harga: String(fd.get('harga') || '').trim(),
    status_shm: String(fd.get('status_shm') || '').trim(),
    status_akte: String(fd.get('status_akte') || '').trim(),
    jumlah: Number(fd.get('jumlah') || 0),
    baik: Number(fd.get('baik') || 0),
    sedang: Number(fd.get('sedang') || 0),
    rusak: Number(fd.get('rusak') || 0),
    urutan: Number(fd.get('urutan') || 0),
  };
  if (!row.nama) return alert('Nama barang wajib diisi.');
  if (row.baik + row.sedang + row.rusak > row.jumlah) {
    return alert('Jumlah kondisi tidak boleh melebihi Jumlah barang.');
  }
  const { error } = await (id
    ? sb.from(BARANG_TABLE).update(row).eq('id', id)
    : sb.from(BARANG_TABLE).insert(row));
  if (error) { console.error('Gagal menyimpan data barang:', error); return alert('Gagal menyimpan data barang. Coba lagi atau hubungi admin.'); }
  modal.remove();
  barangPilihId = null;
  await muatDataBarang();
}

async function hapusDataBarang(id, modal) {
  if (!confirm('Hapus barang ini dari data F3?')) return;
  const { error } = await sb.from(BARANG_TABLE).update({ aktif: false }).eq('id', id);
  if (error) { console.error('Gagal menghapus data barang:', error); return alert('Gagal menghapus data barang. Coba lagi atau hubungi admin.'); }
  modal.remove();
  barangPilihId = null;
  await muatDataBarang();
}
