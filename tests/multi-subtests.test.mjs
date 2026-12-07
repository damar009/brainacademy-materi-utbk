import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as fs from 'node:fs/promises';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import os from 'node:os';
const catalogSource=await fs.readFile(new URL('../assets/js/catalog.js',import.meta.url),'utf8');
const onlineSource=await fs.readFile(new URL('../assets/js/online.js',import.meta.url),'utf8');
const formatSource=await fs.readFile(new URL('../assets/js/formatting.js',import.meta.url),'utf8');
const siteSource=await fs.readFile(new URL('../assets/js/site.js',import.meta.url),'utf8');
const context={};vm.runInNewContext(catalogSource,context);const catalog=context.learningCatalog;

test('all subtests have separate routes, introduction first, and legacy PU IDs',()=>{
  assert.equal(catalog.subtests.length,7);
  for(const subtest of catalog.subtests){
    for(const category of catalog.categories){
      const id=catalog.pageId(subtest.id,category,'page-21');
      assert.equal(catalog.parse(id).subtest,subtest.id);
      assert.equal(catalog.parse(id).category,category);
    }
    assert.equal(catalog.starter(catalog.pageId(subtest.id,'materi','pengenalan')).title,'Pengenalan Subtes '+subtest.title);
  }
  assert.equal(catalog.pageId('pu','materi','page-1'),'materi/page-1');
  for(const id of ['pk/../beranda','foo/materi/page-1','pk/materi/page-0','pu/materi','pk/latihan-soal/pengenalan'])assert.equal(catalog.parse(id),null);
});

test('online metadata stays public while introduction requires a session; login preserves subtest',async()=>{
  const calls=[];
  const root='https://example.test/site/';
  const location={href:root+'pages/belajar/index.html?subtes=pk&kategori=materi&halaman=pengenalan',search:''};
  const ctx={URL,URLSearchParams,location,window:{},document:{querySelector:()=>({href:root})},localStorage:{getItem:()=>null},fetch:async(url,options)=>{
    calls.push({url:String(url),options});
    return {ok:true,json:async()=>String(url).includes('config.json')?{url:'https://demo.supabase.co',publishableKey:'public'}:[]};
  }};
  vm.runInNewContext(catalogSource+'\n'+onlineSource,ctx);const store=ctx.window.contentStore;await store.ready;
  const rows=await store.summaries('materi','pk');assert.equal(rows[0].id,'pk/materi/pengenalan');
  assert.ok(calls.at(-1).url.includes('subtest_id=pk'));assert.equal(calls.at(-1).options.headers.Authorization,undefined);
  await assert.rejects(store.page('pk/materi/pengenalan'),/Masuk/);
  assert.equal(new URL(store.loginUrl(location.href)).searchParams.get('next'),'pages/belajar/index.html?subtes=pk&kategori=materi&halaman=pengenalan');
});

test('introduction retains the PU profile and renderer uses the selected subtest',()=>{
  const intro=catalog.starter('materi/pengenalan',{generalReasoning:{description:'Profil tersimpan',components:[{title:'Induktif',description:'Mencari pola',questions:10,minutes:10}]}});
  assert.match(JSON.stringify(intro),/Profil tersimpan/);assert.match(JSON.stringify(intro),/10 soal/);
  const ctx={URLSearchParams,location:{search:'?subtes=pk&kategori=materi&halaman=pengenalan'},document:{body:{dataset:{learning:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:x=>x}}};
  vm.runInNewContext(formatSource+'\n'+catalogSource+'\n'+siteSource.replace(/start\(\);\s*$/,''),ctx);
  ctx.intro=catalog.starter('pk/materi/pengenalan');
  const html=vm.runInNewContext('renderMaterial(intro)',ctx);
  assert.match(html,/MODUL PENGETAHUAN KUANTITATIF/);assert.match(html,/subtes=pk&kategori=contoh-soal/);assert.doesNotMatch(html,/MODUL PENALARAN UMUM/);
});

test('local editor saves beyond 20 pages and metadata stays isolated between subtests',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'subtests-test-'));
  try{
    const source=(await fs.readFile(new URL('../server.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replace(/server.listen\([^\n]+\n?/,'');
    const ctx={...fs,...crypto,...path,process:{env:{},cwd:()=>dir},console,http:{createServer:handler=>handler},Buffer,URL};
    ctx.resolve=(...args)=>path.resolve(dir,...args);
    vm.runInNewContext(catalogSource,ctx);
    const handler=await vm.runInNewContext('(async()=>{'+source+';return server})()',ctx);
    const invoke=async(url,{method='GET',body,cookie}={})=>{
      let status,result,headers={};
      const req={url,method,headers:{host:'localhost:3000',origin:'http://localhost:3000',cookie},async *[Symbol.asyncIterator](){if(body)yield Buffer.from(JSON.stringify(body))}};
      await handler(req,{setHeader(key,value){headers[key]=value},writeHead(code,value){status=code;Object.assign(headers,value)},end(value){result=value?JSON.parse(value):null}});
      return {status,result,headers};
    };
    assert.equal((await invoke('/api/pages/pk/materi/page-21')).status,401);
    const login=await invoke('/api/login',{method:'POST',body:{email:'superadmin@example.com',password:'Admin12345!'}});
    assert.equal(login.status,200);const cookie=login.headers['Set-Cookie'].split(';')[0];
    const added=await invoke('/api/admins',{method:'POST',cookie,body:{email:'new-admin@example.test',password:'custom-password-ignored'}});
    assert.equal(added.status,201);
    assert.equal((await invoke('/api/login',{method:'POST',body:{email:'new-admin@example.test',password:'admin123'}})).status,200);
    assert.equal((await invoke('/api/login',{method:'POST',body:{email:'new-admin@example.test',password:'custom-password-ignored'}})).status,401);
    const adminList=await invoke('/api/admins',{cookie});
    assert.ok(Number.isFinite(Date.parse(adminList.result.admins.find(item=>item.email==='new-admin@example.test').created_at)));
    const content={title:'Materi khusus PK',description:'Metadata publik',category:'materi',number:21,sections:[{heading:'Konsep',content:[{type:'paragraph',text:'ISI PRIVAT'}]}]};
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'PUT',cookie,body:content})).status,200);
    const pk=await invoke('/api/summaries?subtest=pk&section=materi');assert.equal(pk.result.length,1);assert.doesNotMatch(JSON.stringify(pk.result),/ISI PRIVAT/);
    assert.equal((await invoke('/api/summaries?subtest=pu&section=materi')).result.length,0);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{cookie})).result.sections[0].content[0].text,'ISI PRIVAT');
    assert.equal((await invoke('/api/pages/pk/materi',{method:'PUT',cookie,body:{title:'Daftar PK',description:'Daftar dinamis'}})).status,200);
  }finally{await fs.rm(dir,{recursive:true,force:true})}
});
