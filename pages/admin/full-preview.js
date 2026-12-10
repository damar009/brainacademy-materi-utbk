/* Read-only whole-page preview. No save, upload, membership or authentication calls. */
(function () {
  const dialog=document.getElementById('full-page-preview');
  const frame=document.getElementById('full-preview-frame');
  const status=document.getElementById('full-preview-status');
  const stage=document.getElementById('full-preview-stage');
  const canvas=document.getElementById('full-preview-canvas');
  const viewportButtons=[...document.querySelectorAll('[data-preview-viewport]')];
  const viewportWidths={desktop:1280,mobile:390};
  let viewport='desktop';
  let generation=0,packet=null,ready=false,trigger=null;
  function resizeViewport(){
    if(!dialog.open)return;
    const width=viewportWidths[viewport],availableWidth=Math.max(1,stage.clientWidth-24),availableHeight=Math.max(1,stage.clientHeight-24);
    const scale=Math.min(1,availableWidth/width);
    canvas.style.width=(width*scale)+'px';canvas.style.height=availableHeight+'px';
    frame.style.width=width+'px';frame.style.height=(availableHeight/scale)+'px';frame.style.transform=`scale(${scale})`;
  }
  function setViewport(value){
    if(!Object.hasOwn(viewportWidths,value))return;
    viewport=value;dialog.dataset.viewport=value;
    viewportButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.previewViewport===value)));
    document.getElementById('full-preview-size').textContent=viewportWidths[value]+' px';
    resizeViewport();
  }
  viewportButtons.forEach(button=>button.addEventListener('click',()=>setViewport(button.dataset.previewViewport)));
  window.addEventListener('resize',resizeViewport);
  if(typeof ResizeObserver==='function')new ResizeObserver(resizeViewport).observe(stage);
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
    status.textContent='Menyiapkan seluruh halaman…';dialog.showModal();document.documentElement.classList.add('full-preview-open');setViewport(viewport);frame.src=url.href;
    try{
      const snapshot=structuredClone(content);
      if(route&&!route.slot)snapshot.items=await window.contentStore.summaries(route.category,route.subtest);
      if(request!==String(generation)||!dialog.open)return;
      packet={type:'brainacademy-preview-content',request,id,content:snapshot,images:imagesFor(snapshot),readerRole:document.getElementById('preview-reader-role')?.value||'user'};send();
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
  setViewport(viewport);
})();
