import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../assets/js/formatting.js',import.meta.url),'utf8');
const context={};vm.runInNewContext(source,context);const f=context.contentFormat;

test('one paragraph supports mixed text, numbers, letters and nested bullet points safely',()=>{
 const html=f.blocks('Pengantar **penting**.\n\n1. Induk\n  - Anak $x_1$\n    a. Rincian <img onerror=x>\n  - Anak kedua\n2. Berikutnya\n\nPenutup.');
 assert.equal(html,'<p>Pengantar <strong>penting</strong>.</p><ol class="material-list"><li>Induk<ul class="material-list"><li>Anak $x_1$<ol class="material-list" type="a"><li>Rincian &lt;img onerror=x&gt;</li></ol></li><li>Anak kedua</li></ul></li><li>Berikutnya</li></ol><p>Penutup.</p>');
 assert.equal(f.blocks('A - B\nBukan daftar'),'<'+'p>A - B<br>Bukan daftar</p>');
 assert.match(f.blocks('c. Ketiga'),/type="a" start="3"/);
});
test('line actions only change selected lines, can indent and outdent, and retain inline math',()=>{
 const text='Awal\nSatu $x^2$\nDua\nAkhir',start=text.indexOf('Satu'),end=text.indexOf('Akhir');
 let edit=f.editLines(text,start,end,'number');assert.equal(edit.value,'Awal\n1. Satu $x^2$\n2. Dua\nAkhir');
 let nested=f.editLines(edit.value,edit.value.indexOf('2. Dua'),edit.value.indexOf('2. Dua'),'indent');assert.match(nested.value,/\n  2\. Dua\n/);
 nested=f.editLines(nested.value,nested.start,nested.end,'outdent');assert.equal(nested.value,edit.value);
 edit=f.editLines(edit.value,edit.start,edit.end,'paragraph');assert.equal(edit.value,text);
 assert.equal(f.editLines('',0,0,'bullet').value,'- ');
});
test('multiline formulas and their operators do not become lists',()=>{
 const text='$$\n- x + y\n1. z\n$$';assert.equal(f.blocks(text),'<p>'+f.escape(text)+'</p>');assert.match(f.editLines(text,0,text.length,'bullet').error,/rumus/);
 const inlineStart='Sebelum $$x\n- y$$ sesudah';assert.equal(f.blocks(inlineStart),'<p>Sebelum $$x\n- y$$ sesudah</p>');
});
test('legacy list conversion retains labels, multiline text and nested details',()=>{
 const legacy={type:'list',style:'letter',items:[{label:'Ingat *',text:'Induk\nlanjutan',details:[{label:'Catatan',text:'Rincian\nlanjutan rincian'}]},{text:'Terakhir'}]};
 const html=f.blocks(f.listText(legacy));assert.match(html,/<ol class="material-list" type="A">/);assert.match(html,/<strong>Ingat \*<\/strong> Induk<br>lanjutan/);assert.match(html,/<ul class="material-list"><li><strong>Catatan<\/strong> Rincian<br>lanjutan rincian/);assert.match(html,/<li>Terakhir<\/li>/);
});
test('editor widths persist across contexts, are isolated per page and tolerate bad or unavailable storage',async()=>{
 const source=await readFile(new URL('../pages/admin/table.js',import.meta.url),'utf8'),storage=new Map(),localStorage={getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)};
 const first={localStorage},second={localStorage};vm.runInNewContext(source,first);first.editorTable.saveEditorWidths('pu/materi/a','sections.0.content.0',[220,190]);vm.runInNewContext(source,second);
 assert.deepEqual(Array.from(second.editorTable.readEditorWidths('pu/materi/a','sections.0.content.0')),[220,190]);assert.deepEqual(Array.from(second.editorTable.readEditorWidths('pu/materi/b','sections.0.content.0')),[]);
 for(const value of ['broken','null','{}','[0,200]','["220"]']){storage.set('brainacademy.editor-columns.v1:pu/materi/a:sections.0.content.0',value);assert.deepEqual(Array.from(second.editorTable.readEditorWidths('pu/materi/a','sections.0.content.0')),[]);}
 const blocked={localStorage:{getItem(){throw Error('blocked')},setItem(){throw Error('quota')}}};vm.runInNewContext(source,blocked);assert.doesNotThrow(()=>blocked.editorTable.saveEditorWidths('a','b',[190]));assert.deepEqual(Array.from(blocked.editorTable.readEditorWidths('a','b')),[]);
});
test('Enter continues the current list, exits empty items, and preserves trailing text and formulas',()=>{
 assert.equal(f.continueList('1. Satu',7,7).value,'1. Satu\n2. ');
 assert.equal(f.continueList('- ',2,2).value,'');
 assert.equal(f.continueList('  - ',4,4).value,'- ');
 assert.equal(f.continueList('a. Kata sisa',7,7).value,'a. Kata\nb.  sisa');
 assert.equal(f.continueList('Teks biasa',10,10),null);
 const formula='$$\n- x\n$$';assert.match(f.continueList(formula,6,6).error,/rumus/);
});
