const form = document.getElementById('activation-form');
const status = document.getElementById('activation-status');
async function boot() {
  try {
    const user = await window.contentStore.editor();
    if (!user) {
      status.textContent = 'Masuk dengan email dan sandi sementara terlebih dahulu.';
      return;
    }
    if (user.editorStatus !== 'pending') {
      location.replace(new URL('pages/admin/index.html', document.baseURI));
      return;
    }
    document.getElementById('activation-email').textContent = user.email;
    document.getElementById('activation-email').hidden = false;
    status.textContent = 'Buat sandi pribadi untuk mengaktifkan akses editor. Setelah itu masuk kembali dengan sandi baru.';
    form.hidden = false;
  } catch (error) {
    status.textContent = error.message;
  }
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  const password = document.getElementById('new-password').value;
  if (password !== document.getElementById('repeat-password').value) {
    status.textContent = 'Kedua sandi belum sama.';
    return;
  }
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = 'Mengaktifkan akun...';
  try {
    const token = await window.contentStore.accessToken();
    if (!token) throw new Error('Sesi habis. Masuk lagi dengan sandi sementara.');
    await window.contentStore.request('/functions/v1/editor-management', {
      method: 'POST', token, headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'activate', password}),
    });
    await window.contentStore.logout();
    form.reset();
    form.hidden = true;
    status.textContent = 'Akun aktif. Masuk kembali menggunakan sandi baru.';
  } catch (error) {
    status.textContent = error.message;
    button.disabled = false;
  }
});
boot();
