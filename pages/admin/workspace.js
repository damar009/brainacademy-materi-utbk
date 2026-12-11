/* Workspace UI over the existing page store, role checks, image tools and save flow. */
(function () {
  const codec=globalThis.editorDocument,$=id=>document.getElementById(id);
  let active=0,pageInfo=false,mode='visual',markdownDirty=false,previewOpen=false,history=[],needsReveal=false,previewTimer,previewFrame=null,previewReady=false,previewPacket=null,previewRequest=0;
  let restoringFocus=false;
  let importTarget=null,importCandidate=null,importSource='',fileVersion=0,newPageResolve=null;
  const homeGroups=['Judul kartu dan label','Sumber informasi','Kerangka tes','Peta tes','Gambar Beranda'];
  function kind(){const route=catalog.parse(selectedId);return selectedId==='beranda'?'section':route?.slot&&data?.category==='materi'?'section':route?.slot&&Array.isArray(data?.questions)?'question':'overview'}
  function entries(){if(!data)return [];return kind()==='section'?(data.sections||[]):kind()==='question'?data.questions:kind()==='home'?homeGroups:[data]}
  function isPageInfo(){return pageInfo||kind()==='overview'}
  function markdownAvailable(){return kind()==='section'&&!isPageInfo()}
  function resizeTitles(){for(const field of visual.querySelectorAll('[data-autosize]')){field.style.height='auto';field.style.height=Math.max(field.scrollHeight+2,40)+'px'}}
  function revealActive(){const list=$('section-outline'),button=list.querySelector('[aria-current="true"]');if(!button)return;const row=button.getBoundingClientRect(),box=list.getBoundingClientRect();if(row.top<box.top)list.scrollTop-=box.top-row.top+4;else if(row.bottom>box.bottom)list.scrollTop+=row.bottom-box.bottom+4}
  function checkpoint(){if(!data)return;const value=JSON.stringify({data,active,pageInfo});if(history.at(-1)!==value){history.push(value);if(history.length>25)history.shift()}$('workspace-undo').disabled=!history.length}
  function restoreFocus(field){restoringFocus=true;try{field?.focus({preventScroll:true})}finally{restoringFocus=false}}
  function capture(){return entries()[active]}
  function afterAction(previous,{action,kind:actionKind,i}){
    needsReveal=true;if(action==='add-section'||action==='add-question')pageInfo=false;
    const list=entries();
    if(selectedId==='beranda'&&!list.length)pageInfo=true;
    if(action==='add-section'||action==='add-question')active=list.length-1;
    else if(action==='duplicate'&&actionKind===kind())active=i+1;
    else {const found=list.indexOf(previous);active=found>=0?found:Math.min(active,list.length-1)}
  }
  function outline(){
    const type=kind(),list=entries();active=Math.max(0,Math.min(active,list.length-1));
    $('outline-title').textContent=type==='question'?'Daftar soal':selectedId==='beranda'?'Bagian Beranda':type==='overview'?'Pengaturan halaman':'Bagian materi';
    $('outline-count').textContent=String(list.length);
    const scrollTop=$('section-outline').scrollTop;
    $('workspace-page-info').setAttribute('aria-current',String(isPageInfo()));
    $('section-outline').innerHTML=type==='overview'?'':list.map((item,i)=>{
      const title=type==='home'?item:type==='section'?item.heading:type==='question'?(item.topic||item.prompt||`Soal ${i+1}`):'Informasi halaman';
      const summary=type==='section'?`${item.content.length} blok konten`:type==='question'?`${item.options.length} pilihan`:'';
      return `<div class="outline-entry ${!isPageInfo()&&active===i?'selected':''}"><button type="button" data-outline-index="${i}" aria-current="${!isPageInfo()&&active===i?'true':'false'}"><span>${String(i+1).padStart(2,'0')}</span><span><strong>${esc(title||'Tanpa judul')}</strong>${summary?`<small>${esc(summary)}</small>`:''}</span></button></div>`;
    }).join('');
    $('section-outline').scrollTop=scrollTop;
    $('outline-order-tools').hidden=isPageInfo()||!['section','question'].includes(type);
    const noun=type==='question'?'soal':'bagian';
    $('outline-order-tools').setAttribute('aria-label',`Urutan ${noun} yang dipilih`);
    $('outline-active-label').textContent=`${type==='question'?'Soal':'Bagian'} ${active+1} dari ${list.length} dipilih`;
    for(const [direction,limit] of [['up',active===0],['down',active===list.length-1]]){
      const button=$('outline-move-'+direction);button.disabled=limit;button.setAttribute('aria-label',`${direction==='up'?'Naikkan':'Turunkan'} ${noun} aktif`);
    }
    $('workspace-add-section').hidden=!['section','question'].includes(type);
    $('workspace-add-section').textContent=type==='question'?'+ Tambah soal':'+ Tambah bagian';
    $('workspace-page-kind').textContent=isPageInfo()?'Informasi halaman':`${labels[data.category]||'Halaman'} · ${type==='question'?'Soal':type==='section'?'Bagian':'Bagian'} ${active+1} dari ${list.length}`;
  }
  function sendSectionPreview(){if(previewReady&&previewPacket&&previewFrame)previewFrame.contentWindow.postMessage(previewPacket,location.origin)}
  window.addEventListener('message',event=>{
    if(!previewFrame||event.source!==previewFrame.contentWindow||event.origin!==location.origin||event.data?.request!==String(previewRequest))return;
    if(event.data.type==='brainacademy-preview-ready'){previewReady=true;sendSectionPreview()}
    if(event.data.type==='brainacademy-preview-error')$('workspace-preview-error').textContent=event.data.message||'Pratinjau belum dapat ditampilkan.';
  });
  function renderPreview(){
    clearTimeout(previewTimer);if(!previewOpen||!data)return;
    try{
      const snapshot=codec.previewSnapshot(selectedId,data,{sectionIndex:active,...(markdownDirty?{markdown:$('markdown-editor').value}:{}),...(jsonDirty?{json:editor.value}:{})});
      const images=Object.create(null);
      const visit=value=>{if(!value||typeof value!=='object')return;if(typeof value.src==='string')images[value.src]=window.contentStore.imageUrl(value.src);Object.values(value).forEach(visit)};visit(snapshot);
      if(!previewFrame||previewFrame.dataset.page!==selectedId){
        previewFrame=document.createElement('iframe');previewFrame.title='Pratinjau bagian dengan tampilan laman belajar';previewFrame.className='section-preview-frame';previewFrame.dataset.page=selectedId;previewReady=false;previewRequest++;
        const route=catalog.parse(selectedId),url=new URL('pages/admin/preview.html',document.baseURI);
        url.searchParams.set('subtes',route?.subtest||'pu');url.searchParams.set('kategori',route?.category||'beranda');if(route?.slot)url.searchParams.set('halaman',route.slot);url.searchParams.set('request',String(previewRequest));url.searchParams.set('scope','section');
        $('workspace-preview-body').replaceChildren(previewFrame);previewFrame.src=url.href;
      }
      previewPacket={type:'brainacademy-preview-content',request:String(previewRequest),id:selectedId,content:snapshot,images,sectionIndex:active,pageInfo:isPageInfo()};
      $('workspace-preview-error').textContent='';sendSectionPreview();
    }catch(error){previewPacket=null;$('workspace-preview-error').textContent=error instanceof SyntaxError?'JSON belum valid. Periksa kutip, koma, dan kurung.':error.message;}
  }
  function changed(){
    if(!data)return;outline();
    if(!jsonDirty&&mode!=='json')editor.value=JSON.stringify(data,null,2);
    resizeTitles();renderPreview();globalThis.editorUI?.decorate($('editor-panel'));
  }
  function sync(){
    if(!data)return;outline();
    const available=markdownAvailable();if(mode==='markdown'&&!available)mode='visual';
    $('mode-markdown').disabled=!available;$('mode-markdown').title=available?'Edit teks bagian materi':'Markdown tersedia pada bagian Materi. Gunakan Visual atau JSON untuk halaman ini.';
    document.querySelectorAll('[data-editor-mode]').forEach(button=>button.setAttribute('aria-selected',String(button.dataset.editorMode===mode)));
    visual.hidden=mode!=='visual';$('markdown-panel').hidden=mode!=='markdown';advanced.hidden=mode!=='json';advanced.open=mode==='json';
    $('legacy-fold-tools').hidden=kind()!=='home'||isPageInfo()||mode!=='visual';
    $('editor-workspace').classList.toggle('with-preview',previewOpen);$('workspace-preview').hidden=!previewOpen;
    $('workspace-section-preview-toggle').setAttribute('aria-expanded',String(previewOpen));
    if(available&&!markdownDirty){const section=data.sections[active];$('markdown-section-name').textContent=section.heading||'Bagian tanpa judul';$('markdown-editor').value=codec.serialize(section);const preserved=section.content.filter(b=>!codec.editable(b));$('markdown-preserved').hidden=!preserved.length;$('markdown-preserved').textContent=`${preserved.length} blok gambar, tabel, paragraf berformat, daftar bertingkat, atau blok khusus dipertahankan pada urutannya. Gunakan Visual untuk mengubah atau memindahkannya.`}
    $('workspace-undo').disabled=!history.length;resizeTitles();renderPreview();if(needsReveal){revealActive();needsReveal=false}globalThis.editorUI?.decorate($('editor-panel'));
  }
  function showVisual(){mode='visual';sync();}
  function revealPath(path,text){
    const match=path.match(/^(sections|questions)\.(\d+)\./);
    const next=match?Number(match[2]):active,info=!match;
    const rerender=mode!=='visual'||active!==next||pageInfo!==info;
    mode='visual';if(rerender){active=next;pageInfo=info;render();}else sync();
    const field=[...visual.querySelectorAll('[data-path]')].find(field=>field.dataset.path===path);
    if(field)globalThis.editorUI?.revealError(field,text);
  }
  function commit(){
    if(mode==='visual'&&globalThis.editorUI&&!globalThis.editorUI.validate(visual))return false;
    try{
      if(markdownDirty){const section=codec.applyMarkdown(data.sections[active],$('markdown-editor').value);checkpoint();data.sections[active]=section;markdownDirty=false;markDirty();$('markdown-status').textContent='Markdown sudah diterapkan.'}
      if(jsonDirty){const next=codec.prepare(selectedId,JSON.parse(editor.value));checkpoint();data=next;jsonDirty=false;active=Math.min(active,entries().length-1);markDirty()}
      $('markdown-error').textContent='';$('json-error').textContent='';return true;
    }catch(error){const text=error instanceof SyntaxError?'JSON belum valid. Periksa kutip, koma, dan kurung.':error.message;$(mode==='markdown'?'markdown-error':'json-error').textContent=text;message(text,true);toast(text,true);globalThis.editorUI?.revealError($(mode==='markdown'?'markdown-editor':'json-editor'),text);return false}
  }
  function loaded(){
    active=0;pageInfo=selectedId==='beranda'&&!data.sections?.length;mode='visual';history=[];markdownDirty=false;
    const url=new URL(location.href);url.searchParams.set('page',selectedId);window.history.replaceState(null,'',url);
    $('markdown-error').textContent='';$('json-error').textContent='';$('markdown-status').textContent='Perubahan belum disimpan ke website.';
    globalThis.editorFullPreview?.close();
    if($('import-json-dialog').open)$('import-json-dialog').close();
  }
  document.querySelectorAll('[data-editor-mode]').forEach(button=>button.addEventListener('click',()=>{if(pageLoading||!commit())return;mode=button.dataset.editorMode;render()}));
  $('section-outline').addEventListener('click',event=>{
    if(pageLoading||!commit())return;
    const button=event.target.closest('[data-outline-index]');if(button){active=Number(button.dataset.outlineIndex);pageInfo=false;render();revealActive();$('section-outline').querySelector('[aria-current="true"]')?.focus({preventScroll:true})}
  });
  $('workspace-page-info').addEventListener('click',()=>{if(pageLoading||!commit())return;pageInfo=true;mode='visual';render()});
  $('workspace-section-preview-toggle').addEventListener('click',()=>{if(pageLoading||!data)return;previewOpen=!previewOpen;sync()});
  $('workspace-preview-close').addEventListener('click',()=>{previewOpen=false;sync();$('workspace-section-preview-toggle').focus()});
  for(const direction of ['up','down'])$('outline-move-'+direction).addEventListener('click',()=>{
    if(pageLoading||!data||!['section','question'].includes(kind())||!commit())return;
    handleAction({dataset:{action:direction,kind:kind(),i:String(active),j:''}});revealActive();
  });
  $('workspace-add-section').addEventListener('click',()=>{if(!pageLoading&&commit())handleAction({dataset:{action:kind()==='question'?'add-question':'add-section'}})});
  window.addEventListener('resize',()=>{resizeTitles();globalThis.editorTable?.resizeCells(visual)});
  if(typeof ResizeObserver==='function'){
    let lastWidth=-1;
    const titleObserver=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width;if(width!==lastWidth){lastWidth=width;resizeTitles();globalThis.editorTable?.resizeCells(visual)}});
    titleObserver.observe(visual);
  }
  visual.addEventListener('focusin',event=>{if(!restoringFocus&&event.target.matches('[data-path],[data-table-setting],[data-rich-editor]'))checkpoint()});
  editor.addEventListener('focusin',checkpoint);$('markdown-editor').addEventListener('focusin',checkpoint);
  $('markdown-editor').addEventListener('input',()=>{markdownDirty=true;markDirty();$('markdown-status').textContent='Perubahan Markdown belum diterapkan.'});
  $('markdown-apply').addEventListener('click',()=>{if(commit()){render();message('Markdown diterapkan. Simpan perubahan untuk memperbarui website.')}});
  $('json-apply').addEventListener('click',()=>{if(commit()){render();syncPicker();message('JSON diterapkan ke editor. Simpan perubahan untuk memperbarui website.')}});
  $('workspace-preview-toggle').addEventListener('click',()=>{
    if(pageLoading||!data)return;
    try{
      const snapshot=codec.previewSnapshot(selectedId,data,{sectionIndex:active,...(markdownDirty?{markdown:$('markdown-editor').value}:{}),...(jsonDirty?{json:editor.value}:{})});
      $('markdown-error').textContent='';$('json-error').textContent='';
      globalThis.editorFullPreview.open(selectedId,snapshot);
    }catch(error){const text=error instanceof SyntaxError?'JSON belum valid. Periksa kutip, koma, dan kurung.':error.message;$(mode==='markdown'?'markdown-error':'json-error').textContent=text;toast(text,true)}
  });
  $('workspace-undo').addEventListener('click',()=>{if(pageLoading||!history.length)return;const saved=JSON.parse(history.pop());data=saved.data;active=saved.active;pageInfo=saved.pageInfo??false;markdownDirty=false;jsonDirty=false;markDirty();render();syncPicker();message('Perubahan terakhir diurungkan. Simpan untuk menerapkannya ke website.')});
  function invalidateImport(){fileVersion++;importCandidate=null;importSource='';$('import-json-apply').disabled=true;$('import-json-confirm-label').hidden=true;$('import-json-confirm-checkbox').checked=false;$('import-json-error').textContent='';$('import-review-title').textContent='Periksa sebelum mengimpor';$('import-review-count').textContent='Judul dan bagian akan muncul setelah JSON diperiksa.';$('import-review-sections').innerHTML=''}
  $('import-json-open').addEventListener('click',()=>{if(pageLoading||!data||!commit())return;importTarget=selectedId;invalidateImport();$('import-json-text').value='';$('import-json-file').value='';$('import-json-target').textContent='Halaman aktif: '+pageName(importTarget)+' · '+data.title;$('import-json-dialog').showModal();$('import-json-text').focus()});
  $('import-json-close').addEventListener('click',()=>$('import-json-dialog').close());
  $('import-json-dialog').addEventListener('close',()=>{importTarget=null;invalidateImport();$('import-json-open').focus()});
  $('import-json-text').addEventListener('input',invalidateImport);
  $('import-json-file').addEventListener('change',async event=>{
    invalidateImport();const version=fileVersion,file=event.target.files?.[0],target=importTarget;if(!file)return;
    if(file.size>500000){$('import-json-error').textContent='File JSON maksimal 500 KB.';return}
    try{const value=await file.text();if(version!==fileVersion||target!==importTarget||!$('import-json-dialog').open)return;$('import-json-text').value=value}catch{$('import-json-error').textContent='File tidak dapat dibaca.'}
  });
  $('import-json-check').addEventListener('click',()=>{
    try{
      if(!importTarget||importTarget!==selectedId)throw Error('Halaman aktif sudah berubah. Buka ulang impor.');
      if(new TextEncoder().encode($('import-json-text').value).length>500000)throw Error('JSON maksimal 500 KB.');
      importCandidate=codec.prepare(importTarget,JSON.parse($('import-json-text').value));importSource=$('import-json-text').value;
      $('import-review-title').textContent=importCandidate.title;
      const items=importCandidate.sections||importCandidate.questions||[];
      $('import-review-count').textContent=items.length?`${items.length} ${importCandidate.sections?'bagian materi':'soal'} · JSON siap digunakan`:'JSON halaman siap digunakan';
      $('import-review-sections').innerHTML=items.map((item,i)=>`<li>${esc(item.heading||item.topic||`Soal ${i+1}`)}</li>`).join('');
      $('import-json-error').textContent='';$('import-json-confirm-label').hidden=false;$('import-json-confirm-checkbox').checked=false;$('import-json-apply').disabled=true;
    }catch(error){invalidateImport();$('import-json-error').textContent=error instanceof SyntaxError?'JSON belum valid. Periksa tanda kutip, koma, dan kurung.':error.message}
  });
  $('import-json-confirm-checkbox').addEventListener('change',()=>{$('import-json-apply').disabled=!importCandidate||!$('import-json-confirm-checkbox').checked});
  $('import-json-apply').addEventListener('click',()=>{
    if(pageLoading||!importCandidate||!$('import-json-confirm-checkbox').checked||importTarget!==selectedId||select.value!==selectedId||importSource!==$('import-json-text').value)return;
    checkpoint();data=structuredClone(importCandidate);active=0;pageInfo=false;mode='visual';markdownDirty=false;jsonDirty=false;markDirty();render();syncPicker();$('import-json-dialog').close();message('JSON sudah diimpor ke editor. Simpan perubahan untuk memperbarui website.');toast('Impor berhasil. Periksa isi lalu simpan perubahan.')
  });
  function requestNewPage(){return new Promise(resolve=>{newPageResolve=resolve;$('new-page-name').value='';$('new-page-dialog').showModal();$('new-page-name').focus()})}
  $('new-page-form').addEventListener('submit',event=>{event.preventDefault();const title=$('new-page-name').value.trim();if(!title){$('new-page-name').focus();return}const resolve=newPageResolve;newPageResolve=null;$('new-page-dialog').close();resolve?.(title)});
  $('new-page-cancel').addEventListener('click',()=>$('new-page-dialog').close());
  $('new-page-dialog').addEventListener('close',()=>{const resolve=newPageResolve;newPageResolve=null;resolve?.(null)});
  globalThis.editorWorkspace={showVisual,revealPath,index:()=>isPageInfo()?-1:active,isPageInfo,checkpoint,restoreFocus,capture,afterAction,changed,sync,commit,loaded,requestNewPage};
  if(data)render();
})();
