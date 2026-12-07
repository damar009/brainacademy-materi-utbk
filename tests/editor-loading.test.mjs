import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../pages/admin/script.js',import.meta.url),'utf8');
const loadingSource=source.slice(source.indexOf('let pageLoadVersion='),source.indexOf('async function boot()'));
function setup(){
  const pending=new Map(),save={disabled:false},subtest={value:'pu'},messages=[];
  const context={
    select:{value:'materi/page-1'},visual:{inert:false,setAttribute(key,value){this[key]=value}},editor:{disabled:false},preview:{inert:false},
    document:{getElementById:id=>id==='save-button'?save:subtest},
    api:id=>new Promise((resolve,reject)=>pending.set(id,{resolve,reject})),
    data:{title:'Halaman semula'},selectedId:'materi/page-1',editorSubtest:'pu',dirty:false,jsonDirty:false,advanced:{open:false},pageTitles:new Map(),
    catalog:{parse:id=>({subtest:id.startsWith('pk/')?'pk':'pu'})},pagePath:id=>'preview/'+id,
    render(){},syncPicker(){},renderPicker(){},message:(...args)=>messages.push(args),
  };
  vm.createContext(context);vm.runInContext(loadingSource,context);
  return {context,pending,save,messages,load:()=>vm.runInContext('loadPage()',context)};
}
test('loading locks editing and only the latest requested page becomes active',async()=>{
  const {context:c,pending,save,load}=setup();
  const first=load();assert.equal(c.visual.inert,true);assert.equal(save.disabled,true);assert.equal(c.editor.disabled,true);
  c.select.value='pk/materi/page-1';const second=load();
  pending.get('/api/pages/pk/materi/page-1').resolve({title:'PK'});await second;
  assert.equal(c.selectedId,'pk/materi/page-1');assert.equal(c.data.title,'PK');assert.equal(c.preview.href,'preview/pk/materi/page-1');
  assert.equal(save.disabled,false);assert.equal(c.visual.inert,false);
  pending.get('/api/pages/materi/page-1').resolve({title:'Hasil lama'});await first;
  assert.equal(c.data.title,'PK');assert.equal(c.selectedId,'pk/materi/page-1');
});
test('failed page loading preserves the open page and restores controls',async()=>{
  const {context:c,pending,save,messages,load}=setup();c.select.value='pk/materi/page-2';
  const request=load();pending.get('/api/pages/pk/materi/page-2').reject(new Error('Koneksi terputus'));await request;
  assert.equal(c.data.title,'Halaman semula');assert.equal(c.select.value,'materi/page-1');assert.equal(save.disabled,false);assert.equal(c.editor.disabled,false);
  assert.equal(messages.at(-1)[0],'Koneksi terputus');
});
