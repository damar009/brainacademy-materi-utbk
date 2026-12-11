import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const [catalog,codec,format,workspace,script]=await Promise.all(['assets/js/catalog.js','pages/admin/document.js','assets/js/formatting.js','pages/admin/workspace.js','pages/admin/script.js'].map(read));
const fixture={title:'Judul bersama',description:'Deskripsi bersama',category:'materi',metadata:{keep:true},sections:[{heading:'Pertama',custom:{keep:true},content:[{type:'paragraph',text:'Asli'},{type:'image',src:'image.png',alt:'Gambar'},{type:'table',headers:['P'],rows:[['Q']]},{type:'list',style:'letter',items:[{text:'Induk',details:[{text:'Rincian'}]}]},{type:'formula',text:'x^2'},{type:'custom',payload:[1,2]}]},{heading:'Kedua',content:[{type:'paragraph',text:'Lanjutan'}]}]};
function setup(page=fixture,id='materi/page-1'){
  const elements=new Map(),sent=[],listeners={};
  const el=id=>{if(!elements.has(id))elements.set(id,{dataset:{},value:'',style:{},innerHTML:'',textContent:'',scrollTop:0,hidden:false,classList:{toggle(){},add(){},remove(){}},setAttribute(key,value){this[key]=value},querySelectorAll:()=>[],querySelector:()=>null,replaceChildren(frame){this.frame=frame},addEventListener(type,fn){this[type]=fn},focus(){}});return elements.get(id)};
  const modes=['visual','markdown','json'].map(mode=>{const b=el('mode-'+mode);b.dataset.editorMode=mode;return b});
  const ctx={structuredClone,URL,location:{href:'https://example.test/pages/admin/index.html',origin:'https://example.test'},document:{baseURI:'https://example.test/',createElement:()=>({dataset:{},contentWindow:{postMessage:packet=>sent.push(packet)}}),getElementById:el,querySelectorAll:()=>modes},window:{addEventListener:(type,handler)=>{listeners[type]=handler},history:{replaceState(){}},editorFormatting:{refresh(){}},contentStore:{imageUrl:x=>x}},setTimeout:fn=>{fn();return 1},clearTimeout(){},data:null,editorRole:'admin',selectedId:id,pageLoading:false,jsonDirty:false,labels:{materi:'Materi'},visual:el('visual-editor'),editor:el('json-editor'),advanced:el('json-advanced'),esc:s=>String(s??'').replaceAll('<','&lt;'),field:(label,value,path)=>`<label>${label}<input data-path="${path}" value="${value}"></label>`,materialForm:()=>'<section>Material form</section>',questionForm:()=>'<section>Question form</section>',homeForm:()=>'<section>Home form</section>',homeSettings:()=>'<section>Home settings</section>',genericForm:()=>'<section>Overview form</section>',message(){},toast(){},syncPicker(){},handleAction(){throw Error('Unexpected content mutation')},pageName:x=>x,select:{value:id}};
  vm.createContext(ctx);vm.runInContext(catalog+'\n'+codec+'\n'+format,ctx);ctx.catalog=ctx.learningCatalog;ctx.contentFormat.renderMath=async()=>{};ctx.markDirty=()=>ctx.editorWorkspace.changed();
  vm.runInContext(script.slice(script.indexOf('function pageInformationForm()'),script.indexOf('\nfunction getTarget')),ctx);
  vm.runInContext(workspace,ctx);ctx.data=structuredClone(page);ctx.editorWorkspace.loaded();ctx.render();
  const clickSection=index=>el('section-outline').click({target:{closest:()=>({dataset:{outlineIndex:String(index)}})}});
  const preview=()=>{const frame=el('workspace-preview-body').frame;listeners.message({source:frame.contentWindow,origin:'https://example.test',data:{type:'brainacademy-preview-ready',request:new URL(frame.src).searchParams.get('request')}});return sent.at(-1)};
  return {ctx,el,modes,clickSection,preview};
}
test('page information is separate from sections and both previews leave JSON and special blocks intact',()=>{
  const {ctx:c,el,clickSection,preview}=setup(),before=JSON.stringify(c.data);
  assert.doesNotMatch(el('visual-editor').innerHTML,/data-path="title"|data-path="description"/);
  el('workspace-section-preview-toggle').click();
  assert.equal(el('workspace-preview').hidden,false);assert.deepEqual(preview().content.sections,fixture.sections);assert.equal(preview().sectionIndex,0);
  clickSection(1);assert.equal(preview().sectionIndex,1);assert.doesNotMatch(el('visual-editor').innerHTML,/data-path="title"/);
  el('workspace-page-info').click();
  assert.match(el('visual-editor').innerHTML,/data-path="title"/);assert.match(el('visual-editor').innerHTML,/data-path="description"/);assert.doesNotMatch(el('visual-editor').innerHTML,/Material form/);
  assert.equal(el('outline-order-tools').hidden,true);assert.equal(el('mode-markdown').disabled,true);
  assert.equal(preview().pageInfo,true);assert.equal(preview().content.title,'Judul bersama');
  let full;c.editorFullPreview={open:(id,page)=>{full=page}};el('workspace-preview-toggle').click();assert.equal(full.sections.length,2);
  el('workspace-preview-close').click();assert.equal(el('workspace-preview').hidden,true);
  clickSection(0);assert.equal(el('mode-markdown').disabled,false);assert.equal(JSON.stringify(c.data),before);
});
test('section preview shows pending Markdown and JSON without applying them, and reports invalid drafts',()=>{
  const {ctx:c,el,preview}=setup(),before=JSON.stringify(c.data);
  el('workspace-section-preview-toggle').click();el('mode-markdown').click();el('markdown-editor').value='Paragraf baru';el('markdown-editor').input();
  assert.equal(preview().content.sections[0].content[0].text,'Paragraf baru');assert.equal(JSON.stringify(preview().content.sections[0].content.filter(b=>!c.editorDocument.editable(b))),JSON.stringify(fixture.sections[0].content.filter(b=>!c.editorDocument.editable(b))));assert.equal(JSON.stringify(c.data),before);
  el('workspace-preview-close').click();assert.equal(JSON.stringify(c.data),before);
  const other=setup(),pending=structuredClone(fixture);pending.sections[0].heading='JSON belum diterapkan';
  other.el('mode-json').click();other.ctx.jsonDirty=true;other.el('json-editor').value=JSON.stringify(pending);other.el('workspace-section-preview-toggle').click();
  assert.equal(other.preview().content.sections[0].heading,'JSON belum diterapkan');assert.equal(JSON.stringify(other.ctx.data),before);
  other.el('json-editor').value='{';other.ctx.editorWorkspace.changed();assert.match(other.el('workspace-preview-error').textContent,/JSON belum valid/);
  other.el('workspace-preview-close').click();assert.equal(other.el('json-editor').value,'{');assert.equal(JSON.stringify(other.ctx.data),before);
});
test('quiz review settings live with page information, while home and overview fields remain reachable',()=>{
  const quiz=setup({title:'Latihan',description:'Info',category:'latihan-soal',settings:{showAnswerReview:true},questions:[{prompt:'Q?',options:['A','B']}]},'latihan-soal/page-1');
  assert.doesNotMatch(quiz.el('visual-editor').innerHTML,/data-review-role|data-path="title"/);quiz.el('workspace-page-info').click();assert.match(quiz.el('visual-editor').innerHTML,/data-review-role/);
  const home=setup({title:'Home',description:'Info',sections:[{heading:'Bagian beranda',content:[{type:'paragraph',text:'Teks'}]}]},'beranda');assert.match(home.el('visual-editor').innerHTML,/Material form/);home.el('workspace-page-info').click();assert.match(home.el('visual-editor').innerHTML,/Home settings/);home.clickSection(0);assert.match(home.el('visual-editor').innerHTML,/Material form/);
  const overview=setup({title:'Materi',description:'Info',category:'materi'},'materi');assert.match(overview.el('visual-editor').innerHTML,/Overview form/);assert.match(overview.el('visual-editor').innerHTML,/data-path="title"/);
});
