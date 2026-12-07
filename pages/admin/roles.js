const roleLabel={superadmin:'Super admin',admin:'Admin',teacher_admin:'Teacher admin',teacher:'Teacher',user:'User'};
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const status=document.getElementById('roles-status');
let onlineMode=false;
async function localApi(path,options={}){const response=await fetch(path,{credentials:'same-origin',...options});const body=await response.json().catch(()=>({}));if(!response.ok)throw new Error(body.error||'Permintaan gagal.');return body}
async function manage(input){const token=await window.contentStore.accessToken();if(!token)throw new Error('Sesi habis. Masuk kembali.');return window.contentStore.request('/functions/v1/editor-management',{method:'POST',token,headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})}
function hidePassword(){document.getElementById('reset-password').textContent='';document.getElementById('reset-result').hidden=true}
function render(accounts){
  hidePassword();
  document.getElementById('roles-list').innerHTML=accounts.map(item=>{
    const roleOptions=Object.entries(roleLabel).filter(([role])=>role!=='superadmin').map(([role,label])=>'<option value="'+role+'" '+(item.role===role?'selected':'')+'>'+label+'</option>').join('');
    const controls=item.role==='superadmin'?'':'<div class="role-controls">'+
      (onlineMode?'<label>Role <select aria-label="Role '+esc(item.email)+'" data-role-id="'+esc(item.id)+'">'+roleOptions+'</select></label><label>Nama <input type="text" aria-label="Nama '+esc(item.email)+'" data-name-id="'+esc(item.id)+'" value="'+esc(item.full_name||'')+'" maxlength="120"></label><button type="button" data-action="change-role" data-id="'+esc(item.id)+'" data-email="'+esc(item.email)+'">Simpan role dan nama</button>':'')+
      '<button type="button" data-action="reset" data-id="'+esc(item.id)+'" data-email="'+esc(item.email)+'">Reset sandi</button>'+
      '<button type="button" class="danger" data-action="remove" data-id="'+esc(item.id)+'" data-email="'+esc(item.email)+'">Cabut akses</button></div>';
    return '<div class="admin-account"><div><strong>'+esc(item.full_name||item.email)+'</strong>'+(item.full_name?'<span class="account-email">'+esc(item.email)+'</span>':'')+'<small>'+esc(roleLabel[item.role]||item.role)+(item.status==='pending'?' · Menunggu ganti sandi':'')+'</small></div>'+controls+'</div>';
  }).join('');
}
async function load(){const result=onlineMode?await manage({action:'list'}):await localApi('/api/admins');render(result.admins)}
function syncName(){const user=document.getElementById('create-role').value==='user';const label=document.getElementById('create-name-label');label.hidden=!user;label.querySelector('input').required=user}
async function boot(){
  try{
    onlineMode=!!await window.contentStore.config();
    const account=onlineMode?await window.contentStore.editor().catch(()=>null):(await localApi('/api/session')).user;
    if(!account){location.replace(window.contentStore.loginUrl(location.href));return}
    if(onlineMode&&account.editorStatus==='pending'){const url=new URL('pages/admin/activate.html',document.baseURI);url.searchParams.set('next','pages/admin/roles.html');location.replace(url.href);return}
    if((onlineMode?account.editorRole:account.role)!=='superadmin'){document.getElementById('roles-note').hidden=false;return}
    document.getElementById('roles-panel').hidden=false;
    if(!onlineMode)document.getElementById('create-account-panel').hidden=true;
    await load();
  }catch(error){status.textContent=error.message}
}
document.getElementById('dismiss-password').addEventListener('click',hidePassword);
document.getElementById('create-role').addEventListener('change',syncName);
document.getElementById('create-account-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button');button.disabled=true;status.textContent='';
  try{const input=Object.fromEntries(new FormData(form));if(input.password!==input.confirmPassword)throw new Error('Kedua sandi sementara belum sama.');
    render((await manage({action:'create',role:input.role,fullName:input.fullName,email:input.email,password:input.password})).admins);
    form.reset();syncName();status.textContent='Akun dibuat. Bagikan sandi sementara secara privat.';
  }catch(error){status.textContent=error.message}finally{button.disabled=false}
});
document.getElementById('roles-list').addEventListener('click',async event=>{
  const button=event.target.closest('[data-action]');if(!button)return;
  const {action,id,email}=button.dataset;status.textContent='';
  if(action==='remove'&&!confirm('Cabut akses '+email+'?'))return;
  if(action==='reset'&&!confirm('Reset sandi '+email+'? Sandi lama tidak akan berlaku.'))return;
  if(action==='change-role'&&!confirm('Ubah role '+email+'?'))return;
  button.disabled=true;
  try{
    if(onlineMode){
      const input={action,id};
      if(action==='change-role'){
        input.role=document.querySelector('[data-role-id="'+id+'"]').value;
        input.fullName=document.querySelector('[data-name-id="'+id+'"]').value;
      }
      const result=await manage(input);
      if(action==='reset'){
        document.getElementById('reset-email').textContent=email;
        document.getElementById('reset-password').textContent=result.temporaryPassword;
        document.getElementById('reset-result').hidden=false;
        document.getElementById('reset-result').scrollIntoView({block:'nearest'});
        const rowStatus=button.closest('.admin-account').querySelector('small');
        if(!rowStatus.textContent.includes('Menunggu ganti sandi'))rowStatus.textContent+=' · Menunggu ganti sandi';
      }else{render(result.admins);status.textContent=action==='remove'?'Akses dicabut.':'Role diperbarui.'}
    }else{
      if(action==='reset'){
        const password=prompt('Sandi baru untuk '+email+' (minimal 10 karakter):');
        if(password===null)return;
        await localApi('/api/admins/'+id+'/password',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});
        status.textContent='Sandi diperbarui.';
      }else if(action==='remove'){
        await localApi('/api/admins/'+id,{method:'DELETE'});
        await load();status.textContent='Akun dihapus.';
      }
    }
  }catch(error){status.textContent=error.message}finally{button.disabled=false}
});
boot();
