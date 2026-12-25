/* ==================== identitas.js ==================== */
/* Menu "Identitas Sekolah" (khusus admin).
   Data identitas sekolah, NIP & nama kepala sekolah, serta nama & NIP
   pengawas bina disimpan di tabel public.identitas_sekolah (migrasi 018)
   dan dipakai oleh F1 (Laporan Bulanan) & TTD jurnal.
   Baca: staf aktif; tulis: admin aktif saja. */

const IDENTITAS_AKUN = 'identitas_sekolah';
const KOP_SURAT_BUCKET = 'kop-surat';

async function muatIdentitas() {
  const root = $('#identitas-root');
  if (!root) return;
  if (!adalahAdmin()) { location.hash = '#dashboard'; return; }

  root.innerHTML = '<p class="p-2 text-sm text-ink/60">Memuat identitas sekolah…</p>';
  let baris = null;
  try {
    const { data, error } = await sb.from(IDENTITAS_AKUN).select('*').eq('id', 1).maybeSingle();
    if (error) {
      if (String(error.code || '') === '42P01' || /identitas_sekolah/i.test(String(error.message))) {
        root.innerHTML = `<p class="p-2 text-sm text-red-700">Tabel identitas_sekolah belum ada. Jalankan migrasi 018_identitas_sekolah.sql di Supabase SQL Editor lebih dulu.</p>`;
        return;
      }
      throw error;
    }
    baris = data;
  } catch (e) {
    console.error('Gagal memuat identitas sekolah:', e);
    root.innerHTML = '<p class="p-2 text-sm text-red-700">Gagal memuat identitas sekolah. Coba muat ulang halaman.</p>';
    return;
  }

  const d = baris || {};
  // Pratinjau kop memakai signed URL (bucket privat, hanya staf aktif).
  let kopPreviewUrl = '';
  if (d.kop_surat_path) {
    const { data: signed, error: signErr } = await sb.storage.from(KOP_SURAT_BUCKET).createSignedUrl(d.kop_surat_path, 3600);
    if (signErr) console.error('Gagal membuat URL pratinjau kop surat:', signErr);
    else kopPreviewUrl = (signed && signed.signedUrl) || '';
  }
  // Field yang harus diisi minimal
  const wajib = ['npsn', 'nss', 'nama_sekolah', 'status_sekolah', 'alamat', 'kepsek_nama', 'kepsek_nip', 'pengawas_nama', 'pengawas_nip'];
  const kosong = wajib.filter((k) => !String(d[k] || '').trim());

  const isian = (k, label, placeholder = '', extra = '') => `
    <div class="grid sm:grid-cols-[180px_1fr] gap-1.5 items-baseline">
      <label class="text-xs font-semibold text-ink/70">${esc(label)}</label>
      <input id="id-${k}" data-k="${esc(k)}" value="${esc(d[k] || '')}" placeholder="${esc(placeholder)}"
        class="w-full rounded-lg border border-ink/20 px-3 py-1.5 text-sm ${extra}">
    </div>`;

  root.innerHTML = `
    <article class="rounded-xl bg-white p-4 space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <div class="mr-auto">
          <h2 class="font-extrabold text-lg">Identitas Sekolah</h2>
          <p class="text-xs text-ink/60 mt-0.5">
            Data ini dipakai di F1, F2, F3, TTD jurnal, dan kop surat.
            ${d.diperbarui ? `Diperbarui terakhir: ${new Date(d.diperbarui).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}. ` : ''}
            Hanya admin yang bisa mengubah.
          </p>
        </div>
        <button id="id-simpan" class="rounded-lg bg-hijau text-white text-sm font-semibold px-4 py-2 hover:bg-ink">Simpan</button>
      </div>

      ${kosong.length ? `<p class="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">
        Kolom wajib belum terisi: ${kosong.map((k) => esc(k)).join(', ')}. F1 belum bisa menyimpan sampai kolom ini lengkap.
      </p>` : ''}

      <fieldset class="border-t border-ink/10 pt-3 space-y-2">
        <legend class="text-xs font-bold uppercase tracking-wide text-ink/60">A. Identitas Sekolah</legend>
        <div class="grid md:grid-cols-2 gap-x-4 gap-y-2">
          ${isian('npsn', 'NPSN', 'Nomor Pokok Sekolah Nasional')}
          ${isian('nss', 'NSS', 'Nomor Statistik Sekolah')}
          ${isian('nama_sekolah', 'Nama Sekolah')}
          ${isian('status_sekolah', 'Status Sekolah', 'NEGERI / SWASTA')}
          ${isian('akreditasi', 'Akreditasi', 'A / B / C')}
          ${isian('yayasan', 'Yayasan Pengelola', '- bila tidak ada')}
          ${isian('izin_operasional', 'No. Izin Operasional', '- bila tidak ada')}
          ${isian('tahun_berdiri', 'Tahun Berdiri', 'mis. 1976')}
          ${isian('alamat', 'Alamat')}
          ${isian('telepon', 'Nomor Telepon')}
          ${isian('desa', 'Desa / Kelurahan')}
          ${isian('kecamatan', 'Kecamatan')}
          ${isian('kabupaten', 'Kabupaten / Kota')}
          ${isian('provinsi', 'Provinsi')}
          ${isian('email', 'E-mail')}
        </div>
      </fieldset>

      <fieldset class="border-t border-ink/10 pt-3 space-y-2">
        <legend class="text-xs font-bold uppercase tracking-wide text-ink/60">B. Kepala Sekolah (TTD F1 & Jurnal)</legend>
        <div class="grid md:grid-cols-2 gap-x-4 gap-y-2">
          ${isian('kepsek_nama', 'Nama Kepala Sekolah')}
          ${isian('kepsek_nip', 'NIP Kepala Sekolah')}
        </div>
      </fieldset>

      <fieldset class="border-t border-ink/10 pt-3 space-y-2">
        <legend class="text-xs font-bold uppercase tracking-wide text-ink/60">C. Pengawas Bina PAUD/SD (TTD F1)</legend>
        <div class="grid md:grid-cols-2 gap-x-4 gap-y-2">
          ${isian('pengawas_nama', 'Nama Pengawas Bina')}
          ${isian('pengawas_nip', 'NIP Pengawas Bina')}
        </div>
      </fieldset>

      <fieldset class="border-t border-ink/10 pt-3 space-y-3">
        <legend class="text-xs font-bold uppercase tracking-wide text-ink/60">D. Gambar Kop Surat Mutasi</legend>
        <p class="text-xs text-ink/60">Gunakan satu gambar kop lengkap. Format PNG atau JPG; ukuran maksimal 1 MB.</p>
        <div id="id-kop-preview" class="rounded-lg border border-ink/10 bg-kertas/40 p-2 min-h-[80px]">
          ${kopPreviewUrl
            ? `<img src="${esc(kopPreviewUrl)}" alt="Pratinjau kop surat" class="w-full max-h-56 object-contain">`
            : (d.kop_surat_path
              ? '<p class="text-xs text-red-700">Gambar kop surat tersimpan tetapi gagal dimuat. Muat ulang halaman.</p>'
              : '<p class="text-xs text-ink/50">Belum ada gambar kop surat. PDF dan dokumen tidak akan menampilkan kop sampai gambar diupload.</p>')}
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <input id="id-kop-surat-file" type="file" accept="image/png,image/jpeg"
            class="block text-xs text-ink/70 file:mr-2 file:rounded-lg file:border-0 file:bg-hijau file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white">
          <button id="id-kop-simpan" type="button" class="rounded-lg bg-hijau text-white text-sm font-semibold px-4 py-2 hover:bg-ink">Upload Kop</button>
          ${d.kop_surat_path ? '<button id="id-kop-hapus" type="button" class="rounded-lg border border-red-300 text-red-700 text-sm font-semibold px-4 py-2 hover:bg-red-50">Hapus Kop</button>' : ''}
        </div>
      </fieldset>
    </article>`;

  $('#id-simpan').onclick = () => simpanIdentitas();
  $('#id-kop-simpan').onclick = () => uploadKopSurat();
  if ($('#id-kop-hapus')) $('#id-kop-hapus').onclick = () => hapusKopSurat();
}

async function uploadKopSurat() {
  if (!adalahAdmin()) return;
  const input = $('#id-kop-surat-file');
  const file = input && input.files && input.files[0];
  if (!file) return alert('Pilih gambar kop surat terlebih dahulu.');
  if (!['image/png', 'image/jpeg'].includes(file.type)) return alert('Format kop harus PNG atau JPG.');
  if (file.size > 1024 * 1024) return alert('Ukuran gambar kop maksimal 1 MB.');

  const btn = $('#id-kop-simpan');
  if (btn) { btn.disabled = true; btn.textContent = 'Mengunggah...'; }
  try {
    const { data: lama } = await sb.from(IDENTITAS_AKUN).select('kop_surat_path').eq('id', 1).maybeSingle();
    const ext = file.type === 'image/png' ? 'png' : 'jpg';
    const path = `kop-surat-${Date.now()}.${ext}`;
    const { error: uploadError } = await sb.storage.from(KOP_SURAT_BUCKET).upload(path, file, {
      contentType: file.type,
      upsert: false
    });
    if (uploadError) throw uploadError;

    const { error: dbError } = await sb.from(IDENTITAS_AKUN).update({ kop_surat_path: path }).eq('id', 1);
    if (dbError) {
      await sb.storage.from(KOP_SURAT_BUCKET).remove([path]);
      throw dbError;
    }

    if (lama && lama.kop_surat_path) {
      await sb.storage.from(KOP_SURAT_BUCKET).remove([lama.kop_surat_path]);
    }
    if (typeof muatIdentitasKop === 'function') await muatIdentitasKop(true);
    if (typeof muatIdentitasMutasi === 'function') await muatIdentitasMutasi(true);
    if (typeof sMuatRapotIdentitas === 'function') await sMuatRapotIdentitas(true);
    await muatIdentitas();
  } catch (e) {
    console.error('Gagal mengunggah kop surat:', e);
    alert('Gagal mengunggah kop surat. Coba lagi.');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Upload Kop'; }
  }
}

async function hapusKopSurat() {
  if (!adalahAdmin()) return;
  if (!confirm('Hapus gambar kop surat?')) return;
  try {
    const { data, error: ambilError } = await sb.from(IDENTITAS_AKUN).select('kop_surat_path').eq('id', 1).maybeSingle();
    if (ambilError) throw ambilError;
    const { error } = await sb.from(IDENTITAS_AKUN).update({ kop_surat_path: null }).eq('id', 1);
    if (error) throw error;
    if (data && data.kop_surat_path) {
      await sb.storage.from(KOP_SURAT_BUCKET).remove([data.kop_surat_path]);
    }
    if (typeof muatIdentitasKop === 'function') await muatIdentitasKop(true);
    if (typeof muatIdentitasMutasi === 'function') await muatIdentitasMutasi(true);
    if (typeof sMuatRapotIdentitas === 'function') await sMuatRapotIdentitas(true);
    await muatIdentitas();
  } catch (e) {
    console.error('Gagal menghapus kop surat:', e);
    alert('Gagal menghapus kop surat. Coba lagi.');
  }
}

async function simpanIdentitas() {
  if (!adalahAdmin()) return;
  const btn = $('#id-simpan');
  if (btn) btn.disabled = true;

  // Kumpulkan nilai input
  const nilai = {};
  document.querySelectorAll('#identitas-root [data-k]').forEach((el) => {
    nilai[el.dataset.k] = el.value.trim();
  });

  // Validasi kolom wajib
  const wajib = ['npsn', 'nss', 'nama_sekolah', 'status_sekolah', 'alamat', 'kepsek_nama', 'kepsek_nip', 'pengawas_nama', 'pengawas_nip'];
  const kosong = wajib.filter((k) => !nilai[k]);
  if (kosong.length) {
    if (btn) btn.disabled = false;
    return alert('Kolom wajib masih kosong: ' + kosong.join(', '));
  }

  try {
    const { error } = await sb.from(IDENTITAS_AKUN).upsert({ id: 1, ...nilai }, { onConflict: 'id' });
    if (error) {
      if (String(error.code || '') === '42P01' || /identitas_sekolah/i.test(String(error.message))) {
        return alert('Tabel identitas_sekolah belum ada. Jalankan migrasi 018_identitas_sekolah.sql di Supabase SQL Editor lebih dulu.');
      }
      throw error;
    }
  } catch (e) {
    console.error('Gagal menyimpan identitas sekolah:', e);
    if (btn) btn.disabled = false;
    return alert('Gagal menyimpan identitas sekolah. Coba lagi.');
  }

  if (btn) btn.disabled = false;
  if (typeof muatIdentitasMutasi === 'function') await muatIdentitasMutasi(true);
  if (typeof sMuatRapotIdentitas === 'function') await sMuatRapotIdentitas(true);
  alert('Identitas sekolah tersimpan. F1 berikutnya akan memakai data baru setelah "Hitung ulang" + "Simpan".');
}
