/* Read-only whole-page preview. No save, upload, membership or authentication calls. */
(function () {
  const dialog=document.getElementById('full-page-preview');
  const frame=document.getElementById('full-preview-frame');
  const status=document.getElementById('full-preview-status');
  let generation=0,packet=null,ready=false,trigger=null;
  function send(){if(dialog.open&&ready&&packet)frame.contentWindow.postMessage(packet,location.origin)}
  function imagesFor(content){
    const images=Object.create(null);
    const visit=value=>{if(!value||typeof value!=='object')return;if(typeof value.src==='string')images[value.src]=window.contentStore.imageUrl(value.src);for(const child of Object.values(value))if(child&&typeof child==='object')visit(child)};
    visit(content);return images;
  }
  async function open(id,content){
    const request=String(++generation),route=globalThis.learningCatalog.parse(id);
    const url=new URL('pages/admin/preview.html',document.baseURI);
    url.searchParams.set('subtes',route?.subtest||'pu');url.searchParams.set('kategori',route?.category||'beranda');
    if(route?.slot)url.searchParams.set('halaman',route.slot);
    url.searchParams.set('request',request);
    trigger=document.activeElement;packet=null;ready=false;
    status.textContent='Menyiapkan seluruh halaman…';dialog.showModal();document.documentElement.classList.add('full-preview-open');frame.src=url.href;
    try{
      const snapshot=structuredClone(content);
      if(route&&!route.slot)snapshot.items=await window.contentStore.summaries(route.category,route.subtest);
      if(request!==String(generation)||!dialog.open)return;
      packet={type:'brainacademy-preview-content',request,id,content:snapshot,images:imagesFor(snapshot)};send();
    }catch(error){if(request===String(generation)&&dialog.open)status.textContent='Pratinjau belum dapat dimuat: '+error.message}
  }
  window.addEventListener('message',event=>{
    if(!dialog.open||event.source!==frame.contentWindow||event.origin!==location.origin||event.data?.request!==String(generation))return;
    if(event.data.type==='brainacademy-preview-ready'){ready=true;send()}
    if(event.data.type==='brainacademy-preview-rendered')status.textContent='Seluruh halaman dari isi editor · tidak menyimpan perubahan ke website.';
    if(event.data.type==='brainacademy-preview-error')status.textContent='Pratinjau belum dapat ditampilkan: '+String(event.data.message||'Periksa struktur konten.');
    if(event.data.type==='brainacademy-preview-close')dialog.close();
  });
  document.getElementById('full-preview-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{generation++;packet=null;ready=false;frame.src='about:blank';document.documentElement.classList.remove('full-preview-open');if(trigger?.isConnected)trigger.focus({preventScroll:true})});
  globalThis.editorFullPreview={open,close:()=>{if(dialog.open)dialog.close()}};
})();
