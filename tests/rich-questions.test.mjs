import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const [script,site,format,catalog]=await Promise.all(['pages/admin/script.js','assets/js/site.js','assets/js/formatting.js','assets/js/catalog.js'].map(read));
const paragraph=(text,marks=[])=>({type:'doc',content:[{type:'paragraph',content:[{type:'text',text,marks}]}]});
test('question fields and options retain independent rich documents without changing answer values',()=>{
 const calls=[],question={prompt:'Pertanyaan',options:['Satu','Dua'],answer:'B',explanation:'Pembahasan'};
 const c={data:{questions:[question]},window:{editorFormatting:{}},editorRichText:{field(...args){calls.push(args);return 'rich';}},markDirty(){},render(){}};
 vm.createContext(c);vm.runInContext(script.slice(script.indexOf('function field('),script.indexOf('function imageEditor('))+'\n'+script.slice(script.indexOf('function getTarget('),script.indexOf('function arrayFor(')),c);
 const make=(text,mark)=>({version:1,source:text,doc:paragraph(text,[{type:mark}])});
 for(const [path,value,metadata] of [['questions.0.prompt','Pertanyaan',make('Pertanyaan','bold')],['questions.0.options.1','Dua',make('Dua','italic')],['questions.0.explanation','Pembahasan',make('Pembahasan','bold')]]){
  c.applyField({dataset:{path},value,richText:metadata});assert.equal(c.field('Uji',value,path,true),'rich');assert.equal(calls.at(-1)[3],metadata);
 }
 assert.equal(question.answer,'B');assert.equal(question.options[1],'Dua');assert.equal(question.explanationRichText.source,'Pembahasan');
});
test('reader renders option formatting and safely falls back when metadata is stale',()=>{
 const c={URLSearchParams,location:{search:'?subtes=pu&kategori=contoh-soal&halaman=konsep'},document:{body:{dataset:{learning:'true',editorPreview:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:x=>x}}};
 vm.createContext(c);vm.runInContext(format+'\n'+catalog+'\n'+site,c);
 const q={options:['Dua','Baru'],optionsRichText:[{version:1,source:'Dua',doc:paragraph('Dua',[{type:'bold'}])},{version:1,source:'Lama',doc:paragraph('Lama')}]};
 assert.match(c.optionsList(q.options,q),/<strong>Dua<\/strong>/);assert.match(c.optionsList(q.options,q),/Baru/);assert.doesNotMatch(c.optionsList(q.options,q),/Lama/);
});
