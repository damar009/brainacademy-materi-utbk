import {paginateA4} from './a4-pagination.js?v=2';

export const isA4Account=account=>account?.editorStatus==='active'&&['admin','superadmin'].includes(account.editorRole);

async function requireA4Account(){
  const store=window.contentStore;
  let account;
  if(await store.ready)account=await store.editor();
  else{
    const response=await fetch(new URL('api/session',document.baseURI),{credentials:'same-origin',cache:'no-store'});
    const session=response.ok?await response.json():null;
    if(session?.authenticated)account={editorRole:session.user?.role,editorStatus:'active'};
  }
  if(!isA4Account(account))throw Error('A4 Preview hanya tersedia untuk Admin dan Super Admin aktif.');
  return account;
}

const RETURN_KEY='brainacademy.a4-reader-return';
function returnState(){try{return JSON.parse(sessionStorage.getItem(RETURN_KEY)||'null')}catch{return null}}

export function mountReaderAction({id}){
  const header=document.querySelector('.hero');
  if(!header||document.getElementById('a4-preview-open'))return;
  const style=document.createElement('style');
  style.textContent=`.hero.hero--compact{position:relative}.a4-reader-action{position:absolute;right:20px;top:18px;display:grid;place-items:center;width:42px;height:42px;border:1px solid #ffffff90;border-radius:9px;background:#fff;color:#21436e;cursor:pointer}.a4-reader-action svg{width:22px;height:22px}@media print{.a4-reader-action{display:none!important}}`;
  document.head.append(style);
  const button=document.createElement('button');button.id='a4-preview-open';button.type='button';button.className='a4-reader-action';button.title='A4 Preview / Export PDF';button.setAttribute('aria-label',button.title);
  button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6zM17 12h2"/></svg>';
  header.append(button);
  const restore=()=>{
    const saved=returnState();if(saved?.reader!==location.href)return;
    try{sessionStorage.removeItem(RETURN_KEY)}catch{}
    const scroll=()=>window.scrollTo({left:saved.x,top:saved.y,behavior:'instant'});
    requestAnimationFrame(()=>{scroll();requestAnimationFrame(scroll)});button.focus({preventScroll:true});
  };
  window.addEventListener('pageshow',restore);restore();
  button.addEventListener('click',()=>{
    const route=globalThis.learningCatalog.parse(id),url=new URL('pages/a4-preview/index.html',document.baseURI);
    url.searchParams.set('subtes',route.subtest);url.searchParams.set('kategori',route.category);url.searchParams.set('halaman',route.slot);
    try{sessionStorage.setItem(RETURN_KEY,JSON.stringify({reader:location.href,preview:url.href,x:window.scrollX,y:window.scrollY}))}catch{}
    location.href=url.href;
  });
}

function element(tag,className,html){
  const node=document.createElement(tag);if(className)node.className=className;if(html!==undefined)node.innerHTML=html;return node;
}

export function documentUnits(data,route,{answers=false,explanations=false}={}){
  const format=globalThis.contentFormat,esc=format.escape,renderer=globalThis.learningPageRenderer;
  const category={'materi':'Materi','contoh-soal':'Contoh Soal','latihan-soal':'Latihan Soal'}[route.category];
  const intro=element('header','a4-intro',`<p class="a4-meta">BRAIN ACADEMY · ${esc(globalThis.learningCatalog.get(route.subtest).title)} · ${category}</p><h1>${esc(data.title)}</h1>${data.description?`<div class="a4-rich">${format.blocks(data.description)}</div>`:''}`);
  const units=[intro];
  if(route.category==='materi'){
    (data.sections||[]).forEach((part,index)=>{
      const holder=element('div','',renderer.renderMaterialSection(part,index)),section=holder.firstElementChild;
      section.dataset.continuation=part.heading;units.push(section);
    });
  }else{
    (data.questions||[]).forEach((question,index)=>{
      const article=element('article','a4-question');article.dataset.question=String(index+1);article.dataset.continuation=`Soal ${index+1}`;
      article.append(element('h2','a4-question-label',`Soal ${index+1}`));
      if(question.topic)article.append(element('p','a4-meta',esc(question.topic)));
      article.append(element('div','a4-rich',format.paragraph({text:question.prompt||'',richText:question.promptRichText})));
      const images=element('div','a4-images',renderer.renderImages(question.images));if(images.childNodes.length)article.append(images);
      if(question.options?.length){
        const options=element('div','a4-options');
        question.options.forEach((option,n)=>options.append(element('div','a4-option',`<strong>${String.fromCharCode(65+n)}.</strong><div class="a4-rich">${format.paragraph({text:option,richText:question.optionsRichText?.[n]})}</div>`)));
        article.append(options);
      }else article.append(element('p','a4-short-answer','Jawaban: ................................................................................'));
      units.push(article);
    });
    const reviews=[];
    (data.questions||[]).forEach((question,index)=>{
      const answer=typeof question.answer==='number'?String.fromCharCode(65+question.answer):question.answer;
      const hasAnswer=answers&&answer!==null&&answer!==undefined&&String(answer).trim()!=='';
      const hasExplanation=explanations&&typeof question.explanation==='string'&&question.explanation.trim()!=='';
      if(!hasAnswer&&!hasExplanation)return;
      const review=element('article','a4-review');review.dataset.review=String(index+1);review.dataset.continuation=`Pembahasan soal ${index+1}`;
      review.append(element('h3','a4-question-label',`Soal ${index+1}`));
      if(hasAnswer)review.append(element('p','a4-answer',`<strong>Kunci jawaban:</strong> ${esc(answer)}`));
      if(hasExplanation)review.append(element('div','a4-rich',format.paragraph({text:question.explanation,richText:question.explanationRichText})));
      reviews.push(review);
    });
    if(reviews.length){
      const title=element('h2','a4-review-title',answers&&explanations?'Kunci Jawaban dan Pembahasan':answers?'Kunci Jawaban':'Pembahasan');title.dataset.newPage='true';
      // Keep the appendix heading with its first answer, even on a very long review.
      const first=element('section','a4-review-start');first.dataset.newPage='true';first.append(title,reviews.shift());units.push(first,...reviews);
    }
  }
  return units;
}

async function prepareAssets(source){
  await globalThis.contentFormat.renderMath(source);
  await Promise.all([...source.querySelectorAll('img')].map(async img=>{
    img.loading='eager';
    try{await img.decode()}catch{throw Error(`Gambar belum dapat dimuat: ${img.alt||'gambar pada dokumen'}. Muat ulang preview sebelum mencetak.`)}
  }));
  // Math CSS is loaded dynamically. Wait before fonts.ready and DOM measurement.
  await Promise.all([...document.querySelectorAll('link[rel="stylesheet"]')].map(link=>link.sheet?Promise.resolve():new Promise((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);link.removeEventListener('load',loaded);link.removeEventListener('error',failed)};
    const loaded=()=>{cleanup();resolve()},failed=()=>{cleanup();reject(Error('Gaya dokumen belum dapat dimuat. Muat ulang preview.'))};
    const timer=setTimeout(failed,15000);link.addEventListener('load',loaded,{once:true});link.addEventListener('error',failed,{once:true});
  })));
  await document.fonts.ready;
  source.querySelectorAll('table').forEach(table=>{
    const cols=[...table.querySelectorAll(':scope>colgroup>col')],widths=cols.map(col=>parseFloat(col.style.width)||1),total=widths.reduce((a,b)=>a+b,0);
    cols.forEach((col,i)=>col.style.width=widths[i]/total*100+'%');table.style.minWidth='0';
  });
  // Scale only oversize graphics/formulas, keeping paragraph and question text readable.
  source.querySelectorAll('.katex-display').forEach(formula=>{
    const width=formula.clientWidth,ink=formula.scrollWidth;if(ink>width&&width)formula.style.fontSize=(width/ink*100)+'%';
  });
}

async function startPreview(){
  const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),catalog=globalThis.learningCatalog;
  const route={subtest:params.get('subtes')||'pu',category:params.get('kategori')||'materi',slot:params.get('halaman')||''};
  const pages=$('a4-pages'),status=$('a4-status'),print=$('a4-print'),options=$('a4-options');
  const readerUrl=()=>new URL(catalog.url(route.subtest,route.category,route.slot),document.baseURI).href;
  const back=()=>{
    const saved=returnState();
    if(saved?.preview===location.href){
      try{
        const previous=new URL(saved.reader);
        if(previous.origin===location.origin){
          const referrer=document.referrer?new URL(document.referrer):null;
          if(referrer&&previous.pathname===referrer.pathname&&previous.search===referrer.search)history.back();
          else location.href=previous.href;
          return;
        }
      }catch{}
    }
    location.href=readerUrl();
  };
  $('a4-back').addEventListener('click',back);
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();back()}});
  let data,generation=0,ready=false;
  function zoom(){
    const sheet=pages.querySelector('.a4-page');if(!sheet)return;
    const width=sheet.offsetWidth,height=sheet.offsetHeight,selection=$('a4-zoom').value;
    const scale=selection==='fit'?Math.min(1,Math.max(.1,(pages.clientWidth-36)/width)):Number(selection);
    pages.querySelectorAll('.a4-page-slot').forEach(slot=>{slot.style.width=width*scale+'px';slot.style.height=height*scale+'px';slot.firstElementChild.style.transform=`scale(${scale})`});
  }
  $('a4-zoom').addEventListener('change',zoom);window.addEventListener('resize',zoom);
  function fail(error){ready=false;print.disabled=true;pages.replaceChildren();pages.setAttribute('aria-busy','false');$('a4-count').textContent='';status.classList.add('a4-error');status.textContent=error.message||'Preview A4 belum dapat dimuat.'}
  async function render(){
    const request=++generation;ready=false;print.disabled=true;status.classList.remove('a4-error');status.textContent='Menyusun halaman A4…';pages.setAttribute('aria-busy','true');
    const source=element('div','a4-source a4-document');source.setAttribute('aria-hidden','true');
    const units=documentUnits(data,route,{answers:$('a4-answers').checked,explanations:$('a4-explanations').checked});source.append(...units);document.body.append(source);
    try{
      await prepareAssets(source);if(request!==generation)return;
      const sheets=paginateA4(units,pages);zoom();ready=true;print.disabled=false;$('a4-zoom').disabled=false;
      $('a4-count').textContent=`${sheets.length} halaman`;
      const hasUnavailable=(data.questions||[]).some(q=>$('a4-answers').checked&&(q.answer===null||q.answer===undefined||q.answer==='')||$('a4-explanations').checked&&!q.explanation?.trim());
      status.textContent=hasUnavailable?'Dokumen siap. Kunci atau pembahasan yang belum tersedia dilewati.':'Dokumen siap. Cetak / Simpan PDF untuk menyimpan lembar yang sama sebagai PDF.';
      pages.setAttribute('aria-busy','false');
    }catch(error){if(request===generation)fail(error)}finally{source.remove()}
  }
  options.addEventListener('change',render);
  print.addEventListener('click',async()=>{
    if(!ready)return;print.disabled=true;
    try{await requireA4Account();if(ready)window.print()}catch(error){fail(error)}finally{print.disabled=!ready}
  });
  // Ctrl/Cmd+P must not print stale pages during an options update or load failure.
  window.addEventListener('beforeprint',()=>{pages.hidden=!ready});
  window.addEventListener('afterprint',()=>{pages.hidden=false});
  try{
    if(!route.slot||!catalog.parse(catalog.pageId(route.subtest,route.category,route.slot)))throw Error('Pilih satu laman materi atau soal untuk membuka A4 Preview.');
    await requireA4Account();
    // for_edit retrieves the full SAVED document for privileged staff, including hidden solutions.
    data=await window.contentStore.page(catalog.pageId(route.subtest,route.category,route.slot),{editing:true});
    document.title=(data.title||'Bahan Ajar').replace(/[\\/:*?"<>|]/g,'-')+' — A4';
    options.hidden=route.category==='materi';options.disabled=false;
    await render();
  }catch(error){fail(error)}
}

if(typeof document!=='undefined'&&document.body?.dataset.a4Preview==='true'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startPreview,{once:true});else startPreview();
}
