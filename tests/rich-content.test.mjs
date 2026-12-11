import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../assets/js/formatting.js',import.meta.url),'utf8'),ctx={};vm.runInNewContext(source,ctx);const f=ctx.contentFormat;
const text=(text,marks=[])=>({type:'text',text,marks:marks.map(type=>({type}))});
const paragraph=(...content)=>({type:'paragraph',content});
const fixture={type:'doc',content:[paragraph(text('Induk ',['bold']),text('miring',['italic']),text('2',['subscript']),text('3',['superscript']),{type:'math',attrs:{raw:'$P\\to Q$'},marks:[{type:'bold'}]}),{type:'orderedList',attrs:{type:'a',start:3},content:[{type:'listItem',content:[paragraph(text('Anak')), {type:'bulletList',content:[{type:'listItem',content:[paragraph(text('Rincian'))]}]}]}]}]};
test('rich paragraphs render allowed marks, letter lists, nested points, and formulas consistently',()=>{
 assert.equal(f.validRich(fixture),true);const html=f.rich(fixture);assert.match(html,/<strong>Induk <\/strong><em>miring<\/em><sub>2<\/sub><sup>3<\/sup><strong>\$P\\to Q\$<\/strong>/);assert.match(html,/<ol class="material-list" type="a" start="3">/);assert.match(html,/<ul class="material-list"><li><p>Rincian<\/p>/);
 const source=f.richSource(fixture);assert.match(source,/Induk/);assert.match(source,/\$P\\to Q\$/);assert.equal(f.paragraph({text:source,richText:{version:1,source,doc:fixture}}),html);
});
test('old content and edited source remain readable; stale rich data never overrides text edits',()=>{
 assert.equal(f.paragraph({text:'**Tebal**'}),'<p><strong>Tebal</strong></p>');assert.equal(f.paragraph({text:'Baru',richText:{version:1,source:'Lama',doc:fixture}}),'<p>Baru</p>');
});
test('rich rendering rejects executable or excessive structures and escapes text and attributes',()=>{
 for(const node of [{type:'script',text:'alert(1)'},null,{type:'constructor'},text('x',['constructor']),text('x',['bad']),{type:'image',attrs:{src:'x',onerror:'bad'}}])assert.equal(f.validRich({type:'doc',content:[paragraph(node)]}),false);
 const doc={type:'doc',content:[paragraph(text('<script>evil</script>')), {type:'orderedList',attrs:{type:'a" onclick="bad',start:'1;bad'},content:[]}]};const html=f.rich(doc);assert.doesNotMatch(html,/<script>|onclick|1;bad/);assert.match(html,/&lt;script&gt;/);
 let nested=paragraph(text('Deep'));for(let i=0;i<40;i++)nested={type:'bulletList',content:[{type:'listItem',content:[paragraph(),nested]}]};assert.equal(f.validRich({type:'doc',content:[nested]}),false);
});
test('math loading can supply safe atomic nodes without changing existing reader output',()=>{
 const math=raw=>'<span data-math="'+f.escape(raw)+'"></span>';
 assert.equal(f.blocks('**$P$:**\n\n- $Q$',{math}),'<p><strong><span data-math="$P$"></span>:</strong></p><ul class="material-list"><li><span data-math="$Q$"></span></li></ul>');assert.equal(f.inline('$P$'),'$P$');
});
test('the paragraph title option is a safe H3 and round-trips alongside text and lists',()=>{
 const doc={type:'doc',content:[paragraph(text('Sebelum')),{type:'heading',attrs:{level:3},content:[text('Judul ',['italic']),{type:'math',attrs:{raw:'$P$'}}]},paragraph(text('Sesudah'))]};
 assert.equal(f.validRich(doc),true);assert.equal(f.rich(doc),'<p>Sebelum</p><h3 class="material-subheading"><em>Judul </em>$P$</h3><p>Sesudah</p>');
 assert.match(f.richSource(doc),/Sebelum\n\n\*Judul \*\$P\$\n\nSesudah/);
 const bad=structuredClone(doc);bad.content[1].attrs.level=1;assert.equal(f.validRich(bad),false);
});

test('all numbering styles retain their markers through rich render and saved source',()=>{
 for(const [type,start,marker] of [['1',4,'4'],['a',27,'aa'],['A',28,'AB'],['i',9,'ix'],['I',14,'XIV']]){
  const doc={type:'doc',content:[{type:'orderedList',attrs:{type,start},content:[{type:'listItem',content:[paragraph(text('Isi', ['bold']))]}]}]};
  const source=f.richSource(doc);assert.equal(source,marker+'. **Isi**');
  const saved={text:source,richText:{version:1,source,doc}};
  assert.match(f.paragraph(saved),new RegExp(`<ol class="material-list" type="${type}" start="${start}">`));
  assert.match(f.paragraph(saved),/<strong>Isi<\/strong>/);
 }
});

test('text colors and highlights persist in paragraph and table metadata without changing their text',()=>{
 for(const color of Object.keys(f.textColors))for(const highlight of Object.keys(f.highlightColors)){
  const doc={type:'doc',content:[paragraph({type:'text',text:'Warna',marks:[{type:'bold'},{type:'textColor',attrs:{color}},{type:'highlight',attrs:{color:highlight}}]})]};
  assert.equal(f.validRich(doc),true);const source=f.richSource(doc);
  assert.equal(source,'**Warna**');
  const saved=JSON.parse(JSON.stringify({version:1,source,doc}));
  const html=f.paragraph({text:source,richText:saved});
  assert.match(html,new RegExp(`data-rich-color="${color}"`));
  assert.match(html,new RegExp(`data-rich-highlight="${highlight}"`));
  assert.equal(f.tableCell({headers:[source],rows:[[source]],richCells:{'0:0':saved}},0,0),html);
  assert.equal(f.paragraph({text:'Baru',richText:saved}),'<p>Baru</p>');
 }
});

test('color metadata accepts palette tokens only and cannot inject styles or markup',()=>{
 for(const type of ['textColor','highlight'])for(const color of ['__proto__','constructor','#000','red" onclick="evil','url(javascript:evil)',null,undefined,{},['red'],{toString:'bad'}]){
  const doc={type:'doc',content:[paragraph({type:'text',text:'Unsafe',marks:[{type,attrs:{color}}]})]};
  assert.equal(f.validRich(doc),false);assert.equal(f.rich(doc),'');
 }
 const doc={type:'doc',content:[paragraph({type:'text',text:'<script>bad</script>',marks:[{type:'textColor',attrs:{color:'blue'}},{type:'highlight',attrs:{color:'yellow'}}]})]};
 assert.match(f.rich(doc),/&lt;script&gt;bad&lt;\/script&gt;/);assert.doesNotMatch(f.rich(doc),/<script>/);
});

test('question rich text renders only while the saved source matches and retains legacy fallback',async()=>{
 const site=await readFile(new URL('../assets/js/site.js',import.meta.url),'utf8');
 const catalog=await readFile(new URL('../assets/js/catalog.js',import.meta.url),'utf8');
 const c={URLSearchParams,location:{search:'?subtes=pu&kategori=contoh-soal&halaman=konsep'},document:{body:{dataset:{learning:'true',editorPreview:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:x=>x}}};
 vm.createContext(c);vm.runInContext(source+'\n'+catalog+'\n'+site,c);
 const doc={type:'doc',content:[paragraph(text('Tebal',['bold']),{type:'math',attrs:{raw:'$x^2$'}})]},value=c.contentFormat.richSource(doc);
 assert.match(c.questionRich({prompt:value,promptRichText:{version:1,source:value,doc}},'prompt'),/<strong>Tebal<\/strong>\$x\^2\$/);
 assert.equal(c.questionRich({prompt:'**Baru**',promptRichText:{version:1,source:value,doc}},'prompt'),'<p><strong>Baru</strong></p>');
});
