/* Uses the same page renderer as the reader, with an isolated in-memory snapshot. */
(function () {
  const request=new URLSearchParams(location.search).get('request');
  const expectedID=current==='beranda'?'beranda':catalog.pageId(subtestId,current,slot);
  const sectionPreview=new URLSearchParams(location.search).get('scope')==='section';
  let rendered=false;
  const report=(type,extra={})=>window.parent.postMessage({type,request,...extra},location.origin);
  window.addEventListener('message',async event=>{
    if((rendered&&!sectionPreview)||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='brainacademy-preview-content'||event.data.request!==request||event.data.id!==expectedID)return;
    try{
      if(!event.data.content||typeof event.data.content!=='object')throw Error('Isi halaman tidak valid.');
      rendered=true;
      const snapshot=catalog.readerContent?catalog.readerContent(event.data.content,event.data.readerRole||'user'):structuredClone(event.data.content),images=event.data.images||{};
      window.contentStore={imageUrl:src=>Object.hasOwn(images,src)?String(images[src]):''};
      app.innerHTML=globalThis.learningPageRenderer.render(snapshot);
      if(sectionPreview){
        document.body.classList.add('section-preview-page');
        const index=Number(event.data.sectionIndex)||0;
        if(event.data.pageInfo){
          const main=document.createElement('main'),title=document.createElement('h1'),description=document.createElement('p');main.id='main-content';title.textContent=snapshot.title;description.innerHTML=globalThis.contentFormat.inline(snapshot.description);main.append(title,description);app.replaceChildren(main);
        }else if(current==='materi'&&slot){
          const part=snapshot.sections?.[index];if(!part)throw Error('Bagian tidak ditemukan.');
          app.innerHTML=`<main id="main-content" class="material-page"><div class="material-article">${globalThis.learningPageRenderer.renderMaterialSection(part,index)}</div></main>`;
        }else if(current==='contoh-soal'&&slot){
          const chosen=app.querySelectorAll('.contoh-box')[index];if(!chosen)throw Error('Soal tidak ditemukan.');
          const main=document.createElement('main');main.id='main-content';main.append(chosen);app.replaceChildren(main);
        }else if(current==='latihan-soal'&&slot){
          app.innerHTML=globalThis.learningPageRenderer.render(snapshot);
          const main=app.querySelector('main');app.replaceChildren(main);main.querySelector('.breadcrumb')?.remove();main.querySelector('.page-navigation')?.remove();
        }
      }
      if(!sectionPreview||!event.data.pageInfo)globalThis.learningPageRenderer.initialize(snapshot);
      if(sectionPreview&&current==='latihan-soal'&&!event.data.pageInfo)app.querySelector(`[data-jump="${Number(event.data.sectionIndex)||0}"]`)?.click();
      // Navigation inside the current material stays usable; other links never leave the preview.
      document.querySelectorAll('a').forEach(link=>{if(!link.hash)link.setAttribute('aria-disabled','true')});
      document.getElementById('subtest-switch')?.setAttribute('disabled','');
      const login=document.getElementById('site-login-link');if(login)login.hidden=true;
      const profile=document.getElementById('site-profile-link');if(profile)profile.hidden=false;
      await globalThis.contentFormat.renderMath(app);
      report('brainacademy-preview-rendered');
    }catch(error){app.innerHTML='<main class="error-state"><h1>Pratinjau belum dapat ditampilkan</h1><p>Periksa struktur JSON atau isi Markdown di editor.</p></main>';report('brainacademy-preview-error',{message:error.message})}
  });
  document.addEventListener('click',event=>{const link=event.target.closest('a');if(!link)return;event.preventDefault();if(link.hash){const target=document.getElementById(decodeURIComponent(link.hash.slice(1)));target?.scrollIntoView({behavior:'smooth',block:'start'})}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();report('brainacademy-preview-close')}});
  if(window.parent!==window)report('brainacademy-preview-ready');
})();
