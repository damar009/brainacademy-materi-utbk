/* Workspace UI over the existing page store, role checks, image tools and save flow. */
(function () {
  const codec=globalThis.editorDocument,$=id=>document.getElementById(id);
  let active=0,pageInfo=false,mode='visual',markdownDirty=false,previewOpen=false,history=[],needsReveal=false,previewTimer;
  let importTarget=null,importCandidate=null,importSource='',fileVersion=0,newPageResolve=null;
  const homeGroups=['Judul kartu dan label','Sumber informasi','Kerangka tes','Peta tes','Gambar Beranda'];
  function kind(){const route=catalog.parse(selectedId);return selectedId==='beranda'?'home':route?.slot&&data?.category==='materi'?'section':route?.slot&&Array.isArray(data?.questions)?'question':'overview'}
  function entries(){if(!data)return [];return kind()==='section'?data.sections:kind()==='question'?data.questions:kind()==='home'?homeGroups:[data]}
  function isPageInfo(){return pageInfo||kind()==='overview'}
  function markdownAvailable(){return kind()==='section'&&!isPageInfo()}
  function resizeTitles(){for(const field of visual.querySelectorAll('[data-autosize]')){field.style.height='auto';field.style.height=Math.max(field.scrollHeight+2,40)+'px'}}
  function revealActive(){const list=$('section-outline'),button=list.querySelector('[aria-current="true"]');if(!button)return;const row=button.getBoundingClientRect(),box=list.getBoundingClientRect();if(row.top<box.top)list.scrollTop-=box.top-row.top+4;else if(row.bottom>box.bottom)list.scrollTop+=row.bottom-box.bottom+4}
  function checkpoint(){if(!data)return;const value=JSON.stringify({data,active,pageInfo});if(history.at(-1)!==value){history.push(value);if(history.length>25)history.shift()}$('workspace-undo').disabled=!history.length}
  function capture(){return entries()[active]}
  function afterAction(previous,{action,kind:actionKind,i}){
    needsReveal=true;if(action==='add-section'||action==='add-question')pageInfo=false;
    const list=entries();
    if(action==='add-section'||action==='add-question')active=list.length-1;
    else if(action==='duplicate'&&actionKind===kind())active=i+1;
    else {const found=list.indexOf(previous);active=found>=0?found:Math.min(active,list.length-1)}
  }
  function outline(){
    const type=kind(),list=entries();active=Math.max(0,Math.min(active,list.length-1));
    $('outline-title').textContent=type==='question'?'Daftar soal':type==='home'?'Bagian Beranda':type==='overview'?'Pengaturan halaman':'Bagian materi';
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
  function renderBlock(b){
    const text=contentFormat.inline;
    if(b.type==='list'){const tag=b.style==='bullet'?'ul':'ol';return `<${tag}${b.style==='letter'?' type="a"':''}>${(b.items||[]).map(item=>`<li>${item.label?`<strong>${text(item.label)}</strong> `:''}${text(item.text)}${item.details?.length?`<ul>${item.details.map(d=>`<li>${d.label?`<strong>${text(d.label)}</strong> `:''}${text(d.text)}</li>`).join('')}</ul>`:''}</li>`).join('')}</${tag}>`}
    if(b.type==='table')return `<div class="workspace-table"><table><thead><tr>${b.headers.map(h=>`<th>${text(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(row=>`<tr>${row.map(cell=>`<td>${text(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    if(b.type==='image')return `<figure>${b.src?`<img src="${esc(window.contentStore.imageUrl(b.src))}" alt="${esc(b.alt)}">`:'<p>Gambar belum diunggah.</p>'}${b.caption?`<figcaption>${text(b.caption)}</figcaption>`:''}</figure>`;
    if(['note','definition'].includes(b.type))return `<aside class="workspace-preview-note">${b.label?`<strong>${text(b.label)}</strong>`:''}<p>${text(b.text)}</p></aside>`;
    if(b.type==='subheading')return `<h3>${esc(b.text)}</h3>`;
    if(b.type==='formula')return `<div class="workspace-preview-formula">${text('$$'+b.text+'$$')}</div>`;
    return b.type==='paragraph'?`<p>${text(b.text)}</p>`:`<p>Blok khusus: ${esc(b.type)}. Lihat pratinjau halaman untuk tampilan lengkap.</p>`;
  }
  function previewContent(){
    const snapshot=codec.previewSnapshot(selectedId,data,{sectionIndex:active,...(markdownDirty?{markdown:$('markdown-editor').value}:{}),...(jsonDirty?{json:editor.value}:{})});
    const type=kind();
    if(isPageInfo())return `<h2>${esc(snapshot.title)}</h2><p>${contentFormat.inline(snapshot.description)}</p><p>Gunakan Pratinjau laman untuk melihat halaman lengkap.</p>`;
    const item=(type==='section'?snapshot.sections:type==='question'?snapshot.questions:[])[active];
    if(type==='section'&&item)return `<h2>${esc(item.heading)}</h2>${item.content.map(renderBlock).join('')}`;
    if(type==='question'&&item)return `<h2>Soal ${active+1}</h2><p>${contentFormat.inline(item.prompt)}</p>${(item.images||[]).map(image=>renderBlock({...image,type:'image'})).join('')}<ol type="A">${item.options.map(option=>`<li>${contentFormat.inline(option)}</li>`).join('')}</ol>${item.answer?`<p><strong>Kunci:</strong> ${esc(item.answer)}</p>`:''}${item.explanation?`<p>${contentFormat.inline(item.explanation)}</p>`:''}`;
    return `<h2>${esc(homeGroups[active]||snapshot.title)}</h2><p>Gunakan Pratinjau laman untuk melihat susunan lengkap halaman.</p>`;
  }
  function renderPreview(){
    clearTimeout(previewTimer);if(!previewOpen||!data)return;
    try{$('workspace-preview-body').innerHTML=previewContent();$('workspace-preview-error').textContent=''}catch(error){$('workspace-preview-body').innerHTML='';$('workspace-preview-error').textContent=error instanceof SyntaxError?'JSON belum valid. Periksa kutip, koma, dan kurung.':error.message;return}
    previewTimer=setTimeout(()=>contentFormat.renderMath($('workspace-preview-body')).catch(()=>{$('workspace-preview-error').textContent='Rumus belum dapat dimuat. Teks dan data tetap tersimpan di editor.'}),120);
  }
  function changed(){
    if(!data)return;outline();
    if(!jsonDirty&&mode!=='json')editor.value=JSON.stringify(data,null,2);
    resizeTitles();renderPreview();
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
    if(available&&!markdownDirty){const section=data.sections[active];$('markdown-section-name').textContent=section.heading||'Bagian tanpa judul';$('markdown-editor').value=codec.serialize(section);const preserved=section.content.filter(b=>!codec.editable(b));$('markdown-preserved').hidden=!preserved.length;$('markdown-preserved').textContent=`${preserved.length} blok gambar, tabel, daftar bertingkat, atau blok khusus dipertahankan pada urutannya. Gunakan Visual untuk mengubah atau memindahkannya.`}
    $('workspace-undo').disabled=!history.length;resizeTitles();renderPreview();if(needsReveal){revealActive();needsReveal=false}
  }
  function commit(){
    try{
      if(markdownDirty){const section=codec.applyMarkdown(data.sections[active],$('markdown-editor').value);checkpoint();data.sections[active]=section;markdownDirty=false;markDirty();$('markdown-status').textContent='Markdown sudah diterapkan.'}
      if(jsonDirty){const next=codec.prepare(selectedId,JSON.parse(editor.value));checkpoint();data=next;jsonDirty=false;active=Math.min(active,entries().length-1);markDirty()}
      $('markdown-error').textContent='';$('json-error').textContent='';return true;
    }catch(error){const text=error instanceof SyntaxError?'JSON belum valid. Periksa kutip, koma, dan kurung.':error.message;$(mode==='markdown'?'markdown-error':'json-error').textContent=text;message(text,true);toast(text,true);return false}
  }
  function loaded(){
    active=0;pageInfo=false;mode='visual';history=[];markdownDirty=false;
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
  window.addEventListener('resize',resizeTitles);
  if(typeof ResizeObserver==='function'){
    let lastWidth=-1;
    const titleObserver=new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width;if(width!==lastWidth){lastWidth=width;resizeTitles()}});
    titleObserver.observe(visual);
  }
  visual.addEventListener('focusin',event=>{if(event.target.matches('[data-path]'))checkpoint()});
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
  globalThis.editorWorkspace={index:()=>isPageInfo()?-1:active,isPageInfo,checkpoint,capture,afterAction,changed,sync,commit,loaded,requestNewPage};
  if(data)render();
})();
