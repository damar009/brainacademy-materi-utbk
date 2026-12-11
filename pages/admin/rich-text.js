/* Rich paragraph UI. The stored document is rendered through a shared allowlist. */
import {Editor, Node} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import katex from 'katex';

const format=globalThis.contentFormat,instances=new Map();
const esc=format.escape;
let formulaDialog,formulaTarget=null;
function formula(editor,position=null,raw='$x$'){
  if(!formulaDialog){
    formulaDialog=document.createElement('dialog');formulaDialog.className='rich-formula-dialog';
    formulaDialog.innerHTML='<form method="dialog"><h2>Sisipkan rumus</h2><label>Rumus LaTeX<textarea name="formula" rows="3" required></textarea></label><p>Gunakan $…$ untuk rumus sebaris atau $$…$$ untuk rumus terpisah.</p><div><button value="cancel" formnovalidate>Batal</button><button value="insert">Terapkan rumus</button></div></form>';
    document.body.appendChild(formulaDialog);
    formulaDialog.addEventListener('close',()=>{
      const target=formulaTarget;formulaTarget=null;if(!target||target.editor.isDestroyed)return;
      if(formulaDialog.returnValue==='insert'){
        let raw=formulaDialog.querySelector('textarea').value.trim();if(!raw)return;
        if(format.mathAt(raw,0)!==raw)raw='$'+raw+'$';
        if(target.position!==null)target.editor.chain().focus().setNodeSelection(target.position).updateAttributes('math',{raw}).run();
        else target.editor.chain().focus().insertContent({type:'math',attrs:{raw}}).run();
      }else target.editor.commands.focus();
    });
  }
  formulaTarget={editor,position};formulaDialog.querySelector('textarea').value=raw;formulaDialog.returnValue='cancel';formulaDialog.showModal();formulaDialog.querySelector('textarea').focus();
}
const MathNode=Node.create({
  name:'math',group:'inline',inline:true,atom:true,selectable:true,
  addAttributes(){return {raw:{default:'$x$'}};},
  parseHTML(){return [{tag:'span[data-rich-math]',getAttrs:element=>({raw:element.getAttribute('data-rich-math')})}];},
  renderHTML({node}){return ['span',{'data-rich-math':node.attrs.raw},node.attrs.raw];},
  addNodeView(){return ({node,editor,getPos})=>{
    const dom=document.createElement('span');dom.className='rich-math';dom.contentEditable='false';dom.setAttribute('aria-label','Rumus: '+node.attrs.raw);dom.title='Klik dua kali untuk mengedit rumus';
    const raw=node.attrs.raw,display=raw.startsWith('$$')||raw.startsWith('\\['),size=display?2:raw.startsWith('\\(')?2:1;
    const shadow=dom.attachShadow({mode:'open'}),css=document.createElement('link'),math=document.createElement('span');css.rel='stylesheet';css.href=new URL('assets/vendor/katex/katex.min.css',document.baseURI).href;shadow.append(css,math);
    try{katex.render(raw.slice(size,-size),math,{displayMode:display,throwOnError:false,trust:false});}catch{math.textContent=raw;}
    dom.addEventListener('dblclick',event=>{event.preventDefault();event.stopPropagation();formula(editor,getPos(),node.attrs.raw);});
    return {dom};
  };},
});
const symbols={
  Logika:['¬','∧','∨','⇒','⇔','∀','∃','∴','∵','⊤','⊥'],
  Matematika:['±','×','÷','≠','≈','≤','≥','∞','√','∈','∉','⊂','⊆','∅','∩','∪','°','→','←','↔'],
  Yunani:['α','β','γ','δ','θ','λ','μ','π','σ','Σ','Ω'],
};
const icon=(action,label,body)=>`<button type="button" data-rich-action="${action}" aria-label="${label}" title="${label}"${['bold','italic','strike','subscript','superscript'].includes(action)?' aria-pressed="false"':''}>${body}</button>`;
function field(label,value,path,richText){
  const id='rich-'+path.replace(/[^a-zA-Z0-9_-]/g,'-');
  // Hidden source keeps the existing save, JSON and full-page undo flows intact.
  return `<div class="form-field rich-field" data-rich-path="${esc(path)}"><label id="${id}-label">${esc(label)}</label><div class="rich-surface"><div class="rich-toolbar" role="toolbar" aria-label="Format ${esc(label)}"><select data-rich-style aria-label="Format paragraf"><option value="paragraph">Teks biasa</option><option value="bullet">• Poin</option><option value="number">1. Angka</option><option value="letter">a. Huruf</option></select><div class="rich-tool-group">${icon('outdent','Kurangi tingkat subpoin','←')}${icon('indent','Jadikan subpoin','→')}</div><div class="rich-tool-group">${icon('bold','Bold','<b>B</b>')}${icon('italic','Italic','<i>I</i>')}${icon('strike','Coret','<s>S</s>')}</div><div class="rich-tool-group">${icon('subscript','Subscript','x<sub>2</sub>')}${icon('superscript','Superscript','x<sup>2</sup>')}</div><div class="rich-tool-group">${icon('symbols','Sisipkan simbol','Ω')}${icon('formula','Sisipkan rumus','ƒ')}${icon('clear','Hapus format','T<span class="rich-clear-mark">×</span>')}</div></div><div data-rich-host aria-labelledby="${id}-label"></div><div class="rich-symbol-panel" role="dialog" aria-label="Sisipkan simbol" hidden><div><strong>Sisipkan simbol</strong>${icon('close-symbols','Tutup simbol','×')}</div>${Object.entries(symbols).map(([group,items])=>`<section><h4>${group}</h4><div>${items.map(symbol=>`<button type="button" data-rich-symbol="${esc(symbol)}" aria-label="Sisipkan ${esc(symbol)}">${symbol}</button>`).join('')}</div></section>`).join('')}</div></div><textarea data-path="${esc(path)}" data-rich-source hidden>${esc(value)}</textarea><script type="application/json" data-rich-snapshot>${JSON.stringify(richText||null).replace(/</g,'\\u003c')}</script><small class="rich-hint">Format langsung terlihat. Tab / Shift+Tab mengatur tingkat daftar.</small></div>`;
}
function initialContent(source,saved){
  const math=raw=>`<span data-rich-math="${esc(raw)}"></span>`;
  return saved?.version===1&&saved.source===source&&format.validRich(saved.doc)?saved.doc:format.blocks(source,{math})||'<p></p>';
}
function refresh(root){
  for(const wrapper of root.querySelectorAll('.rich-field')){
    if(instances.has(wrapper))continue;
    const input=wrapper.querySelector('[data-rich-source]'),host=wrapper.querySelector('[data-rich-host]');
    let saved;try{saved=JSON.parse(wrapper.querySelector('[data-rich-snapshot]').textContent);}catch{}
    const sync=({editor})=>{
      const select=wrapper.querySelector('[data-rich-style]');select.value=editor.isActive('bulletList')?'bullet':editor.isActive('orderedList')?(['a','A'].includes(editor.getAttributes('orderedList').type)?'letter':'number'):'paragraph';
      for(const button of wrapper.querySelectorAll('[aria-pressed]'))button.setAttribute('aria-pressed',String(editor.isActive(button.dataset.richAction)));
      wrapper.querySelector('[data-rich-action="indent"]').disabled=!editor.can().sinkListItem('listItem');wrapper.querySelector('[data-rich-action="outdent"]').disabled=!editor.can().liftListItem('listItem');
    };
    const editor=new Editor({element:host,extensions:[StarterKit.configure({trailingNode:false,heading:false,blockquote:false,code:false,codeBlock:false,link:false,underline:false,horizontalRule:false}),Subscript,Superscript,MathNode],content:initialContent(input.value,saved),editorProps:{attributes:{role:'textbox','aria-multiline':'true','aria-labelledby':host.getAttribute('aria-labelledby'),'data-rich-editor':''}},onSelectionUpdate:sync,onTransaction:sync,onUpdate:({editor})=>{
      const doc=editor.getJSON();input.value=format.richSource(doc);input.richText={version:1,source:input.value,doc};input.dispatchEvent(new Event('input',{bubbles:true}));
    }});
    instances.set(wrapper,editor);sync({editor});
  }
}
function destroyAll(){for(const editor of instances.values())editor.destroy();instances.clear();}
function closeSymbols(wrapper,focus=false){wrapper.querySelector('.rich-symbol-panel').hidden=true;wrapper.querySelector('[data-rich-action="symbols"]').setAttribute('aria-expanded','false');if(focus)instances.get(wrapper)?.commands.focus();}
const visual=document.getElementById('visual-editor');
visual.addEventListener('pointerdown',event=>{if(event.target.closest('[data-rich-action],[data-rich-symbol]'))event.preventDefault();});
visual.addEventListener('change',event=>{
  if(!event.target.matches('[data-rich-style]'))return;
  const editor=instances.get(event.target.closest('.rich-field')),style=event.target.value;if(!editor)return;
  const chain=editor.chain().focus();
  if(style==='paragraph'){if(editor.isActive('bulletList'))chain.toggleBulletList();else if(editor.isActive('orderedList'))chain.toggleOrderedList();}
  else if(style==='bullet'){if(!editor.isActive('bulletList'))chain.toggleBulletList();}
  else {if(!editor.isActive('orderedList'))chain.toggleOrderedList();chain.updateAttributes('orderedList',{type:style==='letter'?'a':'1'});}
  chain.run();
});
visual.addEventListener('click',event=>{
  const button=event.target.closest('[data-rich-action],[data-rich-symbol]');if(!button)return;
  const wrapper=button.closest('.rich-field'),editor=instances.get(wrapper);if(!editor)return;
  if(button.dataset.richSymbol){editor.chain().focus().insertContent({type:'text',text:button.dataset.richSymbol}).run();closeSymbols(wrapper);return;}
  const action=button.dataset.richAction,chain=editor.chain().focus();
  if(action==='symbols'){const panel=wrapper.querySelector('.rich-symbol-panel');panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));return;}
  if(action==='close-symbols'){closeSymbols(wrapper,true);return;}
  if(action==='formula'){formula(editor);return;}
  if(action==='indent')chain.sinkListItem('listItem');
  else if(action==='outdent')chain.liftListItem('listItem');
  else if(action==='clear')chain.unsetAllMarks();
  else if(action==='subscript')chain.unsetSuperscript().toggleSubscript();
  else if(action==='superscript')chain.unsetSubscript().toggleSuperscript();
  else {const command={bold:'toggleBold',italic:'toggleItalic',strike:'toggleStrike'}[action];if(command)chain[command]();}
  chain.run();
});
visual.addEventListener('keydown',event=>{if(event.key==='Escape'){const wrapper=event.target.closest('.rich-field');if(wrapper&&!wrapper.querySelector('.rich-symbol-panel').hidden){event.preventDefault();closeSymbols(wrapper,true);}}});
document.addEventListener('pointerdown',event=>{for(const wrapper of instances.keys())if(!event.target.closest('.rich-symbol-panel,[data-rich-action="symbols"]'))closeSymbols(wrapper);});
globalThis.editorRichText={field,refresh,destroyAll};
