const roleLabel = {superadmin:'Super admin', admin:'Admin', teacher_admin:'Teacher admin', teacher:'Teacher', user:'User'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const status = document.getElementById('roles-status');
const list = document.getElementById('roles-list');
let onlineMode = false;
let currentAccounts = [];
let recoverableAccounts = [];
const groupState = new Map();
const sortOptions = {
  'name-asc':'Nama A–Z', 'name-desc':'Nama Z–A',
  'email-asc':'Email A–Z', 'email-desc':'Email Z–A',
  'created-desc':'Terbaru dibuat', 'created-asc':'Terlama dibuat',
  'status':'Menunggu ganti sandi dahulu',
};
const collator = new Intl.Collator('id', {sensitivity:'base', numeric:true});

function sortAccounts(accounts, order = 'name-asc') {
  const name = item => item.full_name || item.email || '';
  const byName = (a, b) => collator.compare(name(a), name(b)) || collator.compare(a.email || '', b.email || '') || collator.compare(a.id, b.id);
  return [...accounts].sort((a, b) => {
    if (order.startsWith('created-')) {
      const left = Date.parse(a.created_at), right = Date.parse(b.created_at);
      // Legacy local accounts may have no date; keep those at the end in both directions.
      if (Number.isFinite(left) !== Number.isFinite(right)) return Number.isFinite(left) ? -1 : 1;
      if (Number.isFinite(left) && left !== right) return order === 'created-asc' ? left - right : right - left;
    } else if (order.startsWith('email-')) {
      const compared = collator.compare(a.email || '', b.email || '');
      if (compared) return order === 'email-desc' ? -compared : compared;
    } else if (order === 'status') {
      const compared = Number(b.status === 'pending') - Number(a.status === 'pending');
      if (compared) return compared;
    } else if (order === 'name-desc') return -byName(a, b);
    return byName(a, b);
  });
}

function createdLabel(account) {
  const date = new Date(account.created_at || NaN);
  return Number.isFinite(date.getTime()) ? 'Dibuat '+date.toLocaleDateString('id-ID', {day:'numeric',month:'short',year:'numeric'}) : 'Tanggal dibuat tidak tersedia';
}

function render(accounts) {
  hidePassword();
  currentAccounts = accounts;
  document.getElementById('account-count').textContent = accounts.length;
  list.innerHTML = Object.entries(roleLabel).map(([role, label]) => {
    const items = accounts.filter(item => item.role === role);
    const state = groupState.get(role) || {open:true, sort:'name-asc'};
    groupState.set(role, state);
    return `<details class="role-group" data-role-group="${role}" ${state.open ? 'open' : ''}>
      <summary><span>${label}</span><span class="account-count">${items.length}</span><span class="role-group__toggle" aria-hidden="true"></span></summary>
      <div class="role-group__body">
        <label class="role-group__sort" for="sort-${role}">Urutkan ${label}<select id="sort-${role}" data-sort-role="${role}">${Object.entries(sortOptions).map(([value, text]) => `<option value="${value}" ${value === state.sort ? 'selected' : ''}>${text}</option>`).join('')}</select></label>
        <div class="role-group__accounts" id="accounts-${role}">${renderCards(sortAccounts(items, state.sort))}</div>
      </div>
    </details>`;
  }).join('');
}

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

function renderCards(accounts) {
  if (!accounts.length) return '<p class="role-group__empty">Belum ada akun pada role ini.</p>';
  return accounts.map(item => {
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
          <button type="button" data-action="reset" data-id="${id}" data-email="${email}">Reset sandi ke default</button>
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
          <small class="role-card__created">${esc(createdLabel(item))}</small>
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
  document.getElementById('create-default-password').textContent = window.accountDefaults[document.getElementById('create-role').value] || '';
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
      document.getElementById('show-recover').hidden = true;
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
    render((await manage({action:'create', role:input.role, fullName:input.fullName, email:input.email})).admins);
    form.reset();
    syncName();
    document.getElementById('create-account-panel').open = false;
    status.textContent = 'Akun dibuat. Sandi awal: '+window.accountDefaults[input.role]+'. Wajib diganti saat pertama masuk.';
  } catch (error) { status.textContent = error.message }
  finally { button.disabled = false }
});

function syncRecoveryRole(){
  const role=document.getElementById('recover-role').value;
  const ranks={superadmin:5,admin:4,teacher_admin:3,teacher:2,user:1};
  const owner=document.getElementById('recover-owner'),previous=owner.value;
  const managers=currentAccounts.filter(item=>item.status==='active'&&ranks[item.role]>ranks[role]);
  owner.innerHTML=managers.map(item=>`<option value="${esc(item.id)}">${esc(item.email)} · ${esc(roleLabel[item.role])}</option>`).join('');
  if(managers.some(item=>item.id===previous))owner.value=previous;
  document.getElementById('recover-name').required=role==='user';
  document.getElementById('recover-name-hint').textContent=role==='user'?'Wajib untuk user':'Opsional';
  document.getElementById('recover-default-password').textContent=window.accountDefaults[role]||'';
}
document.getElementById('recover-role').addEventListener('change',syncRecoveryRole);
document.getElementById('show-recover').addEventListener('click',async()=>{
  const panel=document.getElementById('recover-account-panel');
  const button=document.getElementById('show-recover'),submit=document.getElementById('recover-submit');
  panel.hidden=false;panel.open=true;button.disabled=true;submit.disabled=true;
  hidePassword();document.getElementById('recover-status').textContent='Memuat akun yang dapat dipulihkan...';
  document.getElementById('recover-id').innerHTML='';
  try{
    recoverableAccounts=(await manage({action:'recoverable'})).accounts;
    document.getElementById('recover-id').innerHTML=recoverableAccounts.map(item=>`<option value="${esc(item.id)}">${esc(item.email)}</option>`).join('');
    syncRecoveryRole();
    document.getElementById('recover-status').textContent=recoverableAccounts.length?'Pilih akun, role, dan pengelolanya.':'Tidak ada akun tanpa role yang perlu dipulihkan.';
    submit.disabled=!recoverableAccounts.length;
    panel.scrollIntoView({block:'nearest'});
  }catch(error){document.getElementById('recover-status').textContent=error.message}finally{button.disabled=false}
});
document.getElementById('recover-account-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget,input=Object.fromEntries(new FormData(form));
  const account=recoverableAccounts.find(item=>item.id===input.id);
  if(!account||!confirm(`Pulihkan ${account.email} sebagai ${roleLabel[input.role]} ke sandi default? Pemilik akun wajib membuat sandi pribadi saat masuk kembali.`))return;
  const button=document.getElementById('recover-submit');button.disabled=true;hidePassword();
  try{
    const result=await manage({action:'recover',id:input.id,role:input.role,fullName:input.fullName,createdBy:input.createdBy});
    currentAccounts=[...currentAccounts,{id:result.id,email:result.email,role:result.role,status:'pending',full_name:input.fullName||null,created_at:account.created_at}];
    render(currentAccounts);
    document.getElementById('reset-email').textContent=result.email;
    document.getElementById('reset-password').textContent=result.temporaryPassword;
    document.getElementById('reset-result').hidden=false;
    document.getElementById('reset-result').scrollIntoView({block:'nearest'});
    form.reset();document.getElementById('recover-account-panel').hidden=true;
    status.textContent='Akun dipulihkan. Pemilik wajib membuat sandi pribadi saat masuk kembali.';
  }catch(error){document.getElementById('recover-status').textContent=error.message}finally{button.disabled=false}
});

list.addEventListener('toggle', event => {
  const group = event.target;
  if (group.matches('.role-group')) groupState.get(group.dataset.roleGroup).open = group.open;
}, true);
list.addEventListener('change', event => {
  const select = event.target.closest('[data-sort-role]');
  if (!select || !Object.hasOwn(sortOptions, select.value)) return;
  const role = select.dataset.sortRole;
  groupState.get(role).sort = select.value;
  document.getElementById('accounts-'+role).innerHTML = renderCards(sortAccounts(currentAccounts.filter(item => item.role === role), select.value));
});
for (const [id, open] of [['expand-roles', true], ['collapse-roles', false]]) {
  document.getElementById(id).addEventListener('click', () => {
    for (const group of list.querySelectorAll('.role-group')) {
      group.open = open;
      groupState.get(group.dataset.roleGroup).open = open;
    }
  });
}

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
  if (action === 'remove' && !confirm(`Hapus akun ${email} dari Supabase Auth dan database? Email ini dapat didaftarkan kembali sebagai akun baru. Akun di bawahnya tetap ada.`)) return;
  if (action === 'reset' && !confirm(`Reset sandi ${email} ke sandi default sesuai role? Pemilik akun wajib menggantinya saat masuk kembali.`)) return;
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
        const account = currentAccounts.find(item => item.id === id);
        if (account) account.status = 'pending';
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
