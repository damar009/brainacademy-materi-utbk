// Browser/PDF integration checks with synthetic content and isolated auth. No real accounts/data.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),output=resolve(root,process.env.A4_TEST_OUTPUT||'tmp/pdfs/a4-check');
await mkdir(output,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.png':'image/png'};
const server=http.createServer(async(req,res)=>{
  try{
    const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
    if(!path.startsWith(root)){res.writeHead(403).end();return}
    const body=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(body);
  }catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true});
const words=(prefix,count)=>Array.from({length:count},(_,i)=>`${prefix}${i}`).join(' ');
const fixture={title:'Dokumen Uji A4',description:'Konten tersimpan untuk pengujian.',category:'latihan-soal',questions:[
  {prompt:words('Q1kata',180),options:['Pilihan A','Pilihan B','Pilihan C','Pilihan D'],answer:'B',explanation:'PENJELASAN_SATU: penjelasan pertama.'},
  {prompt:words('Q2kata',230),options:['Opsi pertama','Opsi kedua'],answer:'A',explanation:'PENJELASAN_DUA: $x^2 + 1 = 5$.'},
  {prompt:words('Q3panjang',1700),options:['Akhir opsi satu','Akhir opsi dua'],answer:'B',explanation:words('SOLUSIPANJANG',900)},
  {prompt:'SOAL_TERAKHIR $\\frac{1}{2}+\\frac{1}{3}$',options:[],answer:'5/6',explanation:'PENJELASAN_TERAKHIR.'}
]};
const material={title:'Materi Tabel Panjang',description:'Pengujian tabel dan gambar.',category:'materi',sections:[
  {heading:'Awal materi',content:[{type:'paragraph',text:'Pendahuluan. '+words('materi',120)},{type:'formula',text:'\\frac{a+b}{2}'},{type:'image',src:'pages/pu/materi/a4-fixture/images/diagram.png',alt:'Diagram uji',caption:'Caption gambar tetap bersama.'}]},
  {heading:'Tabel panjang',content:[{type:'table',headers:['Kode','Uraian','Nilai'],rows:Array.from({length:65},(_,i)=>[`BARIS_${i}`,words('isi'+i+'-',15),String(i)])},{type:'paragraph',text:'SESUDAH_TABEL'}]},
  {heading:'Baris sangat tinggi',content:[{type:'table',headers:['Nama','Isi panjang'],rows:[['BARIS_TINGGI',words('SEL',1100)],['PENUTUP','Akhir tabel.']]}]}
]};
const diagram='<svg xmlns="http://www.w3.org/2000/svg" width="900" height="360" viewBox="0 0 900 360"><rect width="900" height="360" fill="#f2f8fc"/><path d="M120 280H760L320 60Z" fill="#e0f4f7" stroke="#21436e" stroke-width="5"/><g font-family="Arial" font-size="28" fill="#21436e"><text x="88" y="320">A</text><text x="770" y="300">B</text><text x="307" y="45">C</text><text x="365" y="320">Diagram uji A4</text></g></svg>';
let context,page,role='admin',status='active',online=false,data=fixture,reportedPages;
const contentCalls=[],errors=[];
async function setup(){
  context=await browser.newContext({viewport:{width:1280,height:1000}});page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await context.addInitScript(()=>{localStorage.setItem('nalar_supabase_session',JSON.stringify({access_token:'fixture-only',expires_at:9999999999}));localStorage.setItem('brainacademy.theme','dark')});
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    const json=value=>route.fulfill({json:value});
    if(process.env.A4_PAGINATOR_SOURCE&&url.pathname.endsWith('/assets/js/a4-pagination.js'))return route.fulfill({body:await readFile(process.env.A4_PAGINATOR_SOURCE,'utf8'),contentType:'text/javascript'});
    if(/fonts\.google/.test(url.hostname))return route.fulfill({body:'',contentType:'text/css'});
    if(url.pathname.endsWith('/assets/supabase-config.json'))return json(online?{url:'https://fixture.supabase.co',publishableKey:'fixture'}:{});
    if(url.pathname==='/auth/v1/user')return json({id:'fixture'});
    if(url.pathname==='/rest/v1/editors')return json([{role,status}]);
    if(url.pathname==='/rest/v1/rpc/get_page'){contentCalls.push(JSON.parse(route.request().postData()));return json([{id:'pu/'+data.category+'/a4-fixture',content:data}])}
    if(url.pathname==='/rest/v1/subtest_navigation')return json([]);
    if(url.pathname==='/api/session')return json({authenticated:!!role,user:{role}});
    if(url.pathname.startsWith('/api/content/')){contentCalls.push(url.href);return json({id:'pu/'+data.category+'/a4-fixture',content:data})}
    if(url.pathname.startsWith('/api/navigation/'))return json({materi:true,'contoh-soal':true,'latihan-soal':true});
    if(url.pathname.endsWith('/diagram.png'))return route.fulfill({body:diagram,contentType:'image/svg+xml'});
    return route.continue();
  });
}
const url=category=>origin+`/pages/a4-preview/index.html?subtes=pu&kategori=${category}&halaman=a4-fixture`;
async function ready(){
  await page.waitForFunction(()=>!document.getElementById('a4-print').disabled||document.querySelector('#a4-status.a4-error'));
  assert.equal(await page.locator('#a4-status').getAttribute('class'),null,await page.locator('#a4-status').innerText());
}
async function geometry(target=page){
  const problems=await target.evaluate(()=>[...document.querySelectorAll('.a4-page-content')].flatMap((content,index)=>{
    const bounds=content.getBoundingClientRect(),scale=bounds.width/content.offsetWidth;
    const issues=[];
    for(const node of content.children){const rect=node.getBoundingClientRect();if(rect.bottom>bounds.bottom+1)issues.push(`page ${index+1}: bottom overflow ${rect.bottom-bounds.bottom}`)}
    if(content.scrollWidth>content.clientWidth+2)issues.push(`page ${index+1}: horizontal overflow ${content.scrollWidth-content.clientWidth}`);
    if(!content.textContent.trim())issues.push(`page ${index+1}: empty`);
    return issues;
  }));
  assert.deepEqual(problems,[]);
}
try{
  await setup();
  // Feature gating on reader and direct preview, including pending online accounts.
  for(const entry of [{role:null},{role:'user'},{role:'teacher'},{role:'teacher_admin'},{role:'admin',status:'pending',online:true}]){
    ({role,status='active',online=false}=entry);contentCalls.length=0;
    await page.goto(url('latihan-soal'));
    await page.locator('#a4-status.a4-error').waitFor();assert.equal(contentCalls.length,0,'Unauthorized preview must not fetch content');
  }
  role='admin';status='active';online=false;
  await page.goto(origin+'/pages/belajar/index.html?subtes=pu&kategori=latihan-soal&halaman=a4-fixture');
  await page.locator('#a4-preview-open').waitFor();await page.evaluate(()=>window.scrollTo(0,200));
  const oldScroll=await page.evaluate(()=>window.scrollY);await page.locator('#a4-preview-open').evaluate(button=>button.click());
  await page.waitForURL('**/pages/a4-preview/index.html?*');await ready();
  assert.equal(await page.locator('.a4-question[data-question="4"]').count(),1);
  await page.locator('#a4-back').click();await page.waitForURL('**/pages/belajar/index.html?*');
  await page.locator('#a4-preview-open').waitFor();await page.waitForFunction(y=>window.scrollY===y,oldScroll);
  assert.equal(await page.evaluate(()=>window.scrollY),oldScroll);
  for(const deniedRole of ['user','teacher','teacher_admin']){
    role=deniedRole;await page.reload();await page.locator('#main-content').waitFor();assert.equal(await page.locator('#a4-preview-open').count(),0);
  }
  role='admin';
  await page.goto(url('latihan-soal'));await ready();await geometry();
  assert.equal(await page.locator('[data-question="1"]').count(),1,'Normal question stays whole');
  assert.equal(await page.locator('[data-question="2"]').count(),1,'Normal question stays whole even with blank space');
  assert.ok(await page.locator('[data-question="3"]').count()>1,'Oversized question continues');
  const baseCount=await page.locator('.a4-page').count();
  for(const [answers,explanations] of [[false,false],[true,false],[false,true],[true,true]]){
    await page.locator('#a4-answers').setChecked(answers);await page.locator('#a4-explanations').setChecked(explanations);await ready();await geometry();
    const text=await page.locator('#a4-pages').innerText();
    assert.equal(text.includes('Kunci jawaban:'),answers);
    assert.equal(text.includes('PENJELASAN_SATU'),explanations);
    if(answers||explanations){
      const appendix=await page.locator('.a4-review-start').evaluate(node=>({first:node.parentElement.firstElementChild===node,prior:[...node.closest('main').querySelectorAll('.a4-page-slot')].indexOf(node.closest('.a4-page-slot'))}));assert.ok(appendix.first);assert.ok(appendix.prior>=baseCount);
    }
  }
  // Every source word survives exactly once, despite long paragraph/page splitting.
  const text=await page.locator('#a4-pages').innerText();
  for(const token of ['Q1kata179','Q2kata229','Q3panjang1699','SOLUSIPANJANG899','SOAL_TERAKHIR'])assert.equal(text.split(token).length-1,1,token);
  const count=await page.locator('.a4-page').count();
  await writeFile(resolve(output,'soal-preview-pages.json'),JSON.stringify(await page.locator('.a4-page-content').allTextContents()));
  await page.setViewportSize({width:390,height:844});await geometry();assert.equal(await page.locator('.a4-page').count(),count);await page.setViewportSize({width:1280,height:1000});
  await page.locator('#a4-zoom').selectOption('0.5');assert.equal(await page.locator('.a4-page').count(),count);await geometry();
  await page.pdf({path:resolve(output,'soal.pdf'),preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});
  await writeFile(resolve(output,'soal-pages.txt'),String(count));
  await page.locator('#a4-zoom').selectOption('1');await page.screenshot({path:resolve(output,'soal-preview.png'),fullPage:true});
  await page.locator('.a4-page').first().screenshot({path:resolve(output,'soal-preview-page-1.png')});
  data=material;await page.goto(url('materi'));await ready();await geometry();
  assert.equal(await page.locator('#a4-options').isVisible(),false);
  assert.ok(await page.locator('#a4-pages table').count()>3);
  const materialText=await page.locator('#a4-pages').innerText();
  for(let i=0;i<65;i++)assert.equal((materialText.match(new RegExp(`BARIS_${i}(?![0-9])`,'g'))||[]).length,1,`row ${i}`);
  for(let i=0;i<1100;i++)assert.equal((materialText.match(new RegExp(`SEL${i}(?![0-9])`,'g'))||[]).length,1,`tall cell word ${i}`);
  assert.ok(materialText.includes('SESUDAH_TABEL'));assert.ok(materialText.includes('PENUTUP'));
  assert.equal(await page.locator('#a4-pages table:not(:has(thead))').count(),0);
  await writeFile(resolve(output,'materi-preview-pages.json'),JSON.stringify(await page.locator('.a4-page-content').allTextContents()));
  await page.pdf({path:resolve(output,'materi.pdf'),preferCSSPageSize:true,printBackground:true});
  await writeFile(resolve(output,'materi-pages.txt'),String(await page.locator('.a4-page').count()));
  await page.screenshot({path:resolve(output,'materi-preview.png'),fullPage:true});
  await page.locator('.a4-page').first().screenshot({path:resolve(output,'materi-preview-page-1.png')});
  // Optional private reproduction. The reported content stays outside version control.
  if(process.env.A4_REPORTED_FIXTURE){
    data=JSON.parse(await readFile(process.env.A4_REPORTED_FIXTURE,'utf8'));
    await page.goto(url('materi'));await ready();await geometry();
    const actualText=await page.locator('#a4-pages').innerText();
    for(const section of data.sections)assert.ok(actualText.includes(section.heading),section.heading);
    reportedPages=await page.locator('.a4-page').count();
    await writeFile(resolve(output,'reported-preview-pages.json'),JSON.stringify(await page.locator('.a4-page-content').allTextContents()));
    await page.pdf({path:resolve(output,'reported.pdf'),preferCSSPageSize:true,printBackground:true});
    await writeFile(resolve(output,'reported-pages.txt'),String(reportedPages));
  }
  // A body can fit A4 by itself while its card heading/padding pushes the card over A4.
  // It must split safely instead of treating the section as an oversized atomic element.
  const boundarySection=await page.evaluate(async()=>{
    const {paginateA4}=await import('/assets/js/a4-pagination.js?v=2');
    const section=document.createElement('section');section.className='material-section';section.dataset.continuation='Bagian batas halaman';
    section.innerHTML='<div class="material-section__heading"><h2>Bagian batas halaman</h2></div><div class="material-section__body">'+Array.from({length:39},(_,i)=>`<p style="margin:0;line-height:24px">BATAS_${i}</p>`).join('')+'</div>';
    const mount=document.getElementById('a4-pages');const sheets=paginateA4([section],mount);
    return {count:sheets.length,text:mount.innerText};
  });assert.ok(boundarySection.count>1);for(let i=0;i<39;i++)assert.equal((boundarySection.text.match(new RegExp(`BATAS_${i}(?![0-9])`,'g'))||[]).length,1);await geometry();
  // Exercise rowspan groups larger than a sheet directly against the paginator.
  const merged=await page.evaluate(async()=>{
    const {paginateA4}=await import('/assets/js/a4-pagination.js?v=2');
    const wrap=document.createElement('div');wrap.className='a4-table-wrap';
    wrap.innerHTML='<table><thead><tr><th>Kelompok</th><th>Isi</th></tr></thead><tbody>'+Array.from({length:38},(_,i)=>`<tr>${i===0?'<td rowspan="38">SEL_GABUNGAN</td>':''}<td>MERGE_${i} ${'isi '.repeat(80)}</td></tr>`).join('')+'</tbody></table>';
    const mount=document.getElementById('a4-pages');const result=paginateA4([wrap],mount);
    return {count:result.length,text:mount.innerText};
  });assert.ok(merged.count>1);for(let i=0;i<38;i++)assert.ok(merged.text.includes(`MERGE_${i}`));await geometry();
  const longOption=await page.evaluate(async()=>{
    const {paginateA4}=await import('/assets/js/a4-pagination.js?v=2');
    const article=document.createElement('article');article.className='a4-question';article.dataset.continuation='Soal 1';
    article.innerHTML='<h2 class="a4-question-label">Soal 1</h2><div class="a4-rich"><p>Pertanyaan dengan opsi panjang.</p></div><div class="a4-options"><div class="a4-option"><strong>A.</strong><div class="a4-rich"><p>'+Array.from({length:1400},(_,i)=>'OPSI'+i).join(' ')+'</p></div></div></div>';
    const mount=document.getElementById('a4-pages');paginateA4([article],mount);
    return {text:mount.innerText,orphan:[...mount.querySelectorAll('.a4-option')].some(option=>!option.querySelector('.a4-rich')?.textContent.trim())};
  });assert.equal(longOption.orphan,false);assert.ok(longOption.text.includes('OPSI1399'));await geometry();
  // Full saved solutions are available to privileged staff through both local and online stores.
  data=fixture;role='superadmin';online=true;contentCalls.length=0;
  await context.close();await setup();await page.goto(url('contoh-soal'));await ready();
  assert.ok(contentCalls.some(call=>call.for_edit===true));
  // Revoking access after preview is open prevents its print action.
  role='teacher';await page.locator('#a4-print').click();await page.locator('#a4-status.a4-error').waitFor();assert.equal(await page.locator('.a4-page').count(),0);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,output,questionPages:count,mergedTablePages:merged.count,reportedPages}));
}finally{await context?.close();await browser.close();await new Promise(resolve=>server.close(resolve))}
