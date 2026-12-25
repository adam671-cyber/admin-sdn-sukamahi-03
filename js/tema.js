/* Terapkan tema tersimpan sedini mungkin (sebelum render) agar tidak berkedip. */
try {
  if (localStorage.getItem('tema') === 'gelap') document.documentElement.classList.add('dark');
} catch (e) { /* localStorage tidak tersedia: abaikan */ }
