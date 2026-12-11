import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../pages/admin/editor-ui.js',import.meta.url),'utf8');
function setup(){
 const nodes=new Map(),listeners={},opened=[],calls=[];
 const document={querySelectorAll:()=>[],getElementById:id=>nodes.get(id),addEventListener:(name,fn)=>listeners[name]=fn,
  createElement:()=>({setAttribute(){},remove(){nodes.delete(this.id)}})};
 const context={document,matchMedia:()=>({matches:true}),editorWorkspace:{showVisual(){calls.push('visual')}}};vm.runInNewContext(source,context);
 const outer={tagName:'DETAILS',parentElement:null,set open(value){opened.push(['outer',value])}},inner={tagName:'DETAILS',parentElement:outer,set open(value){opened.push(['inner',value])}};
 const attrs={'aria-describedby':'existing-hint'},classes=new Set();
 const label={insertAdjacentElement(position,node){assert.equal(position,'afterend');nodes.set(node.id,node)}};
 const field={parentElement:inner,dataset:{},validity:{valid:false},validationMessage:'Gunakan lebar antara 10 dan 600 px.',
  classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)},
  setAttribute:(key,value)=>attrs[key]=value,getAttribute:key=>attrs[key]??null,removeAttribute:key=>delete attrs[key],
  closest:selector=>selector==='label'?label:selector==='#visual-editor'?{}:null,
  focus:options=>calls.push(['focus',options.preventScroll]),scrollIntoView:options=>calls.push(['scroll',options.block,options.behavior])};
 return {ui:context.editorUI,nodes,listeners,opened,calls,field,attrs,classes};
}
test('invalid input opens all containing accordions, focuses and scrolls to the field with an accessible message',()=>{
 const {ui,field,nodes,opened,calls,attrs}=setup();assert.equal(ui.validate({querySelector:()=>field}),false);
 assert.deepEqual(opened,[['outer',true],['inner',true]]);
 assert.deepEqual(calls,['visual',['focus',true],['scroll','center','auto']]);
 assert.equal(attrs['aria-invalid'],'true');assert.match(attrs['aria-describedby'],/^existing-hint editor-field-error-/);
 assert.equal(nodes.get(field.dataset.editorError).textContent,field.validationMessage);
 // Repeated save updates one message, rather than adding duplicate error nodes.
 ui.revealError(field);assert.equal(nodes.size,1);
});
test('correcting a value clears only its error and preserves the original description',()=>{
 const {ui,field,nodes,listeners,attrs,classes}=setup();ui.revealError(field);field.validity.valid=true;listeners.input({target:field});
 assert.equal(nodes.size,0);assert.equal(attrs['aria-describedby'],'existing-hint');assert.equal(attrs['aria-invalid'],undefined);assert.equal(classes.has('editor-invalid'),false);
 assert.equal(ui.validate({querySelector:()=>null}),true);
});
test('icon actions retain names and hover descriptions without duplicating the add prefix',()=>{
 const {ui}=setup(),attrs={},button={id:'workspace-add-section',dataset:{},textContent:'+ Tambah bagian',innerHTML:'',
  classList:{add(){}},matches:()=>false,getAttribute:key=>attrs[key]??null,setAttribute:(key,value)=>attrs[key]=value};
 ui.decorate({querySelectorAll:()=>[button]});
 assert.equal(attrs['aria-label'],'Tambah bagian');assert.equal(button.title,'Tambah bagian');assert.match(button.innerHTML,/<svg[^>]+aria-hidden="true"/);
 ui.decorate({querySelectorAll:()=>[button]});assert.equal(button.title,'Tambah bagian');
});

test('revealing a validation error switches from JSON to the correct visible workspace field',async()=>{
 const workspace=await readFile(new URL('../pages/admin/workspace.js',import.meta.url),'utf8');
 const code=workspace.slice(workspace.indexOf('  function revealPath('),workspace.indexOf('  function commit('));
 const field={dataset:{path:'questions.2.prompt'}},calls=[];
 const c={active:0,pageInfo:true,mode:'json',visual:{querySelectorAll:()=>[field]},render(){calls.push('render')},sync(){calls.push('sync')},editorUI:{revealError(target,text){assert.equal(target,field);calls.push(text)}}};
 vm.createContext(c);vm.runInContext(code,c);c.revealPath('questions.2.prompt','Pertanyaan wajib diisi.');
 assert.equal(c.active,2);assert.equal(c.pageInfo,false);assert.equal(c.mode,'visual');assert.deepEqual(calls,['render','Pertanyaan wajib diisi.']);
 calls.length=0;c.revealPath('questions.2.prompt','Masih kosong.');assert.deepEqual(calls,['sync','Masih kosong.']);
});
