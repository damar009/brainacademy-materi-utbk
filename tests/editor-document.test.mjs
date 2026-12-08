import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const catalog=await readFile(new URL('../assets/js/catalog.js',import.meta.url),'utf8');
const codec=await readFile(new URL('../pages/admin/document.js',import.meta.url),'utf8');
const script=await readFile(new URL('../pages/admin/script.js',import.meta.url),'utf8');
const context={structuredClone};vm.createContext(context);vm.runInContext(catalog+'\n'+codec,context);
const api=context.editorDocument,plain=value=>JSON.parse(JSON.stringify(value));
const page={title:'Materi "Deduktif"',category:'materi',number:7,custom:{number:9},sections:[{heading:'Konsep',navTitle:'Ringkas',navGroup:'Dasar',extra:'tetap',content:[
  {type:'paragraph',text:'Ia berkata "benar". **Premis** $x_1$ dengan \\frac{1}{2}.'},
  {type:'list',style:'number',items:[{text:'Satu'},{text:'Dua'}]},
  {type:'image',src:'pages/pk/materi/page-7/images/0123456789abcdef01234567.png',alt:'Bagan',caption:'Ilustrasi'},
  {type:'list',style:'letter',items:[{text:'Pola',label:'A',details:[{text:'Rincian',label:'Ingat'}]}]},
  {type:'table',headers:['P','Q'],rows:[['1','2']]},
  {type:'definition',label:'Definisi',text:'Hubungan logis.'},
  {type:'formula',text:'\\frac{x_1}{2} + \\sqrt{4}'},
  {type:'paragraph',text:'Blok dengan metadata',metadata:{reviewed:true}},
  {type:'custom-chart',values:[1,2,3]},
]}]};
test('JSON import validates the target category, preserves metadata, and removes only the root number',()=>{
  const normalized=api.prepare('pk/materi/page-7',page);
  assert.equal(Object.hasOwn(normalized,'number'),false);assert.equal(normalized.custom.number,9);assert.equal(normalized.description,'');
  assert.deepEqual(normalized.sections,page.sections);assert.equal(page.number,7);
  assert.throws(()=>api.prepare('pk/latihan-soal/page-7',page),/Kategori/);
  for(const sections of [null,[],[{heading:'X',content:null}],[{heading:'X',content:[{type:'list',items:'bad'}]}],[{heading:'X',content:[{type:'table',headers:['A'],rows:[['1','2']]}]}]])assert.throws(()=>api.prepare('materi/page-1',{...page,sections}));
  assert.throws(()=>api.prepare('materi/page-1',[]),/objek/);
  const question=api.prepare('latihan-soal/page-1',{title:'Latihan',questions:[{prompt:'Berapa?',options:[],answer:null,explanation:null,images:[]}]});
  assert.equal(question.settings.showAnswerReview,false);assert.deepEqual(plain(question.questions[0].options),[]);
});
test('unchanged Markdown round-trips sections without losing images, nested lists, tables, math, or unknown fields',()=>{
  const section=page.sections[0],markdown=api.serialize(section);
  assert.match(markdown,/\[!DEFINITION\]/);assert.match(markdown,/\\frac/);assert.doesNotMatch(markdown,/custom-chart|Rincian|Blok dengan metadata/);
  assert.deepEqual(api.applyMarkdown(section,markdown),section);
  assert.equal(api.editable(section.content[3]),false);assert.equal(api.editable(section.content[7]),false);
});
test('editing Markdown preserves section metadata and all protected blocks in their original order',()=>{
  const section=page.sections[0],markdown=api.serialize(section).replace('Hubungan logis.','Definisi baru.');
  const result=api.applyMarkdown(section,markdown);
  assert.equal(result.navTitle,'Ringkas');assert.equal(result.extra,'tetap');
  assert.equal(result.content.find(b=>b.type==='definition').text,'Definisi baru.');
  assert.deepEqual(plain(result.content.filter(b=>!api.editable(b))),section.content.filter(b=>!api.editable(b)));
  assert.equal(section.content.find(b=>b.type==='definition').text,'Hubungan logis.');
  const empty=api.applyMarkdown({heading:'Bagian',content:[{type:'paragraph',text:'Teks'}]},'');
  assert.deepEqual(plain(empty.content),[{type:'paragraph',text:''}]);
});
test('Markdown parses subheadings, lists, callouts and multiline formula while preserving literal text',()=>{
  const blocks=plain(api.parse('### Konsep\n\n- Satu\n- Dua\n\n> [!NOTE] Ingat\n> Baris 1\n> Baris 2\n\n$$\n\\frac{1}{2}\n$$\n\n\\- tanda biasa'));
  assert.deepEqual(blocks.map(b=>b.type),['subheading','list','note','formula','paragraph']);
  assert.equal(blocks[2].text,'Baris 1\nBaris 2');assert.equal(blocks[3].text,'\\frac{1}{2}');assert.equal(blocks[4].text,'- tanda biasa');
  for(const bad of ['$$\nx+1','|A|B|','```js\nfoo\n```','- induk\n  - anak'])assert.throws(()=>api.parse(bad));
  const section={heading:'Literal',content:[{type:'paragraph',text:'\\- tanda biasa'},{type:'paragraph',text:'Ubah ini'}]};
  const result=api.applyMarkdown(section,api.serialize(section).replace('Ubah ini','Teks baru'));
  assert.equal(result.content[0].text,'\\- tanda biasa');
});
test('the editor move actions reorder sections and blocks without changing their data',()=>{
  const ctx={...context,structuredClone,data:{sections:[{heading:'A',content:[{type:'paragraph',text:'1'},{type:'image',src:'image.png',metadata:'keep'}]},{heading:'B',content:[{type:'paragraph',text:'2'}]}]},render(){},markDirty(){},message(){},confirm:()=>true};
  vm.createContext(ctx);vm.runInContext(script.slice(script.indexOf('function arrayFor('),script.indexOf('let pageLoadVersion=')),ctx);
  const invoke=(action,kind,i,j='')=>ctx.handleAction({dataset:{action,kind,i:String(i),j:String(j)}});
  invoke('down','section',0);assert.equal(ctx.data.sections[0].heading,'B');assert.equal(ctx.data.sections[1].content[1].metadata,'keep');
  invoke('up','section',1);invoke('up','block',0,1);assert.equal(ctx.data.sections[0].content[0].type,'image');
  invoke('down','block',0,0);assert.equal(ctx.data.sections[0].content[1].metadata,'keep');
  invoke('up','section',0);assert.equal(ctx.data.sections[0].heading,'A');
  invoke('duplicate','section',0);assert.equal(ctx.data.sections.length,3);ctx.data.sections[1].content[0].text='Changed';assert.equal(ctx.data.sections[0].content[0].text,'1');
});
