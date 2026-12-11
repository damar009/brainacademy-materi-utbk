/* JSON remains the source of truth. Markdown only replaces supported text blocks. */
(function () {
  const clone=value=>structuredClone(value);
  const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
  const fail=text=>{throw new Error(text)};
  function prepare(id,input) {
    if(!object(input))fail('JSON halaman harus berupa objek.');
    const page=clone(input),route=globalThis.learningCatalog.parse(id);
    delete page.number;
    if(typeof page.title!=='string'||!page.title.trim())fail('Judul halaman wajib diisi.');
    if(page.description===undefined)page.description='';
    if(typeof page.description!=='string')fail('Deskripsi wajib berupa teks.');
    if(id==='beranda'&&page.sections!==undefined&&!Array.isArray(page.sections))fail('Bagian beranda harus berupa daftar.');
    if(route?.slot||(id==='beranda'&&page.sections?.length)){
      if(route?.slot&&page.category&&page.category!==route.category)fail('Kategori JSON berbeda dari halaman aktif. Pilih halaman dengan kategori yang sesuai.');
      if(route?.slot)page.category=route.category;
      if(id==='beranda'||route.category==='materi'){
        if(!Array.isArray(page.sections)||!page.sections.length)fail('Materi memerlukan minimal satu bagian dalam sections.');
        page.sections.forEach((section,i)=>{
          if(!object(section)||typeof section.heading!=='string'||['navTitle','navGroup'].some(key=>section[key]!==undefined&&typeof section[key]!=='string')||!Array.isArray(section.content)||!section.content.length)fail(`Bagian ${i+1}: judul dan daftar konten wajib diisi.`);
          for(const b of section.content){
            if(!object(b)||typeof b.type!=='string')fail(`Bagian ${i+1}: jenis blok konten tidak valid.`);
            if(['paragraph','subheading','definition','note','formula'].includes(b.type)&&typeof b.text!=='string')fail(`Bagian ${i+1}: isi blok ${b.type} wajib berupa teks.`);
            if(b.type==='list'&&(!['bullet','number','letter'].includes(b.style)||!Array.isArray(b.items)||!b.items.length||b.items.some(x=>!object(x)||typeof x.text!=='string'||x.details!==undefined&&(!Array.isArray(x.details)||x.details.some(d=>!object(d)||typeof d.text!=='string')))))fail(`Bagian ${i+1}: struktur daftar tidak valid.`);
            if(b.type==='table'&&(!Array.isArray(b.headers)||!b.headers.length||b.headers.some(x=>typeof x!=='string')||!Array.isArray(b.rows)||b.rows.some(r=>!Array.isArray(r)||r.length!==b.headers.length||r.some(x=>typeof x!=='string'))))fail(`Bagian ${i+1}: struktur tabel tidak valid.`);
            if(b.type==='table'&&!globalThis.learningCatalog.validTableLayout(b.layout,b.headers.length))fail(`Bagian ${i+1}: pengaturan tabel tidak valid.`);
            if(b.type==='image'&&(typeof b.src!=='string'||typeof b.alt!=='string'))fail(`Bagian ${i+1}: sumber dan teks alternatif gambar wajib berupa teks.`);
          }
        });
      }else{
        if(!Array.isArray(page.questions)||!page.questions.length)fail('Tambahkan minimal satu soal dalam questions.');
        page.questions.forEach((q,i)=>{if(!object(q)||typeof q.prompt!=='string'||!Array.isArray(q.options)||q.options.some(x=>typeof x!=='string')||['answer','explanation','topic'].some(key=>q[key]!=null&&typeof q[key]!=='string')||q.images!==undefined&&(!Array.isArray(q.images)||q.images.some(x=>!object(x)||typeof x.src!=='string'||typeof x.alt!=='string')))fail(`Soal ${i+1}: pertanyaan, pilihan, atau gambar tidak valid.`)});
        if(route.category==='latihan-soal'){
          if(page.settings===undefined)page.settings={showAnswerReview:false};
          if(page.settings.answerReviewRoles!==undefined&&!globalThis.learningCatalog.validReviewRoles(page.settings.answerReviewRoles))fail('Daftar role pembahasan tidak valid.');
          if(!object(page.settings)||typeof page.settings.showAnswerReview!=='boolean')fail('Pengaturan showAnswerReview harus true atau false.');
        }
      }
    }
    return page;
  }
  const onlyKeys=(value,keys)=>Object.keys(value).every(key=>keys.includes(key));
  function editable(block) {
    if(!object(block))return false;
    if(['paragraph','subheading','formula'].includes(block.type))return onlyKeys(block,['type','text'])&&typeof block.text==='string'&&(block.type!=='formula'||!block.text.includes('$$'));
    if(['note','definition'].includes(block.type))return onlyKeys(block,['type','text','label'])&&typeof block.text==='string'&&(block.label===undefined||typeof block.label==='string'&&!block.label.includes('\n'));
    return block.type==='list'&&onlyKeys(block,['type','style','items'])&&['bullet','number'].includes(block.style)&&Array.isArray(block.items)&&block.items.length>0&&block.items.every(item=>onlyKeys(item,['text'])&&typeof item.text==='string'&&!item.text.includes('\n'));
  }
  const escapeLine=line=>line.replace(/^(\s*)(?=(?:#{1,6}\s|>\s?|[-*+]\s|\d+\.\s|\$\$|```|~~~|\|))/,'$1\\');
  const unescapeLine=line=>line.replace(/^(\s*)\\(?=(?:#{1,6}\s|>\s?|[-*+]\s|\d+\.\s|\$\$|```|~~~|\|))/,'$1');
  function blockMarkdown(b){
    if(b.type==='formula')return `$$\n${b.text}\n$$`;
    if(b.type==='subheading')return '### '+b.text;
    if(b.type==='list')return b.items.map((item,i)=>(b.style==='number'?`${i+1}. `:'- ')+item.text).join('\n');
    if(['note','definition'].includes(b.type))return `> [!${b.type==='note'?'NOTE':'DEFINITION'}]${b.label!==undefined?' '+b.label:''}\n`+b.text.split('\n').map(line=>'> '+line).join('\n');
    return b.text.split('\n').map(escapeLine).join('\n');
  }
  function serialize(section){return section.content.filter(editable).map(blockMarkdown).join('\n\n')}
  function parse(markdown){
    const lines=String(markdown).replace(/\r\n?/g,'\n').split('\n'),blocks=[];
    let i=0;
    const starts=line=>/^\s*(?:#{1,6}\s|>\s?|[-*+]\s|\d+\.\s|\$\$\s*$|```|~~~|\|)/.test(line);
    while(i<lines.length){
      const line=lines[i];if(!line.trim()){i++;continue}
      if(line.trim()==='$$'){
        const formula=[];i++;while(i<lines.length&&lines[i].trim()!=='$$')formula.push(lines[i++]);
        if(i===lines.length)fail('Rumus belum ditutup. Tambahkan $$ pada baris terakhir rumus.');
        i++;if(!formula.join('\n').trim())fail('Rumus LaTeX belum diisi.');blocks.push({type:'formula',text:formula.join('\n')});continue;
      }
      if(/^\s*(?:```|~~~|\|)/.test(line)||/^\s*!\[/.test(line))fail('Gunakan mode Visual untuk gambar, tabel, dan blok kode. Konten lama tetap aman sampai Markdown diterapkan.');
      const heading=line.match(/^#{1,6}\s+(.*)$/);if(heading){blocks.push({type:'subheading',text:heading[1]});i++;continue}
      const list=line.match(/^\s*([-*+]|\d+\.)\s+(.*)$/);
      if(list){
        const numbered=/\d/.test(list[1]),items=[];
        while(i<lines.length){const item=lines[i].match(/^\s*([-*+]|\d+\.)\s+(.*)$/);if(!item||/\d/.test(item[1])!==numbered)break;if(/^\s{2,}/.test(lines[i]))fail('Daftar bertingkat dapat diedit lewat mode Visual.');items.push({text:item[2]});i++}
        blocks.push({type:'list',style:numbered?'number':'bullet',items});continue;
      }
      if(line.startsWith('>')){
        const quote=[];while(i<lines.length&&lines[i].startsWith('>'))quote.push(lines[i++].replace(/^> ?/,''));
        const label=quote[0].match(/^\[!(NOTE|DEFINITION)\](?: (.*))?$/);
        if(label){quote.shift();blocks.push({type:label[1]==='NOTE'?'note':'definition',...(label[2]!==undefined?{label:label[2]}:{}),text:quote.join('\n')})}
        else blocks.push({type:'note',text:quote.join('\n')});continue;
      }
      const paragraph=[unescapeLine(lines[i++])];
      while(i<lines.length&&lines[i].trim()&&!starts(lines[i]))paragraph.push(unescapeLine(lines[i++]));
      blocks.push({type:'paragraph',text:paragraph.join('\n')});
    }
    return blocks;
  }
  function applyMarkdown(section,markdown){
    if(markdown===serialize(section))return clone(section);
    const originals=new Map();
    for(const block of section.content.filter(editable)){const key=blockMarkdown(block);if(!originals.has(key))originals.set(key,[]);originals.get(key).push(block)}
    const replacement=parse(markdown).map(block=>{const matched=originals.get(blockMarkdown(block));return matched?.length?clone(matched.shift()):block}),content=[];let index=0;
    for(const block of section.content){if(editable(block)){if(index<replacement.length)content.push(replacement[index++])}else content.push(clone(block))}
    while(index<replacement.length)content.push(replacement[index++]);
    if(!content.length)content.push({type:'paragraph',text:''});
    return {...clone(section),content};
  }
  function move(list,index,direction){const next=index+direction;if(index<0||index>=list.length||next<0||next>=list.length)return index;[list[index],list[next]]=[list[next],list[index]];return next}
  function previewSnapshot(id,page,{sectionIndex=0,markdown,json}={}){
    const snapshot=prepare(id,json===undefined?page:JSON.parse(json));
    if(markdown!==undefined){
      if(!snapshot.sections?.[sectionIndex])fail('Bagian untuk pratinjau Markdown tidak ditemukan.');
      snapshot.sections[sectionIndex]=applyMarkdown(snapshot.sections[sectionIndex],markdown);
    }
    return snapshot;
  }
  globalThis.editorDocument={prepare,editable,serialize,parse,applyMarkdown,move,previewSnapshot};
})();
