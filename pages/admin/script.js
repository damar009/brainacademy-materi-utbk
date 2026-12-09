const catalog=globalThis.learningCatalog;
let editorSubtest='pu';
const loginPanel=document.getElementById('login-panel');
const editorPanel=document.getElementById('editor-panel');
const select=document.getElementById('page-select');
const editor=document.getElementById('json-editor');
const visual=document.getElementById('visual-editor');
const advanced=document.getElementById('json-advanced');
const status=document.getElementById('editor-status');
const preview=document.getElementById('preview-link');
const labels={beranda:'Beranda',materi:'Materi','contoh-soal':'Contoh Soal','latihan-soal':'Latihan Soal'};
const picker=document.getElementById('page-picker');
const pickerTabs=document.getElementById('page-picker-tabs');
const pickerResults=document.getElementById('page-picker-results');
const pageSearch=document.getElementById('page-search');
const pageTitles=new Map();
let pageIds=[],pickerCategory='beranda';
function syncPicker(){
 const open=!picker.hidden,editing=!!data&&!open;
 document.getElementById('delete-content-page').hidden=!editing||!catalog.canRemovePage(selectedId);
 const toggle=document.getElementById('toggle-page-picker');toggle.setAttribute('aria-expanded',String(open));
 toggle.firstChild.textContent=data?'Ganti halaman ':'Pilih halaman ';
 document.getElementById('selected-page-name').textContent=data?`${pageName(selectedId)} · ${data.title}`:'Belum ada halaman dipilih';
 document.getElementById('editor-workspace').hidden=!editing;
 document.querySelector('.workspace-tools').hidden=!editing;
 document.getElementById('save-button').hidden=!editing;
 preview.hidden=!editing;
 document.getElementById('editor-empty').hidden=!!data;
}
function renderPicker(){pickerTabs.innerHTML=Object.entries(labels).map(([id,label])=>`<button type="button" data-category="${id}" class="${pickerCategory===id?'active':''}" aria-pressed="${pickerCategory===id}">${label}</button>`).join('');const query=pageSearch.value.trim().toLowerCase();const ids=pageIds.filter(id=>pickerCategory==='beranda'?id==='beranda':catalog.parse(id)?.subtest===editorSubtest&&catalog.parse(id)?.category===pickerCategory).filter(id=>!query||`${pageName(id)} ${pageTitles.get(id)||''}`.toLowerCase().includes(query));pickerResults.innerHTML=ids.length?ids.map(id=>`<button type="button" class="page-picker-item ${selectedId===id?'selected':''}" data-page-id="${id}" aria-current="${selectedId===id?'page':'false'}"><span class="page-picker-number">${catalog.parse(id)?.slot==='pengenalan'?'↗':catalog.parse(id)?.slot?.replace('page-','')||'⌂'}</span><span><strong>${esc(pageTitles.get(id)||pageName(id))}</strong><small>${esc(pageName(id))}</small></span><span aria-hidden="true">${selectedId===id?'✓':'→'}</span></button>`).join(''):'<p class="page-picker-empty">Tidak ada halaman yang cocok.</p>'}
async function loadPickerTitles(category){const ids=pageIds.filter(id=>category==='beranda'?id==='beranda':catalog.parse(id)?.subtest===editorSubtest&&catalog.parse(id)?.category===category);await Promise.all(ids.map(async id=>{if(pageTitles.has(id))return;try{const item=await window.contentStore.page(id);pageTitles.set(id,item.title)}catch{}}));if(pickerCategory===category)renderPicker()}

let data=null,dirty=false,selectedId='',jsonDirty=false;
let toastTimer;function toast(text,error=false){const el=document.getElementById('toast');el.textContent=text;el.classList.toggle('error',error);el.setAttribute('role',error?'alert':'status');el.hidden=false;el.classList.remove('is-visible');void el.offsetWidth;el.classList.add('is-visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;el.classList.remove('is-visible')},4800)}
function setBusy(button,busy,label){if(busy){button.dataset.label=button.textContent;button.textContent=label;button.disabled=true;button.classList.add('is-busy')}else{button.textContent=button.dataset.label||button.textContent;button.disabled=false;button.classList.remove('is-busy')}}
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const pageName=id=>{const route=catalog.parse(id);return route?`${catalog.get(route.subtest).title} / ${labels[route.category]}${route.slot?' / '+route.slot:''}`:'Beranda'};
const pagePath=id=>{const route=catalog.parse(id);return route?catalog.url(route.subtest,route.category,route.slot):'index.html'};
function message(text,error=false){status.textContent=text;status.classList.toggle('error',error)}
function markDirty(){dirty=true;message('Ada perubahan yang belum disimpan.');globalThis.editorWorkspace?.changed()}
async function api(path,options={}){if(await window.contentStore.config()){if(path==='/api/session'){const user=await window.contentStore.editor().catch(()=>null);return {authenticated:!!user,user:user?{email:user.email,role:user.editorRole,status:user.editorStatus}:null}}if(path==='/api/login'){const {email,password}=JSON.parse(options.body);const user=await window.contentStore.login(email,password);return {ok:true,pending:user.editorStatus==='pending',role:user.editorRole}}if(path==='/api/logout'){await window.contentStore.logout();return {ok:true}}if(path.startsWith('/api/pages/')){const id=path.slice(11);return options.method==='PUT'?(await window.contentStore.save(id,JSON.parse(options.body)),{ok:true}):options.method==='DELETE'?(await window.contentStore.remove(id),{ok:true}):options.method==='POST'?(await window.contentStore.purge(id),{ok:true}):options.method==='PATCH'?(await window.contentStore.restore(id),{ok:true}):window.contentStore.page(id)}}const response=await fetch(path,{credentials:'same-origin',...options});const body=await response.json().catch(()=>({error:'Respons server tidak valid.'}));if(!response.ok)throw new Error(body.error||`HTTP ${response.status}`);return body}
function checkQuestions(page){if(!Array.isArray(page.questions)||!page.questions.length)return 'Tambahkan minimal satu soal.';for(const [index,q] of page.questions.entries()){const n=index+1;if(!q||typeof q.prompt!=='string'||!q.prompt.trim())return `Soal ${n}: pertanyaan wajib diisi.`;if(!Array.isArray(q.options))return `Soal ${n}: pilihan jawaban harus berupa daftar.`;if(q.options.length===1)return `Soal ${n}: gunakan minimal dua pilihan, atau kosongkan semua untuk isian singkat.`;if(q.options.some(x=>typeof x!=='string'||!x.trim()))return `Soal ${n}: hapus baris pilihan yang kosong.`;if(page.category==='latihan-soal'&&page.settings?.showAnswerReview===true&&(!q.answer||!q.explanation))return `Soal ${n}: isi kunci dan pembahasan sebelum mengaktifkan penilaian.`}return null}
function field(label,value,path,multiline=false){
 const supportsFormat=path==='description'||/^sections\.\d+\.content\.\d+\.(?:text|items\.\d+\.text|items\.\d+\.details\.\d+\.text)$/.test(path)&&label!=='Rumus LaTeX'&&getTarget(path)[0].type!=='subheading'||/^questions\.\d+\.(?:prompt|optionsText|explanation)$/.test(path);
 if(supportsFormat)return window.editorFormatting.field(label,value,path);
 if(path==='title'||/^sections\.\d+\.heading$/.test(path))return `<label class="form-field"><span>${esc(label)}</span><textarea class="editor-title-textarea" data-autosize data-path="${esc(path)}" rows="1">${esc(value)}</textarea></label>`;
 const tag=multiline?'textarea':'input';return `<label class="form-field"><span>${esc(label)}</span><${tag} data-path="${esc(path)}" ${multiline?'rows="3"':'type="text" value="'+esc(value)+'"'}>${multiline?esc(value):''}</${tag}></label>`}
function imageEditor(item,path){return `<div class="image-editor">${item.src?`<img class="image-preview" src="${esc(window.contentStore.imageUrl(item.src))}" alt="${esc(item.alt||'Pratinjau gambar')}">`:'<div class="image-placeholder">Belum ada gambar</div>'}<label class="image-upload">${item.src?'Ganti gambar':'Unggah gambar'}<input type="file" accept="image/png,image/jpeg,image/webp" data-upload-path="${esc(path)}"></label><p>PNG, JPG, atau WebP · sumber maksimal 20 MB; dioptimalkan otomatis</p><div class="field-grid">${field('Teks alternatif untuk aksesibilitas',item.alt,`${path}.alt`)}${field('Keterangan gambar (opsional)',item.caption,`${path}.caption`)}${path.startsWith('images.')?`<label class="form-field"><span>Tampilkan setelah</span><select data-path="${path}.placement">${[['overview','Gambaran tes'],['reasoning','Profil subtes'],['components','Komponen subtes'],['map','Peta tes'],['categories','Tautan belajar']].map(([value,label])=>`<option value="${value}" ${(item.placement||'overview')===value?'selected':''}>${label}</option>`).join('')}</select></label>`:''}</div></div>`}
function imageCollection(items,path){return `<div class="image-collection">${(items||[]).map((item,i)=>`<div class="image-entry"><div class="item-heading"><strong>Gambar ${i+1}</strong><button type="button" data-action="remove-image" data-target="${esc(path)}" data-index="${i}">Hapus gambar</button></div>${imageEditor(item,`${path}.${i}`)}</div>`).join('')}<button type="button" class="admin-add" data-action="add-image" data-target="${esc(path)}">+ Tambah gambar</button></div>`}
function actions(kind,i,j){const list=arrayFor(kind,i),index=kind==='block'?j:i,noun=({section:'bagian',block:'konten',question:'soal'})[kind];return `<div class="item-actions"><button type="button" data-action="up" data-kind="${kind}" data-i="${i}" data-j="${j??''}" aria-label="Naikkan ${noun} ${index+1}" ${index===0?'disabled':''}>↑ Naik</button><button type="button" data-action="down" data-kind="${kind}" data-i="${i}" data-j="${j??''}" aria-label="Turunkan ${noun} ${index+1}" ${index===list.length-1?'disabled':''}>↓ Turun</button><button type="button" data-action="duplicate" data-kind="${kind}" data-i="${i}" data-j="${j??''}">Duplikasi</button><button type="button" data-action="remove" data-kind="${kind}" data-i="${i}" data-j="${j??''}">Hapus</button></div>`}
function listItemsForm(block,i,j){return `<div class="nested-items">${(block.items||[]).map((item,k)=>`<div class="nested-item"><div class="item-heading"><strong>Butir ${k+1}</strong><button type="button" data-action="remove-item" data-i="${i}" data-j="${j}" data-k="${k}">Hapus</button></div><div class="field-grid">${field('Label (opsional)',item.label,`sections.${i}.content.${j}.items.${k}.label`)}${field('Isi butir',item.text,`sections.${i}.content.${j}.items.${k}.text`,true)}</div>${(item.details||[]).map((detail,n)=>`<div class="nested-detail"><button type="button" data-action="remove-detail" data-i="${i}" data-j="${j}" data-k="${k}" data-n="${n}" aria-label="Hapus rincian">×</button>${field('Label rincian',detail.label,`sections.${i}.content.${j}.items.${k}.details.${n}.label`)}${field('Isi rincian',detail.text,`sections.${i}.content.${j}.items.${k}.details.${n}.text`,true)}</div>`).join('')}<button type="button" class="admin-add" data-action="add-detail" data-i="${i}" data-j="${j}" data-k="${k}">+ Rincian</button></div>`).join('')}</div><button type="button" class="admin-add" data-action="add-item" data-i="${i}" data-j="${j}">+ Butir daftar</button>`}
function blockForm(block,i,j){const known=['paragraph','subheading','definition','note','formula','list','table','image'].includes(block.type);let body=`<label class="form-field"><span>Jenis konten</span><select data-path="sections.${i}.content.${j}.type">${known?'':`<option selected value="${esc(block.type)}">Blok khusus: ${esc(block.type)}</option>`}${['paragraph','subheading','definition','note','formula','list','table','image'].map(type=>`<option value="${type}" ${block.type===type?'selected':''}>${({paragraph:'Paragraf',subheading:'Subjudul',definition:'Definisi',note:'Catatan',formula:'Rumus LaTeX',list:'Daftar',table:'Tabel',image:'Gambar'})[type]}</option>`).join('')}</select></label>`;
 if(['paragraph','subheading','formula','definition','note'].includes(block.type)){if(['definition','note'].includes(block.type))body+=field('Label (opsional)',block.label,`sections.${i}.content.${j}.label`);body+=field(block.type==='formula'?'Rumus LaTeX':'Teks',block.text,`sections.${i}.content.${j}.text`,true)}
 if(block.type==='list')body+=`<label class="form-field"><span>Penomoran</span><select data-path="sections.${i}.content.${j}.style">${['bullet','number','letter'].map(style=>`<option value="${style}" ${block.style===style?'selected':''}>${({bullet:'Poin',number:'Angka',letter:'Huruf'})[style]}</option>`).join('')}</select></label>${listItemsForm(block,i,j)}`;
 if(block.type==='image')body+=imageEditor(block,`sections.${i}.content.${j}`);
 if(block.type==='table')body+=`${field('Judul kolom (pisahkan dengan |)',(block.headers||[]).join(' | '),`sections.${i}.content.${j}.headersText`)}${field('Baris tabel (satu baris per baris, pisahkan sel dengan |)',(block.rows||[]).map(row=>row.join(' | ')).join('\n'),`sections.${i}.content.${j}.rowsText`,true)}`;
 if(!known)body+='<p>Blok khusus dipertahankan. Gunakan JSON lanjutan untuk mengubahnya.</p>';
 return `<article class="workspace-content-block"><div class="item-heading"><strong>Konten ${j+1} · ${esc(({paragraph:"Paragraf",subheading:"Subjudul",definition:"Definisi",note:"Catatan",formula:"Rumus",list:"Daftar",table:"Tabel",image:"Gambar"})[block.type]||block.type)}</strong>${actions('block',i,j)}</div><div class="field-grid">${body||"<p>Blok khusus dipertahankan. Gunakan JSON lanjutan untuk mengubahnya.</p>"}</div></article>`}
function materialForm(){const chosen=globalThis.editorWorkspace?.index('section');return data.sections.map((section,i)=>chosen!==undefined&&chosen!==i?'':`<section class="workspace-section"><div class="item-heading"><h2>Bagian ${i+1}</h2>${actions('section',i)}</div><div class="field-grid">${field('Judul bagian',section.heading,`sections.${i}.heading`)}</div><details class="workspace-extra"><summary>Pengaturan daftar isi</summary><div class="field-grid">${field('Judul singkat daftar isi',section.navTitle,`sections.${i}.navTitle`)}${field('Kelompok daftar isi',section.navGroup,`sections.${i}.navGroup`)}</div></details><div class="block-list">${section.content.map((block,j)=>blockForm(block,i,j)).join('')}</div><button type="button" class="admin-add" data-action="add-block" data-i="${i}">+ Tambah konten</button></section>`).join('')}
function questionForm(){return `${data.questions.map((q,i)=>globalThis.editorWorkspace&&globalThis.editorWorkspace.index('question')!==i?'':`<section class="workspace-section"><h2>Soal ${i+1}</h2><div class="item-heading">${actions('question',i)}</div><div class="field-grid">${data.category==='latihan-soal'?field('Topik',q.topic,`questions.${i}.topic`):''}${field('Pertanyaan',q.prompt,`questions.${i}.prompt`,true)}${field('Pilihan jawaban (satu opsi per baris; kosongkan untuk isian singkat)',q.options.join('\n'),`questions.${i}.optionsText`,true)}${field('Kunci jawaban (teks bebas; contoh: B, 1/2, atau 12)',q.answer??'',`questions.${i}.answer`)}${field('Pembahasan',q.explanation??'',`questions.${i}.explanation`,true)}<div class="question-images"><strong>Gambar soal</strong>${imageCollection(q.images,`questions.${i}.images`)}</div>${data.category==='latihan-soal'?`<p class="field-hint">${data.settings?.showAnswerReview===true?'Penilaian dan pembahasan ditampilkan setelah latihan selesai.':'Kunci dan pembahasan tidak ditampilkan kepada siswa.'}</p>`:''}</div></section>`).join('')}`}
const fieldNames={label:'Label sumber',url:'URL sumber',description:'Deskripsi',durationMinutes:'Durasi total (menit)',groups:'Kelompok tes',breaks:'Informasi istirahat',totalQuestions:'Jumlah soal',totalMinutes:'Waktu (menit)',components:'Komponen subtes',testGroups:'Kelompok tes',subtests:'Subtes',categories:'Tautan kategori',title:'Judul',questions:'Jumlah soal',minutes:'Waktu (menit)',id:'ID kategori',heroBadge:'Label atas',overviewTitle:'Judul gambaran',overviewMetricQuestions:'Label durasi',overviewMetricGroups:'Label kelompok',overviewMetricBreaks:'Label istirahat',overviewBreakValue:'Nilai istirahat',reasoningTitle:'Judul subtes',reasoningSummarySuffix:'Keterangan ringkasan soal',componentsTitle:'Judul komponen',testMapTitle:'Judul peta tes',testMapDescription:'Deskripsi peta tes',startTitle:'Judul ajakan belajar',sourcePrefix:'Awalan sumber'};
function genericForm(value,path='',depth=0){if(depth>6)return '';if(Array.isArray(value))return `<div class="generic-group"><strong>${esc(path.split('.').at(-1))}</strong>${value.map((item,i)=>`<details class="generic-item" data-fold="generic-${path}-${i}" open><summary>${esc(item?.title||item?.label||`Item ${i+1}`)}</summary><div class="item-heading"><button type="button" data-action="remove-generic" data-target="${esc(path)}" data-index="${i}">Hapus</button></div>${genericForm(item,`${path}.${i}`,depth+1)}</details>`).join('')}<button type="button" class="admin-add" data-action="add-generic" data-target="${esc(path)}">+ Tambah item</button></div>`;if(value&&typeof value==='object')return `<div class="generic-fields">${Object.entries(value).filter(([key])=>!(!path&&['title','description','category','number','eyebrow','settings','pageCount'].includes(key))).map(([key,val])=>genericForm(val,path?`${path}.${key}`:key,depth+1)).join('')}</div>`;const label=path.split('.').at(-1);return field(fieldNames[label]||label,value??'',path,typeof value==='string'&&value.length>100)}
function homeForm(){return `<div class="home-editor-note">Beranda disusun seperti materi: buka bagian yang ingin diedit, lalu ubah isi kartu di dalamnya. Bagian “Judul kartu dan label” hanya mengatur teks pendek yang tampil di atas setiap kelompok informasi.</div>${[['homeCopy','Judul kartu dan label Beranda'],['source','Sumber informasi'],['framework','Kerangka tes'],['testGroups','Peta tes']].map(([key,title],i)=>globalThis.editorWorkspace&&globalThis.editorWorkspace.index('home')!==i?'':`<details class="home-block" data-fold="home-${key}" open><summary>${title}</summary>${genericForm(key==='homeCopy'?Object.fromEntries(Object.entries(data[key]||{}).filter(([name])=>!['heroBadge','reasoningTitle','reasoningSummarySuffix','componentsTitle','testMapDescription'].includes(name))):data[key],key)}</details>`).join('')}${!globalThis.editorWorkspace||globalThis.editorWorkspace.index('home')===4?`<details class="home-block" data-fold="home-images" open><summary>Gambar Beranda</summary>${imageCollection(data.images,'images')}</details>`:''}`}
function pageInformationForm(){return `<section class="page-information"><h2>Informasi halaman</h2><p>Judul dan deskripsi berlaku untuk seluruh halaman.</p><div class="field-grid">${field('Judul halaman',data.title,'title')}${field('Deskripsi singkat',data.description,'description',true)}</div>${catalog.parse(selectedId)?.slot&&data.category==='latihan-soal'?`<div class="review-setting"><strong>Pengaturan pembahasan</strong><label class="form-field"><span>Tampilkan penilaian dan pembahasan kepada siswa</span><select data-path="settings.showAnswerReview"><option value="false" ${data.settings?.showAnswerReview!==true?'selected':''}>Tidak (default)</option><option value="true" ${data.settings?.showAnswerReview===true?'selected':''}>Ya</option></select></label><p>Aktifkan hanya jika setiap soal sudah memiliki kunci dan pembahasan.</p></div>`:''}</section>`}
function render(){
 if(!data)return;
 const folds=new Map([...visual.querySelectorAll('details[data-fold]')].map(el=>[el.dataset.fold,el.open]));
 const detail=!!catalog.parse(selectedId)?.slot,info=!globalThis.editorWorkspace||globalThis.editorWorkspace.isPageInfo();
 visual.innerHTML=`${info?pageInformationForm():''}${info&&globalThis.editorWorkspace?'':detail&&data.category==='materi'?materialForm():detail&&['contoh-soal','latihan-soal'].includes(data.category)?questionForm():selectedId==='beranda'?homeForm():''}${info&&!detail&&selectedId!=='beranda'?genericForm(data):''}`;
 for(const el of visual.querySelectorAll('details[data-fold]'))if(folds.has(el.dataset.fold))el.open=folds.get(el.dataset.fold);
 if(!jsonDirty)editor.value=JSON.stringify(data,null,2);window.editorFormatting.refresh();globalThis.editorWorkspace?.sync()
}
function getTarget(path){const parts=path.split('.');let target=data;for(let i=0;i<parts.length-1;i++)target=target[parts[i]];return [target,parts.at(-1)]}
function applyField(el){const path=el.dataset.path;if(!path)return;const [target,key]=getTarget(path);if(key==='headersText')target.headers=el.value.split('|').map(x=>x.trim()).filter(Boolean);else if(key==='rowsText')target.rows=el.value.split('\n').filter(Boolean).map(line=>line.split('|').map(x=>x.trim()));else if(key==='optionsText')target.options=el.value.split('\n').map(x=>x.trim()).filter(Boolean);else if(key==='answer'||key==='explanation')target[key]=el.value.trim()||null;else if(typeof target[key]==='number')target[key]=Number(el.value)||0;else if(typeof target[key]==='boolean')target[key]=el.value==='true';else if(key==='type'){Object.keys(target).forEach(k=>{if(k!=='type')delete target[k]});target.type=el.value;if(['list','table'].includes(el.value))Object.assign(target,el.value==='list'?{style:'bullet',items:[{text:''}]}:{headers:['Kolom 1','Kolom 2'],rows:[['','']]});else if(el.value==='image')Object.assign(target,{src:'',alt:'',caption:''});else target.text='';if(['note','definition'].includes(el.value))target.label='';render()}else target[key]=el.value;markDirty()}
function arrayFor(kind,i){return kind==='section'?data.sections:kind==='question'?data.questions:data.sections[i].content}
function handleAction(button){globalThis.editorWorkspace?.checkpoint();const selection=globalThis.editorWorkspace?.capture();const action=button.dataset.action,kind=button.dataset.kind,i=Number(button.dataset.i),j=button.dataset.j===''?undefined:Number(button.dataset.j),k=Number(button.dataset.k),n=Number(button.dataset.n);if(action==='add-image'||action==='remove-image'){const [parent,key]=getTarget(button.dataset.target);const list=parent[key]??(parent[key]=[]);if(action==='add-image')list.push({src:'',alt:'',caption:'',...(button.dataset.target==='images'?{placement:'overview'}:{})});else list.splice(Number(button.dataset.index),1)}else if(action==='add-generic'||action==='remove-generic'){const [parent,key]=getTarget(button.dataset.target);const list=parent[key];if(action==='remove-generic'&&list.length>1)list.splice(Number(button.dataset.index),1);if(action==='add-generic'&&list.length){const clone=structuredClone(list.at(-1));const clear=value=>typeof value==='string'?'':typeof value==='number'?0:Array.isArray(value)?value.map(clear):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,clear(item)])):value;list.push(clear(clone))}}else if(action==='add-section')data.sections.push({heading:'Bagian baru',content:[{type:'paragraph',text:''}]});else if(action==='add-block')data.sections[i].content.push({type:'paragraph',text:''});else if(action==='add-question')data.questions.push(data.category==='contoh-soal'?{prompt:'',options:[],answer:null,explanation:null}:{topic:'',prompt:'',options:[],answer:null,explanation:null});else if(['add-item','remove-item','add-detail','remove-detail'].includes(action)){const items=data.sections[i].content[j].items;if(action==='add-item')items.push({text:''});if(action==='remove-item'&&items.length>1)items.splice(k,1);if(action==='add-detail')(items[k].details??=[]).push({text:''});if(action==='remove-detail')items[k].details.splice(n,1)}else{const list=arrayFor(kind,i),index=kind==='block'?j:i;if(action==='remove'){if(list.length===1){message('Minimal satu '+(kind==='block'?'konten':kind==='section'?'bagian':'soal')+' diperlukan.',true);return}if(!confirm('Hapus item ini?'))return;list.splice(index,1)}else if(action==='duplicate'){list.splice(index+1,0,structuredClone(list[index]))}else{const next=index+(action==='up'?-1:1);if(next<0||next>=list.length)return;globalThis.editorDocument.move(list,index,action==='up'?-1:1)}}globalThis.editorWorkspace?.afterAction(selection,{action,kind,i,j});markDirty();render()}
let pageLoadVersion=0,pageLoading=false;
function setEditorLoading(busy){
 pageLoading=busy;document.getElementById('delete-content-page').disabled=busy||!catalog.canRemovePage(selectedId);
 visual.inert=busy;visual.setAttribute('aria-busy',String(busy));
 const workspace=document.getElementById('editor-workspace');if(workspace)workspace.inert=busy||!data;
 const importer=document.getElementById('import-json-open');if(importer)importer.disabled=busy||!data;
 editor.disabled=busy;preview.inert=busy;
 const viewSite=document.getElementById('view-site-link');if(viewSite)viewSite.inert=busy;
 document.getElementById('save-button').disabled=busy||!data;
}
async function loadPage(){
 const id=select.value;if(!id)return false;const version=++pageLoadVersion;
 setEditorLoading(true);message('Memuat halaman…');
 try{
  const loaded=await api(`/api/pages/${id}`);
  if(version!==pageLoadVersion)return;
  data=catalog.cleanContent(loaded);selectedId=id;editorSubtest=catalog.parse(id)?.subtest||editorSubtest;
  document.getElementById('editor-subtest').value=editorSubtest;
  pageTitles.set(id,data.title);preview.href=pagePath(id);document.getElementById('view-site-link').href=pagePath(id);advanced.open=false;
  dirty=false;jsonDirty=false;globalThis.editorWorkspace?.loaded();render();syncPicker();renderPicker();message('Halaman siap diedit.');return true;
 }catch(error){
  if(version!==pageLoadVersion)return;
  select.value=selectedId;message(error.message,true);return false;
 }finally{if(version===pageLoadVersion)setEditorLoading(false)}
}
async function boot(){try{document.getElementById('forgot-password-link').hidden=!await window.contentStore.config();const session=await api('/api/session');if(!session.authenticated){location.replace(window.contentStore.loginUrl(location.href));return}if(session.user.status==='pending'){const url=new URL('pages/admin/activate.html',document.baseURI);url.searchParams.set('next','pages/admin/index.html');location.replace(url.href);return}if(session.user.role==='user'){location.href='index.html';return}if(session.user.role==='teacher'){location.href='pages/admin/profile.html';return}loginPanel.hidden=true;editorPanel.hidden=false;setEditorLoading(true);message('Memuat daftar halaman…');document.getElementById('current-account').textContent=`${session.user.email} · ${({superadmin:'Super admin',admin:'Admin',teacher_admin:'Teacher admin'})[session.user.role]||session.user.role}`;pageIds=['beranda'];const groups=await Promise.all(catalog.subtests.flatMap(subtest=>catalog.categories.map(async category=>({id:catalog.pageId(subtest.id,category),rows:await window.contentStore.summaries(category,subtest.id)}))));for(const {id,rows} of groups){pageIds.push(id,...rows.map(item=>item.id));for(const item of rows)pageTitles.set(item.id,item.title)}select.innerHTML='';for(const id of pageIds){const option=document.createElement('option');option.value=id;option.textContent=pageName(id);select.appendChild(option)}const requested=catalog.canonicalId(new URLSearchParams(location.search).get('page')||'');if(requested&&pageIds.includes(requested)){select.value=requested;await loadPage()}else{select.value='';data=null;selectedId='';dirty=false;jsonDirty=false;visual.innerHTML='';editor.value='';picker.hidden=false;setEditorLoading(false);message(requested?'Halaman tidak ditemukan. Pilih halaman yang tersedia.':'Pilih halaman untuk mulai mengedit.')}pickerCategory=catalog.parse(selectedId)?.category||'beranda';syncPicker();renderPicker()}catch(error){loginPanel.hidden=false;editorPanel.hidden=true;document.querySelector('#login-panel p').textContent=error.message}}
document.getElementById('login-form').addEventListener('submit',async event=>{event.preventDefault();const button=event.currentTarget.querySelector('button[type=submit]');setBusy(button,true,'Memeriksa akun');try{const result=await api('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('email').value,password:document.getElementById('password').value})});document.getElementById('password').value='';if(result.pending){location.href='pages/admin/activate.html';return}if(result.role==='user'){location.href='index.html';return}if(result.role==='teacher'){location.href='pages/admin/profile.html';return}await boot();toast('Berhasil masuk sebagai admin')}catch(error){toast(error.message,true)}finally{setBusy(button,false)}});
document.getElementById('toggle-page-picker').addEventListener('click',()=>{picker.hidden=!picker.hidden;pickerCategory=catalog.parse(selectedId)?.category||'beranda';syncPicker();renderPicker();if(!picker.hidden){pageSearch.focus();loadPickerTitles(pickerCategory)}});
pickerTabs.addEventListener('click',event=>{const button=event.target.closest('[data-category]');if(!button)return;document.getElementById('page-trash').hidden=true;pickerCategory=button.dataset.category;pageSearch.value='';renderPicker();loadPickerTitles(pickerCategory)});
pageSearch.addEventListener('input',renderPicker);
pickerResults.addEventListener('click',async event=>{const button=event.target.closest('[data-page-id]');if(!button)return;if(button.dataset.pageId===selectedId){picker.hidden=true;syncPicker();return}if(dirty&&!confirm('Perubahan belum disimpan. Pindah halaman?'))return;select.value=button.dataset.pageId;const loaded=await loadPage();if(loaded)picker.hidden=true;pageSearch.value='';syncPicker()});
select.addEventListener('change',async()=>{if(dirty&&!confirm('Perubahan belum disimpan. Pindah halaman?')){select.value=selectedId;return}await loadPage()});
async function optimizeImage(file){
  if(file.size>20*1024*1024)throw new Error('Berkas sumber maksimal 20 MB.');
  if(file.size<=1024*1024)return file;
  const url=URL.createObjectURL(file);
  try{
    const image=await new Promise((resolve,reject)=>{const element=new Image();element.onload=()=>resolve(element);element.onerror=()=>reject(new Error('Gambar tidak dapat dibaca.'));element.src=url});
    const scale=Math.min(1,2000/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const optimized=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.9));
    if(!optimized)throw new Error('Gambar tidak dapat dioptimalkan.');
    return optimized.size<file.size?optimized:file;
  }finally{URL.revokeObjectURL(url)}
}
visual.addEventListener('change',async event=>{const input=event.target.closest('[data-upload-path]');if(!input)return;const file=input.files?.[0];if(!file)return;globalThis.editorWorkspace?.checkpoint();editorPanel.inert=true;setEditorLoading(true);input.disabled=true;message('Menyiapkan gambar...');try{const optimized=await optimizeImage(file);if(optimized.size>5*1024*1024)throw new Error('Gambar setelah optimasi masih lebih dari 5 MB. Pilih gambar yang lebih kecil.');message('Mengunggah gambar...');let src;if(await window.contentStore.config())src=await window.contentStore.upload(selectedId,optimized);else{const response=await fetch(`/api/uploads/${selectedId}`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':optimized.type||'application/octet-stream'},body:optimized});const result=await response.json();if(!response.ok)throw new Error(result.error||'Unggah gagal.');src=result.src}const [target]=getTarget(input.dataset.uploadPath+'.src');target.src=src;markDirty();render();toast('Gambar terunggah. Simpan halaman untuk menampilkannya ✓')}catch(error){message(error.message,true);toast(error.message,true);input.disabled=false}finally{editorPanel.inert=false;setEditorLoading(false)}});
visual.addEventListener('input',event=>{if(event.target.dataset.path&&event.target.tagName!=='SELECT')applyField(event.target)});
visual.addEventListener('change',event=>{if(event.target.tagName==='SELECT')applyField(event.target)});
visual.addEventListener('click',event=>{const button=event.target.closest('[data-action]');if(button)handleAction(button)});
editor.addEventListener('input',()=>{jsonDirty=true;markDirty()});
advanced.addEventListener('toggle',()=>{if(advanced.open&&data&&!jsonDirty)editor.value=JSON.stringify(data,null,2)});
document.getElementById('save-button').addEventListener('click',async()=>{const button=document.getElementById('save-button');if(pageLoading||!data)return;if(globalThis.editorWorkspace&&!globalThis.editorWorkspace.commit())return;let outgoing=data;if(jsonDirty){try{outgoing=JSON.parse(editor.value)}catch(error){const text=`Format JSON salah: ${error.message}`;message(text,true);toast(text,true);advanced.open=true;return}}try{outgoing=globalThis.editorDocument?globalThis.editorDocument.prepare(select.value,outgoing):catalog.cleanContent(outgoing)}catch(error){message(error.message,true);toast(error.message,true);return}if(!outgoing||typeof outgoing!=='object'||Array.isArray(outgoing)){message('JSON halaman harus berupa objek.',true);toast('JSON halaman harus berupa objek.',true);return}const id=select.value;if(catalog.parse(id)?.slot){const {category,slot}=catalog.parse(id);outgoing.category=category;if(['contoh-soal','latihan-soal'].includes(category)){if(category==='latihan-soal'&&!outgoing.settings)outgoing.settings={showAnswerReview:false};const error=checkQuestions(outgoing);if(error){message(error,true);toast(error,true);return}}}editorPanel.inert=true;setEditorLoading(true);setBusy(button,true,'Menyimpan');try{await api(`/api/pages/${id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(outgoing)});data=outgoing;pageTitles.set(id,outgoing.title);dirty=false;jsonDirty=false;render();syncPicker();renderPicker();message('Perubahan tersimpan. Buka pratinjau untuk melihat hasil.');toast('Perubahan berhasil disimpan')}catch(error){const stale=error.message==='Latihan soal atau pengaturan pembahasan tidak valid.';const text=stale?'Server masih memakai aturan lama. Restart npm start lalu simpan ulang.':error.message;message(text,true);toast(`Gagal menyimpan: ${text}`,true)}finally{setBusy(button,false);editorPanel.inert=false;setEditorLoading(false)}});
document.getElementById('logout-button').addEventListener('click',async()=>{if(dirty&&!confirm('Perubahan belum disimpan. Keluar?'))return;await api('/api/logout',{method:'POST'});await boot()});
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=''}});
document.getElementById('expand-all').addEventListener('click',()=>visual.querySelectorAll('details[data-fold]').forEach(el=>el.open=true));
document.getElementById('collapse-all').addEventListener('click',()=>visual.querySelectorAll('details[data-fold]').forEach(el=>el.open=false));
boot();

document.getElementById('editor-subtest').innerHTML=catalog.subtests.map(item=>`<option value="${item.id}">${esc(item.title)}</option>`).join('');
document.getElementById('editor-subtest').addEventListener('change',event=>{document.getElementById('page-trash').hidden=true;editorSubtest=event.target.value;if(pickerCategory==='beranda')pickerCategory='materi';renderPicker();loadPickerTitles(pickerCategory)});
document.getElementById('add-content-page').addEventListener('click',async()=>{
  if(pickerCategory==='beranda'){toast('Pilih Materi, Contoh Soal, atau Latihan Soal dahulu.',true);return}
  if(dirty&&!confirm('Perubahan belum disimpan. Buat halaman baru?'))return;
  const button=document.getElementById('add-content-page');editorPanel.inert=true;setEditorLoading(true);setBusy(button,true,'Menambahkan');
  try{
    const rows=[...await window.contentStore.summaries(pickerCategory,editorSubtest),...await window.contentStore.trash(pickerCategory,editorSubtest)];
    const n=Math.max(0,...rows.map(item=>Number(item.id.match(/page-(\d+)$/)?.[1]||0)))+1;
    const id=catalog.pageId(editorSubtest,pickerCategory,'page-'+n);
    const title=await globalThis.editorWorkspace.requestNewPage();if(!title?.trim())return;
    if(n>999999999)throw new Error('Batas ID halaman telah tercapai.');
    const content={title:title.trim(),description:'',category:pickerCategory};
    if(pickerCategory==='materi')content.sections=[{heading:'Pendahuluan',content:[{type:'paragraph',text:''}]}];
    else {content.questions=[{prompt:'',options:[],answer:null,explanation:null}];if(pickerCategory==='latihan-soal')content.settings={showAnswerReview:false}}
    await api('/api/pages/'+id,{method:'PUT',body:JSON.stringify(content)});
    pageIds.push(id);const option=document.createElement('option');option.value=id;option.textContent=pageName(id);select.appendChild(option);select.value=id;await loadPage();picker.hidden=true;syncPicker();toast('Halaman baru ditambahkan.');
  }catch(error){toast(error.message,true)}finally{setBusy(button,false);editorPanel.inert=false;setEditorLoading(false)}
});


async function loadPageTrash(){
  const subtest=editorSubtest,category=pickerCategory;
  document.getElementById('purge-page-form').hidden=true;purgePageId=null;
  if(!catalog.categories.includes(category))throw new Error('Pilih Materi, Contoh Soal, atau Latihan Soal dahulu.');
  const panel=document.getElementById('page-trash'),list=document.getElementById('page-trash-list');
  panel.hidden=false;list.textContent='Memuat Sampah halaman...';
  try{
    const rows=await window.contentStore.trash(category,subtest);
    if(subtest!==editorSubtest||category!==pickerCategory)return;
    for(const item of rows)pageTitles.set(item.id,item.title||pageName(item.id));
    list.innerHTML=rows.length?rows.map(item=>`<div class="admin-account"><div><strong>${esc(item.title||pageName(item.id))}</strong><small>${esc(pageName(item.id))}</small></div><div class="account-actions"><button type="button" data-restore-page="${esc(item.id)}">Pulihkan halaman</button><button type="button" class="danger" data-purge-page="${esc(item.id)}">Hapus permanen</button></div></div>`).join(''):'Sampah halaman kosong untuk kategori ini.';
  }catch(error){list.textContent=error.message;throw error}
}
let purgePageId=null;
document.getElementById('show-page-trash').addEventListener('click',()=>loadPageTrash().catch(error=>toast(error.message,true)));
document.getElementById('delete-content-page').addEventListener('click',async()=>{
  const id=selectedId,route=catalog.parse(id);
  if(pageLoading||!data||!catalog.canRemovePage(id)||id!==select.value)return;
  if(!confirm(`Pindahkan halaman "${data.title}" ke Sampah? Halaman dapat dipulihkan kembali.${dirty?' Perubahan yang belum disimpan akan dibuang.':''}`))return;
  editorPanel.inert=true;setEditorLoading(true);
  try{
    await api('/api/pages/'+id,{method:'DELETE'});
    pageIds=pageIds.filter(item=>item!==id);pageTitles.delete(id);
    for(const option of [...select.options])if(option.value===id)option.remove();
    select.value=catalog.pageId(route.subtest,route.category);selectedId=select.value;data=null;visual.innerHTML='';editor.value='';dirty=false;jsonDirty=false;
    const loaded=await loadPage();pickerCategory=route.category;renderPicker();
    document.getElementById('page-trash').hidden=true;
    if(loaded)message('Halaman dipindahkan ke Sampah.');toast(loaded?'Halaman dipindahkan ke Sampah. Gunakan Sampah halaman untuk memulihkan.':'Halaman sudah dipindahkan ke Sampah, tetapi daftar belum dapat dimuat. Muat ulang editor.',!loaded);
  }catch(error){message(error.message,true);toast(error.message,true)}finally{editorPanel.inert=false;setEditorLoading(false)}
});
document.getElementById('page-trash-list').addEventListener('click',async event=>{
  const button=event.target.closest('[data-restore-page], [data-purge-page]');if(!button||pageLoading)return;
  const permanent=!!button.dataset.purgePage,id=button.dataset.purgePage||button.dataset.restorePage;if(!catalog.canRemovePage(id))return;
  if(permanent){
    purgePageId=id;document.getElementById('purge-page-name').textContent=`${pageTitles.get(id)||pageName(id)} · ${pageName(id)}`;
    document.getElementById('purge-page-form').hidden=false;
    const input=document.getElementById('purge-page-confirmation');input.value='';input.focus();return;
  }else if(!confirm('Pulihkan halaman ini dari Sampah?'))return;
  editorPanel.inert=true;setEditorLoading(true);
  try{
    await api('/api/pages/'+id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({restore:true})});
    if(!pageIds.includes(id)){pageIds.push(id);const option=document.createElement('option');option.value=id;option.textContent=pageName(id);select.appendChild(option)}
    await loadPageTrash();renderPicker();toast('Halaman berhasil dipulihkan.');
  }catch(error){toast(error.message,true)}finally{editorPanel.inert=false;setEditorLoading(false)}
});

document.getElementById('cancel-page-purge').addEventListener('click',()=>{purgePageId=null;document.getElementById('purge-page-form').hidden=true;document.getElementById('purge-page-confirmation').value=''});
document.getElementById('purge-page-form').addEventListener('submit',async event=>{
  event.preventDefault();const id=purgePageId,route=catalog.parse(id||'');
  if(pageLoading||!id||!catalog.canRemovePage(id)||route?.subtest!==editorSubtest||route?.category!==pickerCategory)return;
  if(document.getElementById('purge-page-confirmation').value!=='HAPUS PERMANEN'){toast('Ketik HAPUS PERMANEN persis untuk mengonfirmasi.',true);return}
  editorPanel.inert=true;setEditorLoading(true);
  try{
    await api('/api/pages/'+id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'purge'})});
    pageTitles.delete(id);document.getElementById('purge-page-form').hidden=true;purgePageId=null;
    await loadPageTrash();toast('Halaman dihapus permanen.');
  }catch(error){toast(error.message,true)}finally{editorPanel.inert=false;setEditorLoading(false)}
});
