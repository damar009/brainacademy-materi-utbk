/* Rich paragraph UI. The stored document is rendered through a shared allowlist. */
import {Editor, Node, Mark} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import katex from 'katex';
import {atDocumentTextEdge} from './rich-navigation.js';
import {readEquation,prepareEquation,formulaSource,equationTemplates} from './equation.js';

const format=globalThis.contentFormat,instances=new Map(),activeCells=new Map();
const esc=format.escape;
let formulaDialog,formulaTarget=null,formulaPreview,formulaDraft=null;
function updateFormula(){
  const input=formulaDialog.querySelector('[name="formula"]'),display=formulaDialog.querySelector('[name="display"]').value==='block',error=formulaDialog.querySelector('[data-equation-error]');
  const apply=formulaDialog.querySelector('[value="insert"]');formulaDraft=null;
  error.textContent='';input.removeAttribute('aria-invalid');
  if(!input.value.trim()){formulaPreview.textContent='Hasil rumus akan muncul di sini.';apply.disabled=true;return false;}
  try{
    formulaDraft=prepareEquation(input.value,display);formulaPreview.innerHTML=formulaDraft.html;apply.disabled=false;return true;
  }catch(problem){
    formulaPreview.textContent='Perbaiki LaTeX untuk menampilkan rumus.';error.textContent='LaTeX belum valid: '+problem.message.replace(/^KaTeX parse error:\s*/, '');input.setAttribute('aria-invalid','true');apply.disabled=true;return false;
  }
}
function formula(editor,position=null,raw='',blockInput=null){
  if(!formulaDialog){
    formulaDialog=document.createElement('dialog');formulaDialog.className='rich-formula-dialog';formulaDialog.setAttribute('aria-labelledby','rich-equation-title');
    const presets=equationTemplates.map(({group,items},groupIndex)=>`<div class="equation-template-group"><span class="equation-template-label">${group}</span><div class="equation-template-buttons">${items.map(([label,symbol],itemIndex)=>`<button type="button" data-equation-template="${groupIndex}:${itemIndex}" title="${label}" aria-label="${label}">${symbol}</button>`).join('')}</div></div>`).join('');
    formulaDialog.innerHTML=`<form method="dialog" novalidate><header class="equation-heading"><h2 id="rich-equation-title">Sisipkan equation</h2><button type="submit" value="cancel" aria-label="Tutup equation" title="Tutup equation" class="equation-close">×</button></header><section class="equation-preview" aria-label="Hasil render equation"><span class="equation-preview-label">Pratinjau</span><div data-equation-preview></div></section><div class="equation-templates" role="toolbar" aria-label="Preset equation">${presets}</div><label for="rich-equation-input">LaTeX</label><textarea id="rich-equation-input" name="formula" rows="3" spellcheck="false" aria-describedby="rich-equation-help rich-equation-error" placeholder="\\frac{a}{b}"></textarea><p id="rich-equation-error" data-equation-error role="alert"></p><div class="equation-settings"><label for="rich-equation-display">Tampilan</label><select id="rich-equation-display" name="display"><option value="inline">Sebaris dengan teks</option><option value="block">Terpisah</option></select></div><p id="rich-equation-help">Hasil diperbarui saat mengetik. Klik dua kali rumus di editor untuk mengeditnya.</p><footer class="equation-actions"><button type="submit" value="cancel">Batal</button><button type="submit" value="insert" disabled>Sisipkan</button></footer></form>`;
    document.body.appendChild(formulaDialog);
    // KaTeX's own styles remain isolated from the surrounding editor styles.
    const shadow=formulaDialog.querySelector('[data-equation-preview]').attachShadow({mode:'open'}),css=document.createElement('link');css.rel='stylesheet';css.href=new URL('assets/vendor/katex/katex.min.css',document.baseURI).href;
    formulaPreview=document.createElement('div');shadow.append(css,formulaPreview);
    formulaDialog.addEventListener('input',updateFormula);formulaDialog.addEventListener('change',updateFormula);
    formulaDialog.addEventListener('click',event=>{
      const button=event.target.closest('[data-equation-template]');if(!button)return;
      const input=formulaDialog.querySelector('[name="formula"]'),[groupIndex,itemIndex]=button.dataset.equationTemplate.split(':').map(Number);input.setRangeText(equationTemplates[groupIndex].items[itemIndex][2],input.selectionStart,input.selectionEnd,'end');input.focus();updateFormula();
    });
    formulaDialog.querySelector('form').addEventListener('submit',event=>{if(event.submitter?.value!=='cancel'&&!updateFormula()){event.preventDefault();formulaDialog.querySelector('textarea').focus();}});
    formulaDialog.addEventListener('keydown',event=>{if(event.key==='Enter'&&(event.metaKey||event.ctrlKey)){event.preventDefault();if(updateFormula())formulaDialog.querySelector('form').requestSubmit(formulaDialog.querySelector('[value="insert"]'));}});
    formulaDialog.addEventListener('close',()=>{
      const target=formulaTarget,draft=formulaDraft;formulaTarget=null;formulaDraft=null;if(!target)return;
      if(target.input){
        if(!target.input.isConnected)return;
        if(formulaDialog.returnValue==='insert'&&draft){target.input.value=draft.tex;target.input.dispatchEvent(new Event('input',{bubbles:true}));}
        target.input.closest('[data-equation-field]').querySelector('[data-rich-action="block-equation"]').focus();return;
      }
      if(target.editor.isDestroyed)return;
      if(formulaDialog.returnValue==='insert'&&draft){
        if(target.position!==null)target.editor.chain().focus().setNodeSelection(target.position).updateAttributes('math',{raw:draft.raw}).run();
        else target.editor.chain().focus().setTextSelection(target.selection).insertContent({type:'math',attrs:{raw:draft.raw}}).run();
      }else target.editor.commands.focus();
    });
  }
  const {tex,display}=readEquation(raw);
  formulaTarget=blockInput?{input:blockInput}:{editor,position,selection:{from:editor.state.selection.from,to:editor.state.selection.to}};
  const editing=blockInput?!!tex:position!==null;
  formulaDialog.querySelector('#rich-equation-title').textContent=editing?'Edit equation':'Sisipkan equation';
  formulaDialog.querySelector('[value="insert"]').textContent=editing?'Terapkan':'Sisipkan';
  formulaDialog.querySelector('[name="formula"]').value=tex;formulaDialog.querySelector('[name="display"]').value=blockInput||display?'block':'inline';
  formulaDialog.querySelector('.equation-settings').hidden=!!blockInput;
  formulaDialog.querySelector('#rich-equation-help').textContent=blockInput?'Hasil diperbarui saat mengetik. Terapkan untuk memperbarui blok rumus.':'Hasil diperbarui saat mengetik. Klik dua kali rumus di editor untuk mengeditnya.';
  formulaDialog.returnValue='cancel';updateFormula();formulaDialog.showModal();formulaDialog.querySelector('textarea').focus();
}

function mathDOM(raw,onEdit){
  const dom=document.createElement('span');dom.className='rich-math';dom.contentEditable='false';dom.setAttribute('aria-label','Rumus: '+raw);dom.title='Klik dua kali untuk mengedit rumus';
  const {tex,display}=readEquation(raw);dom.dataset.mathDisplay=String(display);
  const shadow=dom.attachShadow({mode:'open'}),css=document.createElement('link'),math=document.createElement('span');css.rel='stylesheet';css.href=new URL('assets/vendor/katex/katex.min.css',document.baseURI).href;shadow.append(css,math);
  css.addEventListener('load',()=>globalThis.editorTable?.resizeCells(dom.closest('[data-sheet-row]')));
  try{katex.render(tex,math,{displayMode:display,throwOnError:false,trust:false});}catch{math.textContent=raw;}
  dom.addEventListener('dblclick',event=>{event.preventDefault();event.stopPropagation();onEdit?.();});return dom;
}
const MathNode=Node.create({
  name:'math',group:'inline',inline:true,atom:true,selectable:true,
  addAttributes(){return {raw:{default:'$x$'}};},
  parseHTML(){return [{tag:'span[data-rich-math]',getAttrs:element=>({raw:element.getAttribute('data-rich-math')})}];},
  renderHTML({node}){return ['span',{'data-rich-math':node.attrs.raw},node.attrs.raw];},
  addNodeView(){return ({node,editor,getPos})=>({dom:mathDOM(node.attrs.raw,()=>formula(editor,getPos(),node.attrs.raw))});},
});
function paletteMark(name,attribute,palette,tag,className){
  return Mark.create({
    name,
    addAttributes(){return {color:{default:null}};},
    parseHTML(){return [{tag:`${tag}[${attribute}]`,getAttrs:element=>{const color=element.getAttribute(attribute);return Object.hasOwn(palette,color)?{color}:false;}}];},
    renderHTML({mark}){return [tag,{class:className,[attribute]:Object.hasOwn(palette,mark.attrs.color)?mark.attrs.color:Object.keys(palette)[0]},0];},
  });
}
const TextColor=paletteMark('textColor','data-rich-color',format.textColors,'span','rich-text-color');
const Highlight=paletteMark('highlight','data-rich-highlight',format.highlightColors,'mark','rich-highlight');
const symbols={
  Logika:['¬','∧','∨','⇒','⇔','∀','∃','∴','∵','⊤','⊥'],
  Matematika:['±','×','÷','≠','≈','≤','≥','∞','√','∈','∉','⊂','⊆','∅','∩','∪','°','→','←','↔'],
  Yunani:['α','β','γ','δ','θ','λ','μ','π','σ','Σ','Ω'],
};
const icon=(action,label,body)=>`<button type="button" data-rich-action="${action}" aria-label="${label}" title="${label}"${['bold','italic','strike','subscript','superscript'].includes(action)?' aria-pressed="false"':''}>${body}</button>`;
function colorTools(){return `<div class="rich-tool-group">${icon('text-color','Warna teks','<span class="rich-color-letter">A</span><span class="rich-color-indicator"></span>')}${icon('highlight','Highlight','<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m13 4 7 7-8 8H5v-7zM5 19l-2 2M10 7l7 7"/></svg><span class="rich-color-indicator"></span>')}</div>`;}
function colorPanel(){return `<div class="rich-color-panel" role="dialog" aria-label="Warna teks dan highlight" hidden><div class="rich-color-panel-heading"><strong data-rich-color-title>Warna teks</strong>${icon('close-colors','Tutup pilihan warna','×')}</div>${[['textColor','Warna teks',format.textColors,'Otomatis'],['highlight','Highlight',format.highlightColors,'Tanpa highlight']].map(([kind,label,palette,reset])=>`<section data-rich-color-section="${kind}"><h4>${label}</h4><div class="rich-color-swatches">${Object.entries(palette).map(([color,item])=>`<button type="button" data-rich-color-kind="${kind}" data-rich-color-value="${color}" aria-label="${label} ${item.label}" title="${label} ${item.label}" aria-pressed="false" style="--swatch:${item.value};--swatch-check:${kind==='highlight'?'#111':'#fff'}"><span aria-hidden="true">✓</span></button>`).join('')}</div><button type="button" class="rich-color-reset" data-rich-color-kind="${kind}" data-rich-color-value="none" aria-pressed="false">${reset}</button></section>`).join('')}</div>`;}
function field(label,value,path,richText,{heading=false}={}){
  const id='rich-'+path.replace(/[^a-zA-Z0-9_-]/g,'-');
  // Hidden source keeps the existing save, JSON and full-page undo flows intact.
  return `<div class="form-field rich-field"${heading?' data-rich-heading':''} data-rich-path="${esc(path)}"><label id="${id}-label">${esc(label)}</label><div class="rich-surface"><div class="rich-toolbar" role="toolbar" aria-label="Format ${esc(label)}"><select data-rich-style aria-label="Format teks"><option value="heading">Judul</option><option value="paragraph">Teks</option></select><select data-rich-numbering aria-label="Jenis daftar"><option value="none">Tanpa daftar</option><option value="bullet">• Poin</option><option value="1">1, 2, 3</option><option value="a">a, b, c</option><option value="A">A, B, C</option><option value="i">i, ii, iii</option><option value="I">I, II, III</option></select><div class="rich-tool-group">${icon('outdent','Kurangi tingkat subpoin','←')}${icon('indent','Jadikan subpoin','→')}</div><div class="rich-tool-group">${icon('bold','Bold','<b>B</b>')}${icon('italic','Italic','<i>I</i>')}${icon('strike','Coret','<s>S</s>')}</div><div class="rich-tool-group">${icon('subscript','Subscript','x<sub>2</sub>')}${icon('superscript','Superscript','x<sup>2</sup>')}</div>${colorTools()}<div class="rich-tool-group">${icon('symbols','Sisipkan simbol','Ω')}${icon('equation','Sisipkan equation','∑')}${icon('clear','Hapus format','T<span class="rich-clear-mark">×</span>')}</div></div><div data-rich-host aria-labelledby="${id}-label"></div>${colorPanel()}<div class="rich-symbol-panel" role="dialog" aria-label="Sisipkan simbol" hidden><div><strong>Sisipkan simbol</strong>${icon('close-symbols','Tutup simbol','×')}</div>${Object.entries(symbols).map(([group,items])=>`<section><h4>${group}</h4><div>${items.map(symbol=>`<button type="button" data-rich-symbol="${esc(symbol)}" aria-label="Sisipkan ${esc(symbol)}">${symbol}</button>`).join('')}</div></section>`).join('')}</div></div><textarea data-path="${esc(path)}" data-rich-source hidden>${esc(value)}</textarea><script type="application/json" data-rich-snapshot>${JSON.stringify(richText||null).replace(/</g,'\\u003c')}</script><small class="rich-hint">Format langsung terlihat. Tab / Shift+Tab mengatur tingkat daftar.</small></div>`;
}
function formulaField(label,value,path){
  const id='formula-'+path.replace(/[^a-zA-Z0-9_-]/g,'-');
  return `<div class="form-field equation-field" data-equation-field><div class="equation-block-surface"><div class="rich-toolbar" role="toolbar" aria-label="Format ${esc(label)}">${icon('block-equation','Sisipkan equation','∑')}</div><button type="button" class="equation-block-preview" data-rich-action="block-equation" aria-label="Edit equation" title="Edit equation"><span data-equation-block-preview>Belum ada rumus</span></button></div><details class="equation-block-code" data-fold="${id}"><summary>Kode LaTeX</summary><label class="editor-sr-only" for="${id}">${esc(label)}</label><textarea id="${id}" data-path="${esc(path)}" data-equation-source rows="2" spellcheck="false">${esc(value)}</textarea><small>Tulis LaTeX tanpa pembatas $.</small></details><small class="equation-block-error" data-equation-block-error role="alert"></small></div>`;
}
const formulaViews=new WeakMap();
function updateFormulaField(wrapper){
  let preview=formulaViews.get(wrapper);
  if(!preview){
    const shadow=wrapper.querySelector('[data-equation-block-preview]').attachShadow({mode:'open'}),css=document.createElement('link');css.rel='stylesheet';css.href=new URL('assets/vendor/katex/katex.min.css',document.baseURI).href;
    preview=document.createElement('span');shadow.append(css,preview);formulaViews.set(wrapper,preview);
  }
  const input=wrapper.querySelector('[data-equation-source]'),error=wrapper.querySelector('[data-equation-block-error]');
  error.textContent='';input.removeAttribute('aria-invalid');
  if(!input.value.trim()){preview.textContent='Klik ∑ untuk menambahkan equation.';return;}
  try{preview.innerHTML=prepareEquation(input.value,true).html;}
  catch(problem){preview.textContent='Rumus belum dapat dirender.';error.textContent='LaTeX belum valid: '+problem.message.replace(/^KaTeX parse error:\s*/,'');input.setAttribute('aria-invalid','true');}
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
  return `<div class="rich-table-tools" data-rich-table-toolbar><span class="rich-cell-selection" data-rich-cell-selection>Pilih sel untuk memformat</span><div class="rich-toolbar" role="toolbar" aria-label="Format sel tabel">${['bold','italic','strike','subscript','superscript','symbols','equation','clear'].map((action,i)=>icon(action,['Bold','Italic','Coret','Subscript','Superscript','Sisipkan simbol','Sisipkan equation','Hapus format'][i],['<b>B</b>','<i>I</i>','<s>S</s>','x<sub>2</sub>','x<sup>2</sup>','Ω','∑','T×'][i]).replace('<button ','<button disabled ')).join('')}${colorTools().replaceAll('<button ','<button disabled ')}</div>${colorPanel()}<div class="rich-symbol-panel" role="dialog" aria-label="Sisipkan simbol" hidden><div><strong>Sisipkan simbol</strong>${icon('close-symbols','Tutup simbol','×')}</div>${Object.entries(symbols).map(([group,items])=>`<section><h4>${group}</h4><div>${items.map(symbol=>`<button type="button" data-rich-symbol="${esc(symbol)}" aria-label="Sisipkan ${esc(symbol)}">${symbol}</button>`).join('')}</div></section>`).join('')}</div></div>`;
}
function mount(wrapper){
  const cell=wrapper.matches('[data-rich-cell]'),input=wrapper.querySelector('[data-rich-source]'),host=wrapper.querySelector('[data-rich-host]');
  let saved;try{saved=JSON.parse(wrapper.querySelector('[data-rich-snapshot]').textContent);}catch{}
  const sync=({editor})=>{
    if(cell&&activeCells.get(wrapper.closest('.table-editor'))!==wrapper)return;
    const root=rootFor(wrapper),select=root.querySelector('[data-rich-style]');
    if(select)select.value=editor.isActive('heading')?'heading':'paragraph';
    const numbering=root.querySelector('[data-rich-numbering]');if(numbering)numbering.value=editor.isActive('bulletList')?'bullet':editor.isActive('orderedList')?(editor.getAttributes('orderedList').type||'1'):'none';
    for(const button of root.querySelectorAll('[data-rich-action][aria-pressed]'))button.setAttribute('aria-pressed',String(editor.isActive(button.dataset.richAction)));
    for(const [kind,action,palette] of [['textColor','text-color',format.textColors],['highlight','highlight',format.highlightColors]]){
      const color=editor.getAttributes(kind).color||'none';
      root.querySelector(`[data-rich-action="${action}"]`).style.setProperty('--rich-current-color',palette[color]?.value||(kind==='textColor'?'#000':'transparent'));
      for(const button of root.querySelectorAll(`[data-rich-color-kind="${kind}"]`))button.setAttribute('aria-pressed',String(button.dataset.richColorValue===color));
    }
    if(cell){root.querySelector('[data-rich-cell-selection]').textContent=wrapper.dataset.cellLabel;for(const button of root.querySelectorAll('[data-rich-action]'))button.disabled=false;}
    else {root.querySelector('[data-rich-action="indent"]').disabled=!editor.can().sinkListItem('listItem');root.querySelector('[data-rich-action="outdent"]').disabled=!editor.can().liftListItem('listItem');}
  };
  host.replaceChildren();
  const content=cell?(saved?.version===1&&saved.source===input.value&&format.validRich(saved.doc)?saved.doc:`<p>${format.inline(input.value,{math:raw=>`<span data-rich-math="${esc(raw)}"></span>`})}</p>`):initialContent(input.value,saved,{heading:wrapper.hasAttribute('data-rich-heading')});
  const editor=new Editor({element:host,extensions:[StarterKit.configure({trailingNode:false,heading:cell?false:{levels:[3]},blockquote:false,code:false,codeBlock:false,link:false,underline:false,horizontalRule:false,...(cell?{bulletList:false,orderedList:false,listItem:false,listKeymap:false}:{})}),Subscript,Superscript,MathNode,TextColor,Highlight],content,editorProps:{attributes:{role:'textbox','aria-multiline':'true',...(cell?{'aria-label':wrapper.dataset.cellLabel}:{'aria-labelledby':host.getAttribute('aria-labelledby')}),'data-rich-editor':''},handleKeyDown:(_view,event)=>{
    // Native movement handles wrapped lines and selections. Only cross a field
    // boundary when ProseMirror confirms there is no line left in this direction.
    if(['ArrowUp','ArrowDown'].includes(event.key)&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.isComposing&&editor.state.selection.empty){
      const up=event.key==='ArrowUp';
      if(atDocumentTextEdge(editor.state,up?'up':'down')&&_view.endOfTextblock(up?'up':'down')){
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
  for(const wrapper of root.querySelectorAll('[data-equation-field]'))updateFormulaField(wrapper);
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
function closeColors(wrapper,focus=false){
  const root=rootFor(wrapper);root.querySelector('.rich-color-panel').hidden=true;
  for(const action of ['text-color','highlight'])root.querySelector(`[data-rich-action="${action}"]`).setAttribute('aria-expanded','false');
  if(focus)instances.get(wrapper)?.view.focus();
}
const visual=document.getElementById('visual-editor');
visual.addEventListener('pointerdown',event=>{if(event.target.closest('[data-rich-action],[data-rich-symbol],[data-rich-color-kind]'))event.preventDefault();});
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
  const button=event.target.closest('[data-rich-action],[data-rich-symbol],[data-rich-color-kind]');if(!button)return;
  if(button.dataset.richAction==='block-equation'){
    const input=button.closest('[data-equation-field]').querySelector('[data-equation-source]');
    globalThis.editorWorkspace?.checkpoint();formula(null,null,input.value,input);return;
  }
  const {wrapper,root,editor}=contextFor(button);if(!editor)return;
  if(button.dataset.richColorKind){
    const kind=button.dataset.richColorKind,color=button.dataset.richColorValue,palette=kind==='textColor'?format.textColors:format.highlightColors;
    if(color==='none')editor.chain().focus().unsetMark(kind).run();
    else if(Object.hasOwn(palette,color))editor.chain().focus().setMark(kind,{color}).run();
    closeColors(wrapper);return;
  }
  if(button.dataset.richSymbol){editor.chain().focus().insertContent({type:'text',text:button.dataset.richSymbol}).run();closeSymbols(wrapper);return;}
  const action=button.dataset.richAction,chain=editor.chain().focus();
  if(action==='equation'){
    closeSymbols(wrapper);closeColors(wrapper);const selection=editor.state.selection;
    if(selection.node?.type.name==='math')formula(editor,selection.from,selection.node.attrs.raw);
    else formula(editor,null,editor.state.doc.textBetween(selection.from,selection.to,'\n'));
    return;
  }
  if(action==='symbols'){closeColors(wrapper);const panel=root.querySelector('.rich-symbol-panel');panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));return;}
  if(action==='text-color'||action==='highlight'){
    closeSymbols(wrapper);const panel=root.querySelector('.rich-color-panel'),open=panel.hidden||panel.dataset.active!==action;
    closeColors(wrapper);panel.hidden=!open;panel.dataset.active=action;button.setAttribute('aria-expanded',String(open));
    const kind=action==='text-color'?'textColor':'highlight',label=kind==='textColor'?'Warna teks':'Highlight';
    panel.setAttribute('aria-label',label);panel.querySelector('[data-rich-color-title]').textContent=label;
    for(const section of panel.querySelectorAll('[data-rich-color-section]'))section.hidden=section.dataset.richColorSection!==kind;
    if(open){panel.style.top=(button.getBoundingClientRect().bottom-panel.offsetParent.getBoundingClientRect().top+6)+'px';panel.querySelector(`[data-rich-color-kind="${action==='text-color'?'textColor':'highlight'}"][aria-pressed="true"]`)?.focus();}return;
  }
  if(action==='close-colors'){closeColors(wrapper,true);return;}
  if(action==='close-symbols'){closeSymbols(wrapper,true);return;}
  if(action==='indent')chain.sinkListItem('listItem');
  else if(action==='outdent')chain.liftListItem('listItem');
  else if(action==='clear')chain.unsetAllMarks();
  else if(action==='subscript')chain.unsetSuperscript().toggleSubscript();
  else if(action==='superscript')chain.unsetSubscript().toggleSuperscript();
  else {const command={bold:'toggleBold',italic:'toggleItalic',strike:'toggleStrike'}[action];if(command)chain[command]();}
  chain.run();
});
visual.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const {wrapper,root}=contextFor(event.target);if(!wrapper)return;
  if(!root.querySelector('.rich-color-panel').hidden){event.preventDefault();closeColors(wrapper,true);}
  else if(!root.querySelector('.rich-symbol-panel').hidden){event.preventDefault();closeSymbols(wrapper,true);}
});
document.addEventListener('pointerdown',event=>{
  for(const wrapper of instances.keys()){
    const root=rootFor(wrapper);
    if(!root.contains(event.target)||!event.target.closest('.rich-symbol-panel,[data-rich-action="symbols"]'))closeSymbols(wrapper);
    if(!root.contains(event.target)||!event.target.closest('.rich-color-panel,[data-rich-action="text-color"],[data-rich-action="highlight"]'))closeColors(wrapper);
  }
});
visual.addEventListener('pointerdown',event=>{
  const wrapper=event.target.closest('[data-rich-cell]');if(!wrapper||instances.has(wrapper)||event.button!==0)return;
  event.preventDefault();const editor=activateCell(wrapper),position=editor.view.posAtCoords({left:event.clientX,top:event.clientY});if(position)editor.commands.setTextSelection(position.pos);editor.view.focus();
},true);
visual.addEventListener('focusin',event=>{const wrapper=event.target.closest('[data-rich-cell]');if(wrapper&&!instances.has(wrapper))activateCell(wrapper).view.focus();});
visual.addEventListener('input',event=>{
  if(!event.target.matches('[data-equation-source]'))return;
  const source=formulaSource(event.target.value);if(source!==event.target.value)event.target.value=source;
  updateFormulaField(event.target.closest('[data-equation-field]'));
});
visual.addEventListener('change',event=>{
  if(!event.target.matches('[data-equation-source]'))return;
  const tex=readEquation(event.target.value).tex;if(tex!==event.target.value){event.target.value=tex;event.target.dispatchEvent(new Event('input',{bubbles:true}));}
});
globalThis.editorRichText={field,formulaField,cell,tableToolbar,refresh,destroyAll};
