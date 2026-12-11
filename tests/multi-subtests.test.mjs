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
  assert.equal(catalog.pageId('pu','materi','page-1'),'pu/materi/page-1');
  for(const id of ['pk/../beranda','foo/materi/page-1','pk/materi/page-0','pk/latihan-soal/pengenalan'])assert.equal(catalog.parse(id),null);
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
  assert.ok(calls.some(call=>call.url.includes('subtest_id=pk')));assert.ok(calls.every(call=>call.options?.headers?.Authorization===undefined));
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
    const bootstrap={NALAR_BOOTSTRAP_EMAIL:'owner@example.test',NALAR_BOOTSTRAP_PASSWORD:crypto.randomBytes(24).toString('base64url')};
    const ctx={...fs,...crypto,...path,process:{env:bootstrap,cwd:()=>dir},console,http:{createServer:handler=>handler},Buffer,URL};
    ctx.resolve=(...args)=>path.resolve(dir,...args);
    vm.runInNewContext(catalogSource,ctx);
    const handler=await vm.runInNewContext('(async()=>{'+source+';return server})()',ctx);
    const invoke=async(url,{method='GET',body,raw,cookie}={})=>{
      let status,result,headers={};
      const req={url,method,headers:{host:'localhost:3000',origin:'http://localhost:3000',cookie},async *[Symbol.asyncIterator](){if(raw)yield raw;else if(body)yield Buffer.from(JSON.stringify(body))}};
      await handler(req,{setHeader(key,value){headers[key]=value},writeHead(code,value){status=code;Object.assign(headers,value)},end(value){result=value?JSON.parse(value):null}});
      return {status,result,headers};
    };
    assert.equal((await invoke('/api/pages/pk/materi/page-21')).status,401);
    const login=await invoke('/api/login',{method:'POST',body:{email:bootstrap.NALAR_BOOTSTRAP_EMAIL,password:bootstrap.NALAR_BOOTSTRAP_PASSWORD}});
    assert.equal(login.status,200);const cookie=login.headers['Set-Cookie'].split(';')[0];
    const added=await invoke('/api/admins',{method:'POST',cookie,body:{email:'new-admin@example.test',password:'custom-password-ignored'}});
    assert.equal(added.status,201);
    assert.equal((await invoke('/api/login',{method:'POST',body:{email:'new-admin@example.test',password:'admin123'}})).status,200);
    assert.equal((await invoke('/api/login',{method:'POST',body:{email:'new-admin@example.test',password:'custom-password-ignored'}})).status,401);
    const adminList=await invoke('/api/admins',{cookie});
    assert.ok(Number.isFinite(Date.parse(adminList.result.admins.find(item=>item.email==='new-admin@example.test').created_at)));
    const content={title:'Materi khusus PK',description:'Metadata publik',category:'materi',number:21,sections:[{heading:'Konsep',content:[{type:'paragraph',text:'ISI PRIVAT'}]}]};
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM5kAAAAASUVORK5CYII=','base64');
    assert.equal((await invoke('/api/uploads/pk/materi/page-21',{method:'POST',raw:png})).status,401);
    const uploaded=await invoke('/api/uploads/pk/materi/page-21',{method:'POST',cookie,raw:png});
    assert.equal(uploaded.status,201);assert.match(uploaded.result.src,/^pages\/pk\/materi\/page-21\/images\/[a-f0-9]{24}\.png$/);
    assert.deepEqual(await fs.readFile(path.join(dir,uploaded.result.src)),png);
    assert.equal((await invoke('/api/uploads/pk/materi/page-21',{method:'POST',cookie,raw:Buffer.from('not an image fixture')})).status,400);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'PUT',cookie,body:content})).status,200);
    const pk=await invoke('/api/summaries?subtest=pk&section=materi');assert.equal(pk.result.length,1);assert.doesNotMatch(JSON.stringify(pk.result),/ISI PRIVAT/);
    assert.equal((await invoke('/api/summaries?subtest=pu&section=materi')).result.length,0);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{cookie})).result.sections[0].content[0].text,'ISI PRIVAT');
    assert.equal((await invoke('/api/pages/pk/materi',{method:'PUT',cookie,body:{title:'Daftar PK',description:'Daftar dinamis',pageOrder:['pk/materi/page-21','pk/materi/lain']}})).status,200);
    assert.equal(Object.hasOwn((await invoke('/api/pages/pk/materi/page-21',{cookie})).result,'number'),false);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'DELETE'})).status,401);
    for(const id of ['beranda','pk/materi','pk/materi/pengenalan'])assert.equal((await invoke('/api/pages/'+id,{method:'DELETE',cookie})).status,403);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'DELETE',cookie})).status,200);
    assert.equal((await invoke('/api/summaries?subtest=pk&section=materi')).result.length,0);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{cookie})).status,404);
    assert.deepEqual((await invoke('/api/pages/pk/materi',{cookie})).result.pageOrder,['pk/materi/lain']);
    assert.equal((await invoke('/api/trash?subtest=pk&section=materi',{cookie})).result.length,0);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'PATCH',cookie,body:{restore:true}})).status,404);
    // Seed an archive from the retired workflow to verify recovery compatibility.
    await fs.mkdir(path.join(dir,'.data/deleted-pages/pk/materi/page-21'),{recursive:true});
    await fs.writeFile(path.join(dir,'.data/deleted-pages/pk/materi/page-21/file.json'),JSON.stringify(content));
    const trash=await invoke('/api/trash?subtest=pk&section=materi',{cookie});
    assert.equal(trash.status,200);assert.equal(trash.result[0].id,'pk/materi/page-21');
    assert.equal((await invoke('/api/trash?subtest=ppu&section=materi',{cookie})).result.length,0);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'PUT',cookie,body:content})).status,409);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'PATCH',cookie,body:{restore:true}})).status,200);
    assert.equal((await invoke('/api/summaries?subtest=pk&section=materi')).result.length,1);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{cookie})).result.sections[0].content[0].text,'ISI PRIVAT');
    assert.equal((await invoke('/api/trash?subtest=pk&section=materi',{cookie})).result.length,0);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'POST',body:{action:'purge'}})).status,401);
    for(const id of ['beranda','pk/materi','pk/materi/pengenalan'])assert.equal((await invoke('/api/pages/'+id,{method:'POST',cookie,body:{action:'purge'}})).status,403);
    const images=path.join(dir,'pages/pk/materi/page-21/images');await fs.mkdir(images,{recursive:true});await fs.writeFile(path.join(images,'shared.png'),'shared fixture');
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'POST',cookie,body:{action:'invalid'}})).status,400);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'POST',cookie,body:{action:'purge'}})).status,200);
    assert.equal((await invoke('/api/trash?subtest=pk&section=materi',{cookie})).result.length,0);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'PATCH',cookie,body:{restore:true}})).status,404);
    assert.equal((await invoke('/api/pages/pk/materi/page-21',{method:'GET',cookie})).status,404);
    assert.equal(await fs.readFile(path.join(images,'shared.png'),'utf8'),'shared fixture');

  }finally{await fs.rm(dir,{recursive:true,force:true})}
});


test('removing root number preserves routes, nested numbers, and all three content renderers',()=>{
  const legacy={title:'Judul',number:87,category:'materi',nested:{number:4},answer:2};
  const clean=catalog.cleanContent(legacy);
  assert.equal(Object.hasOwn(clean,'number'),false);assert.equal(clean.nested.number,4);assert.equal(clean.answer,2);
  assert.equal(legacy.number,87);
  for(const id of ['beranda','materi','materi/pengenalan','pk/materi/pengenalan','unknown/materi/page-1'])assert.equal(catalog.canRemovePage(id),false);
  for(const category of catalog.categories){
    const id=catalog.pageId('pk',category,'page-87');assert.equal(catalog.canRemovePage(id),true);
    const ctx={URLSearchParams,location:{search:`?subtes=pk&kategori=${category}&halaman=page-87`},document:{body:{dataset:{learning:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:x=>x}}};
    vm.runInNewContext(formatSource+'\n'+catalogSource+'\n'+siteSource.replace(/start\(\);\s*$/,''),ctx);
    ctx.content={title:'Tanpa field nomor',description:'Deskripsi',category,sections:[{heading:'Konsep',content:[{type:'list',style:'number',items:[{text:'Satu'},{text:'Dua'}]}]}],questions:[{prompt:'Berapa?',options:['Satu','Dua'],answer:'B',explanation:'Dua'}],settings:{showAnswerReview:true}};
    const render=category==='materi'?'renderMaterial':category==='contoh-soal'?'renderExample':'renderPractice';
    const html=vm.runInNewContext(render+'(content)',ctx);
    assert.match(html,/Tanpa field nomor/);assert.match(html,/subtes=pk/);
    assert.equal(catalog.parse(id).slot,'page-87');
  }
});

test('online trash obeys role boundaries, protects system pages, and keeps archived content unavailable',async()=>{
  for(const [role,status] of [['superadmin','active'],['admin','active'],['teacher_admin','active'],['teacher','active'],['user','active'],['admin','pending']]){
    const calls=[];
    const ctx={URL,URLSearchParams,location:{href:'https://example.test/site/',search:''},window:{},document:{querySelector:()=>({href:'https://example.test/site/'})},localStorage:{getItem:()=>JSON.stringify({access_token:'fixture-only',expires_at:Date.now()/1000+3600})},fetch:async(url,options={})=>{
      const path=String(url);calls.push({url:path,options});let body;
      if(path.includes('config.json'))body={url:'https://demo.supabase.co',publishableKey:'public'};
      else if(path.includes('/auth/v1/user'))body={id:'fixture-user'};
      else if(path.includes('/rest/v1/editors'))body=[{role,status}];
      else if(options.method==='PATCH')body=[{id:'pk/materi/page-87'}];
      else if(path.includes('/rpc/get_page'))body=[{content:{title:'Archived',number:87},deleted_at:'2026-01-01T00:00:00Z'}];
      else body=[];
      return {ok:true,json:async()=>body};
    }};
    vm.runInNewContext(catalogSource+'\n'+onlineSource,ctx);const store=ctx.window.contentStore;await store.ready;
    for(const id of ['beranda','pk/materi','pk/materi/pengenalan']){await assert.rejects(store.remove(id),/Halaman sistem/);await assert.rejects(store.purge(id),/Halaman sistem/);}
    const allowed=status==='active'&&['superadmin','admin','teacher_admin'].includes(role);
    if(allowed){
      await store.remove('pk/materi/page-87');assert.match(calls.at(-1).url,/rpc\/purge_page$/);assert.equal(JSON.parse(calls.at(-1).options.body).page_id,'pk/materi/page-87');assert.equal(calls.some(call=>call.options.method==='PATCH'),false);
      await store.restore('pk/materi/page-87');assert.equal(JSON.parse(calls.at(-1).options.body).deleted_at,null);
      await store.trash('materi','pk');assert.match(calls.at(-1).url,/deleted_at=not.is.null/);
      await store.purge('pk/materi/page-87');assert.match(calls.at(-1).url,/rpc\/purge_page$/);assert.equal(JSON.parse(calls.at(-1).options.body).page_id,'pk/materi/page-87');
      await store.save('pk/materi/page-88',{title:'Saved',number:88});
      assert.equal(Object.hasOwn(JSON.parse(calls.at(-1).options.body).page_content,'number'),false);
    }else{
      await assert.rejects(store.remove('pk/materi/page-87'),/tidak dapat/);
      await assert.rejects(store.restore('pk/materi/page-87'),/tidak dapat/);
      await assert.rejects(store.trash('materi','pk'),/tidak dapat/);
      await assert.rejects(store.purge('pk/materi/page-87'),/tidak dapat/);
      assert.equal(calls.some(call=>call.options.method==='PATCH'),false);
    }
    await assert.rejects(store.page('pk/materi/page-87'),/Sampah/);
  }
});
