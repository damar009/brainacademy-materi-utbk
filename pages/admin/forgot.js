const form = document.getElementById('forgot-form');
const status = document.getElementById('forgot-status');
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = 'Meminta tautan pemulihan...';
  try {
    if (!await window.contentStore.config()) throw new Error('Pemulihan sandi hanya tersedia untuk akun admin online.');
    const email = document.getElementById('recovery-email').value.trim();
    await window.contentStore.request('/auth/v1/recover', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({email}),
    });
    status.textContent = 'Jika email terdaftar, tautan pemulihan akan dikirim. Periksa kotak masuk dan folder spam.';
    form.reset();
  } catch (error) {
    status.textContent = /rate limit|too many requests/i.test(error.message)
      ? 'Batas email Supabase sedang tercapai. Coba lagi nanti atau hubungi pengelola proyek.'
      : error.message;
  } finally {
    button.disabled = false;
  }
});
