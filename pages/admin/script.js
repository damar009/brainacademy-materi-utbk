const catalog=globalThis.learningCatalog;
let editorSubtest='pu',editorRole='';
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
 const pickerLabel=data?'Ganti halaman':'Pilih halaman';toggle.setAttribute('aria-label',pickerLabel);toggle.title=pickerLabel;
 if(globalThis.editorUI)globalThis.editorUI.decorate(toggle);else toggle.textContent=pickerLabel;
 document.getElementById('selected-page-name').textContent=data?pageName(selectedId):'Belum ada halaman dipilih';
 document.getElementById('editor-workspace').hidden=!editing;
 document.querySelector('.workspace-tools').hidden=!editing;
 document.getElementById('save-button').hidden=!editing;
 preview.hidden=!editing;
 document.getElementById('editor-empty').hidden=!!data;
}
function renderPicker(){document.getElementById('order-content-pages').hidden=pickerCategory==='beranda';pickerTabs.innerHTML=Object.entries(labels).map(([id,label])=>`<button type="button" data-category="${id}" class="${pickerCategory===id?'active':''}" aria-pressed="${pickerCategory===id}">${label}</button>`).join('');const query=pageSearch.value.trim().toLowerCase();const ids=pageIds.filter(id=>pickerCategory==='beranda'?id==='beranda':catalog.parse(id)?.subtest===editorSubtest&&catalog.parse(id)?.category===pickerCategory).filter(id=>!query||`${pageName(id)} ${pageTitles.get(id)||''}`.toLowerCase().includes(query));pickerResults.innerHTML=ids.length?ids.map(id=>`<button type="button" class="page-picker-item ${selectedId===id?'selected':''}" data-page-id="${id}" aria-current="${selectedId===id?'page':'false'}"><span class="page-picker-number">${catalog.parse(id)?.slot==='pengenalan'?'↗':(catalog.parse(id)?.slot?'▤':'⌂')}</span><span><strong>${esc(pageTitles.get(id)||pageName(id))}</strong><small>${esc(pageName(id))}</small></span><span aria-hidden="true">${selectedId===id?'✓':'→'}</span></button>`).join(''):'<p class="page-picker-empty">Tidak ada halaman yang cocok.</p>'}
async function loadPickerTitles(category){
 const subtest=editorSubtest;
 if(category!=='beranda')try{
  const rows=await window.contentStore.summaries(category,subtest),hub=catalog.pageId(subtest,category);
  const remaining=pageIds.filter(id=>id===hub||catalog.parse(id)?.subtest!==subtest||catalog.parse(id)?.category!==category);
  const index=remaining.indexOf(hub);remaining.splice(index+1,0,...rows.map(row=>row.id));pageIds=remaining;
  for(const row of rows)pageTitles.set(row.id,row.title);
 }catch(error){toast(error.message,true);}
 const ids=pageIds.filter(id=>category==='beranda'?id==='beranda':catalog.parse(id)?.subtest===subtest&&catalog.parse(id)?.category===category);
 await Promise.all(ids.map(async id=>{if(pageTitles.has(id))return;try{const item=await window.contentStore.page(id,{editing:true});pageTitles.set(id,item.title)}catch{}}));
 if(pickerCategory===category&&editorSubtest===subtest)renderPicker();
}

let data=null,dirty=false,selectedId='',jsonDirty=false;
let toastTimer;function toast(text,error=false){const el=document.getElementById('toast');el.textContent=text;el.classList.toggle('error',error);el.setAttribute('role',error?'alert':'status');el.hidden=false;el.classList.remove('is-visible');void el.offsetWidth;el.classList.add('is-visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;el.classList.remove('is-visible')},4800)}
function setBusy(button,busy,label){if(busy){button.dataset.label=button.getAttribute('aria-label')||button.textContent;button.textContent=label;button.disabled=true;button.classList.add('is-busy');button.setAttribute('aria-busy','true');if(button.classList.contains('editor-icon-button'))globalThis.editorUI?.decorate(button)}else{button.textContent=button.dataset.label||button.textContent;button.disabled=false;button.classList.remove('is-busy');button.removeAttribute('aria-busy');globalThis.editorUI?.decorate(button)}}
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const pageName=id=>{const route=catalog.parse(id);return route?`${catalog.get(route.subtest).title} / ${labels[route.category]}${route.slot?' / '+(pageTitles.get(id)||'Halaman'):''}`:'Beranda'};
const pagePath=id=>{const route=catalog.parse(id);return route?catalog.url(route.subtest,route.category,route.slot):'index.html'};
function message(text,error=false){status.textContent=text;status.classList.toggle('error',error)}
function markDirty(){dirty=true;message('Ada perubahan yang belum disimpan.');globalThis.editorWorkspace?.changed()}
async function api(path,options={}){if(await window.contentStore.config()){if(path==='/api/session'){const user=await window.contentStore.editor().catch(()=>null);return {authenticated:!!user,user:user?{email:user.email,role:user.editorRole,status:user.editorStatus}:null}}if(path==='/api/login'){const {email,password}=JSON.parse(options.body);const user=await window.contentStore.login(email,password);return {ok:true,pending:user.editorStatus==='pending',role:user.editorRole}}if(path==='/api/logout'){await window.contentStore.logout();return {ok:true}}if(path.startsWith('/api/pages/')){const id=path.slice(11);return options.method==='PUT'?({ok:true,id:await window.contentStore.save(id,JSON.parse(options.body),{create:options.headers?.['X-Create-Page']==='true'})}):options.method==='DELETE'?(await window.contentStore.remove(id),{ok:true}):options.method==='POST'?(await window.contentStore.purge(id),{ok:true}):options.method==='PATCH'?(await window.contentStore.restore(id),{ok:true}):window.contentStore.page(id,{editing:true})}}const response=await fetch(path,{credentials:'same-origin',...options});const body=await response.json().catch(()=>({error:'Respons server tidak valid.'}));if(!response.ok)throw new Error(body.error||`HTTP ${response.status}`);return body}
function checkQuestions(page){if(!Array.isArray(page.questions)||!page.questions.length)return 'Tambahkan minimal satu soal.';for(const [index,q] of page.questions.entries()){const n=index+1;if(!q||typeof q.prompt!=='string'||!q.prompt.trim())return `Soal ${n}: pertanyaan wajib diisi.`;if(!Array.isArray(q.options))return `Soal ${n}: pilihan jawaban harus berupa daftar.`;if(q.options.length===1)return `Soal ${n}: gunakan minimal dua pilihan, atau kosongkan semua untuk isian singkat.`;if(q.options.some(x=>typeof x!=='string'||!x.trim()))return `Soal ${n}: hapus baris pilihan yang kosong.`;if(page.category==='latihan-soal'&&catalog.reviewRoles(page).length>0&&(!q.answer||!q.explanation))return `Soal ${n}: isi kunci dan pembahasan sebelum mengaktifkan penilaian.`}return null}
function field(label,value,path,multiline=false){
 if(label==='Rumus LaTeX'&&globalThis.editorRichText?.formulaField)return globalThis.editorRichText.formulaField(label,value,path);
 const supportsFormat=path==='description'||/^sections\.\d+\.content\.\d+\.(?:text|items\.\d+\.text|items\.\d+\.details\.\d+\.text)$/.test(path)&&label!=='Rumus LaTeX'||/^questions\.\d+\.(?:prompt|optionsText|explanation)$/.test(path);
 if(/^questions\.\d+\.options\.\d+$/.test(path)&&globalThis.editorRichText){const parts=path.split('.'),question=data.questions[Number(parts[1])],index=Number(parts[3]);return globalThis.editorRichText.field(label,value,path,question.optionsRichText?.[index]);}
 if(/^questions\.\d+\.(?:prompt|explanation)$/.test(path)&&globalThis.editorRichText){const [question,key]=getTarget(path);return globalThis.editorRichText.field(label,value,path,question[key+'RichText']);}
 if(supportsFormat)return window.editorFormatting.field(label,value,path,{paragraph:/^sections\.\d+\.content\.\d+\.text$/.test(path)&&['paragraph','list','subheading','definition','note'].includes(getTarget(path)[0].type),heading:getTarget(path)[0].type==='subheading',richText:getTarget(path)[0].richText});
 if(path==='title'||/^sections\.\d+\.heading$/.test(path))return `<label class="form-field"><span>${esc(label)}</span><textarea class="editor-title-textarea" data-autosize data-path="${esc(path)}" rows="1">${esc(value)}</textarea></label>`;
 const tag=multiline?'textarea':'input';return `<label class="form-field"><span>${esc(label)}</span><${tag} data-path="${esc(path)}" ${multiline?'rows="3"':'type="text" value="'+esc(value)+'"'}>${multiline?esc(value):''}</${tag}></label>`}
function imageEditor(item,path){return `<div class="image-editor">${item.src?`<img class="image-preview" src="${esc(window.contentStore.imageUrl(item.src))}" alt="${esc(item.alt||'Pratinjau gambar')}">`:'<div class="image-placeholder">Belum ada gambar</div>'}<label class="image-upload">${item.src?'Ganti gambar':'Unggah gambar'}<input type="file" accept="image/png,image/jpeg,image/webp" data-upload-path="${esc(path)}"></label><p>PNG, JPG, atau WebP · sumber maksimal 20 MB; dioptimalkan otomatis</p><div class="field-grid">${field('Teks alternatif untuk aksesibilitas',item.alt,`${path}.alt`)}${field('Keterangan gambar (opsional)',item.caption,`${path}.caption`)}${path.startsWith('images.')?`<label class="form-field"><span>Tampilkan setelah</span><select data-path="${path}.placement">${[['overview','Gambaran tes'],['reasoning','Profil subtes'],['components','Komponen subtes'],['map','Peta tes'],['categories','Tautan belajar']].map(([value,label])=>`<option value="${value}" ${(item.placement||'overview')===value?'selected':''}>${label}</option>`).join('')}</select></label>`:''}</div></div>`}
function imageCollection(items,path){return `<div class="image-collection">${(items||[]).map((item,i)=>`<div class="image-entry"><div class="item-heading"><strong>Gambar ${i+1}</strong><button type="button" data-action="remove-image" data-target="${esc(path)}" data-index="${i}">Hapus gambar</button></div>${imageEditor(item,`${path}.${i}`)}</div>`).join('')}<button type="button" class="admin-add" data-action="add-image" data-target="${esc(path)}">+ Tambah gambar</button></div>`}
function actions(kind,i,j){const list=arrayFor(kind,i),index=kind==='block'?j:i,noun=({section:'bagian',block:'konten',question:'soal'})[kind];return `<div class="item-actions"><button type="button" data-action="up" data-kind="${kind}" data-i="${i}" data-j="${j??''}" aria-label="Naikkan ${noun} ${index+1}" ${index===0?'disabled':''}>↑ Naik</button><button type="button" data-action="down" data-kind="${kind}" data-i="${i}" data-j="${j??''}" aria-label="Turunkan ${noun} ${index+1}" ${index===list.length-1?'disabled':''}>↓ Turun</button><button type="button" data-action="duplicate" data-kind="${kind}" data-i="${i}" data-j="${j??''}" aria-label="Duplikasi ${noun} ${index+1}">Duplikasi</button><button type="button" data-action="remove" data-kind="${kind}" data-i="${i}" data-j="${j??''}" aria-label="Hapus ${noun} ${index+1}">Hapus</button></div>`}
function tableAxisToolbar(block,path,axis='column',index=0){
 const column=axis==='column',count=column?block.headers.length:block.rows.length,label=column?'Kolom '+globalThis.editorTable.columnLabel(index):'Baris '+(index+1),noun=column?'kolom':'baris';
 const button=(action,text,at=index,disabled=false,direction='')=>`<button type="button" data-action="${action}" data-target="${path}" data-index="${at}"${direction!==''?` data-direction="${direction}"`:''}${disabled?' disabled':''} aria-label="${esc(text+' '+noun+' '+(column?globalThis.editorTable.columnLabel(index):index+1))}">${text}</button>`;
 return `<span class="sheet-selection">${label}</span><div class="sheet-tool-group">${button('move-table-'+(column?'column':'row'),column?'← Geser':'↑ Geser',index,index===0,-1)}${button('move-table-'+(column?'column':'row'),column?'Geser →':'Geser ↓',index,index>=count-1,1)}</div><div class="sheet-tool-group">${button('insert-table-'+(column?'column':'row'),column?'+ Kiri':'+ Atas')}${button('insert-table-'+(column?'column':'row'),column?'+ Kanan':'+ Bawah',index+1)}</div>${button('remove-table-'+(column?'column':'row'),'Hapus',index,column&&count===1)}`;
}
function selectTableAxis(root,axis,index){
 const path=root.dataset.tablePath,[parent,key]=getTarget(path),block=parent[key],count=axis==='column'?block.headers.length:block.rows.length;
 if(!count){axis='column';index=0;}else index=Math.max(0,Math.min(count-1,index));
 root.dataset.axis=axis;root.dataset.axisIndex=String(index);
 root.querySelector('[data-table-axis-toolbar]').innerHTML=tableAxisToolbar(block,path,axis,index);
 root.querySelectorAll('[data-table-select-axis]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.tableSelectAxis===axis&&Number(button.dataset.index)===index)));
 root.querySelectorAll('[data-sheet-column]').forEach(cell=>cell.classList.toggle('is-selected-column',axis==='column'&&Number(cell.dataset.sheetColumn)===index));
 root.querySelectorAll('tbody tr').forEach((row,i)=>row.classList.toggle('is-selected-row',axis==='row'&&i===index));globalThis.editorUI?.decorate(root);
}
// Editor column widths are view state only; they never enter the saved page JSON.
const tableEditorViews=new Map();
function tableEditorView(path,count){
 const key=selectedId+':'+path;let view=tableEditorViews.get(key);
 if(!view){view={widths:globalThis.editorTable.readEditorWidths(selectedId,path)};tableEditorViews.set(key,view);}
 if(count!==undefined){while(view.widths.length<count)view.widths.push(190);view.widths.length=count;}
 return view;
}
function tableForm(block,i,j){
 const path=`sections.${i}.content.${j}`,layout=catalog.tableLayout(block),letter=c=>globalThis.editorTable.columnLabel(c),widths=tableEditorView(path,block.headers.length).widths;
 const setting=(name,index='')=>`data-table-path="${path}" data-table-setting="${name}"${index!==''?` data-column="${index}"`:''}`;
 const selectSetting=(name,value,options)=>`<select ${setting(name)}>${options.map(([v,label])=>`<option value="${v}" ${value===v?'selected':''}>${label}</option>`).join('')}</select>`;
 const cellForm=(value,row,column)=>{
   const cellPath=row===-1?`${path}.headers.${column}`:`${path}.rows.${row}.${column}`,label=row===-1?`Judul kolom ${column+1}`:`Baris ${row+1}, kolom ${column+1}`;
   return globalThis.editorRichText?.cell?globalThis.editorRichText.cell(value,{path:cellPath,label,tablePath:path,row,column,richText:block.richCells?.[row+':'+column]}):`<textarea rows="1" data-path="${cellPath}" data-table-path="${path}" data-table-row="${row}" data-table-column="${column}" aria-label="${label}">${esc(value)}</textarea>`;
 };
 return `<div class="table-editor" data-table-path="${path}" data-axis="column" data-axis-index="0">
 <div class="table-editor-toolbar"><div><strong>Tabel</strong><span class="sheet-size">${block.headers.length} kolom · ${block.rows.length} baris</span></div><div class="sheet-add-actions"><button type="button" data-action="add-table-row" data-target="${path}">+ Baris</button><button type="button" data-action="add-table-column" data-target="${path}">+ Kolom</button></div></div>
 <div class="table-axis-toolbar" data-table-axis-toolbar role="group" aria-label="Atur kolom atau baris">${tableAxisToolbar(block,path)}</div>
 ${globalThis.editorRichText?.tableToolbar?.()||''}
 <div class="table-editor-scroll" role="region" aria-label="Edit tabel" tabindex="0"><table class="table-editor-grid" style="width:${44+widths.reduce((sum,width)=>sum+width,0)}px"><colgroup><col style="width:44px">${widths.map(width=>`<col data-editor-column style="width:${width}px">`).join('')}</colgroup><thead><tr class="sheet-axis-row"><th class="sheet-corner" aria-label="Nomor baris"></th>${block.headers.map((_,c)=>`<th scope="col" data-sheet-column="${c}"><button type="button" data-table-select-axis="column" data-index="${c}" aria-label="Pilih kolom ${letter(c)}" aria-pressed="${c===0}">${letter(c)}</button><span class="sheet-column-resize" data-table-resize-column="${c}" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Lebar kolom ${letter(c)} di editor" aria-valuemin="40" aria-valuemax="1200" aria-valuenow="${widths[c]}" title="Seret untuk mengatur lebar di editor. Klik dua kali untuk mereset."></span></th>`).join('')}</tr>
 <tr class="sheet-heading-row" data-sheet-row><th scope="row" class="sheet-header-label">Judul</th>${block.headers.map((header,c)=>`<td data-sheet-column="${c}">${cellForm(header,-1,c)}</td>`).join('')}</tr></thead>
 <tbody>${block.rows.map((row,r)=>`<tr data-sheet-row><th scope="row"><button type="button" data-table-select-axis="row" data-index="${r}" aria-label="Pilih baris ${r+1}" aria-pressed="false">${r+1}</button></th>${row.map((value,c)=>`<td data-sheet-column="${c}">${cellForm(value,r,c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 <p class="table-editor-hint">Seret batas kanan huruf kolom untuk mengatur lebar di editor saja. Klik huruf atau nomor baris untuk mengatur urutan. Pilih sel untuk memformat teks. Tab / Shift+Tab berpindah sel; Enter membuat baris baru. Tempel rentang Google Sheets dengan Ctrl/Cmd+V.</p>
 <details class="table-layout-settings" data-fold="table-${i}-${j}"><summary>Tampilan tabel</summary><p>Atur lebar kolom untuk laman belajar lewat input px di bawah. Drag pada grid hanya mengubah lebar di editor. Tabel yang lebar dapat digeser.</p><div class="field-grid"><label class="form-field"><span>Jarak isi sel</span>${selectSetting('density',layout.density,[['comfortable','Leluasa'],['compact','Ringkas']])}</label><label class="form-field"><span>Posisi vertikal</span>${selectSetting('verticalAlign',layout.verticalAlign,[['top','Atas'],['middle','Tengah']])}</label><label class="table-layout-check"><input type="checkbox" ${setting('firstColumnHeader')} ${layout.firstColumnHeader?'checked':''}> Tebalkan kolom pertama</label><label class="table-layout-check"><input type="checkbox" ${setting('striped')} ${layout.striped?'checked':''}> Warna baris bergantian</label></div><div class="table-column-settings">${block.headers.map((header,c)=>`<fieldset><legend>Kolom ${c+1}${header?' · '+esc(header):''}</legend><label class="form-field"><span>Lebar (px)</span><input type="number" min="${catalog.tableColumnLimits.min}" max="${catalog.tableColumnLimits.max}" step="1" value="${layout.columnWidths[c]}" ${setting('columnWidths',c)}></label><label class="form-field"><span>Rata teks</span><select ${setting('columnAlignments',c)}>${[['left','Kiri'],['center','Tengah'],['right','Kanan']].map(([v,label])=>`<option value="${v}" ${layout.columnAlignments[c]===v?'selected':''}>${label}</option>`).join('')}</select></label></fieldset>`).join('')}</div></details></div>`;
}
function applyTableSetting(el){
 const [parent,key]=getTarget(el.dataset.tablePath),block=parent[key],layout=catalog.tableLayout(block),setting=el.dataset.tableSetting;
 if(setting==='columnWidths'){
   const width=Number(el.value);if(!Number.isInteger(width)||width<catalog.tableColumnLimits.min||width>catalog.tableColumnLimits.max){el.setCustomValidity(`Gunakan lebar antara ${catalog.tableColumnLimits.min} dan ${catalog.tableColumnLimits.max} px.`);return;}el.setCustomValidity('');layout.columnWidths[Number(el.dataset.column)]=width;
 }else if(setting==='columnAlignments')layout.columnAlignments[Number(el.dataset.column)]=el.value;
 else if(['firstColumnHeader','striped'].includes(setting))layout[setting]=el.checked;
 else layout[setting]=el.value;
 block.layout=layout;markDirty();
}
function tableAction(button){
 const [parent,key]=getTarget(button.dataset.target),block=parent[key],action=button.dataset.action,index=Number(button.dataset.index),direction=Number(button.dataset.direction);
 let selected=index,axis=action.includes('column')?'column':'row';
 const view=tableEditorView(button.dataset.target,block.headers.length);
 if(action==='add-table-row'){selected=block.rows.length;globalThis.editorTable.insertRow(block);}
 if(action==='insert-table-row')globalThis.editorTable.insertRow(block,index);
 if(action==='remove-table-row')globalThis.editorTable.removeRow(block,index);
 if(action==='add-table-column'||action==='insert-table-column'){selected=action==='add-table-column'?block.headers.length:index;globalThis.editorTable.insertColumn(block,selected);view.widths.splice(selected,0,190);}
 if(action==='remove-table-column'&&block.headers.length>1){globalThis.editorTable.removeColumn(block,index);view.widths.splice(index,1);}
 if(action==='move-table-row')selected=globalThis.editorTable.moveRow(block,index,direction);
 if(action==='move-table-column'){selected=globalThis.editorTable.moveColumn(block,index,direction);if(selected!==index)[view.widths[index],view.widths[selected]]=[view.widths[selected],view.widths[index]];}
 globalThis.editorTable.saveEditorWidths(selectedId,button.dataset.target,view.widths);
 const root=button.closest?.('.table-editor');if(root){root.dataset.axis=axis;root.dataset.axisIndex=String(selected);}
}
function blockForm(block,i,j){const known=['subheading','paragraph','list','definition','note','formula','table','image'].includes(block.type);let typePicker=`<label class="form-field block-kind-picker"><span class="editor-sr-only">Jenis konten</span><select title="Ubah jenis konten" data-path="sections.${i}.content.${j}.type">${known?'':`<option selected value="${esc(block.type)}">Blok khusus: ${esc(block.type)}</option>`}${[['Struktur teks',['paragraph']],['Penjelas',['definition','note','formula']],['Media',['table','image']]].map(([group,types])=>`<optgroup label="${group}">${types.map(type=>`<option value="${type}" ${(['list','subheading'].includes(block.type)?'paragraph':block.type)===type?'selected':''}>${({paragraph:'Paragraf',subheading:'Subjudul (H3)',definition:'Definisi',note:'Catatan',formula:'Rumus LaTeX',list:'Daftar',table:'Tabel',image:'Gambar'})[type]}</option>`).join('')}</optgroup>`).join('')}</select></label>`,body='';
 if(['paragraph','subheading','formula','definition','note'].includes(block.type)){if(['definition','note'].includes(block.type))body+=field('Label (opsional)',block.label,`sections.${i}.content.${j}.label`);body+=field(block.type==='formula'?'Rumus LaTeX':'Teks',block.text,`sections.${i}.content.${j}.text`,true)}
 if(block.type==='list')body+=field('Teks',globalThis.contentFormat.listText(block),`sections.${i}.content.${j}.text`,true);
 if(block.type==='image')body+=imageEditor(block,`sections.${i}.content.${j}`);
 if(block.type==='table')body+=tableForm(block,i,j);
 if(!known)body+='<p>Blok khusus dipertahankan. Gunakan JSON lanjutan untuk mengubahnya.</p>';
 return `<article class="workspace-content-block" data-block-path="sections.${i}.content.${j}" data-block-type="${esc(['list','subheading'].includes(block.type)?'paragraph':block.type)}"><header class="item-heading block-header"><div class="block-identity"><span class="block-index" aria-label="Konten ${j+1}">${String(j+1).padStart(2,'0')}</span>${typePicker}</div>${actions('block',i,j)}</header><div class="field-grid block-fields">${body||"<p>Blok khusus dipertahankan. Gunakan JSON lanjutan untuk mengubahnya.</p>"}</div></article>`}
function materialForm(){const chosen=globalThis.editorWorkspace?.index('section');return data.sections.map((section,i)=>chosen!==undefined&&chosen!==i?'':`<section class="workspace-section"><div class="item-heading"><h2>Bagian ${i+1}</h2>${actions('section',i)}</div><div class="field-grid">${field('Judul bagian (H2)',section.heading,`sections.${i}.heading`)}</div><details class="workspace-extra"><summary>Pengaturan daftar isi</summary><div class="field-grid">${field('Judul singkat daftar isi',section.navTitle,`sections.${i}.navTitle`)}${field('Kelompok daftar isi',section.navGroup,`sections.${i}.navGroup`)}</div></details><div class="block-list">${section.content.map((block,j)=>blockForm(block,i,j)).join('')}</div><button type="button" class="admin-add" data-action="add-block" data-i="${i}">+ Tambah konten</button></section>`).join('')}
function questionOptions(q,i){
 const items=q.options.map((option,index)=>`<div class="question-option-editor"><div class="question-option-heading"><strong>Pilihan ${String.fromCharCode(65+index)}</strong><button type="button" data-action="remove-question-option" data-i="${i}" data-index="${index}" aria-label="Hapus pilihan ${String.fromCharCode(65+index)}">Hapus</button></div>${field('Pilihan '+String.fromCharCode(65+index),option,`questions.${i}.options.${index}`,true)}</div>`).join('');
 return `<div class="question-options-editor"><div class="question-options-heading"><strong>Pilihan jawaban</strong><button type="button" data-action="add-question-option" data-i="${i}">+ Tambah pilihan</button></div><p class="field-hint">Kosongkan semua pilihan untuk soal isian singkat.</p>${items}</div>`;
}
function questionForm(){return `${data.questions.map((q,i)=>globalThis.editorWorkspace&&globalThis.editorWorkspace.index('question')!==i?'':`<section class="workspace-section"><h2>Soal ${i+1}</h2><div class="item-heading">${actions('question',i)}</div><div class="field-grid">${data.category==='latihan-soal'?field('Topik',q.topic,`questions.${i}.topic`):''}${field('Pertanyaan',q.prompt,`questions.${i}.prompt`,true)}${questionOptions(q,i)}${field('Kunci jawaban (teks bebas; contoh: B, 1/2, atau 12)',q.answer??'',`questions.${i}.answer`)}${field('Pembahasan',q.explanation??'',`questions.${i}.explanation`,true)}<div class="question-images"><strong>Gambar soal</strong>${imageCollection(q.images,`questions.${i}.images`)}</div>${data.category==='latihan-soal'?`<p class="field-hint">${catalog.reviewRoles(data).length?'Pembahasan tersedia setelah selesai untuk role yang dipilih di Informasi halaman.':'Pembahasan disembunyikan untuk semua role pada laman belajar.'}</p>`:''}</div></section>`).join('')}`}
const fieldNames={label:'Label sumber',url:'URL sumber',description:'Deskripsi',durationMinutes:'Durasi total (menit)',groups:'Kelompok tes',breaks:'Informasi istirahat',totalQuestions:'Jumlah soal',totalMinutes:'Waktu (menit)',components:'Komponen subtes',testGroups:'Kelompok tes',subtests:'Subtes',categories:'Tautan kategori',title:'Judul',questions:'Jumlah soal',minutes:'Waktu (menit)',id:'ID kategori',heroBadge:'Label atas',overviewTitle:'Judul gambaran',overviewMetricQuestions:'Label durasi',overviewMetricGroups:'Label kelompok',overviewMetricBreaks:'Label istirahat',overviewBreakValue:'Nilai istirahat',reasoningTitle:'Judul subtes',reasoningSummarySuffix:'Keterangan ringkasan soal',componentsTitle:'Judul komponen',testMapTitle:'Judul peta tes',testMapDescription:'Deskripsi peta tes',startTitle:'Judul ajakan belajar',sourcePrefix:'Awalan sumber'};
function genericForm(value,path='',depth=0){if(depth>6)return '';if(Array.isArray(value))return `<div class="generic-group"><strong>${esc(path.split('.').at(-1))}</strong>${value.map((item,i)=>`<details class="generic-item" data-fold="generic-${path}-${i}" open><summary>${esc(item?.title||item?.label||`Item ${i+1}`)}</summary><div class="item-heading"><button type="button" data-action="remove-generic" data-target="${esc(path)}" data-index="${i}">Hapus</button></div>${genericForm(item,`${path}.${i}`,depth+1)}</details>`).join('')}<button type="button" class="admin-add" data-action="add-generic" data-target="${esc(path)}">+ Tambah item</button></div>`;if(value&&typeof value==='object')return `<div class="generic-fields">${Object.entries(value).filter(([key])=>!(!path&&['title','description','category','number','eyebrow','settings','pageCount','pageOrder'].includes(key))).map(([key,val])=>genericForm(val,path?`${path}.${key}`:key,depth+1)).join('')}</div>`;const label=path.split('.').at(-1);return field(fieldNames[label]||label,value??'',path,typeof value==='string'&&value.length>100)}
function homeForm(){return `<div class="home-editor-note">Beranda disusun seperti materi: buka bagian yang ingin diedit, lalu ubah isi kartu di dalamnya. Bagian “Judul kartu dan label” hanya mengatur teks pendek yang tampil di atas setiap kelompok informasi.</div>${[['homeCopy','Judul kartu dan label Beranda'],['source','Sumber informasi'],['framework','Kerangka tes'],['testGroups','Peta tes']].map(([key,title],i)=>globalThis.editorWorkspace&&globalThis.editorWorkspace.index('home')!==i?'':`<details class="home-block" data-fold="home-${key}" open><summary>${title}</summary>${genericForm(key==='homeCopy'?Object.fromEntries(Object.entries(data[key]||{}).filter(([name])=>!['heroBadge','reasoningTitle','reasoningSummarySuffix','componentsTitle','testMapDescription'].includes(name))):data[key],key)}</details>`).join('')}${!globalThis.editorWorkspace||globalThis.editorWorkspace.index('home')===4?`<details class="home-block" data-fold="home-images" open><summary>Gambar Beranda</summary>${imageCollection(data.images,'images')}</details>`:''}`}
function homeSettings(){return `<section class="page-information"><h2>Teks utama beranda</h2><div class="field-grid">${field('Judul utama',data.homeCopy?.heroHeading||'', 'homeCopy.heroHeading',true)}${field('Kalimat pengantar',data.homeCopy?.heroDescription||'', 'homeCopy.heroDescription',true)}</div><p>Kosongkan untuk menggunakan teks bawaan.</p></section><div class="home-editor-note">Kelola bagian tambahan dengan blok konten seperti editor materi. Pengaturan di bawah mengatur ringkasan dan peta tes yang sudah ada.</div>${[['homeCopy','Judul dan label'],['source','Sumber informasi'],['framework','Kerangka tes'],['testGroups','Peta tes']].map(([key,title])=>`<details class="home-block" data-fold="home-${key}"><summary>${title}</summary>${genericForm(data[key],key)}</details>`).join('')}<details class="home-block" data-fold="home-images"><summary>Gambar beranda</summary>${imageCollection(data.images,'images')}</details>`}
function pageInformationForm(){const canSet=['superadmin','admin'].includes(editorRole);return `<section class="page-information"><h2>Informasi halaman</h2><p>Judul dan deskripsi berlaku untuk seluruh halaman.</p><div class="field-grid">${field(selectedId==='beranda'?'Judul internal halaman':'Judul halaman (H1)',data.title,'title')}${field(selectedId==='beranda'?'Deskripsi internal':'Deskripsi singkat',data.description,'description',true)}</div>${catalog.parse(selectedId)?.slot&&data.category==='latihan-soal'?`<fieldset class="review-setting" ${canSet?'':'disabled'}><legend>Role yang mendapat penilaian dan pembahasan</legend><p>Berlaku hanya untuk halaman ini, setelah latihan selesai. Kosongkan semua untuk menyembunyikan pembahasan.</p>${catalog.roles.map(role=>`<label class="review-role"><input type="checkbox" data-review-role="${role}" ${catalog.reviewRoles(data).includes(role)?'checked':''}> ${({superadmin:'Super admin',admin:'Admin',teacher_admin:'Teacher admin',teacher:'Teacher',user:'User'})[role]}</label>`).join('')}<p>${canSet?'Role yang dipilih memerlukan kunci dan pembahasan pada setiap soal.':'Hanya admin dan superadmin dapat mengubah aturan ini.'} Pengelola konten tetap dapat memeriksa kunci di editor.</p></fieldset>`:''}</section>`}

function render(){
 if(!data)return;
 if(selectedId==='beranda')data.homeCopy??={};
 const tableViews=new Map([...visual.querySelectorAll('.table-editor')].map(root=>[root.dataset.tablePath,{axis:root.dataset.axis,index:Number(root.dataset.axisIndex),left:root.querySelector('.table-editor-scroll').scrollLeft,top:root.querySelector('.table-editor-scroll').scrollTop}]));
 const folds=new Map([...visual.querySelectorAll('details[data-fold]')].map(el=>[el.dataset.fold,el.open]));
 const detail=!!catalog.parse(selectedId)?.slot,info=!globalThis.editorWorkspace||globalThis.editorWorkspace.isPageInfo();
 globalThis.editorRichText?.destroyAll();
 visual.innerHTML=`${info?pageInformationForm():''}${info&&selectedId==='beranda'?homeSettings():''}${info&&globalThis.editorWorkspace?'':(selectedId==='beranda'||detail&&data.category==='materi')?materialForm():detail&&['contoh-soal','latihan-soal'].includes(data.category)?questionForm():selectedId==='beranda'?homeForm():''}${info&&!detail&&selectedId!=='beranda'?genericForm(data):''}`;
 for(const el of visual.querySelectorAll('details[data-fold]'))if(folds.has(el.dataset.fold))el.open=folds.get(el.dataset.fold);
 for(const root of visual.querySelectorAll('.table-editor')){const view=tableViews.get(root.dataset.tablePath);selectTableAxis(root,view?.axis||'column',view?.index||0);}
 globalThis.editorTable?.resizeCells(visual);
 for(const root of visual.querySelectorAll('.table-editor')){const view=tableViews.get(root.dataset.tablePath);if(view){const scroll=root.querySelector('.table-editor-scroll');scroll.scrollLeft=view.left;scroll.scrollTop=view.top;}}
 if(!jsonDirty)editor.value=JSON.stringify(data,null,2);window.editorFormatting.refresh();globalThis.editorWorkspace?.sync();globalThis.editorUI?.decorate(editorPanel)
}
function getTarget(path){const parts=path.split('.');let target=data;for(let i=0;i<parts.length-1;i++)target=target[parts[i]];return [target,parts.at(-1)]}
function applyField(el){if(el.dataset.tableSetting){applyTableSetting(el);return;}const path=el.dataset.path;if(!path)return;const [target,key]=getTarget(path);const optionMatch=path.match(/^questions\.(\d+)\.options\.(\d+)$/);if(optionMatch){const q=data.questions[Number(optionMatch[1])],index=Number(optionMatch[2]);if(!Array.isArray(q.optionsRichText))q.optionsRichText=[];q.optionsRichText[index]=el.richText||null;}if(el.dataset.tablePath&&el.dataset.tableRow!==undefined){const [parent,tableKey]=getTarget(el.dataset.tablePath);globalThis.editorTable.setCellRich(parent[tableKey],Number(el.dataset.tableRow),Number(el.dataset.tableColumn),el.richText||null);}if(target.type==='subheading'&&key==='text')target.type='paragraph';if(target.type==='list'&&key==='text'){delete target.items;delete target.style;target.type='paragraph';}if(['list','subheading'].includes(target.type)&&key==='type'&&el.value==='paragraph'){const text=target.type==='list'?globalThis.contentFormat.listText(target):target.text;if(target.type==='subheading')target.richText={version:1,source:text,doc:{type:'doc',content:[{type:'heading',attrs:{level:3},content:text?[{type:'text',text}]:[]}]}};delete target.items;delete target.style;target.type='paragraph';target.text=text;markDirty();render();return;}if(/^questions\.\d+\.(?:prompt|explanation)$/.test(path)){if(el.richText)target[key+'RichText']=el.richText;else delete target[key+'RichText'];}if(key==='text'&&['paragraph','definition','note'].includes(target.type)){if(el.richText)target.richText=el.richText;else delete target.richText;}if(key==='headersText')target.headers=el.value.split('|').map(x=>x.trim()).filter(Boolean);else if(key==='rowsText')target.rows=el.value.split('\n').filter(Boolean).map(line=>line.split('|').map(x=>x.trim()));else if(key==='optionsText')target.options=el.value.split('\n').map(x=>x.trim()).filter(Boolean);else if(key==='answer')target[key]=el.value.trim()||null;else if(key==='explanation')target[key]=el.value||null;else if(typeof target[key]==='number')target[key]=Number(el.value)||0;else if(typeof target[key]==='boolean')target[key]=el.value==='true';else if(key==='type'){Object.keys(target).forEach(k=>{if(k!=='type')delete target[k]});target.type=el.value;if(['list','table'].includes(el.value))Object.assign(target,el.value==='list'?{style:'bullet',items:[{text:''}]}:{headers:['Kolom 1','Kolom 2'],rows:[['','']]});else if(el.value==='image')Object.assign(target,{src:'',alt:'',caption:''});else target.text='';if(['note','definition'].includes(el.value))target.label='';render()}else target[key]=el.value;markDirty()}
function arrayFor(kind,i){return kind==='section'?data.sections:kind==='question'?data.questions:data.sections[i].content}
function handleAction(button){globalThis.editorWorkspace?.checkpoint();const selection=globalThis.editorWorkspace?.capture();const action=button.dataset.action,kind=button.dataset.kind,i=Number(button.dataset.i),j=button.dataset.j===''?undefined:Number(button.dataset.j),k=Number(button.dataset.k),n=Number(button.dataset.n);if(action==='add-question-option'||action==='remove-question-option'){
 const q=data.questions[i];if(!Array.isArray(q.optionsRichText))q.optionsRichText=[];while(q.optionsRichText.length<q.options.length)q.optionsRichText.push(null);
 if(action==='add-question-option'){if(q.options.length>=26){message('Maksimal 26 pilihan jawaban.',true);return;}q.options.push('');q.optionsRichText.push(null);}
 else {const index=Number(button.dataset.index);if(!Number.isInteger(index)||index<0||index>=q.options.length)return;q.options.splice(index,1);q.optionsRichText.splice(index,1);const answer=typeof q.answer==='string'?q.answer.trim():'';if(/^[A-Z]$/i.test(answer)){const n=answer.toUpperCase().charCodeAt(0)-65;if(n===index)q.answer=null;else if(n>index&&n<=q.options.length)q.answer=String.fromCharCode(64+n);}}
 markDirty();render();return;
}if(['add-table-row','insert-table-row','remove-table-row','add-table-column','insert-table-column','remove-table-column','move-table-row','move-table-column'].includes(action)){tableAction(button)}else if(action==='add-image'||action==='remove-image'){const [parent,key]=getTarget(button.dataset.target);const list=parent[key]??(parent[key]=[]);if(action==='add-image')list.push({src:'',alt:'',caption:'',...(button.dataset.target==='images'?{placement:'overview'}:{})});else list.splice(Number(button.dataset.index),1)}else if(action==='add-generic'||action==='remove-generic'){const [parent,key]=getTarget(button.dataset.target);const list=parent[key];if(action==='remove-generic'&&list.length>1)list.splice(Number(button.dataset.index),1);if(action==='add-generic'&&list.length){const clone=structuredClone(list.at(-1));const clear=value=>typeof value==='string'?'':typeof value==='number'?0:Array.isArray(value)?value.map(clear):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,clear(item)])):value;list.push(clear(clone))}}else if(action==='add-section')(data.sections??=[]).push({heading:'Bagian baru',content:[{type:'paragraph',text:''}]});else if(action==='add-block')data.sections[i].content.push({type:'paragraph',text:''});else if(action==='add-question')data.questions.push(data.category==='contoh-soal'?{prompt:'',options:[],answer:null,explanation:null}:{topic:'',prompt:'',options:[],answer:null,explanation:null});else if(['add-item','remove-item','add-detail','remove-detail'].includes(action)){const items=data.sections[i].content[j].items;if(action==='add-item')items.push({text:''});if(action==='remove-item'&&items.length>1)items.splice(k,1);if(action==='add-detail')(items[k].details??=[]).push({text:''});if(action==='remove-detail')items[k].details.splice(n,1)}else{const list=arrayFor(kind,i),index=kind==='block'?j:i;if(action==='remove'){if(list.length===1&&!(selectedId==='beranda'&&kind==='section')){message('Minimal satu '+(kind==='block'?'konten':kind==='section'?'bagian':'soal')+' diperlukan.',true);return}if(!confirm('Hapus item ini?'))return;list.splice(index,1)}else if(action==='duplicate'){list.splice(index+1,0,structuredClone(list[index]))}else{const next=index+(action==='up'?-1:1);if(next<0||next>=list.length)return;globalThis.editorDocument.move(list,index,action==='up'?-1:1)}}globalThis.editorWorkspace?.afterAction(selection,{action,kind,i,j});markDirty();render()}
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
  data=catalog.cleanContent(loaded);selectedId=window.contentStore.resolvedId?.(id)||id;if(selectedId==='beranda'){if(!Array.isArray(data.sections))data.sections=[];data.homeCopy??={};}editorSubtest=catalog.parse(id)?.subtest||editorSubtest;
  document.getElementById('editor-subtest').value=editorSubtest;
  pageTitles.set(id,data.title);preview.href=pagePath(id);document.getElementById('view-site-link').href=pagePath(id);advanced.open=false;
  dirty=false;jsonDirty=false;globalThis.editorWorkspace?.loaded();render();syncPicker();renderPicker();message('Halaman siap diedit.');return true;
 }catch(error){
  if(version!==pageLoadVersion)return;
  select.value=selectedId;message(error.message,true);return false;
 }finally{if(version===pageLoadVersion)setEditorLoading(false)}
}
async function boot(){try{document.getElementById('forgot-password-link').hidden=!await window.contentStore.config();const session=await api('/api/session');editorRole=session.user?.role||'';if(!session.authenticated){location.replace(window.contentStore.loginUrl(location.href));return}if(session.user.status==='pending'){const url=new URL('pages/admin/activate.html',document.baseURI);url.searchParams.set('next','pages/admin/index.html');location.replace(url.href);return}if(session.user.role==='user'){location.href='index.html';return}if(session.user.role==='teacher'){location.href='pages/admin/profile.html';return}loginPanel.hidden=true;editorPanel.hidden=false;setEditorLoading(true);message('Memuat daftar halaman…');document.getElementById('current-account').textContent=`${session.user.email} · ${({superadmin:'Super admin',admin:'Admin',teacher_admin:'Teacher admin'})[session.user.role]||session.user.role}`;pageIds=['beranda'];const groups=await Promise.all(catalog.subtests.flatMap(subtest=>catalog.categories.map(async category=>({id:catalog.pageId(subtest.id,category),rows:await window.contentStore.summaries(category,subtest.id)}))));for(const {id,rows} of groups){pageIds.push(id,...rows.map(item=>item.id));for(const item of rows)pageTitles.set(item.id,item.title)}select.innerHTML='';for(const id of pageIds){const option=document.createElement('option');option.value=id;option.textContent=pageName(id);select.appendChild(option)}let requested=catalog.canonicalId(new URLSearchParams(location.search).get('page')||'');if(requested&&!pageIds.includes(requested)){try{await window.contentStore.page(requested,{editing:true});requested=window.contentStore.resolvedId(requested)}catch{}}if(requested&&pageIds.includes(requested)){select.value=requested;await loadPage()}else{select.value='';data=null;selectedId='';dirty=false;jsonDirty=false;visual.innerHTML='';editor.value='';picker.hidden=false;setEditorLoading(false);message(requested?'Halaman tidak ditemukan. Pilih halaman yang tersedia.':'Pilih halaman untuk mulai mengedit.')}pickerCategory=catalog.parse(selectedId)?.category||'beranda';syncPicker();renderPicker()}catch(error){loginPanel.hidden=false;editorPanel.hidden=true;document.querySelector('#login-panel p').textContent=error.message}}
document.getElementById('login-form').addEventListener('submit',async event=>{event.preventDefault();const button=event.currentTarget.querySelector('button[type=submit]');setBusy(button,true,'Memeriksa akun');try{const result=await api('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:document.getElementById('email').value,password:document.getElementById('password').value})});document.getElementById('password').value='';if(result.pending){location.href='pages/admin/activate.html';return}if(result.role==='user'){location.href='index.html';return}if(result.role==='teacher'){location.href='pages/admin/profile.html';return}await boot();toast('Berhasil masuk sebagai admin')}catch(error){toast(error.message,true)}finally{setBusy(button,false)}});
document.getElementById('toggle-page-picker').addEventListener('click',()=>{picker.hidden=!picker.hidden;pickerCategory=catalog.parse(selectedId)?.category||'beranda';syncPicker();renderPicker();if(!picker.hidden){pageSearch.focus();loadPickerTitles(pickerCategory)}});
pickerTabs.addEventListener('click',event=>{const button=event.target.closest('[data-category]');if(!button)return;pickerCategory=button.dataset.category;pageSearch.value='';renderPicker();loadPickerTitles(pickerCategory)});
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
visual.addEventListener('paste',event=>{
 const cell=event.target.closest('[data-rich-cell]'),input=cell?.querySelector('[data-rich-source]')||event.target.closest('textarea[data-table-row]');if(!input||pageLoading)return;
 try{
  const clipboard=event.clipboardData;if(!clipboard)return;
  const text=clipboard.getData('text/plain'),html=clipboard.getData('text/html');
  const hasTable=/<table[\s>]/i.test(html),isRange=hasTable||text.includes('\t')||text.includes('\n')&&(!cell||!html);
  if(!isRange)return;
  const cells=globalThis.editorTable.parseClipboard(text,html);
  if(cells.length===1&&cells[0].length===1&&!hasTable)return;
  event.preventDefault();event.stopPropagation();globalThis.editorWorkspace?.checkpoint();
  const [parent,key]=getTarget(input.dataset.tablePath);
  const result=globalThis.editorTable.pasteRange(parent[key],cells,{row:Number(input.dataset.tableRow),column:Number(input.dataset.tableColumn)}),path=input.dataset.path;
  markDirty();render();const source=visual.querySelector(`textarea[data-path="${path}"]`),target=source.closest('[data-rich-cell]')?.querySelector('[data-rich-pending],[data-rich-editor]')||source;globalThis.editorWorkspace?.restoreFocus(target);
  toast(`${result.rows} baris × ${result.columns} kolom ditempel. Simpan perubahan untuk menerapkannya.`);
 }catch(error){event.preventDefault();event.stopPropagation();toast(error.message,true);}
},true);
visual.addEventListener('input',event=>{if((event.target.dataset.path||event.target.dataset.tableSetting)&&event.target.tagName!=='SELECT'){applyField(event.target);const row=event.target.closest('[data-sheet-row]');if(row)globalThis.editorTable.resizeCells(row)}});
visual.addEventListener('change',event=>{const role=event.target.dataset.reviewRole;if(role){if(!['superadmin','admin'].includes(editorRole))return;globalThis.editorWorkspace?.checkpoint();const chosen=new Set(catalog.reviewRoles(data));event.target.checked?chosen.add(role):chosen.delete(role);data.settings={...data.settings,answerReviewRoles:[...chosen],showAnswerReview:chosen.size>0};markDirty();return}if(event.target.tagName==='SELECT')applyField(event.target)});
globalThis.editorTable.bindColumnResize(visual,root=>tableEditorView(root.dataset.tablePath).widths,(root,widths)=>globalThis.editorTable.saveEditorWidths(selectedId,root.dataset.tablePath,widths));
visual.addEventListener('click',event=>{const axis=event.target.closest('[data-table-select-axis]');if(axis){selectTableAxis(axis.closest('.table-editor'),axis.dataset.tableSelectAxis,Number(axis.dataset.index));return;}const button=event.target.closest('[data-action]');if(button)handleAction(button)});
editor.addEventListener('input',()=>{jsonDirty=true;markDirty()});
advanced.addEventListener('toggle',()=>{if(advanced.open&&data&&!jsonDirty)editor.value=JSON.stringify(data,null,2)});
document.getElementById('save-button').addEventListener('click',async()=>{const button=document.getElementById('save-button');if(pageLoading||!data)return;if(!visual.hidden&&globalThis.editorUI&&!globalThis.editorUI.validate(visual)){message('Periksa kolom yang ditandai sebelum menyimpan.',true);toast('Ada pengaturan yang perlu diperbaiki.',true);return;}if(globalThis.editorWorkspace&&!globalThis.editorWorkspace.commit())return;let outgoing=data;if(jsonDirty){try{outgoing=JSON.parse(editor.value)}catch(error){const text=`Format JSON salah: ${error.message}`;message(text,true);toast(text,true);advanced.open=true;return}}try{outgoing=globalThis.editorDocument?globalThis.editorDocument.prepare(select.value,outgoing):catalog.cleanContent(outgoing)}catch(error){message(error.message,true);toast(error.message,true);if(error.message.startsWith('Judul halaman'))globalThis.editorWorkspace?.revealPath('title',error.message);else if(error.message.startsWith('Deskripsi'))globalThis.editorWorkspace?.revealPath('description',error.message);return}if(!outgoing||typeof outgoing!=='object'||Array.isArray(outgoing)){message('JSON halaman harus berupa objek.',true);toast('JSON halaman harus berupa objek.',true);return}const id=select.value;if(catalog.parse(id)?.slot){const {category,slot}=catalog.parse(id);outgoing.category=category;if(['contoh-soal','latihan-soal'].includes(category)){if(category==='latihan-soal'&&!outgoing.settings)outgoing.settings={showAnswerReview:false};const error=checkQuestions(outgoing);if(error){message(error,true);toast(error,true);const question=error.match(/^Soal (\d+):/);if(question){const index=Number(question[1])-1,q=outgoing.questions[index],key=/pertanyaan/.test(error)?'prompt':/pilihan/.test(error)?'optionsText':!q.answer?'answer':'explanation';globalThis.editorWorkspace?.revealPath(`questions.${index}.${key}`,error);}return}}}editorPanel.inert=true;setEditorLoading(true);setBusy(button,true,'Menyimpan');try{const result=await api(`/api/pages/${id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(outgoing)});const savedId=result.id||id;if(savedId!==id){for(const [key,view] of [...tableEditorViews])if(key.startsWith(id+':')){const path=key.slice(id.length+1);tableEditorViews.set(savedId+':'+path,view);globalThis.editorTable.saveEditorWidths(savedId,path,view.widths);}pageIds=pageIds.map(value=>value===id?savedId:value);for(const option of select.options)if(option.value===id)option.value=savedId;pageTitles.delete(id);select.value=savedId;selectedId=savedId;}data=outgoing;pageTitles.set(savedId,outgoing.title);preview.href=pagePath(savedId);document.getElementById('view-site-link').href=pagePath(savedId);const url=new URL(location.href);url.searchParams.set('page',savedId);window.history.replaceState(null,'',url);dirty=false;jsonDirty=false;render();syncPicker();renderPicker();message('Perubahan tersimpan. Buka pratinjau untuk melihat hasil.');toast('Perubahan berhasil disimpan')}catch(error){const stale=error.message==='Latihan soal atau pengaturan pembahasan tidak valid.';const text=stale?'Server masih memakai aturan lama. Restart npm start lalu simpan ulang.':error.message;message(text,true);toast(`Gagal menyimpan: ${text}`,true)}finally{setBusy(button,false);editorPanel.inert=false;setEditorLoading(false)}});
document.getElementById('logout-button').addEventListener('click',async()=>{if(dirty&&!confirm('Perubahan belum disimpan. Keluar?'))return;await api('/api/logout',{method:'POST'});await boot()});
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=''}});
document.getElementById('expand-all').addEventListener('click',()=>visual.querySelectorAll('details[data-fold]').forEach(el=>el.open=true));
document.getElementById('collapse-all').addEventListener('click',()=>visual.querySelectorAll('details[data-fold]').forEach(el=>el.open=false));
boot();

document.getElementById('editor-subtest').innerHTML=catalog.subtests.map(item=>`<option value="${item.id}">${esc(item.title)}</option>`).join('');
document.getElementById('editor-subtest').addEventListener('change',event=>{editorSubtest=event.target.value;if(pickerCategory==='beranda')pickerCategory='materi';renderPicker();loadPickerTitles(pickerCategory)});
document.getElementById('add-content-page').addEventListener('click',async()=>{
  if(pickerCategory==='beranda'){toast('Pilih Materi, Contoh Soal, atau Latihan Soal dahulu.',true);return}
  if(dirty&&!confirm('Perubahan belum disimpan. Buat halaman baru?'))return;
  const button=document.getElementById('add-content-page');editorPanel.inert=true;setEditorLoading(true);setBusy(button,true,'Menambahkan');
  try{
    const rows=[...await window.contentStore.summaries(pickerCategory,editorSubtest),...await window.contentStore.trash(pickerCategory,editorSubtest)];
    const title=await globalThis.editorWorkspace.requestNewPage();if(!title?.trim())return;
    const id=catalog.titleId(editorSubtest,pickerCategory,title,rows.map(item=>item.id));
    const content={title:title.trim(),description:'',category:pickerCategory};
    if(pickerCategory==='materi')content.sections=[{heading:'Pendahuluan',content:[{type:'paragraph',text:''}]}];
    else {content.questions=[{prompt:'',options:[],answer:null,explanation:null}];if(pickerCategory==='latihan-soal')content.settings={showAnswerReview:false}}
    await api('/api/pages/'+id,{method:'PUT',headers:{'Content-Type':'application/json','X-Create-Page':'true'},body:JSON.stringify(content)});
    pageIds.push(id);const option=document.createElement('option');option.value=id;option.textContent=pageName(id);select.appendChild(option);select.value=id;await loadPage();picker.hidden=true;syncPicker();toast('Halaman baru ditambahkan.');
  }catch(error){toast(error.message,true)}finally{setBusy(button,false);editorPanel.inert=false;setEditorLoading(false)}
});


// Page order is metadata on the category overview, shared by every reader.
const pageOrderDialog=document.createElement('dialog');
pageOrderDialog.className='page-order-dialog';
pageOrderDialog.innerHTML='<form><h2>Urutan laman</h2><p>Urutan ini berlaku di editor dan halaman belajar.</p><ol class="page-order-list"></ol><p role="status" class="page-order-status"></p><div class="page-order-actions"><button type="button" data-order-close>Batal</button><button type="submit">Simpan urutan</button></div></form>';
document.body.append(pageOrderDialog);
let orderedPages=[],orderRoute=null,orderSaving=false;
function renderPageOrder(){pageOrderDialog.querySelector('ol').innerHTML=orderedPages.map((row,i)=>`<li><span>${esc(row.title)}</span><div><button type="button" data-order-index="${i}" data-order-direction="-1" aria-label="Naikkan ${esc(row.title)}" ${i===0?'disabled':''}>↑</button><button type="button" data-order-index="${i}" data-order-direction="1" aria-label="Turunkan ${esc(row.title)}" ${i===orderedPages.length-1?'disabled':''}>↓</button></div></li>`).join('');}
document.getElementById('order-content-pages').addEventListener('click',async()=>{
 if(pageLoading||pickerCategory==='beranda')return;
 if(!globalThis.editorWorkspace?.commit())return;
 orderRoute={subtest:editorSubtest,category:pickerCategory};const route=orderRoute;orderedPages=[];renderPageOrder();
 const report=pageOrderDialog.querySelector('[role="status"]');report.textContent='Memuat laman…';pageOrderDialog.querySelector('[type="submit"]').disabled=true;pageOrderDialog.showModal();
 try{const rows=await window.contentStore.summaries(route.category,route.subtest);if(!pageOrderDialog.open||route!==orderRoute)return;orderedPages=rows;renderPageOrder();report.textContent=orderedPages.length?'Gunakan ↑ dan ↓ untuk memindahkan laman.':'Belum ada laman.';pageOrderDialog.querySelector('[type="submit"]').disabled=!orderedPages.length;}catch(error){if(pageOrderDialog.open&&route===orderRoute)report.textContent=error.message;}
});
pageOrderDialog.addEventListener('click',event=>{
 const button=event.target.closest('[data-order-index]');if(!button||orderSaving)return;
 const index=Number(button.dataset.orderIndex),next=index+Number(button.dataset.orderDirection);if(next<0||next>=orderedPages.length)return;
 [orderedPages[index],orderedPages[next]]=[orderedPages[next],orderedPages[index]];renderPageOrder();const buttons=[...pageOrderDialog.querySelectorAll(`[data-order-index="${next}"]`)];(buttons.find(item=>item.dataset.orderDirection===button.dataset.orderDirection&&!item.disabled)||buttons.find(item=>!item.disabled))?.focus();
});
pageOrderDialog.querySelector('[data-order-close]').addEventListener('click',()=>{if(!orderSaving)pageOrderDialog.close()});
pageOrderDialog.addEventListener('cancel',event=>{if(orderSaving)event.preventDefault()});
pageOrderDialog.querySelector('form').addEventListener('submit',async event=>{
 event.preventDefault();if(orderSaving||!orderedPages.length)return;
 orderSaving=true;const report=pageOrderDialog.querySelector('[role="status"]');pageOrderDialog.querySelector('form').inert=true;report.textContent='Menyimpan urutan…';
 try{
  const id=catalog.pageId(orderRoute.subtest,orderRoute.category),hub=await api('/api/pages/'+id),pageOrder=orderedPages.map(row=>row.id);
  await api('/api/pages/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...hub,pageOrder})});
  if(selectedId===id){data.pageOrder=pageOrder;if(!jsonDirty)editor.value=JSON.stringify(data,null,2);}
  const members=new Set(pageOrder),remaining=pageIds.filter(value=>!members.has(value)),hubIndex=remaining.indexOf(id);
  remaining.splice(hubIndex+1,0,...pageOrder);pageIds=remaining;
  for(const row of orderedPages)pageTitles.set(row.id,row.title);
  renderPicker();pageOrderDialog.close();toast('Urutan laman tersimpan.');
 }catch(error){report.textContent=error.message;}
 finally{orderSaving=false;pageOrderDialog.querySelector('form').inert=false;}
});

document.getElementById('delete-content-page').addEventListener('click',async()=>{
  const id=selectedId,route=catalog.parse(id);
  if(pageLoading||!data||!catalog.canRemovePage(id)||id!==select.value)return;
  if(!confirm(`Yakin ingin menghapus permanen laman "${data.title}"? Isi laman tidak dapat dipulihkan.${dirty?' Perubahan yang belum disimpan akan dibuang.':''}`))return;
  editorPanel.inert=true;setEditorLoading(true);
  try{
    await api('/api/pages/'+id,{method:'DELETE'});
    pageIds=pageIds.filter(item=>item!==id);pageTitles.delete(id);
    for(const option of [...select.options])if(option.value===id)option.remove();
    select.value=catalog.pageId(route.subtest,route.category);selectedId=select.value;data=null;visual.innerHTML='';editor.value='';dirty=false;jsonDirty=false;
    const loaded=await loadPage();pickerCategory=route.category;renderPicker();
    if(loaded)message('Laman dihapus permanen.');toast(loaded?'Laman berhasil dihapus permanen.':'Laman sudah dihapus permanen, tetapi daftar belum dapat dimuat. Muat ulang editor.',!loaded);
  }catch(error){message(error.message,true);toast(error.message,true)}finally{editorPanel.inert=false;setEditorLoading(false)}
});
