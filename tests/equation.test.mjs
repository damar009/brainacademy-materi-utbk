import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {readEquation,prepareEquation,formulaSource,equationTemplates} from '../pages/admin/equation.js';

test('equation input accepts bare LaTeX and all supported surrounding delimiters',()=>{
 for(const [input,tex,display] of [
  [String.raw`\frac{a}{b}`,String.raw`\frac{a}{b}`,false],['$x^2$','x^2',false],['$$x^2$$','x^2',true],
  [String.raw`\(x^2\)`,'x^2',false],[String.raw`\[x^2\]`,'x^2',true],
 ])assert.deepEqual(readEquation(input),{tex,display});
 assert.equal(prepareEquation('$x^2$').raw,'$x^2$');assert.equal(prepareEquation(String.raw`\(x^2\)`,true).raw,'$$x^2$$');
});
test('equation presets and display math render immediately, while invalid or empty input cannot be inserted',()=>{
 const presets=equationTemplates.flatMap(group=>group.items);
 assert.equal(new Set(presets.map(([label])=>label)).size,presets.length);
 for(const [label,,tex] of presets){
  assert.match(prepareEquation(tex).html,/class="katex"/,label);assert.match(prepareEquation(tex,true).html,/katex-display/,label);
 }
 for(const label of ['Kurung menyesuaikan ukuran','Bilangan real','Limit','Penjumlahan','Akar pangkat n','Diferensial tegak','Alfa','Beta','Gamma','Theta','Pi','Penarikan simpulan','Persamaan sejajar','Array rcl'])assert.ok(presets.some(item=>item[0]===label),label);
 assert.equal(presets.find(item=>item[0]==='Gamma')[2],String.raw`\gamma`);
 for(const tex of ['', '   ', '$$', '$$ $$'])assert.throws(()=>prepareEquation(tex),/Tulis rumus/);
 for(const tex of [String.raw`\frac{a}{`,String.raw`\unknowncommand{x}`])assert.throws(()=>prepareEquation(tex),/KaTeX parse error/);
 assert.throws(()=>prepareEquation('x'.repeat(19001)),/terlalu panjang/);
 const html=prepareEquation(String.raw`\href{javascript:alert(1)}{x}`).html;assert.doesNotMatch(html,/<a\b|href="javascript|onclick=|<script\b/);
});
test('multiline structure presets preserve their line breaks through editing and reader rendering',async()=>{
 const ctx={};vm.runInNewContext(await readFile(new URL('../assets/js/formatting.js',import.meta.url),'utf8'),ctx);
 for(const label of ['Matriks','Penarikan simpulan','Persamaan sejajar','Array rcl']){
  const tex=equationTemplates.flatMap(group=>group.items).find(item=>item[0]===label)[2];
  assert.match(tex,/\n/,label);assert.doesNotMatch(tex,/&#x20;/,label);
  const {raw}=prepareEquation(tex),doc={type:'doc',content:[{type:'paragraph',content:[{type:'math',attrs:{raw}}]}]};
  assert.equal(ctx.contentFormat.validRich(doc),true,label);
  assert.equal(ctx.contentFormat.richSource(doc),raw,label);
  assert.equal(ctx.contentFormat.mathAt(raw,0),raw,label);
  assert.equal(ctx.contentFormat.paragraph({text:raw,richText:{version:1,source:raw,doc}}),'<p>'+ctx.contentFormat.escape(raw)+'</p>',label);
 }
});
test('inserted equations retain delimiters, text placement and rich cell metadata on saved pages',async()=>{
 const ctx={};vm.runInNewContext(await readFile(new URL('../assets/js/formatting.js',import.meta.url),'utf8'),ctx);const f=ctx.contentFormat;
 for(const display of [false,true]){
  const {raw}=prepareEquation(String.raw`\frac{1}{2}`,display);
  const doc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Nilai '},{type:'math',attrs:{raw}},{type:'text',text:' selesai.'}]}]};
  assert.equal(f.validRich(doc),true);const source=f.richSource(doc);assert.equal(source,'Nilai '+raw+' selesai.');
  const saved=JSON.parse(JSON.stringify({version:1,source,doc}));
  assert.equal(f.paragraph({text:source,richText:saved}),'<p>Nilai '+raw+' selesai.</p>');
  assert.match(f.tableCell({headers:['Judul'],rows:[[source]],richCells:{'0:0':saved}},0,0,{math:tex=>'<math>'+f.escape(tex)+'</math>'}),/<math>/);
 }
});

test('formula blocks use the shared equation control and keep their existing bare-LaTeX schema',async()=>{
 const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
 const [script,catalog,codec,format,reader]=await Promise.all(['pages/admin/script.js','assets/js/catalog.js','pages/admin/document.js','assets/js/formatting.js','assets/js/site.js'].map(read));
 const calls=[],fieldContext={editorRichText:{formulaField(...args){calls.push(args);return 'equation-control';}}};
 vm.createContext(fieldContext);vm.runInContext(script.slice(script.indexOf('function field('),script.indexOf('function imageEditor(')),fieldContext);
 assert.equal(fieldContext.field('Rumus LaTeX','ax^2+bx+c=0','sections.0.content.0.text',true),'equation-control');
 assert.deepEqual(calls[0],['Rumus LaTeX','ax^2+bx+c=0','sections.0.content.0.text']);
 const c={structuredClone,URLSearchParams,location:{search:'?subtes=pu&kategori=materi&halaman=konsep'},document:{body:{dataset:{learning:'true',editorPreview:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:x=>x}}};
 vm.createContext(c);vm.runInContext(format+'\n'+catalog+'\n'+codec+'\n'+reader,c);
 const {tex}=prepareEquation(String.raw`$$\frac{-b\pm\sqrt{b^2-4ac}}{2a}$$`,true);
 const page=c.editorDocument.prepare('pu/materi/konsep',{title:'Persamaan',category:'materi',sections:[{heading:'Rumus',content:[{type:'formula',text:tex}]}]});
 assert.equal(page.sections[0].content[0].type,'formula');assert.equal(page.sections[0].content[0].text,tex);
 assert.equal(tex.includes('$'),false);
 const html=c.learningPageRenderer.render(page);assert.ok(html.includes('$$'+tex+'$$'));assert.equal(html.includes('$$$$'),false);
});

test('pasted formula delimiters are stripped without changing incomplete input or trailing editing spaces',()=>{
 for(const input of ['$x^2$','$$x^2$$',String.raw`\(x^2\)`,String.raw`\[x^2\]`])assert.equal(formulaSource(input),'x^2');
 for(const input of ['', '$', '$$', '$$x', 'x + ', String.raw`\frac{a}{`])assert.equal(formulaSource(input),input);
});
