/* Shared editor actions and field-level validation feedback. */
(function(){
  const paths={
    up:'m6 14 6-6 6 6M12 8v12',down:'m6 10 6 6 6-6M12 4v12',left:'m10 6-6 6 6 6M4 12h16',right:'m14 6 6 6-6 6M4 12h16',
    copy:'M9 8V4h11v12h-4M4 8h11v12H4z',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',plus:'M12 5v14M5 12h14',
    row:'M3 4h18v16H3zM3 10h18M12 13v4M10 15h4',column:'M3 4h18v16H3zM10 4v16M13 12h5M15.5 9.5v5',
    insertLeft:'M14 4h7v16h-7zM6 9v6M3 12h6',insertRight:'M3 4h7v16H3zM18 9v6M15 12h6',
    insertUp:'M4 14h16v7H4zM9 6h6M12 3v6',insertDown:'M4 3h16v7H4zM9 18h6M12 15v6',
    eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    close:'m6 6 12 12M6 18 18 6',undo:'M8 5 3 10l5 5M3 10h11a6 6 0 0 1 0 12',
    upload:'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',help:'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 3M12 17h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    save:'M4 3h13l4 4v14H3V3zM7 3v6h10V3M7 21v-8h10v8',settings:'M4 7h16M4 17h16M8 4v6M16 14v6',
    pages:'M4 4h7v16H4zM15 4h5M15 10h5M15 16h5',clear:'M4 5h14M11 5 8 19M15 15l6 6M21 15l-6 6',image:'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M16 7h.01'
  };
  const svg=name=>`<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${paths[name]||paths.plus}"/></svg>`;
  const staticActions={
    'workspace-undo':['undo','Urungkan'],'workspace-section-preview-toggle':['eye','Pratinjau bagian'],
    'workspace-preview-toggle':['eye','Pratinjau laman'],'workspace-preview-close':['close','Tutup pratinjau bagian'],
    'full-preview-close':['close','Tutup pratinjau'],'writing-guide-open':['help','Panduan penulisan'],
    'writing-guide-close':['close','Tutup panduan'],'import-json-open':['upload','Impor JSON'],
    'import-json-close':['close','Tutup impor JSON'],'save-button':['save','Simpan perubahan'],
    'outline-move-up':['up'],'outline-move-down':['down'],'workspace-add-section':['plus'],
    'toggle-page-picker':['pages','Ganti halaman'],'navigation-settings-open':['settings','Pengaturan navigasi'],
    'delete-content-page':['trash','Hapus halaman'],'logout-button':['right','Keluar']
  };
  function decorate(root=document){
    const buttons=[...(root.matches?.('button')?[root]:[]),...root.querySelectorAll('button')];
    for(const button of buttons){
      const action=button.dataset.action;let spec=staticActions[button.id];
      if(action){
        const name=({up:'up',down:'down',duplicate:'copy',remove:'trash','add-table-row':'row','add-table-column':'column','add-image':'image'})[action]||(action.startsWith('remove-')?'trash':action.startsWith('add-')?'plus':null);
        if(name)spec=[name];
        if(action.startsWith('move-table-'))spec=[action.endsWith('column')?(Number(button.dataset.direction)<0?'left':'right'):(Number(button.dataset.direction)<0?'up':'down')];
        if(action.startsWith('insert-table-')){
          const before=Number(button.dataset.index)===Number(button.closest('.table-editor')?.dataset.axisIndex);
          spec=[action.endsWith('column')?(before?'insertLeft':'insertRight'):(before?'insertUp':'insertDown')];
        }
      }
      if(button.matches('[data-format-action="clear"]'))spec=['clear','Hapus format'];
      if(button.matches('[data-format-preview]'))spec=['eye',button.getAttribute('aria-expanded')==='true'?'Tutup pratinjau':'Lihat pratinjau'];
      if(!spec)continue;
      const fresh=button.textContent.trim().replace(/^\+\s*(?:Tambah\s+)?/i,'Tambah ');
      const label=spec[1]||(button.id==='workspace-add-section'&&fresh?fresh:button.getAttribute('aria-label'))||fresh;
      const cleanLabel=label.replace(/^Tambah\s+Tambah\s+/,'Tambah ');button.setAttribute('aria-label',cleanLabel);button.title=cleanLabel;
      button.classList.add('editor-icon-button');button.dataset.editorIcon=spec[0];button.innerHTML=svg(spec[0]);
    }
  }
  let nextError=0;
  function revealError(field,text){
    if(!field)return;
    if(field.closest('#visual-editor'))globalThis.editorWorkspace?.showVisual?.();
    const ancestors=[];for(let parent=field.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')ancestors.unshift(parent);
    for(const details of ancestors)details.open=true;
    field.setAttribute('aria-invalid','true');field.classList.add('editor-invalid');
    let hint=document.getElementById(field.dataset.editorError);
    if(!hint){
      hint=document.createElement('small');hint.id='editor-field-error-'+(++nextError);hint.className='editor-field-error';hint.setAttribute('role','alert');
      field.dataset.editorError=hint.id;(field.closest('label')||field).insertAdjacentElement('afterend',hint);
      field.setAttribute('aria-describedby',[field.getAttribute('aria-describedby'),hint.id].filter(Boolean).join(' '));
    }
    hint.textContent=text||field.validationMessage||'Periksa nilai pada kolom ini.';
    field.focus({preventScroll:true});field.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  function validate(root){
    const field=root.querySelector('input:invalid,textarea:invalid,select:invalid');
    if(!field)return true;
    revealError(field);return false;
  }
  function clearError(event){
    const field=event.target;if(!field.dataset?.editorError)return;
    const hint=document.getElementById(field.dataset.editorError);
    if(field.validity?.valid){
      hint?.remove();field.classList.remove('editor-invalid');field.removeAttribute('aria-invalid');
      const described=(field.getAttribute('aria-describedby')||'').split(' ').filter(id=>id!==field.dataset.editorError).join(' ');
      if(described)field.setAttribute('aria-describedby',described);else field.removeAttribute('aria-describedby');
      delete field.dataset.editorError;
    }else if(hint)hint.textContent=field.validationMessage;
  }
  document.addEventListener('invalid',event=>{event.preventDefault();revealError(event.target);},true);
  document.addEventListener('input',clearError);document.addEventListener('change',clearError);
  globalThis.editorUI={decorate,revealError,validate,svg};decorate();
})();
