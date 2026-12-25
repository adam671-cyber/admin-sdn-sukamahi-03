// Portal: SSO — token sesi Supabase dikirim via fragment URL ke /sso portal,
// lalu portal menukarnya dengan kuki sesi HttpOnly bertanda tangan HMAC.
const portalFrame = document.getElementById('portal-frame');
const portalNotice = document.getElementById('portal-unconfigured');
const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
// Port lokal default Flask (lihat blok if __main__ di portal/app.py: PORT=5000).
// Pakai hostname yang sama dengan aplikasi admin (bukan hardcoded 127.0.0.1):
// Chrome/Edge menganggap "localhost" dan "127.0.0.1" sebagai dua SITE berbeda,
// sehingga kuki sesi portal (SameSite=Lax) yang diset di iframe cross-site akan
// DILOMPAKAN browser → GET /dashboard 302 balik ke /sso → "Sesi tidak ditemukan".
const PORTAL_URL_LOKAL = 'http://' + window.location.hostname + ':5000/';
const portalUrl = isLocal ? PORTAL_URL_LOKAL : window.PORTAL_URL;

function muatPortalIframe() {
  if (!portalUrl) {
    portalNotice.textContent = 'PORTAL_URL belum diatur di js/config.js.';
    portalNotice.classList.remove('hidden');
    return;
  }
  if (portalFrame.getAttribute('data-loaded')) return;
  portalFrame.setAttribute('data-loaded', 'true');
  const asalPortal = new URL(portalUrl).origin;
  const sbPortal = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  sbPortal.auth.getSession().then(({ data }) => {
    const token = data.session ? data.session.access_token : '';
    portalFrame.src = asalPortal + '/sso' + (token ? '#token=' + encodeURIComponent(token) : '');
  });
}
window.muatPortalIframe = muatPortalIframe;
if (location.hash === '#portal') muatPortalIframe();
addEventListener('hashchange', () => {
  if (location.hash === '#portal') muatPortalIframe();
});
