const panel=document.getElementById('profile-panel');
const notice=document.getElementById('profile-login-note');
const roleRank={superadmin:5,admin:4,teacher_admin:3,teacher:2,user:1};
const roleLabel={superadmin:'Super admin',admin:'Admin',teacher_admin:'Teacher admin',teacher:'Teacher',user:'User'};
let onlineMode=false,currentRole='',toastTimer,managedAccounts=[];
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function toast(message,error=false){const el=document.getElementById('toast');el.textContent=message;el.classList.toggle('error',error);el.setAttribute('role',error?'alert':'status');el.hidden=false;el.classList.add('is-visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;el.classList.remove('is-visible')},4800)}
async function localApi(path,options={}){const response=await fetch(path,{credentials:'same-origin',...options});const body=await response.json().catch(()=>({}));if(!response.ok)throw new Error(body.error||'Permintaan gagal.');return body}
async function manageEditors(input){const token=await window.contentStore.accessToken();if(!token)throw new Error('Sesi habis. Masuk kembali.');return window.contentStore.request('/functions/v1/editor-management',{method:'POST',token,headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})}
function hideResetResult(){document.getElementById('manual-reset-result').hidden=true;document.getElementById('manual-reset-password').textContent='';document.getElementById('manual-reset-email').textContent=''}
function showAccounts(accounts){managedAccounts=accounts;document.getElementById('admin-list').innerHTML=accounts.filter(item=>roleRank[item.role]<roleRank[currentRole]).map(item=>'<div class="admin-account"><div><strong>'+esc(item.full_name||item.email)+'</strong>'+(item.full_name?'<span class="account-email">'+esc(item.email)+'</span>':'')+'<small>'+esc(roleLabel[item.role]||item.role)+(item.status==='pending'?' · Menunggu ganti sandi':'')+'</small></div><div class="account-actions">'+(['teacher_admin','admin','superadmin'].includes(currentRole)?'<button type="button" data-action="reset" data-id="'+esc(item.id)+'" data-email="'+esc(item.email)+'">Reset sandi ke default</button>':'')+'<button type="button" class="danger" data-action="remove" data-id="'+esc(item.id)+'" data-email="'+esc(item.email)+'">Hapus akun</button></div></div>').join('')}
function syncNameRequirement(){const isUser=document.getElementById('new-account-role').value==='user';const label=document.getElementById('new-account-name-label');const input=label.querySelector('input');label.hidden=!isUser;input.required=isUser;if(!isUser)input.value='';document.getElementById('new-account-password').textContent=window.accountDefaults[document.getElementById('new-account-role').value]||''}
function renderRolePicker(){
 const select=document.getElementById('new-account-role'),picker=document.getElementById('role-picker'),menu=document.getElementById('role-picker-menu');
 picker.hidden=!select.options.length;
 document.getElementById('role-picker-current').textContent=roleLabel[select.value]||'Pilih peran';
 const descriptions={admin:'Mengelola konten dan akun',teacher_admin:'Mengelola konten dan guru',teacher:'Mendampingi pengguna',user:'Mengakses bahan belajar'};
 menu.innerHTML=[...select.options].map(option=>`<button type="button" data-role-choice="${esc(option.value)}" aria-pressed="${option.value===select.value}"><span><strong>${esc(option.textContent)}</strong><small>${esc(descriptions[option.value]||'')}</small></span><span aria-hidden="true">${option.value===select.value?'✓':''}</span></button>`).join('');
}
document.getElementById('role-picker-menu').addEventListener('click',event=>{const button=event.target.closest('[data-role-choice]');if(!button)return;const select=document.getElementById('new-account-role');select.value=button.dataset.roleChoice;select.dispatchEvent(new Event('change'));const picker=document.getElementById('role-picker');picker.open=false;picker.querySelector('summary').focus()});
document.getElementById('role-picker').addEventListener('keydown',event=>{if(event.key==='Escape'){event.currentTarget.open=false;event.currentTarget.querySelector('summary').focus()}});
document.addEventListener('click',event=>{const picker=document.getElementById('role-picker');if(!picker.contains(event.target))picker.open=false});
async function boot(){
  try{
    onlineMode=!!await window.contentStore.config();
    let email,name='';
    if(onlineMode){
      const account=await window.contentStore.editor().catch(()=>null);
      if(!account){location.replace(window.contentStore.loginUrl(location.href));return}
      if(account.editorStatus==='pending'){const url=new URL('pages/admin/activate.html',document.baseURI);url.searchParams.set('next','pages/admin/profile.html');location.replace(url.href);return}
      currentRole=account.editorRole;email=account.email;name=account.fullName||account.user_metadata?.full_name||account.email.split('@')[0];
    }else{
      const session=await localApi('/api/session');
      if(!session.authenticated){location.replace(window.contentStore.loginUrl(location.href));return}
      currentRole=session.user.role;email=session.user.email;
    }
    panel.hidden=false;
    document.getElementById('profile-name').textContent=name;
    document.getElementById('profile-name').hidden=!name;
    document.getElementById('profile-email').textContent=email;
    document.getElementById('profile-role').textContent=roleLabel[currentRole]||currentRole;
    document.getElementById('profile-role').hidden=currentRole==='user';
    document.getElementById('email-card').hidden=currentRole==='user';
    document.getElementById('profile-editor-link').hidden=roleRank[currentRole]<3;
    document.getElementById('profile-roles-link').hidden=currentRole!=='superadmin';
    const canManage=onlineMode&&roleRank[currentRole]>=2&&currentRole!=='superadmin';
    document.getElementById('account-management-panel').hidden=!canManage;
    if(canManage){
      document.getElementById('account-management-description').textContent=({teacher:'Daftar ini hanya memuat user yang Anda tambahkan.',teacher_admin:'Daftar ini memuat teacher dan user yang Anda tambahkan, termasuk user dari teacher di bawah Anda.',admin:'Daftar ini memuat seluruh teacher admin, teacher, dan user.'})[currentRole]+' Sandi awal akun baru dibuat otomatis.';
      document.getElementById('add-admin-button').textContent='Buat akun';
      const select=document.getElementById('new-account-role');
      select.hidden=true;select.required=false;
      select.innerHTML=Object.entries(roleLabel).filter(([role])=>roleRank[role]<roleRank[currentRole]).map(([role,label])=>'<option value="'+role+'">'+label+'</option>').join('');
      select.addEventListener('change',()=>{syncNameRequirement();renderRolePicker()});renderRolePicker();syncNameRequirement();
      showAccounts((await manageEditors({action:'list'})).admins);
    }
  }catch(error){notice.hidden=false;toast(error.message,true)}
}
function setProfileFormOpen(kind,open){
  const form=document.getElementById(kind+'-form');
  form.replaceChildren();
  if(open){
    form.append(document.getElementById(kind+'-fields').content.cloneNode(true));
    form.querySelector('[name="username"]').value=document.getElementById('profile-email').textContent;
    form.querySelector('[data-cancel-profile]').addEventListener('click',()=>setProfileFormOpen(kind,false));
  }
  form.hidden=!open;
  document.getElementById('toggle-'+kind+'-form').setAttribute('aria-expanded',String(open));
  if(open)form.querySelector('input:not([readonly])').focus();
}
for(const kind of ['email','password'])document.getElementById('toggle-'+kind+'-form').addEventListener('click',()=>{
  const open=document.getElementById(kind+'-form').hidden;
  for(const other of ['email','password'])setProfileFormOpen(other,false);
  setProfileFormOpen(kind,open);
});
window.addEventListener('pageshow',()=>{for(const kind of ['email','password'])setProfileFormOpen(kind,false)});
document.getElementById('email-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget;
  try{const input=Object.fromEntries(new FormData(form));
    if(onlineMode){
      await window.contentStore.request('/auth/v1/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('profile-email').textContent,password:input.password})});
      const token=await window.contentStore.accessToken();
      await window.contentStore.request('/auth/v1/user',{method:'PUT',token,headers:{'Content-Type':'application/json'},body:JSON.stringify({email:input.email})});
      toast('Periksa email untuk mengonfirmasi perubahan.');
    }else{
      const result=await localApi('/api/account/email',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
      document.getElementById('profile-email').textContent=result.email;toast('Email berhasil diperbarui.');
    }
    form.reset();setProfileFormOpen('email',false);
  }catch(error){toast(error.message,true)}
});
document.getElementById('password-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget;
  try{const input=Object.fromEntries(new FormData(form));
    if(onlineMode){
      await window.contentStore.request('/auth/v1/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('profile-email').textContent,password:input.currentPassword})});
      const token=await window.contentStore.accessToken();
      await window.contentStore.request('/auth/v1/user',{method:'PUT',token,headers:{'Content-Type':'application/json'},body:JSON.stringify({password:input.newPassword})});
    }else await localApi('/api/account/password',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
    form.reset();setProfileFormOpen('password',false);toast('Sandi berhasil diperbarui.');
  }catch(error){toast(error.message,true)}
});
document.getElementById('add-admin-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=document.getElementById('add-admin-button');button.disabled=true;
  try{const input=Object.fromEntries(new FormData(form));
    const result=await manageEditors({action:'create',role:input.role,fullName:input.fullName,email:input.email});
    showAccounts(result.admins);form.reset();syncNameRequirement();renderRolePicker();toast('Akun dibuat. Sandi awal: '+window.accountDefaults[input.role]+'. Wajib diganti saat pertama masuk.');
  }catch(error){toast(error.message,true)}finally{button.disabled=false}
});
document.getElementById('dismiss-manual-reset').addEventListener('click',hideResetResult);
document.getElementById('admin-list').addEventListener('click',async event=>{
  const button=event.target.closest('[data-action]');if(!button)return;
  const {action,id,email}=button.dataset;
  if(!['reset','remove'].includes(action))return;
  if(action==='reset'&&!['teacher_admin','admin','superadmin'].includes(currentRole))return;
  const message=action==='reset'
    ?'Reset sandi '+email+' ke sandi default sesuai role? Pemilik akun wajib menggantinya saat masuk kembali.'
    :'Hapus akun '+email+' dari Supabase Auth dan database? Email ini dapat didaftarkan kembali sebagai akun baru. Akun di bawahnya tetap ada.';
  if(!confirm(message))return;
  hideResetResult();button.disabled=true;
  try{
    const result=await manageEditors({action,id});
    if(action==='reset'){
      showAccounts(managedAccounts.map(item=>item.id===id?{...item,status:'pending'}:item));
      document.getElementById('manual-reset-email').textContent=email;
      document.getElementById('manual-reset-password').textContent=result.temporaryPassword;
      document.getElementById('manual-reset-result').hidden=false;
      toast('Sandi dikembalikan ke default. Pemilik akun wajib menggantinya saat masuk kembali.');
    }else{showAccounts(result.admins);toast('Akun dihapus. Email dapat didaftarkan kembali.')}
  }catch(error){toast(error.message,true)}finally{button.disabled=false}
});
document.getElementById('profile-logout').addEventListener('click',async()=>{if(onlineMode)await window.contentStore.logout();else await localApi('/api/logout',{method:'POST'});location.href='index.html'});
boot();
