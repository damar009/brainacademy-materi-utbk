import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as fs from 'node:fs/promises';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import os from 'node:os';

const read=name=>fs.readFile(new URL('../'+name,import.meta.url),'utf8');
const catalog=await read('assets/js/catalog.js');
const online=await read('assets/js/online.js');
const serverSource=(await read('server.mjs')).replace(/^import .*;\n/gm,'').replace(/server.listen\([^\n]+\n?/,'');

test('local testing isolates reader and editor from Supabase while the normal config remains intact',async()=>{
  const dir=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'local-content-mode-')));
  const config={url:'https://example.supabase.co',publishableKey:'test-public-key'};
  const content={title:'Local material',description:'Local fixture',category:'materi',sections:[{heading:'Example',content:[{type:'paragraph',text:'Before editing'}]}]};
  const origin='http://127.0.0.1:3000';
  const email='owner@example.test',password=crypto.randomBytes(24).toString('base64url');
  try{
    await fs.mkdir(path.join(dir,'assets'));
    await fs.mkdir(path.join(dir,'pages/pu/materi/page-1'),{recursive:true});
    await fs.writeFile(path.join(dir,'assets/supabase-config.json'),JSON.stringify(config));
    await fs.writeFile(path.join(dir,'pages/pu/materi/page-1/file.json'),JSON.stringify(content));
    async function boot(local){
      const context={...fs,...crypto,...path,structuredClone,Buffer,URL,console,process:{cwd:()=>dir,env:{NALAR_LOCAL_CONTENT:local?'1':'0',NALAR_BOOTSTRAP_EMAIL:email,NALAR_BOOTSTRAP_PASSWORD:password}},http:{createServer:handler=>handler}};
      context.resolve=(...args)=>path.resolve(dir,...args);
      vm.createContext(context);vm.runInContext(catalog,context);
      return vm.runInContext('(async()=>{'+serverSource+';return server})()',context);
    }
    async function invoke(handler,url,{method='GET',cookie,body}={}){
      const req={url,method,headers:{host:'127.0.0.1:3000',origin,...(cookie?{cookie}:{})},async *[Symbol.asyncIterator](){if(body)yield Buffer.from(JSON.stringify(body));}};
      let status,headers={},data;
      const res={setHeader(name,value){headers[name]=value},writeHead(code,value){status=code;Object.assign(headers,value)},end(value){data=value}};
      await handler(req,res);
      return {status,headers,json:()=>JSON.parse(String(data))};
    }
    const local=await boot(true);
    const isolatedConfig=await invoke(local,'/assets/supabase-config.json');
    assert.equal(isolatedConfig.status,200);
    assert.deepEqual(isolatedConfig.json(),{});
    assert.equal(isolatedConfig.headers['Cache-Control'],'no-store');
    let cookie;
    const browser={URL,URLSearchParams,location:{href:origin+'/'},window:{},document:{querySelector:()=>({href:origin+'/'})},localStorage:{getItem:()=>null},fetch:async input=>{
      const url=new URL(input);
      assert.equal(url.origin,origin,'local reader must never request Supabase');
      const response=await invoke(local,url.pathname+url.search,{cookie});
      return {ok:response.status===200,status:response.status,json:async()=>response.json()};
    }};
    vm.runInNewContext(catalog+'\n'+online,browser);
    assert.equal(await browser.window.contentStore.ready,null);
    await assert.rejects(browser.window.contentStore.page('pu/materi/page-1'),/Masuk/);
    const login=await invoke(local,'/api/login',{method:'POST',body:{email,password}});
    cookie=login.headers['Set-Cookie'].split(';')[0];
    assert.equal((await browser.window.contentStore.page('pu/materi/page-1')).title,content.title);
    assert.deepEqual(Array.from(await browser.window.contentStore.summaries('materi','pu'),row=>row.id),['pu/materi/pengenalan','pu/materi/page-1']);
    assert.equal(login.status,200);
    const changed=structuredClone(content);changed.sections[0].content[0].text='Edited locally';
    const saved=await invoke(local,'/api/pages/pu/materi/page-1',{method:'PUT',cookie:login.headers['Set-Cookie'].split(';')[0],body:changed});
    assert.equal(saved.status,200);
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(dir,'pages/pu/materi/page-1/file.json'),'utf8')),changed);
    const normal=await boot(false);
    assert.deepEqual((await invoke(normal,'/assets/supabase-config.json')).json(),config);
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(dir,'assets/supabase-config.json'),'utf8')),config);
  }finally{await fs.rm(dir,{recursive:true,force:true})}
});
