/* Uses the same page renderer as the reader, with an isolated in-memory snapshot. */
(function () {
  const request=new URLSearchParams(location.search).get('request');
  const expectedID=current==='beranda'?'beranda':catalog.pageId(subtestId,current,slot);
  let rendered=false;
  const report=(type,extra={})=>window.parent.postMessage({type,request,...extra},location.origin);
  window.addEventListener('message',async event=>{
    if(rendered||event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='brainacademy-preview-content'||event.data.request!==request||event.data.id!==expectedID)return;
    try{
      if(!event.data.content||typeof event.data.content!=='object')throw Error('Isi halaman tidak valid.');
      rendered=true;
      const snapshot=structuredClone(event.data.content),images=event.data.images||{};
      window.contentStore={imageUrl:src=>Object.hasOwn(images,src)?String(images[src]):''};
      app.innerHTML=globalThis.learningPageRenderer.render(snapshot);
      globalThis.learningPageRenderer.initialize(snapshot);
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
