import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../assets/js/formatting.js',import.meta.url),'utf8');
const context={};vm.runInNewContext(source,context);const f=context.contentFormat;

test('inline emphasis nests, composes and leaves unfinished markers as text',()=>{
  assert.equal(f.inline('**tebal** *miring* ~~coret~~'),'<strong>tebal</strong> <em>miring</em> <del>coret</del>');
  assert.equal(f.inline('***gabungan***'),'<strong><em>gabungan</em></strong>');
  assert.equal(f.inline('**tebal *miring***'),'<strong>tebal <em>miring</em></strong>');
  assert.equal(f.inline('*miring **tebal***'),'<em>miring <strong>tebal</strong></em>');
  assert.equal(f.inline('~~**lama**~~'),'<del><strong>lama</strong></del>');
  assert.equal(f.inline('**belum selesai'),'**belum selesai');
  assert.equal(f.inline('A - B — C\nbaris kedua'),'A - B — C<br>baris kedua');
});

test('quotes, HTML and escaped formatting stay literal and safe',()=>{
  const html=f.inline('"kutip" \'satu\' & <img src=x onerror=alert(1)> **<script>**');
  assert.equal(html,'&quot;kutip&quot; &#39;satu&#39; &amp; &lt;img src=x onerror=alert(1)&gt; <strong>&lt;script&gt;</strong>');
  assert.equal(f.inline(String.raw`\*biasa\* dan nama_file`),'*biasa* dan nama_file');
  assert.equal(f.inline(String.raw`Harga \$5 dan \$10`),'Harga <span class="format-literal">$</span>5 dan <span class="format-literal">$</span>10');
});

test('LaTeX regions remain intact inside and beside formatting',()=>{
  for(const math of [String.raw`$a_1 * b^2$`,String.raw`$$\frac{1}{2}$$`,String.raw`\(a*b\)`,String.raw`\[x_1\]`]){
    assert.equal(f.inline('**Rumus** '+math),'<strong>Rumus</strong> '+f.escape(math));
    assert.equal(f.clear('**Rumus** '+math),'Rumus '+math);
  }
  assert.equal(f.inline('$$x_1\n+ x_2$$'),'$$x_1\n+ x_2$$');
  assert.equal(f.edit('$x*y$',1,2,'bold').error,'Pilih teks di luar rumus untuk memakai toolbar format.');
});

test('selection formatting toggles and combines without losing cursor position',()=>{
  let edit=f.edit('kata',0,4,'bold');assert.equal(edit.value,'**kata**');
  edit=f.edit(edit.value,2,6,'bold');assert.equal(edit.value,'kata');assert.equal(edit.start,0);assert.equal(edit.end,4);
  edit=f.edit('**kata**',2,6,'italic');assert.equal(edit.value,'***kata***');
  edit=f.edit('***kata***',3,7,'italic');assert.equal(edit.value,'**kata**');
  assert.equal(f.edit('kata',2,2,'strike').value,'ka~~~~ta');
  assert.equal(f.edit(' satu\ndua ',0,10,'bold').value,' **satu**\n**dua** ');
  assert.equal(f.edit('**kata**',0,8,'bold').value,'kata');
});

test('clear formatting respects math, literal escapes and nonselected text',()=>{
  const text=String.raw`**tebal** *miring* ~~lama~~ $a*b$ \*biasa\*`;
  assert.equal(f.edit(text,0,0,'clear').value,String.raw`tebal miring lama $a*b$ \*biasa\*`);
  assert.equal(f.edit('A **kata** B',4,8,'clear').value,'A kata B');
  assert.equal(f.edit('A **kata** B',2,10,'clear').value,'A kata B');
});

test('reader applies the shared renderer to material, questions, options and explanations',async()=>{
  const site=await readFile(new URL('../assets/js/site.js',import.meta.url),'utf8');
  const catalog=await readFile(new URL('../assets/js/catalog.js',import.meta.url),'utf8');
  const ctx={URLSearchParams,location:{search:'?subtes=pu&kategori=materi&halaman=page-1'},document:{body:{dataset:{learning:'true'}},getElementById:()=>({})},window:{contentStore:{imageUrl:()=>''}}};
  vm.runInNewContext(source+'\n'+catalog+'\n'+site.replace(/start\(\);\s*$/,''),ctx);
  ctx.page={title:'Judul',description:'**Deskripsi**',questions:[{prompt:'*Pertanyaan*',options:['~~opsi~~'],answer:'A',explanation:'**Pembahasan**'}],sections:[{heading:'Bagian',content:[{type:'paragraph',text:'**Isi** $x_1$'}]}]};
  const material=vm.runInNewContext('renderMaterial(page)',ctx),example=vm.runInNewContext('renderExample(page)',ctx);
  assert.match(material,/<strong>Isi<\/strong> \$x_1\$/);
  assert.match(example,/<em>Pertanyaan<\/em>/);assert.match(example,/<del>opsi<\/del>/);assert.match(example,/<strong>Pembahasan<\/strong>/);
});


test('guide JSON examples parse correctly and editor fields escape user input',async()=>{
  const source=await readFile(new URL('../pages/admin/formatting.js',import.meta.url),'utf8');
  const element={addEventListener(){},setAttribute(){},querySelector(){return element}};
  let guide;
  const ctx={contentFormat:f,window:{},document:{getElementById:()=>element,addEventListener(){},createElement:()=>({...element}),body:{appendChild(el){guide=el}}}};
  vm.runInNewContext(source,ctx);
  const example=guide.innerHTML.match(/<pre><code>([\s\S]*?)<\/code><\/pre>/)[1];
  const parsed=JSON.parse(example);
  assert.equal(parsed.formula,String.raw`$\frac{1}{2}$`);
  assert.match(parsed.text,/Ia berkata, "Benar"\./);
  assert.ok(guide.innerHTML.includes(String.raw`<code>\\</code> untuk satu backslash`));
  const markup=ctx.window.editorFormatting.field('Teks','</textarea><script>alert(1)</script>','sections.0.content.0.text');
  assert.doesNotMatch(markup,/<script>/);assert.match(markup,/&lt;\/textarea&gt;/);
});


test('multiline selections toggle each option without unbalanced markers',()=>{
  const original='satu\ndua';
  const bold=f.edit(original,0,original.length,'bold');
  assert.equal(bold.value,'**satu**\n**dua**');
  assert.equal(f.edit(bold.value,0,bold.value.length,'bold').value,original);
  const mixed='**satu**\ndua';
  assert.equal(f.edit(mixed,0,mixed.length,'bold').value,'**satu**\n**dua**');
  const formula='$$x_1\n+x_2$$';
  const formatted=f.edit(formula,0,formula.length,'bold');
  assert.equal(f.inline(formatted.value),'<strong>'+formula+'</strong>');
});

test('clear formatting cannot remove operators from a partially selected formula',()=>{
  const text='$x*y*z$';
  assert.ok(f.edit(text,1,6,'clear').error);
  assert.equal(f.edit(text,0,0,'clear').value,text);
});
