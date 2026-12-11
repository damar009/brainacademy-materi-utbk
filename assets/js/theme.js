/* Theme preference is local to this browser, shared by the reader and editor. */
(function () {
  const key='brainacademy.theme',root=document.documentElement,system=globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  let preference=null,timer;
  try{const saved=localStorage.getItem(key);if(saved==='light'||saved==='dark')preference=saved;}catch{}
  let current=preference||(system?.matches?'dark':'light');
  const icons={
    light:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>',
    dark:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/></svg>',
  };
  function apply(theme,animate=false){
    current=theme;root.dataset.theme=theme;root.style.colorScheme=theme;
    document.querySelectorAll('[data-theme-controls]').forEach(group=>{
      group.dataset.themeCurrent=theme;
      group.querySelectorAll('[data-theme-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.themeChoice===theme)));
    });
    if(animate&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){root.classList.add('theme-changing');clearTimeout(timer);timer=setTimeout(()=>root.classList.remove('theme-changing'),260);}
  }
  function mount(){
    if(!document.body||document.body.dataset.editorPreview==='true')return;
    let group=document.querySelector('[data-theme-controls]');
    if(!group){group=document.createElement('div');group.className='theme-switch';group.dataset.themeControls='';group.setAttribute('role','group');group.setAttribute('aria-label','Tema tampilan');group.innerHTML=['light','dark'].map(theme=>`<button type="button" data-theme-choice="${theme}" aria-label="Tema ${theme==='light'?'terang':'gelap'}" title="Tema ${theme==='light'?'terang':'gelap'}" aria-pressed="${current===theme}">${icons[theme]}</button>`).join('');}
    const host=document.querySelector('[data-theme-host]')||document.querySelector('.site-header')||document.querySelector('.site-nav');
    group.classList.toggle('theme-switch--floating',!host);
    if(group.parentElement!==(host||document.body))(host||document.body).appendChild(group);
    apply(current);
  }
  apply(current);
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-theme-choice]');if(!button)return;
    preference=button.dataset.themeChoice;apply(preference,true);
    try{localStorage.setItem(key,preference);}catch{}
    if(!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)button.querySelector('svg').animate?.([{transform:'rotate(-25deg) scale(.75)'},{transform:'rotate(8deg) scale(1.12)',offset:.65},{transform:'rotate(0) scale(1)'}],{duration:260,easing:'ease-out'});
  });
  window.addEventListener('storage',event=>{if(event.key!==key)return;preference=['light','dark'].includes(event.newValue)?event.newValue:null;apply(preference||(system?.matches?'dark':'light'));});
  system?.addEventListener?.('change',()=>{if(!preference)apply(system.matches?'dark':'light');});
  globalThis.siteTheme={mount};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
