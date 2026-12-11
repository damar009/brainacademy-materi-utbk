import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const [catalog,format,reader,editor,codec,html,tableTools]=await Promise.all(['assets/js/catalog.js','assets/js/formatting.js','assets/js/site.js','pages/admin/script.js','pages/admin/document.js','pages/admin/index.html','pages/admin/table.js'].map(read));
const table={type:'table',headers:['Label','Penalaran','Keterangan'],rows:[['Pasti benar','Deduktif','Semua syarat terpenuhi.']]};
function readerContext(){
 const c={URLSearchParams,structuredClone,location:{search:'?subtes=pk&kategori=materi&halaman=konsep'},document:{body:{dataset:{learning:'true',editorPreview:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:x=>x}}};vm.createContext(c);vm.runInContext(catalog+'\n'+format+'\n'+reader,c);return c;
}
test('tables use readable column widths and honor per-column layout without injecting CSS',()=>{
 const c=readerContext();c.table=structuredClone(table);
 let result=vm.runInContext('renderMaterialTable(table)',c);assert.match(result,/min-width:480px/);assert.equal((result.match(/width:160px/g)||[]).length,3);
 c.table.layout={columnWidths:[140,180,300],columnAlignments:['left','center','right'],density:'compact',verticalAlign:'middle',firstColumnHeader:false,striped:false};
 result=vm.runInContext('renderMaterialTable(table)',c);assert.match(result,/min-width:620px/);assert.match(result,/text-align:center/);assert.match(result,/data-density="compact"/);assert.doesNotMatch(result,/<th scope="row"/);assert.match(result,/data-striped="false"/);
 c.table.layout={columnWidths:['100px;display:none'],columnAlignments:['left;display:none']};assert.doesNotMatch(vm.runInContext('renderMaterialTable(table)',c),/display:none/);
});
test('JSON import validates table settings and preserves layout through round trip',()=>{
 const c={structuredClone};vm.createContext(c);vm.runInContext(catalog+'\n'+codec,c);
 const page={title:'Tabel',description:'',category:'materi',sections:[{heading:'Konsep',content:[{...table,layout:{columnWidths:[160,120,280],columnAlignments:['left','center','left']}}]}]};
 assert.deepEqual(c.editorDocument.prepare('pk/materi/konsep',page),page);
 for(const layout of [{columnWidths:[9,120,280]},{columnWidths:[160]},{columnAlignments:['left','middle','right']},{density:'huge'},{firstColumnHeader:'yes'}]){
  const invalid=structuredClone(page);invalid.sections[0].content[0].layout=layout;assert.throws(()=>c.editorDocument.prepare('pk/materi/konsep',invalid),/pengaturan tabel/);
 }
});
test('table row and column operations keep cells and layout arrays aligned',()=>{
 const c={structuredClone,selectedId:'pk/materi/konsep',data:{sections:[{content:[structuredClone(table)]}]} };vm.createContext(c);vm.runInContext(catalog+'\n'+tableTools,c);c.catalog=c.learningCatalog;
 vm.runInContext(editor.slice(editor.indexOf('// Editor column widths'),editor.indexOf('function blockForm('))+'\n'+editor.slice(editor.indexOf('function getTarget('),editor.indexOf('function applyField(')),c);
 const invoke=(action,index=0)=>c.tableAction({dataset:{action,index:String(index),target:'sections.0.content.0'}});
 vm.runInContext("tableEditorView('sections.0.content.0',3).widths=[240,110,300]",c);
 invoke('add-table-column');invoke('add-table-row');let b=c.data.sections[0].content[0];assert.equal(b.headers.length,4);assert.equal(b.rows.length,2);assert.equal(b.rows[1].length,4);assert.equal(b.layout.columnWidths.length,4);
 invoke('remove-table-column',1);assert.deepEqual(b.rows[0],['Pasti benar','Semua syarat terpenuhi.','']);assert.equal(b.layout.columnAlignments.length,3);assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(tableEditorView('sections.0.content.0').widths)",c)),[240,300,190]);
 c.tableAction({dataset:{action:'move-table-column',index:'0',direction:'1',target:'sections.0.content.0'}});assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(tableEditorView('sections.0.content.0').widths)",c)),[300,240,190]);assert.equal(JSON.stringify(b).includes('240'),false);
 invoke('remove-table-row',1);assert.equal(b.rows.length,1);
});
test('category navigation provides page dropdowns for the selected subtest and keeps hidden categories hidden',()=>{
 const c=readerContext();let nav=vm.runInContext('navigation()',c);assert.equal((nav.match(/<details class="nav-category"/g)||[]).length,3);assert.match(nav,/subtes=pk&kategori=latihan-soal/);assert.match(nav,/data-category-pages="materi"/);
 vm.runInContext("navigationVisibility.materi=false",c);nav=vm.runInContext('navigation()',c);assert.doesNotMatch(nav,/data-category="materi"/);
 assert.doesNotMatch(html,/preview-reader-role|Pratinjau sebagai/);
});
test('table reader uses rich cell content in headers and body and ignores stale metadata',()=>{
 const c=readerContext();c.table=structuredClone(table);
 const rich=(source,mark)=>({version:1,source,doc:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:source,marks:[{type:mark}]}]}]}});
 c.table.richCells={'-1:0':rich('Label','italic'),'0:1':rich('Deduktif','superscript'),'0:2':rich('Stale','subscript')};
 const result=vm.runInContext('renderMaterialTable(table)',c);assert.match(result,/<em>Label<\/em>/);assert.match(result,/<sup>Deduktif<\/sup>/);assert.doesNotMatch(result,/<sub>|Stale/);assert.match(result,/Semua syarat terpenuhi\./);
});

test('footer shortcuts preserve the selected subtest, hidden categories and same-page top anchor with a base URL',()=>{
 const c=readerContext();vm.runInContext('navigationVisibility["contoh-soal"]=false',c);
 const html=vm.runInContext('footer()',c);
 const top=html.match(/class="learning-footer__top" href="([^"]+)"/)[1].replaceAll('&amp;','&');
 const url=new URL(top,'https://example.test/site/');
 assert.equal(url.pathname,'/site/pages/belajar/index.html');assert.equal(url.searchParams.get('subtes'),'pk');assert.equal(url.searchParams.get('halaman'),'konsep');assert.equal(url.hash,'#app');
 assert.match(html,/href="pages\/belajar\/index\.html\?subtes=pk&kategori=latihan-soal"/);
 assert.doesNotMatch(html,/kategori=contoh-soal/);
 assert.match(html,/id="site-editor-link"[^>]* hidden/);assert.match(html,/id="site-logout"[^>]* hidden/);
 const edit=html.match(/id="site-editor-link" href="([^"]+)"/)[1];assert.equal(new URL(edit,"https://example.test/site/").searchParams.get("page"),"pk/materi/konsep");
});
