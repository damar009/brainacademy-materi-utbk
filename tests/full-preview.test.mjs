import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const [catalog,codec,reader,format,bridge,runtime]=await Promise.all(['assets/js/catalog.js','pages/admin/document.js','assets/js/site.js','assets/js/formatting.js','pages/admin/full-preview.js','pages/admin/preview-runtime.js'].map(read));
const fixture={title:'Pratinjau lengkap',category:'materi',description:'Tidak disimpan.',number:12,custom:{keep:true},sections:[{heading:'Awal',navTitle:'Pembuka',navGroup:'Bab A',metadata:{keep:true},content:[{type:'paragraph',text:'Teks awal **tebal**.'},{type:'table',headers:['P','Q'],rows:[['1','2']]},{type:'image',src:'pages/pk/materi/page-12/images/0123456789abcdef01234567.png',alt:'Bagan',caption:'Gambar khusus'},{type:'list',style:'letter',items:[{text:'Butir',label:'A',details:[{text:'Rincian tetap'}]}]},{type:'custom',metadata:{keep:true},text:'Khusus'}]},{heading:'Terakhir',content:[{type:'formula',text:'\\frac{1}{2}'},{type:'definition',label:'Definisi',text:'Teks definisi'}]}]};
const plain=x=>JSON.parse(JSON.stringify(x));
test('previewing pending Markdown or JSON uses independent snapshots and preserves special content',()=>{
  const ctx={structuredClone};vm.createContext(ctx);vm.runInContext(catalog+'\n'+codec,ctx);
  const before=JSON.stringify(fixture),api=ctx.editorDocument;
  const preview=api.previewSnapshot('pk/materi/page-12',fixture,{sectionIndex:0,markdown:'Paragraf **baru**.'});
  assert.equal(preview.sections[0].content[0].text,'Paragraf **baru**.');
  assert.deepEqual(plain(preview.sections[0].content.slice(1)),fixture.sections[0].content.slice(1));
  assert.deepEqual(preview.sections[0].metadata,fixture.sections[0].metadata);assert.deepEqual(preview.custom,fixture.custom);
  assert.equal(JSON.stringify(fixture),before);assert.equal(fixture.number,12);
  preview.sections[0].content[1].rows[0][0]='Changed';assert.equal(fixture.sections[0].content[1].rows[0][0],'1');
  const pending={...fixture,title:'Judul belum disimpan'};
  assert.equal(api.previewSnapshot('pk/materi/page-12',fixture,{json:JSON.stringify(pending)}).title,pending.title);
  assert.throws(()=>api.previewSnapshot('pk/materi/page-12',fixture,{json:'{'}));
  assert.throws(()=>api.previewSnapshot('pk/materi/page-12',fixture,{markdown:'$$\nx'}));
  assert.equal(JSON.stringify(fixture),before);
});
function readerContext(search){
  const ctx={URLSearchParams,location:{search},document:{body:{dataset:{learning:'true',editorPreview:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:x=>x}},fetch:()=>{throw Error('Preview must not fetch account or page data')}};
  vm.createContext(ctx);vm.runInContext(format+'\n'+catalog+'\n'+reader,ctx);return ctx;
}
test('full preview shares the reader renderer, includes all sections, and never starts the live data loader',()=>{
  const ctx=readerContext('?subtes=pk&kategori=materi&halaman=page-12');
  const before=JSON.stringify(fixture),html=ctx.learningPageRenderer.render(fixture);
  for(const text of ['Awal','Terakhir','Rincian tetap','Gambar khusus','Teks definisi','material-table','material-formula','Daftar isi'])assert.ok(html.includes(text),text);
  assert.equal(JSON.stringify(fixture),before);
  const attack=structuredClone(fixture);attack.sections[0].content[0].text='<script>alert(1)</script>';
  assert.match(ctx.learningPageRenderer.render(attack),/&lt;script&gt;/);
  const examples=readerContext('?subtes=pk&kategori=contoh-soal&halaman=page-3');
  const result=examples.learningPageRenderer.render({title:'Contoh',description:'',questions:[{prompt:'Pertama',options:['A','B'],answer:'A',explanation:'Penjelasan'},{prompt:'Terakhir',options:[]}]});
  assert.match(result,/Pertama/);assert.match(result,/Terakhir/);
  const home=readerContext('?kategori=beranda');assert.match(home.learningPageRenderer.render({title:'Beranda',description:'Profil',framework:{},testGroups:[]}),/Profil/);
});
function bridgeHarness(){
  const listeners={},sent=[],elements=new Map(),trigger={isConnected:true,focus(){}};
  const el=id=>{if(!elements.has(id))elements.set(id,{open:false,textContent:'',style:{},dataset:{},clientWidth:1000,clientHeight:640,setAttribute(key,value){this[key]=String(value)},addEventListener(type,handler){this[type]=handler},showModal(){this.open=true},close(){this.open=false;this.closeEvent?.()}});return elements.get(id)};
  const dialog=el('full-page-preview');dialog.addEventListener=(type,handler)=>{dialog[type==='close'?'closeEvent':type]=handler};
  const frame=el('full-preview-frame');frame.contentWindow={postMessage:(data,origin)=>sent.push({data,origin})};
  const buttons=['desktop','mobile'].map(value=>{const button=el('viewport-'+value);button.dataset.previewViewport=value;return button});
  const ctx={structuredClone,URL,location:{origin:'https://example.test'},document:{baseURI:'https://example.test/site/',getElementById:el,querySelectorAll:()=>buttons,activeElement:trigger,documentElement:{classList:{add(){},remove(){}}}},window:{addEventListener:(type,handler)=>listeners[type]=handler,contentStore:{imageUrl:x=>x,summaries:async()=>[]}}};
  vm.createContext(ctx);vm.runInContext(catalog+'\n'+bridge,ctx);
  return {ctx,el,frame,dialog,listeners,sent};
}
test('preview bridge sends only a snapshot to its own frame and rejects unrelated or stale messages',async()=>{
  const {ctx,frame,listeners,sent}=bridgeHarness();
  const before=JSON.stringify(fixture);await ctx.editorFullPreview.open('pk/materi/page-12',fixture);
  assert.equal(sent.length,0);
  const request=new URL(frame.src).searchParams.get('request');
  const message={source:frame.contentWindow,origin:'https://example.test',data:{type:'brainacademy-preview-ready',request}};
  listeners.message({...message,origin:'https://other.test'});listeners.message({...message,source:{}});assert.equal(sent.length,0);
  listeners.message(message);assert.equal(sent.length,1);assert.equal(sent[0].origin,'https://example.test');
  assert.deepEqual(plain(sent[0].data.content),fixture);assert.equal(JSON.stringify(fixture),before);
  assert.deepEqual(Object.keys(sent[0].data).sort(),['content','id','images','request','type']);
  ctx.editorFullPreview.close();assert.equal(frame.src,'about:blank');listeners.message(message);assert.equal(sent.length,1);
});
test('Desktop and Mobile resize the same frame without resending content, navigating or mutating JSON',async()=>{
  const {ctx,el,frame,listeners,sent}=bridgeHarness();
  const before=JSON.stringify(fixture);await ctx.editorFullPreview.open('pk/materi/page-12',fixture);
  const src=frame.src,frameWindow=frame.contentWindow;
  const request=new URL(src).searchParams.get('request');
  listeners.message({source:frameWindow,origin:'https://example.test',data:{type:'brainacademy-preview-ready',request}});
  assert.equal(frame.style.width,'1280px');assert.equal(el('full-preview-size').textContent,'1280 px');
  assert.equal(el('viewport-desktop')['aria-pressed'],'true');assert.ok(parseFloat(el('full-preview-canvas').style.width)<1280);
  el('viewport-mobile').click();
  assert.equal(frame.style.width,'390px');assert.equal(el('full-preview-size').textContent,'390 px');
  assert.equal(el('viewport-mobile')['aria-pressed'],'true');assert.equal(el('viewport-desktop')['aria-pressed'],'false');
  el('full-preview-stage').clientWidth=350;listeners.resize();
  assert.equal(frame.style.width,'390px');assert.ok(parseFloat(el('full-preview-canvas').style.width)<=326);
  el('viewport-desktop').click();assert.equal(frame.style.width,'1280px');
  assert.equal(frame.src,src);assert.equal(frame.contentWindow,frameWindow);assert.equal(sent.length,1);
  assert.equal(JSON.stringify(fixture),before);assert.deepEqual(plain(sent[0].data.content),fixture);
});
test('preview runtime accepts only matching messages from its parent and renders an isolated copy',async()=>{
  const listeners={},reports=[],parent={postMessage:message=>reports.push(message)},app={innerHTML:''};let rendered;
  const ctx={structuredClone,URLSearchParams,location:{search:'?request=1',origin:'https://example.test'},current:'materi',subtestId:'pk',slot:'page-12',app,document:{addEventListener:(type,handler)=>listeners[type]=handler,querySelectorAll:()=>[],getElementById:()=>null},window:{parent,addEventListener:(type,handler)=>listeners[type]=handler},contentFormat:{renderMath:async()=>{}},learningPageRenderer:{render:content=>{rendered=content;content.title='Only the clone changes';return '<main>Full page</main>'},initialize(){}},catalog:{pageId:()=> 'pk/materi/page-12'}};
  vm.createContext(ctx);vm.runInContext(runtime,ctx);
  const payload={source:parent,origin:'https://example.test',data:{type:'brainacademy-preview-content',request:'1',id:'pk/materi/page-12',content:fixture,images:{}}};
  await listeners.message({...payload,origin:'https://other.test'});assert.equal(rendered,undefined);
  await listeners.message({...payload,source:{}});assert.equal(rendered,undefined);
  await listeners.message(payload);assert.equal(app.innerHTML,'<main>Full page</main>');assert.equal(fixture.title,'Pratinjau lengkap');assert.notEqual(rendered,fixture);
  assert.equal(reports.at(-1).type,'brainacademy-preview-rendered');
});

test('legacy homepage information becomes editable material sections without losing existing blocks',()=>{
  const ctx={structuredClone};vm.createContext(ctx);vm.runInContext(catalog+'\n'+codec,ctx);
  const legacy={title:'Beranda',description:'Ringkasan',framework:{description:'Teks kerangka',durationMinutes:195,groups:['TPS']},homeCopy:{overviewTitle:'Gambaran tes'},testGroups:[{title:'TPS',description:'Kemampuan berpikir',subtests:[{title:'Penalaran Umum',questions:30,minutes:30}]}],sections:[{heading:'Bagian tambahan',content:[{type:'paragraph',text:'Dipertahankan'}]}]};
  const before=JSON.stringify(legacy),sections=ctx.learningCatalog.homeSections(legacy);
  assert.equal(JSON.stringify(legacy),before);assert.equal(sections.length,3);
  assert.equal(sections[0].content[0].text,'Teks kerangka');
  assert.deepEqual(plain(sections[1].content[1].rows),[['Penalaran Umum','30 soal','30 menit']]);
  assert.equal(sections[2].content[0].text,'Dipertahankan');
  sections[0].content[0].text='Informasi baru';
  const draft={...legacy,homeContentVersion:1,sections};
  assert.equal(ctx.editorDocument.prepare('beranda',draft).sections[0].content[0].text,'Informasi baru');
  assert.equal(ctx.learningCatalog.homeSections(draft).length,3);
  const html=readerContext('?kategori=beranda').learningPageRenderer.render(draft);
  assert.match(html,/Informasi baru/);assert.match(html,/Dipertahankan/);assert.doesNotMatch(html,/Teks kerangka/);
  assert.doesNotMatch(html,/class="home-map"/);assert.match(html,/id="peta-tes"/);
});
