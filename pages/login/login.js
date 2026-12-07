const form = document.getElementById('login-form');
const status = document.getElementById('login-status');
const destination = window.contentStore.postLoginDestination();

async function localRequest(path, options = {}) {
  const response = await fetch(path, {credentials:'same-origin', ...options});
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
  return body;
}

async function boot() {
  try {
    if (await window.contentStore.config()) {
      const account = await window.contentStore.editor().catch(() => null);
      if (account?.editorStatus === 'active') location.replace(destination);
      else if (account?.editorStatus === 'pending') goToActivation();
    } else {
      document.getElementById('forgot-link').hidden = true;
      const session = await localRequest('/api/session');
      if (session.authenticated) location.replace(destination);
    }
  } catch (error) { status.textContent = error.message }
}

function goToActivation() {
  const url = new URL('pages/admin/activate.html', document.baseURI);
  url.searchParams.set('next', new URL(destination).pathname.slice(new URL('./', document.baseURI).pathname.length) + new URL(destination).search + new URL(destination).hash);
  location.replace(url.href);
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = '';
  try {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    if (await window.contentStore.config()) {
      const account = await window.contentStore.login(email, password);
      if (account.editorStatus === 'pending') { goToActivation(); return }
      if (account.editorStatus !== 'active') throw new Error('Akun belum aktif.');
    } else {
      await localRequest('/api/login', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email,password})});
    }
    location.replace(destination);
  } catch (error) {
    document.getElementById('login-password').value = '';
    status.textContent = error.message;
    button.disabled = false;
  }
});

boot();
