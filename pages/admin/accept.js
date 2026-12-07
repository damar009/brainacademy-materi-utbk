const inviteForm = document.getElementById('invite-form');
const inviteMessage = document.getElementById('invite-message');
const inviteFragment = location.hash;
const linkParams = new URLSearchParams(inviteFragment.slice(1));
const isRecovery = linkParams.get('type') === 'recovery';
history.replaceState(null, '', location.pathname);
if (isRecovery) {
  document.getElementById('activation-title').textContent = 'Atur ulang sandi';
  inviteForm.querySelector('button').textContent = 'Simpan sandi baru';
}
if (linkParams.has('access_token')) {
  inviteMessage.textContent = isRecovery
    ? 'Buat sandi baru untuk akun admin Anda.'
    : 'Buat sandi untuk mengaktifkan akun editor.';
  inviteForm.hidden = false;
} else {
  inviteMessage.textContent = isRecovery
    ? 'Tautan pemulihan tidak valid atau sudah kedaluwarsa. Minta tautan baru dari halaman lupa sandi.'
    : 'Tautan undangan tidak valid atau sudah kedaluwarsa. Minta undangan baru.';
}
inviteForm.addEventListener('submit', async event => {
  event.preventDefault();
  const password = document.getElementById('new-password').value;
  if (password !== document.getElementById('repeat-password').value) {
    inviteMessage.textContent = 'Kedua sandi belum sama.';
    return;
  }
  const button = inviteForm.querySelector('button');
  button.disabled = true;
  inviteMessage.textContent = isRecovery ? 'Menyimpan sandi baru...' : 'Mengaktifkan akun...';
  try {
    await window.contentStore.acceptInvite(inviteFragment, password);
    location.replace(new URL('pages/admin/index.html', document.baseURI));
  } catch (error) {
    inviteMessage.textContent = error.message;
    button.disabled = false;
  }
});
