import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const [catalogSource,onlineSource,readerSource,formatSource,codecSource]=await Promise.all(['assets/js/catalog.js','assets/js/online.js','assets/js/site.js','assets/js/formatting.js','pages/admin/document.js'].map(read));
const ctx={structuredClone};vm.runInNewContext(catalogSource+'\n'+codecSource,ctx);
const rows=[{id:'pk/materi/z',title:'Zeta'},{id:'pk/materi/pengenalan',title:'Pengenalan'},{id:'pk/materi/a',title:'Aljabar'}];
test('saved page order ignores deleted IDs, duplicates and invalid metadata, with stable fallback for new pages',()=>{
 const order=ctx.learningCatalog.orderPages;
 assert.deepEqual(Array.from(order(rows),x=>x.title),['Pengenalan','Aljabar','Zeta']);
 assert.deepEqual(Array.from(order(rows,['pk/materi/z','deleted','pk/materi/z','pk/materi/pengenalan']),x=>x.title),['Zeta','Pengenalan','Aljabar']);
 assert.deepEqual(Array.from(order(rows,{bad:true}),x=>x.title),['Pengenalan','Aljabar','Zeta']);
 assert.equal(rows[0].title,'Zeta');
 const page={title:'Materi',description:'Kategori',pageOrder:['pk/materi/z','pk/materi/a']};
 assert.deepEqual(ctx.editorDocument.prepare('pk/materi',page),page);
});
test('online summaries read the public category order independently for every subtest and category',async()=>{
 const calls=[],saved=new Map();
 const context={URL,URLSearchParams,location:{href:'https://example.test/',search:''},window:{},document:{querySelector:()=>({href:'https://example.test/'})},localStorage:{getItem:()=>null},fetch:async(url,options={})=>{
  const address=String(url);calls.push({address,options});
  let data;
  if(address.includes('config.json'))data={url:'https://demo.supabase.co',publishableKey:'public'};
  else if(address.includes('page_summaries')){const params=new URL(address).searchParams,base=params.get('subtest_id')+'/'+params.get('section_id');data=[{id:base+'/a',title:'A'},{id:base+'/z',title:'Z'}];}
  else if(address.includes('get_page')){const {page_id}=JSON.parse(options.body);data=[{id:page_id,content:{title:'Overview',pageOrder:saved.get(page_id)}}];}
  return {ok:true,json:async()=>data};
 }};
 vm.runInNewContext(catalogSource+'\n'+onlineSource,context);const store=context.window.contentStore;
 for(const category of ['materi','contoh-soal','latihan-soal']){
  const base='pk/'+category;saved.set(base,[base+'/z',base+'/a']);
  assert.deepEqual(Array.from(await store.summaries(category,'pk'),row=>row.title).slice(0,2),['Z','A']);
  assert.equal((await store.summaries(category,'pu'))[0].title,category==='materi'?'Pengenalan Subtes Penalaran Umum':'A');
 }
 assert.ok(calls.every(call=>!call.options.headers?.Authorization));
});
test('reader has a single page title below compact branding and an inaccessible, closed TOC by default',()=>{
 const context={URLSearchParams,location:{search:'?subtes=pk&kategori=materi&halaman=aljabar'},document:{body:{dataset:{learning:'true',editorPreview:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:x=>x}}};
 vm.runInNewContext(catalogSource+'\n'+formatSource+'\n'+readerSource,context);
 context.page={title:'Aljabar',description:'Pelajari konsep',sections:[{heading:'Satu',content:[{type:'paragraph',text:'Isi'}]}]};
 const html=vm.runInNewContext('renderMaterial(page)',context);
 assert.equal((html.match(/<h1>/g)||[]).length,1);assert.match(html,/<h1>Aljabar<\/h1>/);assert.doesNotMatch(html,/Mulai belajar|hero__subtitle/);
 assert.match(html,/aria-expanded="false" aria-controls="material-toc"/);assert.match(html,/id="material-toc" inert aria-hidden="true"/);
});

test('editor category reads and order writes authenticate, while visitors read the saved order publicly',async()=>{
 const calls=[],hub={title:'Materi PK',description:'Deskripsi tetap',custom:{preserved:true}},base='pk/materi';
 const context={URL,URLSearchParams,location:{href:'https://example.test/',search:''},window:{},document:{querySelector:()=>({href:'https://example.test/'})},localStorage:{getItem:()=>JSON.stringify({access_token:'editor-token',expires_at:9999999999})},fetch:async(url,options={})=>{
  const address=String(url);calls.push({address,options});let data;
  if(address.includes('config.json'))data={url:'https://demo.supabase.co',publishableKey:'public'};
  else if(address.endsWith('/auth/v1/user'))data={id:'editor'};
  else if(address.includes('/editors?'))data=[{role:'teacher_admin',status:'active'}];
  else if(address.includes('get_page')){
   const input=JSON.parse(options.body);if(input.for_edit)assert.equal(options.headers.Authorization,'Bearer editor-token');else assert.equal(options.headers.Authorization,undefined);
   data=[{id:base,content:structuredClone(hub)}];
  }else if(address.includes('save_page')){assert.equal(options.headers.Authorization,'Bearer editor-token');Object.assign(hub,JSON.parse(options.body).page_content);data=base;}
  else if(address.includes('page_summaries'))data=[{id:base+'/a',title:'A'},{id:base+'/z',title:'Z'}];
  return {ok:true,json:async()=>data};
 }};
 vm.runInNewContext(catalogSource+'\n'+onlineSource,context);const store=context.window.contentStore;
 const editing=await store.page(base,{editing:true});await store.save(base,{...editing,pageOrder:[base+'/z',base+'/a']});
 assert.deepEqual(hub.custom,{preserved:true});assert.equal(hub.description,'Deskripsi tetap');
 assert.deepEqual(Array.from(await store.summaries('materi','pk'),row=>row.title).slice(0,2),['Z','A']);
});
