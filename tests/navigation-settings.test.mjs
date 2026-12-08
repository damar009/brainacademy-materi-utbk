import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as fs from 'node:fs/promises';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import os from 'node:os';

const read=name=>fs.readFile(new URL('../'+name,import.meta.url),'utf8');
const [catalogSource,onlineSource,siteSource,formatSource]=await Promise.all(['assets/js/catalog.js','assets/js/online.js','assets/js/site.js','assets/js/formatting.js'].map(read));

function reader({subtest='pu',category='latihan-soal',slot='page-1'}={}){
  const layers=[];
  const context={URLSearchParams,encodeURIComponent,location:{search:`?subtes=${subtest}&kategori=${category}&halaman=${slot}`},document:{body:{dataset:{learning:'true'}},getElementById:()=>({appendChild:layer=>layers.push(layer)}),createElement:()=>({style:{},setAttribute(){}})},window:{contentStore:{imageUrl:()=>''}}};
  vm.createContext(context);vm.runInContext(catalogSource+'\n'+formatSource+'\n'+siteSource.replace(/start\(\);\s*$/,''),context);
  return {context,layers,run:code=>vm.runInContext(code,context)};
}

test('hidden tabs disappear from navigation while direct content still renders',()=>{
  const r=reader({subtest:'pk'});
  r.run(`navigationVisibility={'materi':false,'contoh-soal':true,'latihan-soal':false}`);
  const nav=r.run('navigation()');
  assert.doesNotMatch(nav,/kategori=materi|kategori=latihan-soal/);
  assert.match(nav,/subtes=pk&kategori=contoh-soal/);
  r.context.content={title:'Konten tetap ada',description:'**Deskripsi**',questions:[{prompt:'Q?',options:[]}]};
  assert.match(r.run('renderPractice(content)'),/Konten tetap ada/);
  r.run(`navigationVisibility={'materi':false,'contoh-soal':false,'latihan-soal':false}`);
  assert.match(r.run('navigation()'),/>Beranda<|Pilih subtes/);
});

test('watermarks are absent for content editors and preserved for teacher and user',()=>{
  for(const role of ['superadmin','admin','teacher_admin','teacher','user']){
    const r=reader();r.context.account={editorRole:role,editorStatus:'active',email:'learner@example.test',fullName:'Nama Lengkap'};
    r.run('mountWatermark(account)');
    assert.equal(r.layers.length,['teacher','user'].includes(role)?1:0,role);
    if(r.layers.length){const svg=decodeURIComponent(r.layers[0].style.backgroundImage);assert.match(svg,/learner@example.test/);assert.equal(svg.includes('Nama Lengkap'),role==='user')}
  }
  const hub=reader({slot:''});hub.context.account={editorRole:'user',editorStatus:'active',email:'user@example.test'};hub.run('mountWatermark(account)');assert.equal(hub.layers.length,0);
});

function online(role='admin',status='active'){
  const calls=[];
  const ctx={URL,URLSearchParams,location:{href:'https://example.test/project/',search:''},window:{},document:{querySelector:()=>({href:'https://example.test/project/'})},localStorage:{getItem:()=>JSON.stringify({access_token:'token',expires_at:9999999999})},fetch:async(url,options={})=>{
    const address=String(url);calls.push({address,options});
    return {ok:true,json:async()=>address.includes('config.json')?{url:'https://demo.supabase.co',publishableKey:'public'}:address.includes('/auth/v1/user')?{id:'account'}:address.includes('/editors?')?[{role,status}]:address.includes('subtest_navigation')&&options.method!=='POST'?[{materi:false,contoh_soal:true,latihan_soal:false}]:null};
  }};
  vm.runInNewContext(catalogSource+'\n'+onlineSource,ctx);
  return {store:ctx.window.contentStore,calls};
}

test('online visibility uses one subtest and only active admin/superadmin can save',async()=>{
  const visibility={'materi':false,'contoh-soal':true,'latihan-soal':false};
  for(const [role,status] of [['superadmin','active'],['admin','active'],['teacher_admin','active'],['teacher','active'],['user','active'],['admin','pending']]){
    const {store,calls}=online(role,status);await store.ready;
    assert.deepEqual({...await store.navigation('pk')},visibility);
    assert.match(calls.at(-1).address,/subtest=eq.pk/);
    assert.equal(calls.at(-1).options.headers.Authorization,undefined);
    const allowed=status==='active'&&['admin','superadmin'].includes(role);
    if(allowed){
      await store.navigation('pk',visibility);
      const saved=calls.at(-1);assert.equal(saved.options.headers.Authorization,'Bearer token');
      assert.deepEqual(JSON.parse(saved.options.body),{subtest:'pk',materi:false,contoh_soal:true,latihan_soal:false});
    }else await assert.rejects(store.navigation('pk',visibility),/Hanya admin dan superadmin/);
    assert.equal(calls.filter(call=>call.options.method==='POST').length,allowed?1:0);
    await assert.rejects(store.navigation('invalid',visibility),/Subtes/);
    await assert.rejects(store.navigation('pk',{'materi':'false'}),/tidak valid/);
  }
});

test('local navigation API enforces roles and persists independent subtest settings',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'navigation-test-'));
  try{
    const source=(await read('server.mjs')).replace(/^import .*;\n/gm,'').replace(/server.listen\([^\n]+\n?/,'');
    const bootstrap={NALAR_BOOTSTRAP_EMAIL:'owner@example.test',NALAR_BOOTSTRAP_PASSWORD:crypto.randomBytes(24).toString('base64url')};
    const ctx={...fs,...crypto,...path,process:{env:bootstrap,cwd:()=>dir},console,http:{createServer:handler=>handler},Buffer,URL};
    ctx.resolve=(...args)=>path.resolve(dir,...args);vm.runInNewContext(catalogSource,ctx);
    const server=await vm.runInNewContext('(async()=>{'+source+';return {handler:server,accounts,sessions}})()',ctx);
    const invoke=async(url,{method='GET',body,cookie,origin='http://localhost:3000'}={})=>{
      let status,result;
      await server.handler({url,method,headers:{host:'localhost:3000',origin,cookie},async *[Symbol.asyncIterator](){if(body)yield Buffer.from(JSON.stringify(body))}},{setHeader(){},writeHead(code){status=code},end(value){result=value?JSON.parse(value):null}});
      return {status,result};
    };
    const defaults={materi:true,'contoh-soal':true,'latihan-soal':true},hidden={materi:false,'contoh-soal':true,'latihan-soal':false};
    assert.deepEqual((await invoke('/api/navigation/pk')).result,defaults);
    assert.equal((await invoke('/api/navigation/pk',{method:'PUT',body:hidden})).status,401);
    for(const role of ['superadmin','admin','teacher_admin','teacher','user']){
      server.accounts.push({id:role,email:role+'@example.test',role});server.sessions.set(role,{userId:role,expires:Date.now()+60000});
      const cookie='nalar_session='+role;
      const response=await invoke('/api/navigation/pk',{method:'PUT',cookie,body:hidden});
      assert.equal(response.status,['admin','superadmin'].includes(role)?200:403,role);
    }
    assert.deepEqual((await invoke('/api/navigation/pk')).result,hidden);
    assert.deepEqual((await invoke('/api/navigation/pu')).result,defaults);
    const cookie='nalar_session=admin';
    assert.equal((await invoke('/api/navigation/pk',{method:'PUT',cookie,body:hidden,origin:'https://other.test'})).status,403);
    assert.equal((await invoke('/api/navigation/pk',{method:'PUT',cookie,body:{materi:false}})).status,400);
    assert.equal((await invoke('/api/navigation/unknown')).status,400);
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(dir,'.data','navigation-pk.json'),'utf8')),hidden);
    // A hidden category remains directly readable through the authenticated pages API.
    await fs.mkdir(path.join(dir,'pages','pk','materi','page-1'),{recursive:true});
    await fs.writeFile(path.join(dir,'pages','pk','materi','page-1','file.json'),JSON.stringify({title:'Private page',description:'Kept',sections:[]}));
    assert.equal((await invoke('/api/pages/pk/materi/page-1',{cookie})).result.title,'Private page');
    assert.equal((await invoke('/api/navigation/pk',{method:'PUT',cookie,body:defaults})).status,200);
    assert.deepEqual((await invoke('/api/navigation/pk')).result,defaults);
  }finally{await fs.rm(dir,{recursive:true,force:true})}
});

test('Supabase navigation writes use role rank 4 and deny teacher_admin writes',async()=>{
  const sql=await read('supabase/upgrade-navigation-visibility.sql');
  assert.match(sql,/enable row level security/);
  assert.match(sql,/for insert to authenticated with check \(\(select public.role_rank\(\)\) >= 4\)/);
  assert.match(sql,/for update to authenticated using \(\(select public.role_rank\(\)\) >= 4\)/);
  assert.match(sql,/for select to anon, authenticated using \(true\)/);
  assert.ok((await read('supabase/setup.sql')).endsWith(sql));
});
