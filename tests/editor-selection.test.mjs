import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../pages/admin/script.js',import.meta.url),'utf8');
const catalogSource=await readFile(new URL('../assets/js/catalog.js',import.meta.url),'utf8');
function setup(search=''){
  const elements=new Map(),requests=[];
  const el=id=>{if(!elements.has(id))elements.set(id,{value:'',hidden:true,firstChild:{textContent:''},textContent:'',innerHTML:'',disabled:false,inert:false,classList:{toggle(){}},setAttribute(key,value){this[key]=value},appendChild(){},addEventListener(type,fn){this[type]=fn},focus(){}});return elements.get(id)};
  const c={URL,URLSearchParams,location:{search},document:{getElementById:el,querySelector:el,createElement:()=>({})},window:{contentStore:{config:async()=>false,summaries:async()=>[{id:'pu/contoh-soal/page-1',title:'Contoh 1'}]}},loginPanel:el('login'),editorPanel:el('panel'),select:el('page-select'),editor:el('json'),visual:el('visual'),preview:el('preview'),picker:el('picker'),pickerResults:el('results'),pageSearch:el('search'),pageTitles:new Map(),pageIds:[],pickerCategory:'beranda',editorSubtest:'pu',data:null,dirty:false,jsonDirty:false,selectedId:'',pageName:id=>id,renderPicker(){},message(){},setEditorLoading(){},confirm:()=>true,api:async()=>({authenticated:true,user:{role:'superadmin',status:'active',email:'test@example.test'}}),loadPage:async()=>{requests.push(c.select.value);c.selectedId=c.select.value;c.data={title:'Konten tersimpan'};return true}};
  vm.createContext(c);vm.runInContext(catalogSource,c);c.catalog=c.learningCatalog;
  vm.runInContext(source.slice(source.indexOf('function syncPicker()'),source.indexOf('\nfunction renderPicker()')),c);
  vm.runInContext(source.slice(source.indexOf('async function boot()'),source.indexOf("document.getElementById('login-form')")),c);
  vm.runInContext(source.slice(source.indexOf("pickerResults.addEventListener('click'"),source.indexOf("select.addEventListener('change'")),c);
  return {c,el,requests};
}
test('opening the editor without a valid page shows the picker with no content loaded',async()=>{
  for(const search of ['', '?page=missing']){
    const {c,el,requests}=setup(search);await c.boot();
    assert.equal(c.data,null);assert.equal(c.selectedId,'');assert.equal(c.select.value,'');assert.deepEqual(requests,[]);
    assert.equal(c.picker.hidden,false);assert.equal(el('editor-workspace').hidden,true);assert.equal(el('.workspace-tools').hidden,true);assert.equal(el('save-button').hidden,true);assert.equal(el('editor-empty').hidden,false);
  }
});
test('an explicit edit link still opens its requested page',async()=>{
  const {c,requests}=setup('?page=pu%2Fcontoh-soal%2Fpage-1');await c.boot();
  assert.deepEqual(requests,['pu/contoh-soal/page-1']);assert.equal(c.data.title,'Konten tersimpan');assert.equal(c.picker.hidden,true);
});
test('page picker labels update without overwriting the SVG icon when switching picker state',()=>{
 const {c,el}=setup(),toggle=el('toggle-page-picker');
 Object.defineProperty(toggle,'firstChild',{get(){throw Error('The icon must not be used as a text node');}});
 c.editorUI={decorate(button){button.innerHTML='<svg aria-hidden="true"><path d="M4 4h7v16H4z"/></svg>';}};
 c.syncPicker();assert.equal(toggle['aria-label'],'Pilih halaman');assert.match(toggle.innerHTML,/<path /);
 c.data={title:'Halaman aktif'};
 for(const open of [true,false,true,false]){
  c.picker.hidden=!open;c.syncPicker();assert.equal(toggle['aria-expanded'],String(open));
  assert.equal(toggle['aria-label'],'Ganti halaman');assert.equal(toggle.title,'Ganti halaman');assert.match(toggle.innerHTML,/<path /);
 }
});
test('browsing hides the active editor and selecting the same page restores the unchanged draft',async()=>{
  const {c,el,requests}=setup('?page=pu%2Fcontoh-soal%2Fpage-1');await c.boot();c.data.title='Draf belum disimpan';c.dirty=true;
  c.picker.hidden=false;c.syncPicker();assert.equal(el('editor-workspace').hidden,true);assert.equal(c.preview.hidden,true);
  await c.pickerResults.click({target:{closest:()=>({dataset:{pageId:c.selectedId}})}});
  assert.equal(c.picker.hidden,true);assert.equal(el('editor-workspace').hidden,false);assert.equal(c.data.title,'Draf belum disimpan');assert.equal(c.dirty,true);assert.equal(requests.length,1);
});
test('failed selection keeps the picker open and the prior draft intact',async()=>{
  const {c,el}=setup('?page=pu%2Fcontoh-soal%2Fpage-1');await c.boot();c.picker.hidden=false;c.loadPage=async()=>false;
  await c.pickerResults.click({target:{closest:()=>({dataset:{pageId:'pk/materi/page-2'}})}});
  assert.equal(c.picker.hidden,false);assert.equal(c.data.title,'Konten tersimpan');assert.equal(el('editor-workspace').hidden,true);
});
