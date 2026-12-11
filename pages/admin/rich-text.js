/* Rich paragraph UI. The stored document is rendered through a shared allowlist. */
import {Editor, Node} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import katex from 'katex';

const format=globalThis.contentFormat,instances=new Map(),activeCells=new Map();
const esc=format.escape;
let formulaDialog,formulaTarget=null;
function formula(editor,position=null,raw='$x$'){
  if(!formulaDialog){
    formulaDialog=document.createElement('dialog');formulaDialog.className='rich-formula-dialog';
    formulaDialog.innerHTML='<form method="dialog"><h2>Edit rumus</h2><label>Rumus LaTeX<textarea name="formula" rows="3" required></textarea></label><p>Gunakan $…$ untuk rumus sebaris atau $$…$$ untuk rumus terpisah.</p><div><button value="cancel" formnovalidate>Batal</button><button value="insert">Terapkan rumus</button></div></form>';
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
function mathDOM(raw,onEdit){
  const dom=document.createElement('span');dom.className='rich-math';dom.contentEditable='false';dom.setAttribute('aria-label','Rumus: '+raw);dom.title='Klik dua kali untuk mengedit rumus';
  const display=raw.startsWith('$$')||raw.startsWith('\\['),size=display?2:raw.startsWith('\\(')?2:1;
  const shadow=dom.attachShadow({mode:'open'}),css=document.createElement('link'),math=document.createElement('span');css.rel='stylesheet';css.href=new URL('assets/vendor/katex/katex.min.css',document.baseURI).href;shadow.append(css,math);
  css.addEventListener('load',()=>globalThis.editorTable?.resizeCells(dom.closest('[data-sheet-row]')));
  try{katex.render(raw.slice(size,-size),math,{displayMode:display,throwOnError:false,trust:false});}catch{math.textContent=raw;}
  dom.addEventListener('dblclick',event=>{event.preventDefault();event.stopPropagation();onEdit?.();});return dom;
}
const MathNode=Node.create({
  name:'math',group:'inline',inline:true,atom:true,selectable:true,
  addAttributes(){return {raw:{default:'$x$'}};},
  parseHTML(){return [{tag:'span[data-rich-math]',getAttrs:element=>({raw:element.getAttribute('data-rich-math')})}];},
  renderHTML({node}){return ['span',{'data-rich-math':node.attrs.raw},node.attrs.raw];},
  addNodeView(){return ({node,editor,getPos})=>({dom:mathDOM(node.attrs.raw,()=>formula(editor,getPos(),node.attrs.raw))});},
});
const symbols={
  Logika:['¬','∧','∨','⇒','⇔','∀','∃','∴','∵','⊤','⊥'],
  Matematika:['±','×','÷','≠','≈','≤','≥','∞','√','∈','∉','⊂','⊆','∅','∩','∪','°','→','←','↔'],
  Yunani:['α','β','γ','δ','θ','λ','μ','π','σ','Σ','Ω'],
};
const icon=(action,label,body)=>`<button type="button" data-rich-action="${action}" aria-label="${label}" title="${label}"${['bold','italic','strike','subscript','superscript'].includes(action)?' aria-pressed="false"':''}>${body}</button>`;
function field(label,value,path,richText,{heading=false}={}){
  const id='rich-'+path.replace(/[^a-zA-Z0-9_-]/g,'-');
  // Hidden source keeps the existing save, JSON and full-page undo flows intact.
  return `<div class="form-field rich-field"${heading?' data-rich-heading':''} data-rich-path="${esc(path)}"><label id="${id}-label">${esc(label)}</label><div class="rich-surface"><div class="rich-toolbar" role="toolbar" aria-label="Format ${esc(label)}"><select data-rich-style aria-label="Format teks"><option value="paragraph">Teks</option><option value="heading">Judul</option></select><select data-rich-numbering aria-label="Jenis daftar"><option value="none">Tanpa daftar</option><option value="bullet">• Poin</option><option value="1">1, 2, 3</option><option value="a">a, b, c</option><option value="A">A, B, C</option><option value="i">i, ii, iii</option><option value="I">I, II, III</option></select><div class="rich-tool-group">${icon('outdent','Kurangi tingkat subpoin','←')}${icon('indent','Jadikan subpoin','→')}</div><div class="rich-tool-group">${icon('bold','Bold','<b>B</b>')}${icon('italic','Italic','<i>I</i>')}${icon('strike','Coret','<s>S</s>')}</div><div class="rich-tool-group">${icon('subscript','Subscript','x<sub>2</sub>')}${icon('superscript','Superscript','x<sup>2</sup>')}</div><div class="rich-tool-group">${icon('symbols','Sisipkan simbol','Ω')}${icon('clear','Hapus format','T<span class="rich-clear-mark">×</span>')}</div></div><div data-rich-host aria-labelledby="${id}-label"></div><div class="rich-symbol-panel" role="dialog" aria-label="Sisipkan simbol" hidden><div><strong>Sisipkan simbol</strong>${icon('close-symbols','Tutup simbol','×')}</div>${Object.entries(symbols).map(([group,items])=>`<section><h4>${group}</h4><div>${items.map(symbol=>`<button type="button" data-rich-symbol="${esc(symbol)}" aria-label="Sisipkan ${esc(symbol)}">${symbol}</button>`).join('')}</div></section>`).join('')}</div></div><textarea data-path="${esc(path)}" data-rich-source hidden>${esc(value)}</textarea><script type="application/json" data-rich-snapshot>${JSON.stringify(richText||null).replace(/</g,'\\u003c')}</script><small class="rich-hint">Format langsung terlihat. Tab / Shift+Tab mengatur tingkat daftar.</small></div>`;
}
function initialContent(source,saved,{heading=false}={}){
  const math=raw=>`<span data-rich-math="${esc(raw)}"></span>`;
  return saved?.version===1&&saved.source===source&&format.validRich(saved.doc)?saved.doc:heading?'<h3>'+format.inline(source,{math})+'</h3>':format.blocks(source,{math})||'<p></p>';
}
function rootFor(wrapper){return wrapper.matches('[data-rich-cell]')?wrapper.closest('.table-editor').querySelector('[data-rich-table-toolbar]'):wrapper;}
function contextFor(element){
  const toolbar=element.closest('[data-rich-table-toolbar]'),wrapper=toolbar?activeCells.get(toolbar.closest('.table-editor')):element.closest('.rich-field,[data-rich-cell]');
  return {wrapper,root:wrapper?rootFor(wrapper):null,editor:instances.get(wrapper)};
}
function cell(value,{path,label,tablePath,row,column,richText}){
  const math=raw=>`<span data-rich-math="${esc(raw)}"></span>`,valid=richText?.version===1&&richText.source===value&&format.validRich(richText.doc);
  const html=valid?format.rich(richText.doc,{math}):format.inline(value,{math});
  return `<div class="rich-cell" data-rich-cell data-table-path="${tablePath}" data-table-row="${row}" data-table-column="${column}" data-cell-label="${esc(label)}"><div data-rich-host><div class="rich-cell-preview" data-rich-pending contenteditable="true" tabindex="0" role="textbox" aria-multiline="true" aria-label="${esc(label)}">${html||'<br>'}</div></div><textarea data-rich-source data-path="${path}" data-table-path="${tablePath}" data-table-row="${row}" data-table-column="${column}" hidden>${esc(value)}</textarea><script type="application/json" data-rich-snapshot>${JSON.stringify(richText||null).replace(/</g,'\\u003c')}</script></div>`;
}
function tableToolbar(){
  return `<div class="rich-table-tools" data-rich-table-toolbar><span class="rich-cell-selection" data-rich-cell-selection>Pilih sel untuk memformat</span><div class="rich-toolbar" role="toolbar" aria-label="Format sel tabel">${['bold','italic','strike','subscript','superscript','symbols','clear'].map((action,i)=>icon(action,['Bold','Italic','Coret','Subscript','Superscript','Sisipkan simbol','Hapus format'][i],['<b>B</b>','<i>I</i>','<s>S</s>','x<sub>2</sub>','x<sup>2</sup>','Ω','T×'][i]).replace('<button ','<button disabled ')).join('')}</div><div class="rich-symbol-panel" role="dialog" aria-label="Sisipkan simbol" hidden><div><strong>Sisipkan simbol</strong>${icon('close-symbols','Tutup simbol','×')}</div>${Object.entries(symbols).map(([group,items])=>`<section><h4>${group}</h4><div>${items.map(symbol=>`<button type="button" data-rich-symbol="${esc(symbol)}" aria-label="Sisipkan ${esc(symbol)}">${symbol}</button>`).join('')}</div></section>`).join('')}</div></div>`;
}
function mount(wrapper){
  const cell=wrapper.matches('[data-rich-cell]'),input=wrapper.querySelector('[data-rich-source]'),host=wrapper.querySelector('[data-rich-host]');
  let saved;try{saved=JSON.parse(wrapper.querySelector('[data-rich-snapshot]').textContent);}catch{}
  const sync=({editor})=>{
    if(cell&&activeCells.get(wrapper.closest('.table-editor'))!==wrapper)return;
    const root=rootFor(wrapper),select=root.querySelector('[data-rich-style]');
    if(select)select.value=editor.isActive('heading')?'heading':'paragraph';
    const numbering=root.querySelector('[data-rich-numbering]');if(numbering)numbering.value=editor.isActive('bulletList')?'bullet':editor.isActive('orderedList')?(editor.getAttributes('orderedList').type||'1'):'none';
    for(const button of root.querySelectorAll('[aria-pressed]'))button.setAttribute('aria-pressed',String(editor.isActive(button.dataset.richAction)));
    if(cell){root.querySelector('[data-rich-cell-selection]').textContent=wrapper.dataset.cellLabel;for(const button of root.querySelectorAll('[data-rich-action]'))button.disabled=false;}
    else {root.querySelector('[data-rich-action="indent"]').disabled=!editor.can().sinkListItem('listItem');root.querySelector('[data-rich-action="outdent"]').disabled=!editor.can().liftListItem('listItem');}
  };
  host.replaceChildren();
  const content=cell?(saved?.version===1&&saved.source===input.value&&format.validRich(saved.doc)?saved.doc:`<p>${format.inline(input.value,{math:raw=>`<span data-rich-math="${esc(raw)}"></span>`})}</p>`):initialContent(input.value,saved,{heading:wrapper.hasAttribute('data-rich-heading')});
  const editor=new Editor({element:host,extensions:[StarterKit.configure({trailingNode:false,heading:cell?false:{levels:[3]},blockquote:false,code:false,codeBlock:false,link:false,underline:false,horizontalRule:false,...(cell?{bulletList:false,orderedList:false,listItem:false,listKeymap:false}:{})}),Subscript,Superscript,MathNode],content,editorProps:{attributes:{role:'textbox','aria-multiline':'true',...(cell?{'aria-label':wrapper.dataset.cellLabel}:{'aria-labelledby':host.getAttribute('aria-labelledby')}),'data-rich-editor':''},handleKeyDown:(_view,event)=>{
    // Native movement handles wrapped lines and selections. Only cross a field
    // boundary when ProseMirror confirms there is no line left in this direction.
    if(['ArrowUp','ArrowDown'].includes(event.key)&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.isComposing&&editor.state.selection.empty){
      const up=event.key==='ArrowUp';
      if(_view.endOfTextblock(up?'up':'down')){
        let next;
        if(cell){
          const row=Number(wrapper.dataset.tableRow)+(up?-1:1),column=wrapper.dataset.tableColumn;
          next=wrapper.closest('.table-editor').querySelector(`[data-rich-cell][data-table-row="${row}"][data-table-column="${column}"]`);
        }else{
          const fields=[...visual.querySelectorAll('.rich-field')];next=fields[fields.indexOf(wrapper)+(up?-1:1)];
        }
        if(next){const target=cell?activateCell(next):instances.get(next);if(target){event.preventDefault();target.commands.focus(up?'end':'start');return true;}}
      }
    }
    if(!cell)return false;
    if(event.key==='Tab'){
      const cells=[...wrapper.closest('.table-editor').querySelectorAll('[data-rich-cell]')],next=cells[cells.indexOf(wrapper)+(event.shiftKey?-1:1)];
      if(next){event.preventDefault();activateCell(next).view.focus();return true;}
    }
    if(event.key==='Enter'&&!event.ctrlKey&&!event.metaKey&&!event.altKey)return editor.commands.setHardBreak();
    return false;
  }},onSelectionUpdate:sync,onTransaction:sync,onFocus:()=>{if(cell){activeCells.set(wrapper.closest('.table-editor'),wrapper);sync({editor});}},onUpdate:({editor})=>{
    const doc=editor.getJSON();input.value=format.richSource(doc);input.richText={version:1,source:input.value,doc};input.dispatchEvent(new Event('input',{bubbles:true}));
  }});
  instances.set(wrapper,editor);sync({editor});return editor;
}
function activateCell(wrapper){
  const table=wrapper.closest('.table-editor');activeCells.set(table,wrapper);
  let editor=instances.get(wrapper);if(!editor){editor=mount(wrapper);editor.commands.setTextSelection(editor.state.doc.content.size-1);}
  return editor;
}
function refresh(root){
  for(const wrapper of root.querySelectorAll('.rich-field'))if(!instances.has(wrapper))mount(wrapper);
  for(const wrapper of root.querySelectorAll('[data-rich-cell]')){
    wrapper.querySelectorAll('[data-rich-math]').forEach((node,index)=>node.replaceWith(mathDOM(node.getAttribute('data-rich-math'),()=>{
      const editor=activateCell(wrapper),positions=[];editor.state.doc.descendants((node,pos)=>{if(node.type.name==='math')positions.push(pos);});formula(editor,positions[index],node.getAttribute('data-rich-math'));
    })));
  }
  globalThis.editorTable?.resizeCells(root);
}
function destroyAll(){for(const editor of instances.values())editor.destroy();instances.clear();activeCells.clear();}
function closeSymbols(wrapper,focus=false){const root=rootFor(wrapper);root.querySelector('.rich-symbol-panel').hidden=true;root.querySelector('[data-rich-action="symbols"]').setAttribute('aria-expanded','false');if(focus)instances.get(wrapper)?.view.focus();}
const visual=document.getElementById('visual-editor');
visual.addEventListener('pointerdown',event=>{if(event.target.closest('[data-rich-action],[data-rich-symbol]'))event.preventDefault();});
visual.addEventListener('change',event=>{
  if(!event.target.matches('[data-rich-style],[data-rich-numbering]'))return;
  const editor=instances.get(event.target.closest('.rich-field')),style=event.target.value;if(!editor)return;
  const chain=editor.chain().focus();
  if(event.target.matches('[data-rich-style]')){
    if(style==='heading')chain.setHeading({level:3});else chain.setParagraph();
  }else if(style==='none'){
    if(editor.isActive('bulletList'))chain.toggleBulletList();else if(editor.isActive('orderedList'))chain.toggleOrderedList();
  }else if(style==='bullet'){if(!editor.isActive('bulletList'))chain.toggleBulletList();}
  else {if(!editor.isActive('orderedList'))chain.toggleOrderedList();chain.updateAttributes('orderedList',{type:style});}
  chain.run();
});
visual.addEventListener('click',event=>{
  const button=event.target.closest('[data-rich-action],[data-rich-symbol]');if(!button)return;
  const {wrapper,root,editor}=contextFor(button);if(!editor)return;
  if(button.dataset.richSymbol){editor.chain().focus().insertContent({type:'text',text:button.dataset.richSymbol}).run();closeSymbols(wrapper);return;}
  const action=button.dataset.richAction,chain=editor.chain().focus();
  if(action==='symbols'){const panel=root.querySelector('.rich-symbol-panel');panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));return;}
  if(action==='close-symbols'){closeSymbols(wrapper,true);return;}
  if(action==='indent')chain.sinkListItem('listItem');
  else if(action==='outdent')chain.liftListItem('listItem');
  else if(action==='clear')chain.unsetAllMarks();
  else if(action==='subscript')chain.unsetSuperscript().toggleSubscript();
  else if(action==='superscript')chain.unsetSubscript().toggleSuperscript();
  else {const command={bold:'toggleBold',italic:'toggleItalic',strike:'toggleStrike'}[action];if(command)chain[command]();}
  chain.run();
});
visual.addEventListener('keydown',event=>{if(event.key==='Escape'){const {wrapper,root}=contextFor(event.target);if(wrapper&&!root.querySelector('.rich-symbol-panel').hidden){event.preventDefault();closeSymbols(wrapper,true);}}});
document.addEventListener('pointerdown',event=>{for(const wrapper of instances.keys())if(!event.target.closest('.rich-symbol-panel,[data-rich-action="symbols"]'))closeSymbols(wrapper);});
visual.addEventListener('pointerdown',event=>{
  const wrapper=event.target.closest('[data-rich-cell]');if(!wrapper||instances.has(wrapper)||event.button!==0)return;
  event.preventDefault();const editor=activateCell(wrapper),position=editor.view.posAtCoords({left:event.clientX,top:event.clientY});if(position)editor.commands.setTextSelection(position.pos);editor.view.focus();
},true);
visual.addEventListener('focusin',event=>{const wrapper=event.target.closest('[data-rich-cell]');if(wrapper&&!instances.has(wrapper))activateCell(wrapper).view.focus();});
globalThis.editorRichText={field,cell,tableToolbar,refresh,destroyAll};
