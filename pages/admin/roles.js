const roleLabel = {superadmin:'Super admin', admin:'Admin', teacher_admin:'Teacher admin', teacher:'Teacher', user:'User'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const status = document.getElementById('roles-status');
const list = document.getElementById('roles-list');
let onlineMode = false;

async function localApi(path, options = {}) {
  const response = await fetch(path, {credentials:'same-origin', ...options});
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Permintaan gagal.');
  return body;
}

async function manage(input) {
  const token = await window.contentStore.accessToken();
  if (!token) throw new Error('Sesi habis. Masuk kembali.');
  return window.contentStore.request('/functions/v1/editor-management', {
    method:'POST', token, headers:{'Content-Type':'application/json'}, body:JSON.stringify(input),
  });
}

function hidePassword() {
  document.getElementById('reset-password').textContent = '';
  document.getElementById('reset-result').hidden = true;
}

function avatar(account) {
  const parts = String(account.full_name || '').trim().split(/\s+/).filter(Boolean);
  return esc((parts.length > 1 ? parts[0][0] + parts.at(-1)[0] : (parts[0] || account.email || '?').slice(0, 2)).toUpperCase());
}

function render(accounts) {
  hidePassword();
  document.getElementById('account-count').textContent = accounts.length;
  list.innerHTML = accounts.map(item => {
    const id = esc(item.id);
    const email = esc(item.email);
    const role = esc(roleLabel[item.role] || item.role);
    const label = esc(item.full_name || item.email);
    const roleOptions = Object.entries(roleLabel).filter(([value]) => value !== 'superadmin')
      .map(([value, text]) => `<option value="${value}" ${item.role === value ? 'selected' : ''}>${text}</option>`).join('');
    const canEdit = onlineMode && item.role !== 'superadmin';
    const actions = item.role === 'superadmin'
      ? '<span class="role-card__badge">Akun utama</span>'
      : `<div class="role-card__actions">
          ${canEdit ? `<button type="button" data-action="edit" data-id="${id}" aria-expanded="false" aria-controls="role-edit-${id}">Ubah data</button>` : ''}
          <button type="button" data-action="reset" data-id="${id}" data-email="${email}">Reset sandi</button>
          <button type="button" class="danger" data-action="remove" data-id="${id}" data-email="${email}">Hapus akun</button>
        </div>`;
    const edit = canEdit ? `<div id="role-edit-${id}" class="role-card__edit" hidden>
        <label>Peran<select data-role-id="${id}">${roleOptions}</select></label>
        <label>Nama lengkap<input type="text" data-name-id="${id}" value="${esc(item.full_name || '')}" maxlength="120"></label>
        <div class="role-card__edit-actions"><button type="button" data-action="change-role" data-id="${id}" data-email="${email}">Simpan perubahan</button><button type="button" data-action="cancel-edit" data-id="${id}">Batal</button></div>
      </div>` : '';
    return `<article class="role-card">
      <div class="role-card__top">
        <div class="role-card__identity"><span class="role-card__avatar" aria-hidden="true">${avatar(item)}</span><div>
          <h3>${label}</h3>${item.full_name ? `<span class="role-card__email">${email}</span>` : ''}
          <div class="role-card__badges"><span class="role-card__badge">${role}</span><span class="role-card__badge role-card__status ${item.status === 'pending' ? 'role-card__badge--pending' : 'role-card__badge--active'}">${item.status === 'pending' ? 'Menunggu ganti sandi' : 'Aktif'}</span></div>
        </div></div>${actions}
      </div>${edit}
    </article>`;
  }).join('');
}

async function load() {
  const result = onlineMode ? await manage({action:'list'}) : await localApi('/api/admins');
  render(result.admins);
}

function syncName() {
  const user = document.getElementById('create-role').value === 'user';
  document.querySelector('#create-name-label input').required = user;
  document.getElementById('create-name-hint').textContent = user ? 'Wajib untuk user' : 'Opsional';
}

async function boot() {
  try {
    onlineMode = !!await window.contentStore.config();
    const account = onlineMode ? await window.contentStore.editor().catch(() => null) : (await localApi('/api/session')).user;
    if (!account) { location.replace(window.contentStore.loginUrl(location.href)); return }
    if (onlineMode && account.editorStatus === 'pending') {
      const url = new URL('pages/admin/activate.html', document.baseURI);
      url.searchParams.set('next', 'pages/admin/roles.html');
      location.replace(url.href);
      return;
    }
    if ((onlineMode ? account.editorRole : account.role) !== 'superadmin') {
      document.getElementById('roles-note').hidden = false;
      return;
    }
    document.getElementById('roles-panel').hidden = false;
    if (!onlineMode) {
      document.getElementById('create-account-panel').hidden = true;
      document.getElementById('show-create').hidden = true;
    }
    syncName();
    await load();
  } catch (error) { document.getElementById('roles-error').textContent = error.message }
}

document.getElementById('show-create').addEventListener('click', () => {
  const panel = document.getElementById('create-account-panel');
  panel.open = true;
  panel.scrollIntoView({behavior:'smooth', block:'start'});
  panel.querySelector('[name="email"]').focus();
});
document.getElementById('dismiss-password').addEventListener('click', hidePassword);
document.getElementById('create-role').addEventListener('change', syncName);
document.getElementById('create-account-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = '';
  try {
    const input = Object.fromEntries(new FormData(form));
    if (input.password !== input.confirmPassword) throw new Error('Kedua sandi sementara belum sama.');
    render((await manage({action:'create', role:input.role, fullName:input.fullName, email:input.email, password:input.password})).admins);
    form.reset();
    syncName();
    document.getElementById('create-account-panel').open = false;
    status.textContent = 'Akun dibuat. Bagikan sandi sementara secara privat.';
  } catch (error) { status.textContent = error.message }
  finally { button.disabled = false }
});

list.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const {action, id, email} = button.dataset;
  const card = button.closest('.role-card');
  const editor = card.querySelector('.role-card__edit');
  if (action === 'edit' || action === 'cancel-edit') {
    editor.hidden = action === 'cancel-edit' ? true : !editor.hidden;
    card.querySelector('[data-action="edit"]')?.setAttribute('aria-expanded', String(!editor.hidden));
    if (!editor.hidden) editor.querySelector('select').focus();
    return;
  }
  status.textContent = '';
  if (action === 'remove' && !confirm(`Hapus akun ${email} dari Supabase Auth dan database? Email ini dapat didaftarkan kembali sebagai akun baru.`)) return;
  if (action === 'reset' && !confirm(`Reset sandi ${email}? Sandi lama tidak akan berlaku.`)) return;
  if (action === 'change-role' && !confirm(`Simpan perubahan data ${email}?`)) return;
  button.disabled = true;
  try {
    if (onlineMode) {
      const input = {action, id};
      if (action === 'change-role') {
        input.role = editor.querySelector('select').value;
        input.fullName = editor.querySelector('input').value;
      }
      const result = await manage(input);
      if (action === 'reset') {
        document.getElementById('reset-email').textContent = email;
        document.getElementById('reset-password').textContent = result.temporaryPassword;
        document.getElementById('reset-result').hidden = false;
        document.getElementById('reset-result').scrollIntoView({block:'nearest'});
        const badge = card.querySelector('.role-card__status');
        badge.textContent = 'Menunggu ganti sandi';
        badge.classList.remove('role-card__badge--active');
        badge.classList.add('role-card__badge--pending');
      } else {
        render(result.admins);
        status.textContent = action === 'remove' ? 'Akun dihapus. Email dapat didaftarkan kembali.' : 'Data akun diperbarui.';
      }
    } else if (action === 'reset') {
      const password = prompt(`Sandi baru untuk ${email} (minimal 10 karakter):`);
      if (password === null) return;
      await localApi(`/api/admins/${id}/password`, {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({password})});
      status.textContent = 'Sandi diperbarui.';
    } else if (action === 'remove') {
      await localApi(`/api/admins/${id}`, {method:'DELETE'});
      await load();
      status.textContent = 'Akun dihapus. Email dapat didaftarkan kembali.';
    }
  } catch (error) { status.textContent = error.message }
  finally { button.disabled = false }
});

boot();
