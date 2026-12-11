import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const [script,reader,format,catalog,codec]=await Promise.all(['pages/admin/script.js','assets/js/site.js','assets/js/formatting.js','assets/js/catalog.js','pages/admin/document.js'].map(read));
function context(){
 const c={structuredClone,URLSearchParams,location:{search:'?subtes=pu&kategori=materi&halaman=konsep'},document:{body:{dataset:{learning:'true',editorPreview:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:x=>x}}};
 vm.createContext(c);vm.runInContext(format+'\n'+catalog+'\n'+codec+'\n'+reader,c);return c;
}
const p=(...content)=>({type:'paragraph',content}),t=(text,marks=[])=>({type:'text',text,marks});
const doc={type:'doc',content:[
 p(t('Tebal',[{type:'bold'}]),t(' miring',[{type:'italic'}]),t('2',[{type:'subscript'}]),t('3',[{type:'superscript'}]),{type:'math',attrs:{raw:'$x^2$'}},t(' berwarna',[{type:'textColor',attrs:{color:'blue'}},{type:'highlight',attrs:{color:'yellow'}}])),
 {type:'orderedList',attrs:{type:'I',start:3},content:[{type:'listItem',content:[p(t('Poin utama')),{type:'bulletList',content:[{type:'listItem',content:[p(t('Subpoin'))]}]}]}]},
]};
test('definitions and notes use the paragraph editor and save their formatting without changing type or label',()=>{
 for(const type of ['definition','note']){
  const calls=[],c={data:{sections:[{content:[{type,text:'Lama',label:'Label tetap'}]}]},markDirty(){},render(){},window:{editorFormatting:{field(...args){calls.push(args);return 'rich-editor';}}}};
  vm.createContext(c);vm.runInContext(script.slice(script.indexOf('function field('),script.indexOf('function imageEditor('))+'\n'+script.slice(script.indexOf('function getTarget('),script.indexOf('function arrayFor(')),c);
  assert.equal(c.field('Teks','Lama','sections.0.content.0.text',true),'rich-editor');assert.equal(calls[0][3].paragraph,true);
  const source=context().contentFormat.richSource(doc),snapshot={version:1,source,doc};
  c.applyField({dataset:{path:'sections.0.content.0.text'},value:source,richText:snapshot});
  const block=c.data.sections[0].content[0];assert.equal(block.type,type);assert.equal(block.label,'Label tetap');assert.equal(block.richText,snapshot);
  c.applyField({dataset:{path:'sections.0.content.0.label'},value:'Label baru'});assert.equal(block.richText,snapshot);assert.equal(block.label,'Label baru');
  c.applyField({dataset:{path:'sections.0.content.0.text'},value:'Edit teks biasa'});assert.equal(block.richText,undefined);
 }
});
test('reader renders rich callouts with safe block markup, equations, colors and nested lists',()=>{
 const c=context(),source=c.contentFormat.richSource(doc);
 for(const type of ['definition','note']){
  const block={type,label:'<Label>',text:source,richText:{version:1,source,doc}},html=c.renderMaterialBlock(block);
  assert.match(html,/material-rich-callout/);assert.match(html,/<p><strong>&lt;Label&gt;<\/strong> <strong>Tebal<\/strong>/);
  for(const pattern of [/<em> miring<\/em>/,/<sub>2<\/sub>/,/<sup>3<\/sup>/,/\$x\^2\$/,/data-rich-color="blue"/,/data-rich-highlight="yellow"/,/<ol class="material-list" type="I" start="3">/,/<ul class="material-list">/])assert.match(html,pattern);
  assert.doesNotMatch(html,/<p class="material-definition">|<Label>/);
  const page=c.editorDocument.prepare('pu/materi/konsep',{title:'Konsep',sections:[{heading:'Bagian',content:[block,{type:'paragraph',text:'Biasa'}]}]});
  const updated=c.editorDocument.applyMarkdown(page.sections[0],'Paragraf baru');assert.equal(JSON.stringify(updated.content[0]),JSON.stringify(block));
 }
});
test('legacy callouts keep their inline rendering and stale metadata never overrides current text',()=>{
 const c=context();
 for(const type of ['definition','note']){
  const block={type,label:'Ingat',text:'**Teks lama**'},legacy=c.renderMaterialBlock(block);
  assert.match(legacy,/<strong>Ingat<\/strong> <strong>Teks lama<\/strong>/);assert.doesNotMatch(legacy,/material-rich-callout/);
  assert.equal(c.renderMaterialBlock({...block,richText:{version:1,source:'Usang',doc}}),legacy);
 }
});
