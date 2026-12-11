import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {readEquation,prepareEquation} from '../pages/admin/equation.js';

test('equation input accepts bare LaTeX and all supported surrounding delimiters',()=>{
 for(const [input,tex,display] of [
  [String.raw`\frac{a}{b}`,String.raw`\frac{a}{b}`,false],['$x^2$','x^2',false],['$$x^2$$','x^2',true],
  [String.raw`\(x^2\)`,'x^2',false],[String.raw`\[x^2\]`,'x^2',true],
 ])assert.deepEqual(readEquation(input),{tex,display});
 assert.equal(prepareEquation('$x^2$').raw,'$x^2$');assert.equal(prepareEquation(String.raw`\(x^2\)`,true).raw,'$$x^2$$');
});
test('equation presets and display math render immediately, while invalid or empty input cannot be inserted',()=>{
 for(const tex of [String.raw`\frac{a}{b}`,'x^{n}',String.raw`\sqrt{x}`,String.raw`\sum_{i=1}^{n} a_i`,String.raw`\int_{a}^{b} f(x)\,dx`,String.raw`\begin{pmatrix}a & b \\ c & d\end{pmatrix}`]){
  assert.match(prepareEquation(tex).html,/class="katex"/);assert.match(prepareEquation(tex,true).html,/katex-display/);
 }
 for(const tex of ['', '   ', '$$', '$$ $$'])assert.throws(()=>prepareEquation(tex),/Tulis rumus/);
 for(const tex of [String.raw`\frac{a}{`,String.raw`\unknowncommand{x}`])assert.throws(()=>prepareEquation(tex),/KaTeX parse error/);
 assert.throws(()=>prepareEquation('x'.repeat(19001)),/terlalu panjang/);
 const html=prepareEquation(String.raw`\href{javascript:alert(1)}{x}`).html;assert.doesNotMatch(html,/<a\b|href="javascript|onclick=|<script\b/);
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
