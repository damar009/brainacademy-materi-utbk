import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../pages/admin/script.js',import.meta.url),'utf8');
const loadingSource=source.slice(source.indexOf('let pageLoadVersion='),source.indexOf('async function boot()'));
function setup(){
  const pending=new Map(),save={disabled:false},subtest={value:'pu'},viewSite={href:'preview/materi/page-1',inert:false},messages=[];
  const context={
    select:{value:'materi/page-1'},visual:{inert:false,setAttribute(key,value){this[key]=value}},editor:{disabled:false},preview:{inert:false},
    document:{getElementById:id=>id==='save-button'?save:id==='view-site-link'?viewSite:subtest},
    api:id=>new Promise((resolve,reject)=>pending.set(id,{resolve,reject})),
    data:{title:'Halaman semula'},selectedId:'materi/page-1',editorSubtest:'pu',dirty:false,jsonDirty:false,advanced:{open:false},pageTitles:new Map(),
    catalog:{cleanContent:value=>{const {number,...content}=value;return content},canRemovePage:id=>/page-[1-9]/.test(id),parse:id=>({subtest:id.startsWith('pk/')?'pk':'pu'})},pagePath:id=>'preview/'+id,
    render(){},syncPicker(){},renderPicker(){},message:(...args)=>messages.push(args),
  };
  vm.createContext(context);vm.runInContext(loadingSource,context);
  return {context,pending,save,viewSite,messages,load:()=>vm.runInContext('loadPage()',context)};
}
test('loading locks editing and only the latest requested page becomes active',async()=>{
  const {context:c,pending,save,viewSite,load}=setup();
  const first=load();assert.equal(c.visual.inert,true);assert.equal(save.disabled,true);assert.equal(c.editor.disabled,true);assert.equal(viewSite.inert,true);
  c.select.value='pk/materi/page-1';const second=load();
  pending.get('/api/pages/pk/materi/page-1').resolve({title:'PK',number:21});await second;
  assert.equal(c.selectedId,'pk/materi/page-1');assert.equal(c.data.title,'PK');assert.equal(Object.hasOwn(c.data,'number'),false);assert.equal(c.preview.href,'preview/pk/materi/page-1');
  assert.equal(save.disabled,false);assert.equal(c.visual.inert,false);assert.equal(viewSite.href,'preview/pk/materi/page-1');assert.equal(viewSite.inert,false);
  pending.get('/api/pages/materi/page-1').resolve({title:'Hasil lama'});await first;
  assert.equal(c.data.title,'PK');assert.equal(c.selectedId,'pk/materi/page-1');assert.equal(viewSite.href,'preview/pk/materi/page-1');
});
test('failed page loading preserves the open page and restores controls',async()=>{
  const {context:c,pending,save,viewSite,messages,load}=setup();c.select.value='pk/materi/page-2';
  const request=load();pending.get('/api/pages/pk/materi/page-2').reject(new Error('Koneksi terputus'));await request;
  assert.equal(c.data.title,'Halaman semula');assert.equal(c.select.value,'materi/page-1');assert.equal(save.disabled,false);assert.equal(c.editor.disabled,false);
  assert.equal(messages.at(-1)[0],'Koneksi terputus');assert.equal(viewSite.href,'preview/materi/page-1');assert.equal(viewSite.inert,false);
});


function trashEditor({id='pk/materi/page-7',rejectDelete=false}={}){
  const catalogContext={};
  vm.runInNewContext(catalogSource,catalogContext);
  const elements=new Map(),calls=[],notices=[];
  const el=id=>{if(!elements.has(id))elements.set(id,{hidden:true,disabled:false,innerHTML:'',textContent:'',value:'',focus(){},addEventListener(_type,handler){this.handler=handler}});return elements.get(id)};
  const option={value:id,remove(){c.select.options=c.select.options.filter(item=>item!==option)}};
  const c={catalog:catalogContext.learningCatalog,selectedId:id,select:{value:id,options:[option],appendChild(item){this.options.push(item)}},data:{title:'Selected',number:7},visual:{innerHTML:'old'},editor:{value:'old'},dirty:true,jsonDirty:true,pageLoading:false,editorPanel:{inert:false},editorSubtest:'pk',pickerCategory:'materi',pageIds:['pk/materi',id],pageTitles:new Map([[id,'Selected']]),document:{getElementById:el,createElement:()=>({})},window:{contentStore:{trash:async()=>[{id,title:'Selected'}]}},confirm:()=>true,esc:String,pageName:String,toast:(...args)=>notices.push(args),message:(...args)=>notices.push(args),renderPicker(){},setEditorLoading(busy){c.pageLoading=busy},api:async(path,options)=>{calls.push({path,options});if(rejectDelete)throw new Error('Delete unavailable')},loadPage:async()=>{c.data={title:'Category'};return true}};
  vm.createContext(c);vm.runInContext(source.slice(source.indexOf('async function loadPageTrash()')),c);
  return {c,el,calls,notices};
}
const catalogSource=await readFile(new URL('../assets/js/catalog.js',import.meta.url),'utf8');
test('delete editor action switches to the category and restore keeps the same page ID',async()=>{
  const {c,el,calls}=trashEditor();
  await el('delete-content-page').handler();
  assert.equal(calls[0].options.method,'DELETE');assert.equal(c.selectedId,'pk/materi');
  assert.equal(c.pageIds.includes('pk/materi/page-7'),false);assert.equal(c.editor.value,'');assert.equal(c.dirty,false);
  assert.equal(c.editorPanel.inert,false);
  const button={dataset:{restorePage:'pk/materi/page-7'}};
  await el('page-trash-list').handler({target:{closest:()=>button}});
  assert.equal(calls.at(-1).options.method,'PATCH');assert.equal(c.pageIds.includes('pk/materi/page-7'),true);assert.equal(c.pageTitles.get('pk/materi/page-7'),'Selected');
});
test('failed deletion retains current data and system pages never issue a delete request',async()=>{
  const failed=trashEditor({rejectDelete:true});
  await failed.el('delete-content-page').handler();
  assert.equal(failed.c.selectedId,'pk/materi/page-7');assert.equal(failed.c.data.title,'Selected');assert.equal(failed.c.dirty,true);assert.equal(failed.c.editorPanel.inert,false);
  for(const id of ['beranda','pk/materi','pk/materi/pengenalan']){
    const test=trashEditor({id});await test.el('delete-content-page').handler();assert.equal(test.calls.length,0);
  }
});

test('permanent deletion requires typed confirmation and cancellation sends no request',async()=>{
  for(const typed of ['hapus permanen','HAPUS PERMANEN']){
    const {c,el,calls}=trashEditor();c.window.contentStore.trash=async()=>[];
    const button={dataset:{purgePage:'pk/materi/page-7'}};
    await el('page-trash-list').handler({target:{closest:()=>button}});
    assert.equal(calls.length,0);assert.equal(el('purge-page-form').hidden,false);
    el('purge-page-confirmation').value=typed;
    await el('purge-page-form').handler({preventDefault(){}});
    assert.equal(calls.length,typed==='HAPUS PERMANEN'?1:0);
    if(calls.length){assert.equal(calls[0].options.method,'POST');assert.equal(JSON.parse(calls[0].options.body).action,'purge');}
    assert.equal(c.data.title,'Selected');assert.equal(c.editorPanel.inert,false);
  }
  const canceled=trashEditor();
  await canceled.el('page-trash-list').handler({target:{closest:()=>({dataset:{purgePage:'pk/materi/page-7'}})}});
  canceled.el('cancel-page-purge').handler();canceled.el('purge-page-confirmation').value='HAPUS PERMANEN';
  await canceled.el('purge-page-form').handler({preventDefault(){}});assert.equal(canceled.calls.length,0);
  const failed=trashEditor({rejectDelete:true});
  await failed.el('page-trash-list').handler({target:{closest:()=>({dataset:{purgePage:'pk/materi/page-7'}})}});
  failed.el('purge-page-confirmation').value='HAPUS PERMANEN';await failed.el('purge-page-form').handler({preventDefault(){}});
  assert.equal(failed.c.pageTitles.get('pk/materi/page-7'),'Selected');assert.equal(failed.c.editorPanel.inert,false);
  assert.equal(failed.el('purge-page-form').hidden,false);
});
