const form = document.getElementById('activation-form');
const status = document.getElementById('activation-status');
const destination = window.contentStore.postLoginDestination();
document.getElementById('activation-login-link').href = window.contentStore.loginUrl(destination);
async function boot() {
  try {
    const user = await window.contentStore.editor();
    if (!user) {
      status.textContent = 'Masuk dengan email dan sandi sementara terlebih dahulu.';
      return;
    }
    if (user.editorStatus !== 'pending') {
      location.replace(destination);
      return;
    }
    document.getElementById('activation-email').textContent = user.email;
    document.getElementById('activation-email').hidden = false;
    status.textContent = 'Buat sandi pribadi untuk mengaktifkan akun.';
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
  let activated = false;
  try {
    const token = await window.contentStore.accessToken();
    if (!token) throw new Error('Sesi habis. Masuk lagi dengan sandi sementara.');
    await window.contentStore.request('/functions/v1/editor-management', {
      method: 'POST', token, headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'activate', password}),
    });
    activated = true;
    const email = document.getElementById('activation-email').textContent;
    const account = await window.contentStore.login(email, password);
    if (account.editorStatus !== 'active') throw new Error('Aktivasi belum selesai. Coba masuk kembali.');
    location.replace(destination);
  } catch (error) {
    if (activated) {
      await window.contentStore.logout();
      form.hidden = true;
      status.textContent = 'Akun aktif, tetapi sesi masuk ulang gagal. Masuk lewat tautan di bawah dengan sandi baru.';
    } else {
      status.textContent = error.message;
      button.disabled = false;
    }
  }
});
boot();
