const inviteForm = document.getElementById('invite-form');
const inviteMessage = document.getElementById('invite-message');
const inviteFragment = location.hash;
history.replaceState(null, '', location.pathname);
if (new URLSearchParams(inviteFragment.slice(1)).has('access_token')) {
  inviteMessage.textContent = 'Buat sandi untuk mengaktifkan akun editor.';
  inviteForm.hidden = false;
} else {
  inviteMessage.textContent = 'Tautan undangan tidak valid atau sudah kedaluwarsa. Minta undangan baru.';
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
  inviteMessage.textContent = 'Mengaktifkan akun...';
  try {
    await window.contentStore.acceptInvite(inviteFragment, password);
    location.replace(new URL('pages/admin/index.html', document.baseURI));
  } catch (error) {
    inviteMessage.textContent = error.message;
    button.disabled = false;
  }
});
