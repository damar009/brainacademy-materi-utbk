/* Field-local toolbar, live preview and writing guide. Content stays plain JSON strings. */
(function () {
  const format=globalThis.contentFormat, esc=format.escape;
  const visual=document.getElementById('visual-editor');
  const opened=new Set();
  let activeField=null,guideTrigger=null,previewTimers=new WeakMap();
  const fieldId=path=>'format-'+path.replace(/[^a-zA-Z0-9_-]/g,'-');
  function field(label,value,path,{paragraph=false,richText,heading=false}={}){
    if(paragraph&&globalThis.editorRichText)return globalThis.editorRichText.field(label,value,path,richText,{heading});
    const id=fieldId(path),isOptions=path.endsWith('.optionsText');
    return `<div class="form-field format-field${paragraph?' format-field--paragraph':''}"${paragraph?' data-format-blocks':''} data-format-path="${esc(path)}"><label for="${id}">${esc(label)}</label><div class="format-tools" role="toolbar" aria-label="Format ${esc(label)}">${paragraph?`<label class="paragraph-style-label"><span>Format baris</span><select data-paragraph-style aria-label="Format baris"><option value="paragraph">Teks biasa</option><option value="bullet">• Poin</option><option value="number">1. Angka</option><option value="letter">a. Huruf</option></select></label><button type="button" data-format-action="outdent" title="Kurangi tingkat subpoin" aria-label="Kurangi tingkat subpoin">←</button><button type="button" data-format-action="indent" title="Jadikan subpoin" aria-label="Jadikan subpoin">→</button><span class="format-tool-divider" aria-hidden="true"></span>`:''}<button type="button" data-format-action="bold" aria-label="Bold" title="Bold (Ctrl/Cmd+B)"><b>B</b></button><button type="button" data-format-action="italic" aria-label="Italic" title="Italic (Ctrl/Cmd+I)"><i>I</i></button><button type="button" data-format-action="strike" aria-label="Strikethrough" title="Strikethrough"><s>S</s></button><button type="button" data-format-action="clear">Hapus format</button><button type="button" data-writing-guide="format" aria-label="Bantuan format teks" title="Panduan format">?</button></div><textarea id="${id}" data-path="${esc(path)}" data-format-editor ${isOptions?'data-format-options':''} rows="3" aria-describedby="${id}-hint">${esc(value)}</textarea><small id="${id}-hint" class="format-hint">${paragraph?'Pilih baris, lalu pilih format daftar. Gunakan Tingkat → untuk subpoin dan ← Tingkat untuk kembali. ':isOptions?'Satu opsi per baris. ':''}Pilih teks untuk mengatur formatnya.</small><button type="button" class="format-preview-toggle" data-format-preview aria-expanded="false" aria-controls="${id}-preview">Lihat pratinjau</button><section class="format-preview" id="${id}-preview" aria-label="Pratinjau ${esc(label)}" hidden><strong class="format-preview-label">Pratinjau</strong><div class="format-preview-body"></div><small class="format-preview-status" role="status"></small></section></div>`;
  }
  function updatePreview(wrapper){
    const panel=wrapper.querySelector('.format-preview');if(panel.hidden)return;
    const input=wrapper.querySelector('[data-format-editor]'),body=panel.querySelector('.format-preview-body');
    const status=panel.querySelector('.format-preview-status');status.textContent='';
    const value=input.value;
    if(input.hasAttribute('data-format-options')){
      const options=value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
      body.innerHTML=options.length?`<ol type="A">${options.map(option=>`<li>${format.inline(option)}</li>`).join('')}</ol>`:'<span class="format-preview-empty">Belum ada pilihan jawaban.</span>';
    }else body.innerHTML=value?(wrapper.hasAttribute('data-format-blocks')?format.blocks(value):format.inline(value)):'<span class="format-preview-empty">Teks akan tampil di sini.</span>';
    clearTimeout(previewTimers.get(wrapper));
    previewTimers.set(wrapper,setTimeout(()=>format.renderMath(body).catch(()=>{if(body.isConnected)status.textContent='Rumus belum dapat ditampilkan. Periksa koneksi lalu buka ulang pratinjau.'}),150));
  }
  function refresh(){
    globalThis.editorRichText?.refresh(visual);
    for(const wrapper of visual.querySelectorAll('.format-field')){
      syncListStyle(wrapper.querySelector('[data-format-editor]'));
      if(opened.has(wrapper.dataset.formatPath)){
        wrapper.querySelector('.format-preview').hidden=false;
        const button=wrapper.querySelector('[data-format-preview]');button.setAttribute('aria-expanded','true');button.textContent='Tutup pratinjau';updatePreview(wrapper);
      }
    }
  }
  function apply(input,action){
    const result=action==='continue-list'?format.continueList(input.value,input.selectionStart,input.selectionEnd):['paragraph','bullet','number','letter','indent','outdent'].includes(action)?format.editLines(input.value,input.selectionStart,input.selectionEnd,action):format.edit(input.value,input.selectionStart,input.selectionEnd,action);
    if(!result)return;
    if(result.error){const hint=input.closest('.format-field').querySelector('.format-hint');hint.textContent=result.error;hint.setAttribute('role','status');return;}
    const hint=input.closest('.format-field').querySelector('.format-hint');hint.removeAttribute('role');hint.textContent=(input.hasAttribute('data-format-options')?'Satu opsi per baris. ':'')+(input.closest('[data-format-blocks]')?'Pilih baris untuk daftar. Gunakan tombol Tingkat untuk subpoin.':'Pilih teks, lalu gunakan toolbar. Penanda format terlihat di kolom ini.');
    input.focus();
    // setRangeText preserves the textarea's scroll position and dispatching input updates the existing data model.
    input.setRangeText(result.value,0,input.value.length,'preserve');
    input.setSelectionRange(result.start,result.end);
    input.dispatchEvent(new Event('input',{bubbles:true}));syncListStyle(input);
  }
  function syncListStyle(input){
    const select=input.closest('.format-field')?.querySelector('[data-paragraph-style]');if(!select)return;
    const start=input.selectionStart===0?0:input.value.lastIndexOf('\n',input.selectionStart-1)+1;
    select.value=format.listLine(input.value.slice(start).split('\n')[0])?.style||'paragraph';
  }
  visual.addEventListener('change',event=>{if(!event.target.matches('[data-paragraph-style]'))return;apply(event.target.closest('.format-field').querySelector('[data-format-editor]'),event.target.value)});
  for(const name of ['click','keyup','select'])visual.addEventListener(name,event=>{if(event.target.matches('[data-format-editor]'))syncListStyle(event.target)});
  visual.addEventListener('focusin',event=>{
    const wrapper=event.target.closest('.format-field');
    if(activeField&&activeField!==wrapper)activeField.classList.remove('is-active');
    activeField=wrapper;
    if(wrapper)wrapper.classList.add('is-active');if(event.target.matches('[data-format-editor]'))syncListStyle(event.target);
  });
  visual.addEventListener('focusout',()=>queueMicrotask(()=>{
    if(activeField&&!activeField.contains(document.activeElement)){activeField.classList.remove('is-active');activeField=null;}
  }));
  visual.addEventListener('pointerdown',event=>{if(event.target.closest('[data-format-action]'))event.preventDefault()});
  visual.addEventListener('click',event=>{
    const action=event.target.closest('[data-format-action]');
    if(action){apply(action.closest('.format-field').querySelector('[data-format-editor]'),action.dataset.formatAction);return;}
    const toggle=event.target.closest('[data-format-preview]');
    if(toggle){const wrapper=toggle.closest('.format-field'),panel=wrapper.querySelector('.format-preview');panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));toggle.textContent=panel.hidden?'Lihat pratinjau':'Tutup pratinjau';if(panel.hidden)opened.delete(wrapper.dataset.formatPath);else{opened.add(wrapper.dataset.formatPath);updatePreview(wrapper)}globalThis.editorUI?.decorate(wrapper)}
  });
  visual.addEventListener('input',event=>{if(event.target.matches('[data-format-editor]')){updatePreview(event.target.closest('.format-field'));syncListStyle(event.target)}});
  visual.addEventListener('keydown',event=>{
    const input=event.target;
    if(input.matches('[data-format-editor]')&&input.closest('[data-format-blocks]')&&!event.isComposing&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
      if(event.key==='Enter'&&!event.shiftKey&&format.continueList(input.value,input.selectionStart,input.selectionEnd)){event.preventDefault();apply(input,'continue-list');return;}
      const start=input.selectionStart===0?0:input.value.lastIndexOf('\n',input.selectionStart-1)+1;
      if(event.key==='Tab'&&format.listLine(input.value.slice(start).split('\n')[0])){event.preventDefault();apply(input,event.shiftKey?'outdent':'indent');return;}
    }
    if(!event.target.matches('[data-format-editor]')||event.isComposing||event.altKey||!(event.ctrlKey||event.metaKey))return;
    const action=({b:'bold',i:'italic'})[event.key.toLowerCase()];if(action){event.preventDefault();apply(event.target,action)}
  });

  const guide=document.createElement('dialog');guide.id='writing-guide';guide.setAttribute('aria-labelledby','writing-guide-title');
  guide.innerHTML=String.raw`<div class="writing-guide-header"><h2 id="writing-guide-title">Panduan penulisan</h2><button type="button" id="writing-guide-close" aria-label="Tutup panduan">Tutup</button></div><p>Panduan ini berlaku untuk materi, contoh soal, dan latihan soal. Simpan perubahan halaman setelah selesai mengedit.</p>
  <details data-guide-section="punctuation" open><summary>Tanda baca di editor visual</summary><p>Ketik kutip satu <code>'</code>, kutip dua <code>"</code>, kutip melengkung <code>“ ” ‘ ’</code>, kurung, titik dua, titik koma, <code>&amp;</code>, <code>&lt;</code>, dan <code>&gt;</code> secara langsung. Editor menangani penyimpanan kutipan secara otomatis.</p><p>Contoh: <code>Ia berkata, "Istilah 'valid' berarti sah."</code></p><p>Tanda hubung <code>-</code> untuk kata seperti <code>sebab-akibat</code>. Tanda pisah <code>—</code> dapat digunakan untuk sisipan kalimat. Pada Paragraf, format langsung terlihat. Pilih Poin, Angka, atau Huruf melalui menu di toolbar; tombol panah mengatur tingkat subpoin.</p><p>Tekan Enter untuk baris baru. Dalam pilihan jawaban, setiap baris menjadi satu opsi. Di editor Paragraf, Enter melanjutkan daftar dan Tab/Shift+Tab mengatur tingkatnya. Gunakan x₂ untuk subscript, x² untuk superscript, Ω untuk simbol, dan ƒ untuk rumus. Klik dua kali rumus untuk mengeditnya. Gunakan blok Tabel untuk data berkolom.</p></details>
  <details data-guide-section="format" open><summary>Bold, italic, dan strikethrough</summary><p>Pada Paragraf, seleksi kata atau kalimat lalu klik tombol format; hasil langsung terlihat tanpa penanda. Ctrl/Cmd+Z mengurungkan edit di paragraf. Kolom teks lain masih mendukung penanda berikut dan pratinjau. Aktifkan kolom teks, seleksi kata atau kalimat, lalu klik tombol format. Klik format yang sama lagi untuk melepas pembungkusnya. Tombol Hapus format membersihkan teks yang dipilih; tanpa seleksi, tombol itu membersihkan seluruh kolom.</p><table><thead><tr><th>Penulisan</th><th>Hasil</th></tr></thead><tbody><tr><td><code>**Kesimpulan utama**</code></td><td><strong>Kesimpulan utama</strong></td></tr><tr><td><code>*istilah asing*</code></td><td><em>istilah asing</em></td></tr><tr><td><code>~~kalimat dibatalkan~~</code></td><td><del>kalimat dibatalkan</del></td></tr><tr><td><code>***sangat penting***</code></td><td><strong><em>sangat penting</em></strong></td></tr></tbody></table><p>Pintasan: Ctrl/Cmd+B untuk bold dan Ctrl/Cmd+I untuk italic. Tanpa seleksi, penanda disisipkan di posisi kursor; ketik teks di tengahnya. Buka Lihat pratinjau di bawah kolom untuk melihat hasil yang diperbarui langsung.</p><p>Untuk bintang atau tilde yang ingin ditampilkan sebagai tanda biasa, tulis <code>\*</code> atau <code>\~</code>. Untuk tanda dolar biasa, tulis <code>\$</code>. Garis bawah <code>_</code> ditampilkan sebagai teks biasa. Kode HTML ditampilkan sebagai teks.</p><p>Format tersedia pada deskripsi, isi paragraf/catatan/definisi, butir daftar, pertanyaan, pilihan jawaban, dan pembahasan. Judul serta kunci jawaban mengikuti penulisan biasa; kunci dipakai untuk penilaian.</p></details>
  <details data-guide-section="math" open><summary>Rumus matematika</summary><p>Di teks biasa, gunakan <code>$x_1^2$</code> untuk rumus sebaris atau <code>$$\frac{1}{2}$$</code> untuk rumus terpisah. Pembatas <code>\( ... \)</code> dan <code>\[ ... \]</code> juga didukung.</p><p>Pada blok Rumus LaTeX, tulis <code>\frac{1}{2}</code> tanpa pembatas dolar. Backslash cukup ditulis satu kali dalam editor visual. Tanda di dalam rumus dipertahankan; seleksi teks di luar rumus untuk memakai toolbar.</p></details>
  <details data-guide-section="json" open><summary>Editor JSON lanjutan</summary><p>Nama properti dan nilai teks memakai kutip dua. Kutip satu tidak dapat menggantikan pembatas string JSON. Tulis <code>\"</code> untuk kutip dua di dalam kalimat, <code>\\</code> untuk satu backslash, dan <code>\n</code> untuk baris baru. Gunakan koma antarproperti atau antaritem, tanpa koma setelah item terakhir.</p><pre><code>{
  "text": "Ia berkata, \"Benar\".\nIstilah 'valid' ditulis **tebal**.",
  "formula": "$\\frac{1}{2}$"
}</code></pre><p>Contoh di atas menjelaskan penulisan string. Untuk konten sebenarnya, pertahankan struktur JSON halaman yang sedang diedit. Gunakan Terapkan JSON ke editor untuk memvalidasi dan memeriksa hasil di Visual sebelum menyimpan. Perpindahan mode juga memvalidasi JSON. Simpan perubahan memperbarui halaman pada website. Pratinjau bagian mengikuti isi yang belum disimpan.</p></details>`;
  document.body.appendChild(guide);
  function openGuide(section='punctuation',trigger){
    guideTrigger=trigger||document.activeElement;
    if(!guide.open)guide.showModal();
    document.documentElement.classList.add('writing-guide-open');
    const target=guide.querySelector(`[data-guide-section="${section}"]`);
    if(target){target.open=true;target.scrollIntoView({block:'nearest'});}
    guide.querySelector('#writing-guide-close').focus({preventScroll:true});
  }
  document.getElementById('writing-guide-open').addEventListener('click',event=>openGuide('punctuation',event.currentTarget));
  document.addEventListener('click',event=>{const button=event.target.closest('[data-writing-guide]');if(button)openGuide(button.dataset.writingGuide,button)});
  guide.querySelector('#writing-guide-close').addEventListener('click',()=>guide.close());
  guide.addEventListener('close',()=>{document.documentElement.classList.remove('writing-guide-open');if(guideTrigger?.isConnected)guideTrigger.focus({preventScroll:true})});
  window.editorFormatting={field,refresh};
})();
