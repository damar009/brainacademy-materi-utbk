const sections = [
  ['beranda', 'Beranda', 'index.html'],
  ['materi', 'Materi', 'pages/materi/index.html'],
  ['contoh-soal', 'Contoh Soal', 'pages/contoh-soal/index.html'],
  ['latihan-soal', 'Latihan Soal', 'pages/latihan-soal/index.html']
];
const catalog = globalThis.learningCatalog;
const params = new URLSearchParams(location.search);
const isLearning = document.body.dataset.learning === 'true';
const subtestId = isLearning ? params.get('subtes') || 'pu' : 'pu';
const subtest = catalog.get(subtestId);
const current = isLearning ? params.get('kategori') || 'materi' : document.body.dataset.section || 'beranda';
let slot = isLearning ? params.get('halaman') || '' : document.body.dataset.number ? 'page-'+document.body.dataset.number : '';
const isDetail = !!slot;
const app = document.getElementById('app');
let navigationVisibility = catalog.navigationDefaults();
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const rich = value => globalThis.contentFormat.inline(value);
async function renderMath(root){
  try { await globalThis.contentFormat.renderMath(root); }
  catch(error){ console.warn('Rumus belum dapat dirender:',error); }
}
const sectionName = id => sections.find(item => item[0] === id)?.[1] || 'Beranda';
const sectionURL = id => id==='beranda'?'index.html':catalog.url(subtestId,id);
const pageURL = id => catalog.url(subtestId,id,slot);
const icons = {'materi':'✦','contoh-soal':'◈','latihan-soal':'✎'};
function hero() {
  return `<header class="hero hero--compact"><a class="brand" href="index.html" aria-label="Brain Academy, kembali ke beranda"><strong>BRAIN <span>ACADEMY</span></strong><small>By Ruangguru</small></a></header>`;
}
function pageIntro(data,label){return `<div class="material-intro page-intro"><div><span class="material-intro__eyebrow">${esc(label)}</span><h1>${esc(data.title)}</h1></div></div>`;}

function navigation() {
  const categoryLinks=sections.filter(([id])=>(current!=='beranda'||id==='beranda')&&navigationVisibility[id]!==false).map(([id,label])=>id==='beranda'?`<a href="${sectionURL(id)}" ${id===current?'aria-current="page"':''}>${esc(label)}</a>`:`<details class="nav-category" data-category="${id}"${id===current?' data-current="true"':''}><summary>${esc(label)}<span class="nav-category-chevron" aria-hidden="true"></span></summary><div class="nav-category-panel"><a class="nav-category-all" href="${sectionURL(id)}">Semua ${esc(label)}</a><div class="nav-category-pages" data-category-pages="${id}" aria-live="polite"><p>Memuat halaman…</p></div></div></details>`).join('');
  return `<nav class="site-nav" aria-label="Navigasi utama"><button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav-links">Daftar halaman <span aria-hidden="true">☰</span></button><div class="nav-links" id="nav-links">${current!=='beranda'?`<label class="subtest-switch">Subtes <select id="subtest-switch" aria-label="Pilih subtes">${catalog.subtests.map(item=>`<option value="${item.id}" ${item.id===subtestId?'selected':''}>${esc(item.title)}</option>`).join('')}</select></label>`:''}${categoryLinks}<a id="site-login-link" href="pages/login/index.html">Masuk</a><a id="site-profile-link" href="pages/admin/profile.html" hidden>Profil</a></div></nav>`;
}
function initCategoryDropdowns(){
  const menus=[...document.querySelectorAll('.nav-category')],loaded=new Set(),loading=new Set();
  if(!menus.length)return;
  const closeOthers=active=>menus.forEach(menu=>{if(menu!==active)menu.open=false});
  async function load(menu){
    const category=menu.dataset.category,body=menu.querySelector('[data-category-pages]');
    if(loaded.has(category)||loading.has(category))return;
    if(document.body.dataset.editorPreview==='true'){body.innerHTML='<p>Buka versi tersimpan untuk menjelajahi halaman.</p>';return;}
    loading.add(category);body.innerHTML='<p>Memuat halaman…</p>';body.setAttribute('aria-busy','true');
    try{
      const rows=await window.contentStore.summaries(category,subtestId);
      body.innerHTML=rows.length?rows.map(item=>{const route=catalog.parse(item.id);if(!route||route.subtest!==subtestId||route.category!==category)return '';return `<a href="${catalog.url(route.subtest,category,route.slot)}"${category===current&&route.slot===slot?' aria-current="page"':''}>${esc(item.title)}</a>`}).join(''):'<p>Belum ada halaman pada kategori ini.</p>';
      loaded.add(category);
    }catch{body.innerHTML='<p>Daftar halaman belum dapat dimuat.</p><button type="button" class="nav-category-retry">Coba lagi</button>';body.querySelector('button').addEventListener('click',()=>load(menu));}
    finally{loading.delete(category);body.removeAttribute('aria-busy');}
  }
  menus.forEach(menu=>{
    menu.addEventListener('toggle',()=>{if(menu.open){closeOthers(menu);load(menu)}});
    menu.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();menu.open=false;menu.querySelector('summary').focus();return;}
      if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
      if(event.target.tagName==='SUMMARY'&&!['ArrowDown','ArrowUp'].includes(event.key))return;
      event.preventDefault();menu.open=true;const links=[...menu.querySelectorAll('a')],index=links.indexOf(document.activeElement);
      const next=event.key==='Home'?0:event.key==='End'?links.length-1:event.key==='ArrowUp'?(index<=0?links.length-1:index-1):(index+1)%links.length;links[next]?.focus();
    });
  });
  document.addEventListener('click',event=>{if(!event.target.closest('.nav-category'))closeOthers(null)});
}
function footer() {
  const links=current==='beranda'?`<a href="index.html#pilih-subtes">Jelajahi subtes <span aria-hidden="true">↗</span></a>`:
    sections.filter(([id])=>id!=='beranda'&&navigationVisibility[id]!==false).map(([id,label])=>`<a href="${sectionURL(id)}">${esc(label)} <span aria-hidden="true">↗</span></a>`).join('');
  return `<footer class="site-footer site-footer--learning"><div class="learning-footer__main"><div class="learning-footer__identity"><a class="learning-footer__brand" href="index.html" aria-label="Brain Academy, beranda"><span class="learning-footer__mark" aria-hidden="true">✦</span><span><strong>BRAIN <span>ACADEMY</span></strong><small>By Ruangguru</small></span></a><p>Pahami materi, pelajari contoh, lalu uji kemampuanmu.</p></div><nav class="learning-footer__navigation" aria-label="Tautan belajar"><span class="learning-footer__label">${current==='beranda'?'MULAI BELAJAR':esc(subtest.title)}</span><div class="learning-footer__links"><a href="index.html">Beranda</a>${links}</div></nav></div><div class="learning-footer__bottom"><p><span class="learning-footer__dot" aria-hidden="true"></span>Bahan Ajar UTBK–SNBT <span aria-hidden="true">·</span> Tim Pembuat Bahan Ajar</p><div class="learning-footer__utilities"><a id="site-editor-link" href="pages/admin/index.html?page=${encodeURIComponent(current==='beranda'?'beranda':catalog.pageId(subtestId,current,slot))}" hidden>Editor halaman</a><button type="button" id="site-logout" hidden>Keluar</button><a class="learning-footer__top" href="${esc(current==='beranda'?'index.html':pageURL(current))}#app">Kembali ke atas <span aria-hidden="true">↑</span></a></div></div></footer>`;
}
function card(title, icon, body, id='') {return `<section class="card-materi"${id ? ` id="${id}"` : ''}><div class="card-materi__header"><span class="card-materi__icon" aria-hidden="true">${icon}</span><h2>${esc(title)}</h2></div>${body}</section>`;}
function breadcrumb(title) {return `<div class="breadcrumb"><a href="index.html">Beranda</a><span aria-hidden="true">/</span><a href="${catalog.url(subtestId)}">${esc(subtest?.title)}</a><span aria-hidden="true">/</span><a href="${sectionURL(current)}">${esc(sectionName(current))}</a>${isDetail ? `<span aria-hidden="true">/</span><span aria-current="page">${esc(title || 'Halaman')}</span>` : ''}</div>`;}
function renderImage(item){const src=window.contentStore?.imageUrl(String(item?.src||''))||'';if(!src)return '';return `<figure class="content-image"><img src="${esc(src)}" alt="${esc(item.alt||'')}" loading="lazy">${item.caption?`<figcaption>${esc(item.caption)}</figcaption>`:''}</figure>`}
function renderImages(items){return (items||[]).map(renderImage).join('')}
function homeImagesAt(data,place){return renderImages((data.images||[]).filter(item=>(item.placement||'overview')===place))}
function renderHome(data) {
  const copy=data.homeCopy||{};
  const framework = data.framework || {};
  const groups=data.testGroups||[];
  const editableHome=data.homeContentVersion===1;
  const details=groups.flatMap(group=>group.subtests||[]);
  const categories=catalog.subtests.map((item,index)=>{
    const info=details.find(entry=>entry.title===item.title);
    const meta=info&&!editableHome?`<span>${esc(info.questions)} soal</span><span aria-hidden="true">·</span><span>${esc(String(info.minutes).replace('.',','))} menit</span>`:`<span>${esc(item.group)}</span>`;
    return `<a class="home-subtest" href="${catalog.url(item.id)}"><span class="home-subtest__top"><span class="home-subtest__number">${String(index+1).padStart(2,'0')}</span><span class="home-subtest__arrow" aria-hidden="true">↗</span></span><span class="home-subtest__group">${esc(item.group)}</span><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p><span class="home-subtest__meta">${meta}</span></a>`;
  }).join('');
  const groupCards=groups.map(group=>`<article class="home-map__group"><div><h3>${esc(group.title)}</h3><p>${rich(group.description)}</p></div><ul>${(group.subtests||[]).map(item=>`<li><span>${esc(item.title)}</span><span>${esc(item.questions)} soal <i aria-hidden="true">·</i> ${esc(String(item.minutes).replace('.',','))} menit</span></li>`).join('')}</ul></article>`).join('');
  const source=data.source?.url?`<a class="home-source" href="${esc(data.source.url)}" target="_blank" rel="noopener noreferrer">${esc(data.source.label||'Sumber informasi')} <span aria-hidden="true">↗</span></a>`:'';
  return `${hero()}${navigation()}<main id="main-content" class="home-main"><section class="home-hero"><div class="home-hero__content"><span class="home-eyebrow"><span aria-hidden="true">✦</span> BAHAN AJAR UTBK–SNBT</span><h1>${copy.heroHeading?esc(copy.heroHeading):'Langkah kecil hari ini,<br><em>lebih siap</em> untuk nanti.'}</h1><p>${esc(copy.heroDescription||'Kenali subtesnya, pahami materinya, dan latih kemampuanmu selangkah demi selangkah.')}</p><div class="home-hero__actions"><a class="home-primary" href="#pilih-subtes">Mulai belajar <span aria-hidden="true">↗</span></a><a class="home-secondary" href="#peta-tes">Kenali struktur tes <span aria-hidden="true">↓</span></a></div></div><div class="home-hero__aside"><span class="home-hero__aside-label">PERSIAPAN UTBK</span><span class="home-hero__spark" aria-hidden="true">✳</span><p>Satu tujuan.<br><strong>Tujuh subtes.</strong></p><div class="home-hero__steps"><span>01 &nbsp; Pahami konsep</span><span>02 &nbsp; Pelajari contoh</span><span>03 &nbsp; Coba latihan</span></div></div></section>${editableHome?'':`<section class="home-overview" aria-labelledby="home-overview-title"><div><span class="home-kicker">SEKILAS TENTANG TES</span><h2 id="home-overview-title">${esc(copy.overviewTitle||'Gambaran UTBK–SNBT 2026')}</h2><p>${rich(framework.description||data.description)}</p>${source}</div><div class="home-overview__stats"><div><strong>${esc(framework.durationMinutes||195)}</strong><span>menit total tes</span></div><div><strong>${esc(framework.groups?.length||2)}</strong><span>kelompok tes</span></div><div><strong>7</strong><span>subtes</span></div></div></section>`}${homeImagesAt(data,'overview')}<section class="home-subtests" id="pilih-subtes"><div class="home-section-heading"><div><span class="home-kicker">PILIH JALUR BELAJARMU</span><h2>${esc(copy.startTitle||'Mulai belajar')}</h2><p>Pilih subtes untuk menjelajahi materi dan latihan yang tersedia.</p></div><span class="home-section-count">07 <span>SUBTES</span></span></div><div class="home-subtest-grid">${categories}</div></section>${homeImagesAt(data,'categories')}${editableHome?`<div id="peta-tes" class="home-information">${(data.sections||[]).map((section,i)=>renderMaterialSection(section,i)).join('')}${source}</div>`:`${(data.sections||[]).map((section,i)=>renderMaterialSection(section,i)).join('')}<section class="home-map" id="peta-tes"><div class="home-section-heading"><div><span class="home-kicker">RANCANG STRATEGIMU</span><h2>${esc(copy.testMapTitle||'Peta tes UTBK–SNBT 2026')}</h2><p>Kenali alokasi soal dan waktu untuk setiap subtes.</p></div>${source}</div><div class="home-map__grid">${groupCards}</div><p class="home-map__note">Alokasi mengikuti kerangka UTBK–SNBT 2026. Waktu tes berlangsung tanpa jeda istirahat.</p></section>`}${homeImagesAt(data,'map')}</main>${footer()}`;
}
function renderHub(data) {
  const items=data.items||[];
  const description=String(data.description||'').replace(/^Daftar \d+ halaman/i,`Daftar ${items.length} halaman`);
  const list=items.map(item=>{const route=catalog.parse(item.id);return `<a class="page-tile" href="${catalog.url(subtestId,current,route.slot)}"><span class="page-tile__icon" aria-hidden="true">${icons[current]}</span><span><strong>${esc(item.title)}</strong><small>${rich(item.description)}</small></span><span class="page-tile__action" aria-hidden="true">Buka</span></a>`}).join('');
  return `${hero({...data,title:sectionName(current)+' '+subtest.title},subtest.title.toUpperCase())}${navigation()}<main id="main-content">${breadcrumb()}${pageIntro({...data,title:sectionName(current)+" · "+subtest.title},"DAFTAR LAMAN")}${card(`Daftar ${sectionName(current)}`,icons[current],`<p class="content-block">${rich(description)}</p><div class="page-grid">${list||'<p>Konten sedang disiapkan. Silakan pelajari materi pengenalan atau pilih kategori lain.</p>'}</div>`)}</main>${footer()}`;
}
function pageNavigation(){return `<div class="page-navigation"><a class="materi-link" href="${sectionURL(current)}">Semua halaman</a></div>`;}
function materialText(item) {
  return `${item.label?`<strong>${esc(item.label)}</strong> `:''}${rich(item.text||'')}`;
}
function renderMaterialTable(table) {
  if(!table||!Array.isArray(table.headers)||!Array.isArray(table.rows))return '';
  const layout=catalog.tableLayout(table),width=layout.columnWidths.reduce((a,b)=>a+b,0);
  const cell=(value,i,header=false,row=0)=>{const tag=header?'th':'td';return `<${tag}${header?' scope="row"':''} style="text-align:${layout.columnAlignments[i]};padding-inline:${layout.columnWidths[i]<32?0:layout.columnWidths[i]<80?6:layout.density==='compact'?12:15}px">${globalThis.contentFormat.tableCell(table,row,i)}</${tag}>`};
  return `<div class="material-table-wrap" role="region" aria-label="Tabel ringkasan materi, dapat digeser ke samping" tabindex="0"><table class="material-table" data-density="${layout.density}" data-striped="${layout.striped}" data-valign="${layout.verticalAlign}" style="min-width:${width}px"><colgroup>${layout.columnWidths.map(w=>`<col style="width:${w}px">`).join('')}</colgroup><thead><tr>${table.headers.map((header,i)=>`<th scope="col" style="text-align:${layout.columnAlignments[i]};padding-inline:${layout.columnWidths[i]<32?0:layout.columnWidths[i]<80?6:layout.density==='compact'?12:15}px">${globalThis.contentFormat.tableCell(table,-1,i)}</th>`).join('')}</tr></thead><tbody>${table.rows.map((row,r)=>`<tr>${row.map((value,i)=>cell(value,i,i===0&&layout.firstColumnHeader,r)).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function renderMaterialBlock(block) {
  if(block.type==='table')return renderMaterialTable(block);
  if(block.type==='image')return renderImage(block);
  if(block.type==='formula')return `<div class="material-formula" role="group" aria-label="Rumus matematika">$$${esc(block.text)}$$</div>`;
  if(block.type==='subheading')return `<h3 class="material-subheading">${esc(block.text)}</h3>`;
  if(['note','definition'].includes(block.type)){
    const saved=block.richText;
    if(saved?.version===1&&saved.source===block.text&&globalThis.contentFormat.validRich(saved.doc)){
      const html=globalThis.contentFormat.paragraph(block),label=block.label?`<strong>${esc(block.label)}</strong> `:'';
      const body=label?(html.startsWith('<p>')?'<p>'+label+html.slice(3):`<p>${label}</p>`+html):html;
      const tag=block.type==='note'?'aside':'div',className=block.type==='note'?'material-callout':'material-definition';
      return `<${tag} class="${className} material-rich-callout">${body}</${tag}>`;
    }
  }
  if(block.type==='note')return `<aside class="material-callout">${materialText(block)}</aside>`;
  if(block.type==='definition')return `<p class="material-definition">${materialText(block)}</p>`;
  if(block.type==='list'){
    const tag=block.style==='bullet'?'ul':'ol';
    return `<${tag} class="material-list${block.style==='letter'?' material-list--letters':''}">${block.items.map(item=>`<li><span class="material-list__title">${materialText(item)}</span>${item.details?.length?`<div class="material-list__details">${item.details.map(detail=>`<p>${materialText(detail)}</p>`).join('')}</div>`:''}</li>`).join('')}</${tag}>`;
  }
  return block.type==='paragraph'?globalThis.contentFormat.paragraph(block):`<p>${rich(block.text)}</p>`;
}
function renderMaterialSection(part,i){return `<section class="material-section" id="bagian-${i+1}"><div class="material-section__heading"><span class="material-section__index">${String(i+1).padStart(2,'0')}</span><h2>${esc(part.heading)}</h2></div><div class="material-section__body">${(part.content||[]).map(renderMaterialBlock).join('')}</div></section>`;}
function renderMaterial(data){
  const sections=data.sections||[];
  const groups=[];
  sections.forEach((part,i)=>{
    const name=part.navGroup||'Bagian Materi';
    let group=groups.find(item=>item.name===name);
    if(!group){group={name,items:[]};groups.push(group)}
    group.items.push({part,index:i+1});
  });
  const outline=groups.map((group,i)=>`<details class="material-toc-group" ${i===0?'open':''}><summary><span>${esc(group.name)}</span><small>${group.items.length} bagian</small></summary><div class="material-sidebar__links">${group.items.map(({part,index})=>`<a href="${pageURL(current)}#bagian-${index}" title="${esc(part.heading)}" ${index===1?'aria-current="location"':''}><span>${String(index).padStart(2,'0')}</span>${esc(part.navTitle||part.heading)}</a>`).join('')}</div></details>`).join('');
  const items=sections.map((part,i)=>renderMaterialSection(part,i)).join('');

  return `${hero(data,sectionName(current).toUpperCase())}${navigation()}<main id="main-content" class="material-page">${breadcrumb(data.title)}<div class="material-intro"><div><span class="material-intro__eyebrow">MODUL ${esc(subtest.title.toUpperCase())}</span><h1>${esc(data.title)}</h1><p>${rich(data.description)}</p></div><span class="material-intro__count">${sections.length}<small>bagian materi</small></span></div><div class="material-reading-tools"><button type="button" class="toc-toggle" aria-label="Tampilkan daftar isi" title="Tampilkan daftar isi" aria-expanded="false" aria-controls="material-toc"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 5h16v14H4zM9 5v14M12 9h5M12 13h5"/></svg></button></div><div class="material-layout"><aside class="material-sidebar" id="material-toc" inert aria-hidden="true"><nav aria-label="Daftar isi materi"><strong>Daftar isi</strong><p>${groups.length} bab · ${sections.length} bagian</p>${outline}</nav></aside><div class="material-article">${items}${pageNavigation()}</div></div></main>${footer()}`;
}
function initMaterialTOC(){
  const toggle=document.querySelector('.toc-toggle'),layout=document.querySelector('.material-layout'),sidebar=document.getElementById('material-toc');
  toggle?.addEventListener('click',()=>{
    const open=toggle.getAttribute('aria-expanded')!=='true';
    toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Sembunyikan daftar isi':'Tampilkan daftar isi');toggle.title=toggle.getAttribute('aria-label');
    sidebar.inert=!open;sidebar.setAttribute('aria-hidden',String(!open));layout.classList.toggle('toc-is-open',open);
  });
  const links=[...document.querySelectorAll('.material-sidebar__links a')];
  const sections=[...document.querySelectorAll('.material-section')];
  if(!links.length||!('IntersectionObserver' in window))return;
  const observer=new IntersectionObserver(entries=>{
    const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top);
    if(!visible.length)return;
    const id=visible[0].target.id;
    links.forEach(link=>{if(link.hash===`#${id}`)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current')});
    document.querySelectorAll('.material-toc-group').forEach(group=>{const active=!!group.querySelector('[aria-current="location"]');group.classList.toggle('is-current',active);group.open=active});
  },{rootMargin:'-8% 0px -72% 0px'});
  sections.forEach(section=>observer.observe(section));
}
function questionRich(q,key){const value=q[key]||'',saved=q[key+'RichText'];return saved?.version===1&&saved.source===value&&globalThis.contentFormat.validRich(saved.doc)?globalThis.contentFormat.paragraph({text:value,richText:saved}):globalThis.contentFormat.blocks(value);}
function optionRich(q,index){const value=q.options?.[index]||'',saved=q.optionsRichText?.[index];return saved?.version===1&&saved.source===value&&globalThis.contentFormat.validRich(saved.doc)?globalThis.contentFormat.paragraph({text:value,richText:saved}):rich(value);}
function optionsList(options,q={options}){return `<div class="question-list">${(options||[]).map((option,i)=>`<div class="option-line"><strong>${String.fromCharCode(65+i)}.</strong><div>${optionRich(q,i)}</div></div>`).join('')}</div>`;}
function renderExample(data) {
  const questions=data.questions||[];
  const examples=questions.map((q,i)=>{
    const answerLetter=typeof q.answer==='number'?String.fromCharCode(65+q.answer):q.answer;
    const id=`example-solution-${i+1}`;
    const solution=`<div class="example-solution" id="${id}" hidden><div class="solution-content" role="region" aria-label="Jawaban dan pembahasan soal ${i+1}"><strong>Jawaban: ${esc(answerLetter)}</strong>${questionRich(q,'explanation')}</div></div>`;
    const reveal=`<button class="solution-toggle" type="button" aria-controls="${id}" aria-expanded="false"><span class="solution-toggle__label">View Solution</span><span class="solution-toggle__chevron" aria-hidden="true"></span></button>`;
    return `<div class="contoh-box"><span class="contoh-box__title">✦ &nbsp; Contoh Soal ${i+1}</span><div class="soal-title">${questionRich(q,'prompt')}</div>${renderImages(q.images)}${q.options?.length?optionsList(q.options,q):'<p class="sub-info">Isian singkat</p>'}${q.answer||q.explanation?reveal+solution:''}</div>`;
  }).join('');
  return `${hero(data,sectionName(current).toUpperCase())}${navigation()}<main id="main-content">${breadcrumb(data.title)}${pageIntro(data,sectionName(current))}${card('Contoh Soal','◈',`<p class="content-block">${rich(data.description)}</p>${examples}`)}${pageNavigation()}</main>${footer()}`;
}
function initExampleToggle() {
  document.querySelectorAll('.solution-toggle').forEach(button=>button.addEventListener('click',()=>{
    const panel=document.getElementById(button.getAttribute('aria-controls'));
    const show=button.getAttribute('aria-expanded')!=='true';
    button.setAttribute('aria-expanded',String(show));
    button.querySelector('.solution-toggle__label').textContent=show?'Hide Solution':'View Solution';
    panel.hidden=!show;
    if(show)panel.scrollIntoView({block:'nearest',behavior:'smooth'});
  }));
}
function renderPractice(data) {
  const guidance=data.settings?.showAnswerReview===true?'Jawab soal sesuai urutan yang kamu inginkan. Kunci dan pembahasan tersedia setelah latihan diselesaikan.':'Jawab soal sesuai urutan yang kamu inginkan. Riwayat jawaban tersedia setelah selesai; kunci dan pembahasan belum ditampilkan.';
  const body=`<p class="content-block">${rich(data.description)}</p><div class="note-box">${guidance}</div><section class="quiz-section" aria-label="Latihan interaktif"><div class="quiz-header"><span class="quiz-title-badge">✎ &nbsp; Latihan Soal</span><span class="timer-badge" id="quiz-position" role="status" aria-live="polite">Soal 1</span></div><div class="quiz-progress"><div id="progress-fill"></div></div><nav id="quiz-number-nav" class="quiz-number-nav" aria-label="Navigasi nomor soal"></nav><div id="quiz-card"></div><div class="quiz-footer"><span id="score-tracking" role="status" aria-live="polite">0 soal dijawab</span></div></section>`;
  return `${hero(data,sectionName(current).toUpperCase())}${navigation()}<main id="main-content" class="practice-page">${breadcrumb(data.title)}${pageIntro(data,sectionName(current))}${card('Latihan Soal','✎',body)}${pageNavigation()}</main>${footer()}`;
}
function initQuiz(data) {
  const questions=data.questions||[];
  const reviewEnabled=data.settings?.showAnswerReview===true&&questions.every(q=>typeof q.answer==='string'&&typeof q.explanation==='string');
  const answers=Array(questions.length).fill(null);
  let index=0,finished=false;
  const card=document.getElementById('quiz-card');
  const nav=document.getElementById('quiz-number-nav');
  const displayAnswer=(q,value)=>{
    if(value===null)return 'Belum dijawab';
    const letter=String(value).trim().toUpperCase();
    if(q.options?.length&&/^[A-Z]$/.test(letter)){const option=q.options[letter.charCodeAt(0)-65];if(option!==undefined)return `${letter}. ${option}`}
    return String(value);
  };
  const renderAnswer=(q,value)=>{
    if(value===null)return 'Belum dijawab';
    const letter=String(value).trim().toUpperCase(),index=letter.charCodeAt(0)-65;
    if(q.options?.length&&/^[A-Z]$/.test(letter)&&q.options[index]!==undefined)return `<span>${esc(letter)}.</span> ${optionRich(q,index)}`;
    return esc(displayAnswer(q,value));
  };
  function updateNav(){
    const answered=answers.filter(value=>value!==null).length;
    document.getElementById('progress-fill').style.width=`${questions.length?answered/questions.length*100:0}%`;
    document.getElementById('score-tracking').textContent=`${answered} dari ${questions.length} soal dijawab`;
    nav.innerHTML=`<div class="quiz-number-nav__heading"><strong>Nomor soal</strong><span>Pilih nomor untuk berpindah</span></div><div class="quiz-number-nav__list">${questions.map((_,i)=>`<button type="button" class="quiz-number ${i===index?'is-current':''} ${answers[i]!==null?'is-answered':''}" data-jump="${i}" ${i===index?'aria-current="step"':''} aria-label="Soal ${i+1}${answers[i]!==null?', sudah dijawab':', belum dijawab'}">${i+1}</button>`).join('')}</div><div class="quiz-number-nav__legend"><span><i class="is-current"></i> Sedang dibuka</span><span><i class="is-answered"></i> Sudah dijawab</span></div>`;
    nav.querySelectorAll('[data-jump]').forEach(button=>button.addEventListener('click',()=>{index=Number(button.dataset.jump);show()}));
  }
  function showHistory(){
    finished=true;
    nav.hidden=true;
    const answered=answers.filter(value=>value!==null).length;
    const score=reviewEnabled?answers.reduce((total,value,i)=>total+Number(String(value??'').trim().toLowerCase()===questions[i].answer.trim().toLowerCase()),0):null;
    document.getElementById('quiz-position').textContent='Selesai';
    document.getElementById('progress-fill').style.width='100%';
    document.getElementById('score-tracking').textContent=reviewEnabled?`${score} dari ${questions.length} benar`:`${answered} dari ${questions.length} soal dijawab`;
    card.innerHTML=`<div class="quiz-result"><h2>Latihan selesai!</h2><p>${reviewEnabled?`Kamu menjawab benar ${score} dari ${questions.length} soal.`:`Kamu menjawab ${answered} dari ${questions.length} soal. Kunci dan pembahasan belum tersedia.`}</p><button class="nav-btn" id="restart-quiz" type="button">Ulangi latihan</button></div><section class="quiz-history" aria-label="Riwayat jawaban"><h2>Riwayat jawaban</h2>${questions.map((q,i)=>`<article class="quiz-history-card"><div class="quiz-history-card__head"><strong>Soal ${i+1}</strong><span>${esc(q.topic||'Latihan Soal')}</span></div><div class="quiz-history-card__prompt">${questionRich(q,'prompt')}</div>${renderImages(q.images)}<div class="quiz-answer-copy"><strong>Jawabanmu:</strong> ${renderAnswer(q,answers[i])}</div>${reviewEnabled?`<div class="quiz-answer-copy"><strong>Kunci:</strong> ${renderAnswer(q,q.answer)}</div><div class="quiz-explanation"><strong>Pembahasan</strong>${questionRich(q,'explanation')}</div>`:''}</article>`).join('')}</section>`;
    card.querySelector('#restart-quiz').addEventListener('click',()=>{answers.fill(null);finished=false;index=0;nav.hidden=false;show()});
    renderMath(card);
  }
  function show(){
    if(finished)return showHistory();
    const q=questions[index],selected=answers[index];
    document.getElementById('quiz-position').textContent=`Soal ${index+1} dari ${questions.length}`;
    updateNav();
    const options=q.options?.length?q.options.map((option,n)=>{const letter=String.fromCharCode(65+n);return `<button type="button" class="option-btn ${selected===letter?'selected-choice':''}" data-answer="${letter}" aria-pressed="${selected===letter}"><span class="option-letter">${letter}.</span> <div class="option-copy">${optionRich(q,n)}</div></button>`}).join(''):`<label class="short-answer-label" for="short-answer">Jawaban singkat</label><input id="short-answer" class="short-answer" type="text" value="${esc(selected??'')}" autocomplete="off" placeholder="Tulis jawabanmu di sini">`;
    card.innerHTML=`<article class="contoh-box practice-question"><span class="contoh-box__title">✦ &nbsp; Latihan Soal ${index+1}</span>${q.topic?`<p class="sub-info">${esc(q.topic)}</p>`:''}<div class="quiz-body"><div class="question-container"><div class="question-text">${questionRich(q,'prompt')}</div>${renderImages(q.images)}</div><div class="options-container" role="group" aria-label="Jawaban soal ${index+1}">${options}</div></div></article><div class="quiz-controls"><button class="quiz-control-prev" type="button" ${index===0?'disabled':''}>← Sebelumnya</button><button class="quiz-control-next" type="button" ${index===questions.length-1?'disabled':''}>Berikutnya →</button><button class="nav-btn quiz-finish" type="button">Selesaikan latihan</button></div>`;
    renderMath(card);
    card.querySelectorAll('[data-answer]').forEach(button=>button.addEventListener('click',()=>{answers[index]=button.dataset.answer;show();card.querySelector(`[data-answer="${answers[index]}"]`)?.focus()}));
    card.querySelector('#short-answer')?.addEventListener('input',event=>{answers[index]=event.target.value.trim()||null;updateNav()});
    card.querySelector('.quiz-control-prev').addEventListener('click',()=>{if(index>0){index--;show()}});
    card.querySelector('.quiz-control-next').addEventListener('click',()=>{if(index<questions.length-1){index++;show()}});
    card.querySelector('.quiz-finish').addEventListener('click',()=>{const missing=answers.filter(value=>value===null).length;if(missing&&!confirm(`${missing} soal belum dijawab. Selesaikan latihan sekarang?`))return;showHistory()});
  }
  if(!questions.length){card.innerHTML='<p class="note-box">Belum ada soal pada latihan ini.</p>';nav.hidden=true;document.getElementById('quiz-position').textContent='Belum ada soal';return}
  show();
}
// Ubah angka dan font di sini untuk mengatur tampilan pola watermark.
const WATERMARK_STYLE = {
  fontSize: 28,             // ukuran teks dalam piksel
  fontFamily: 'Arial, sans-serif',
  fontWeight: 600,
  letterSpacing: 1,        // jarak antarhuruf dalam piksel
  color: '#46576a',
  opacity: 0.18,           // 0 = transparan, 1 = pekat
  angle: -42,             // derajat; negatif berarti miring naik ke kanan
  lineSpacing: 37,        // jarak antara nama dan email dalam piksel
  tileHeight: 340,        // jarak pengulangan pola secara vertikal
  minTileWidth: 440,      // jarak minimum pengulangan pola secara horizontal
  maxTileWidth: 760,
  horizontalPadding: 160 // ruang tambahan di kanan dan kiri teks
};
function mountWatermark(account){
  if(!isDetail||!account||account.editorStatus!=='active'||['teacher_admin','admin','superadmin'].includes(account.editorRole))return;
  const content=document.getElementById('main-content');
  if(!content)return;
  const email=String(account.email||'').trim();
  const emailOnly=account.editorRole==='teacher';
  const name=String(account.fullName||email.split('@')[0]).trim();
  const lines=emailOnly?[email]:[name,email];
  const style=WATERMARK_STYLE;
  const tileWidth=Math.max(style.minTileWidth,Math.min(style.maxTileWidth,Math.ceil(Math.max(...lines.map(line=>line.length))*style.fontSize*.58+style.horizontalPadding)));
  const tileHeight=style.tileHeight;
  const centerX=tileWidth/2;
  const text=lines.map((line,index)=>`<text x="0" y="${(index-(lines.length-1)/2)*style.lineSpacing}" text-anchor="middle">${esc(line)}</text>`).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${tileWidth}" height="${tileHeight}" viewBox="0 0 ${tileWidth} ${tileHeight}"><g transform="translate(${centerX} ${tileHeight/2}) rotate(${style.angle})" fill="${esc(style.color)}" fill-opacity="${style.opacity}" font-family="${esc(style.fontFamily)}" font-size="${style.fontSize}" font-weight="${style.fontWeight}" letter-spacing="${style.letterSpacing}">${text}</g></svg>`;
  const layer=document.createElement('div');layer.className='confidential-watermark';layer.setAttribute('aria-hidden','true');
  layer.style.backgroundImage=`url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  content.appendChild(layer);
}
function renderLearningPage(data){return current==='beranda'?renderHome(data):!isDetail?renderHub(data):current==='materi'?renderMaterial(data):current==='contoh-soal'?renderExample(data):renderPractice(data)}
function initPageInteractions(data){
    initCategoryDropdowns();
    const toggle=document.querySelector('.nav-toggle');
    toggle?.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));document.querySelector('.nav-links').classList.toggle('is-open',open)});
    document.querySelector('#material-jump-select')?.addEventListener('change',event=>{const target=document.getElementById(event.target.value);target?.scrollIntoView({behavior:'smooth',block:'start'})});
    if(current==='materi'&&isDetail)initMaterialTOC();
    document.getElementById('subtest-switch')?.addEventListener('change',event=>{location.href=catalog.url(event.target.value)});
    if(current==='contoh-soal'&&isDetail)initExampleToggle();
    if(current==='latihan-soal'&&isDetail)initQuiz(data);
}
globalThis.learningPageRenderer={render:renderLearningPage,initialize:initPageInteractions,renderMaterialSection,renderImages,optionsList};
async function start(){
  if(document.body.dataset.editorPreview==='true')return;
  try{
    if(current!=='beranda' && (!subtest || !catalog.parse(catalog.pageId(subtestId,current,slot))))throw new Error('Tujuan belajar tidak valid.');
    const online=await window.contentStore.ready;
    let account=online?await window.contentStore.editor().catch(()=>null):null;
    if(!online){
      const response=await fetch('/api/session',{credentials:'same-origin'}).catch(()=>null);
      const session=response?.ok?await response.json():null;
      if(session?.authenticated)account={email:session.user.email,editorRole:session.user.role,editorStatus:'active'};
    }
    if(isDetail&&account?.editorStatus!=='active'){
      location.replace(window.contentStore.loginUrl(location.href));
      return;
    }
    const id=current==='beranda'?'beranda':catalog.pageId(subtestId,current,slot);
    const [data,visibility]=await Promise.all([
      window.contentStore.page(id),
      current==='beranda'?catalog.navigationDefaults():window.contentStore.navigation(subtestId).catch(error=>{console.warn('Pengaturan navigasi belum dapat dimuat:',error);return catalog.navigationDefaults()})
    ]);
    const resolved=window.contentStore.resolvedId?.(id)||id;
    if(resolved!==id){const route=catalog.parse(resolved);slot=route.slot;window.history.replaceState(null,'',new URL(catalog.url(route.subtest,route.category,route.slot)+location.hash,document.baseURI));}
    navigationVisibility=visibility;
    if(current!=='beranda'&&!slot)data.items=await window.contentStore.summaries(current,subtestId);
    document.title=current==='beranda'?'Bahan Ajar UTBK-SNBT · Brain Academy':isDetail?`${data.title} · ${sectionName(current)} · Brain Academy`:`${data.title} · Brain Academy`;
    app.innerHTML=renderLearningPage(data);
    globalThis.siteTheme?.mount();
    await renderMath(app);
    initPageInteractions(data);
    if(account?.editorStatus==='active'){
      if(isDetail)mountWatermark(account);
      document.getElementById('site-login-link').hidden=true;
      document.getElementById('site-profile-link').hidden=false;
      if(['superadmin','admin','teacher_admin'].includes(account.editorRole))document.getElementById('site-editor-link').hidden=false;
      const logout=document.getElementById('site-logout');logout.hidden=false;
      logout.addEventListener('click',async()=>{
        if(online)await window.contentStore.logout();
        else await fetch('/api/logout',{method:'POST',credentials:'same-origin'});
        location.href='index.html';
      });
      if(isDetail&&['admin','superadmin'].includes(account.editorRole)){
        import('./a4-preview.js?v=1').then(module=>module.mountReaderAction({id:resolved})).catch(error=>console.warn('Preview A4 belum dapat dimuat:',error));
      }
    }
  }catch(error){
    app.innerHTML=`<main class="error-state"><h1>Konten belum dapat dimuat</h1><p>Periksa koneksi dan konfigurasi Supabase, lalu coba lagi.</p><a href="index.html">Coba lagi</a></main>`;
    console.error(error);
  }
}
start();
