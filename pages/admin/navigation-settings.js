/* Independent of the page draft: settings apply to navigation in one subtest. */
(function () {
  const catalog=globalThis.learningCatalog;
  const store=window.contentStore;
  const open=document.getElementById('navigation-settings-open');
  const dialog=document.getElementById('navigation-settings-dialog');
  const form=document.getElementById('navigation-settings-form');
  const subtest=document.getElementById('navigation-settings-subtest');
  const fields=document.getElementById('navigation-settings-fields');
  const save=document.getElementById('navigation-settings-save');
  const status=document.getElementById('navigation-settings-status');
  let version=0,loaded=false,dirty=false,saving=false;
  const checkbox=category=>form.elements.namedItem(category);
  const report=(message,error=false)=>{status.textContent=message;status.classList.toggle('error',error)};
  subtest.innerHTML=catalog.subtests.map(item=>`<option value="${item.id}">${item.title}</option>`).join('');
  async function load(){
    const request=++version,id=subtest.value;
    subtest.dataset.previous=id;
    loaded=false;dirty=false;fields.disabled=true;save.disabled=true;
    report('Memuat pengaturan…');
    try {
      const visibility=await store.navigation(id);
      if(request!==version)return;
      catalog.categories.forEach(category=>{checkbox(category).checked=visibility[category]});
      loaded=true;fields.disabled=false;save.disabled=false;
      report('Centang untuk menampilkan tab. Hilangkan centang untuk menyembunyikannya.');
    } catch(error) {if(request===version)report(error.message,true)}
  }
  async function allowed(){
    if(await store.config()){
      const user=await store.editor();
      return user?.editorStatus==='active'&&['admin','superadmin'].includes(user.editorRole);
    }
    const response=await fetch('/api/session',{credentials:'same-origin',cache:'no-store'});
    const session=await response.json();
    return session.authenticated&&['admin','superadmin'].includes(session.user?.role);
  }
  allowed().then(value=>{open.hidden=!value}).catch(()=>{open.hidden=true});
  open.addEventListener('click',async()=>{
    try {
      if(!await allowed())throw new Error('Hanya admin dan superadmin yang dapat mengatur navigasi.');
      subtest.value=document.getElementById('editor-subtest').value||'pu';
      dialog.showModal();await load();
    } catch(error) {report(error.message,true)}
  });
  fields.addEventListener('change',()=>{dirty=true;report('Ada pengaturan yang belum disimpan.')});
  subtest.addEventListener('change',event=>{
    if(dirty&&!confirm('Pengaturan belum disimpan. Ganti subtes dan abaikan perubahan?')){subtest.value=subtest.dataset.previous;return}
    subtest.dataset.previous=subtest.value;load();
  });
  subtest.addEventListener('focus',()=>{subtest.dataset.previous=subtest.value});
  function close(event){
    if(saving||dirty&&!confirm('Pengaturan belum disimpan. Tutup dan abaikan perubahan?')){event?.preventDefault();return}
    version++;dialog.close();open.focus();
  }
  document.getElementById('navigation-settings-close').addEventListener('click',close);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close()});
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!loaded||saving)return;
    const id=subtest.value,visibility=Object.fromEntries(catalog.categories.map(category=>[category,checkbox(category).checked]));
    saving=true;save.disabled=true;fields.disabled=true;subtest.disabled=true;report('Menyimpan pengaturan…');
    try {await store.navigation(id,visibility);dirty=false;report(`Pengaturan ${catalog.get(id).title} tersimpan.`)}
    catch(error){report(error.message,true)}
    finally {saving=false;save.disabled=false;fields.disabled=false;subtest.disabled=false}
  });
})();
