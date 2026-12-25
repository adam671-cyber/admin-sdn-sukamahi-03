/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  // Hanya halaman admin + skrip admin; folder portal di luar cakupan.
  content: ['./index.html', './login.html', './js/*.js'],
  theme: {
    extend: {
      colors: {
        ink: '#14231D',
        hijau: '#1F6B4F',
        kertas: '#EEF2F0',
        emas: '#E3A72F'
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif']
      }
    }
  }
};
