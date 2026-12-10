import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import os from 'node:os';
import {migratePUFolders} from '../scripts/migrate-pu-folders.mjs';
const read=file=>fs.readFile(new URL('../'+file,import.meta.url),'utf8');
const catalogSource=await read('assets/js/catalog.js'),onlineSource=await read('assets/js/online.js');
const ctx={};vm.runInNewContext(catalogSource,ctx);const catalog=ctx.learningCatalog;

test('all seven subtests use prefixed IDs while legacy PU IDs remain valid aliases',()=>{
 for(const category of catalog.categories){
  for(const slot of ['', 'page-1','page-99',...(category==='materi'?['pengenalan']:[])]){
   const legacy=category+(slot?'/'+slot:'');
   assert.equal(catalog.pageId('pu',category,slot),'pu/'+legacy);
   assert.equal(catalog.canonicalId(legacy),'pu/'+legacy);
   assert.equal(catalog.canonicalId('pu/'+legacy),'pu/'+legacy);
   assert.deepEqual({...catalog.parse(legacy)},{...catalog.parse('pu/'+legacy)});
  }
 }
 for(const bad of ['pu/../materi','pu/pu/materi','pu/latihan-soal/pengenalan'])assert.equal(catalog.parse(bad),null);
});

test('canonical PU entry points remain after removal of legacy folders',async()=>{
 for(const category of catalog.categories){
  for(const slot of ['',...Array.from({length:20},(_,i)=>'page-'+(i+1))]){
   const suffix=category+'/'+(slot?slot+'/':'')+'index.html';
   const current=await read('pages/pu/'+suffix);
   await assert.rejects(read('pages/'+suffix),{code:'ENOENT'});
   assert.match(current,slot?/<base href="\.\.\/\.\.\/\.\.\/\.\.\/">/:/<base href="\.\.\/\.\.\/\.\.\/">/);
  }
 }
});

async function isolated(run){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pu-migration-'));try{await run(dir)}finally{await fs.rm(dir,{recursive:true,force:true})}}
test('local migration preserves exact JSON, trash, and both old/new image URLs and can rerun',async()=>{
 await isolated(async dir=>{
  const image='a'.repeat(24)+'.png';
  for(const prefix of ['pages','.data/deleted-pages']){
   const old=path.join(dir,prefix,'materi/page-1');await fs.mkdir(old,{recursive:true});
   await fs.writeFile(path.join(old,'file.json'),'{"title":"Kept","src":"pages/materi/page-1/images/'+image+'"}');
  }
  const assets=path.join(dir,'pages/materi/page-1/images');await fs.mkdir(assets);await fs.writeFile(path.join(assets,image),'image bytes');
  const original=await fs.readFile(path.join(dir,'pages/materi/page-1/file.json'));
  await migratePUFolders(dir);
  assert.deepEqual(await fs.readFile(path.join(dir,'pages/pu/materi/page-1/file.json')),original);
  assert.deepEqual(await fs.readFile(path.join(dir,'.data/deleted-pages/pu/materi/page-1/file.json')),original);
  assert.equal(await fs.readFile(path.join(assets,image),'utf8'),'image bytes');
  assert.equal(await fs.readFile(path.join(dir,'pages/pu/materi/page-1/images',image),'utf8'),'image bytes');
  await assert.rejects(fs.stat(path.join(dir,'pages/materi/page-1/file.json')),{code:'ENOENT'});
  assert.equal((await migratePUFolders(dir)).moved,0);
 });
});
test('local migration refuses conflicting destinations before changing any file',async()=>{
 await isolated(async dir=>{
  for(const [id,text] of [['materi/page-1','old'],['pu/materi/page-1','new'],['contoh-soal/page-1','other']]){
   await fs.mkdir(path.join(dir,'pages',id),{recursive:true});await fs.writeFile(path.join(dir,'pages',id,'file.json'),text);
  }
  await assert.rejects(migratePUFolders(dir),/Konflik/);
  assert.equal(await fs.readFile(path.join(dir,'pages/materi/page-1/file.json'),'utf8'),'old');
  assert.equal(await fs.readFile(path.join(dir,'pages/pu/materi/page-1/file.json'),'utf8'),'new');
  assert.equal(await fs.readFile(path.join(dir,'pages/contoh-soal/page-1/file.json'),'utf8'),'other');
 });
});

test('online aliases read canonical rows, retain image URLs, and never resurrect an archived row',async()=>{
 const records=new Map(),calls=[];const root='https://example.test/project/';
 const c={URL,URLSearchParams,location:{href:root,search:''},window:{},document:{querySelector:()=>({href:root})},localStorage:{getItem:()=>JSON.stringify({access_token:'test',expires_at:9999999999})},fetch:async(url,options={})=>{
  const u=new URL(url);calls.push({u,options});let body;
  if(u.pathname.endsWith('config.json'))body={url:'https://demo.supabase.co',publishableKey:'public'};
  else if(u.pathname==='/auth/v1/user')body={id:'test'};
  else if(u.pathname==='/rest/v1/editors')body=[{role:'admin',status:'active'}];
  else if(u.pathname.endsWith('/rpc/get_page')){const id=JSON.parse(options.body).page_id;body=records.has(id)?[records.get(id)]:records.has(id.replace(/^pu\//,''))?[records.get(id.replace(/^pu\//,''))]:[];}
  else body=records.has(u.searchParams.get('id')?.slice(3))?[records.get(u.searchParams.get('id').slice(3))]:[];
  return {ok:true,json:async()=>body};
 }};
 vm.runInNewContext(catalogSource+'\n'+onlineSource,c);const store=c.window.contentStore;await store.ready;
 const content={title:'Original',images:[{src:'https://demo.supabase.co/storage/v1/object/public/materi-images/materi/page-1/original.png'}]};
 records.set('materi/page-1',{content,deleted_at:null});
 assert.equal((await store.page('pu/materi/page-1')).title,'Original');
 records.set('pu/materi/page-1',{content,deleted_at:null});
 assert.equal((await store.page('materi/page-1')).images[0].src,content.images[0].src);
 records.set('pu/materi/page-1',{content,deleted_at:'2026-12-08'});
 await assert.rejects(store.page('materi/page-1'),/Sampah/);
 await store.save('materi/page-1',content);assert.equal(JSON.parse(calls.at(-1).options.body).page_id,'pu/materi/page-1');
 const target=root+'pages/pu/materi/page-99/index.html#bagian-2';
 assert.equal(new URL(store.loginUrl(target)).searchParams.get('next'),'pages/pu/materi/page-99/index.html#bagian-2');
});

test('local legacy and canonical APIs share the same content, images and trash lifecycle',async()=>{
 await isolated(async dir=>{
  const source=(await read('server.mjs')).replace(/^import .*;\n/gm,'').replace(/server.listen\([^\n]+\n?/,'');
  const c={...fs,...crypto,...path,structuredClone,process:{env:{NALAR_BOOTSTRAP_EMAIL:'owner@example.test',NALAR_BOOTSTRAP_PASSWORD:crypto.randomBytes(24).toString('hex')}},Buffer,URL,console,http:{createServer:handler=>handler}};
  const realDir=await fs.realpath(dir);c.resolve=(...args)=>path.resolve(realDir,...args);vm.createContext(c);vm.runInContext(catalogSource,c);
  const handler=await vm.runInContext('(async()=>{'+source+';sessions.set("test",{userId:accounts[0].id,expires:Date.now()+60000});return server})()',c);
  const invoke=async(url,method='GET',body)=>{let status,data;await handler({url,method,headers:{host:'localhost',origin:'http://localhost',cookie:'nalar_session=test'},async *[Symbol.asyncIterator](){if(body)yield Buffer.from(JSON.stringify(body))}},{setHeader(){},writeHead(code){status=code},end(value){data=Buffer.isBuffer(value)?value:JSON.parse(value)}});return {status,data}};
  const image='a'.repeat(24)+'.png',src='pages/materi/page-1/images/'+image;
  const content={category:'materi',title:'PU',description:'Kept',sections:[{heading:'H',content:[{type:'image',src,alt:'Image'}]}]};
  await fs.mkdir(path.join(dir,'pages/pu/materi/page-1/images'),{recursive:true});await fs.writeFile(path.join(dir,catalog.staticPath(src)),'image bytes');
  assert.equal((await invoke('/api/pages/materi/page-1','PUT',content)).status,200);
  assert.equal((await invoke('/api/pages/pu/materi/page-1')).data.title,'PU');
  assert.deepEqual((await invoke('/pages/materi/page-1/file.json')).data,content);
  assert.equal((await invoke('/'+src)).data.toString(),'image bytes');
  assert.equal((await invoke('/api/summaries?subtest=pu&section=materi')).data[0].id,'pu/materi/page-1');
  assert.equal((await invoke('/api/pages/materi/page-1','DELETE')).status,200);
  assert.equal((await invoke('/api/pages/pu/materi/page-1')).status,404);
  assert.equal((await invoke('/api/trash?subtest=pu&section=materi')).data[0].id,'pu/materi/page-1');
  assert.equal((await invoke('/api/pages/materi/page-1','PATCH',{restore:true})).status,200);
  assert.equal((await invoke('/api/pages/materi/page-1')).data.sections[0].content[0].src,src);
 });
});
