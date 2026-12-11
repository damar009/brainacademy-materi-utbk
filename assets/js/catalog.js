/* Shared routing and starter content for all seven subtests. */
(function () {
  const categories = ['materi', 'contoh-soal', 'latihan-soal'];
  const subtests = [
    {id:'pu', title:'Penalaran Umum', group:'Tes Potensi Skolastik', description:'Berlatih penalaran induktif, deduktif, dan kuantitatif.'},
    {id:'ppu', title:'Pengetahuan dan Pemahaman Umum', group:'Tes Potensi Skolastik', description:'Memahami makna, hubungan gagasan, dan pengetahuan dalam teks.'},
    {id:'pbm', title:'Pemahaman Bacaan dan Menulis', group:'Tes Potensi Skolastik', description:'Memahami bacaan dan menyusun tulisan yang jelas serta padu.'},
    {id:'pk', title:'Pengetahuan Kuantitatif', group:'Tes Potensi Skolastik', description:'Mempelajari konsep bilangan, aljabar, geometri, dan data.'},
    {id:'lbi', title:'Literasi dalam Bahasa Indonesia', group:'Tes Literasi', description:'Memahami, menafsirkan, dan mengevaluasi informasi dalam teks bahasa Indonesia.'},
    {id:'lbe', title:'Literasi dalam Bahasa Inggris', group:'Tes Literasi', description:'Memahami, menafsirkan, dan mengevaluasi informasi dalam teks bahasa Inggris.'},
    {id:'pm', title:'Penalaran Matematika', group:'Tes Literasi', description:'Menggunakan matematika untuk menalar dan menyelesaikan masalah kontekstual.'}
  ];
  const get = id => subtests.find(item => item.id === id);
  const pageId = (subtest, category, slot='') => `${subtest}/${category}${slot?'/'+slot:''}`;
  const parse = id => {
    const parts=id.split('/');
    const subtest=get(parts[0]) ? parts.shift() : 'pu';
    const [category, slot='']=parts;
    if (!categories.includes(category) || parts.length>2 || slot && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slot) || slot.length>160 || /^page-/.test(slot)&&!/^page-[1-9][0-9]{0,8}$/.test(slot)) || slot==='pengenalan' && category!=='materi') return null;
    return {subtest,category,slot};
  };
  const canonicalId = id => {const route=parse(id);return route?pageId(route.subtest,route.category,route.slot):id};
  const legacyId = id => canonicalId(id).startsWith('pu/')?canonicalId(id).slice(3):id;
  const staticPath = value => typeof value==='string'?value.replace(/^(pages|\/pages|\/brainacademy-materi-utbk\/pages|https:\/\/damar009\.github\.io\/brainacademy-materi-utbk\/pages)\/(materi|contoh-soal|latihan-soal)\//,'$1/pu/$2/'):value;
  const url = (subtest, category='materi', slot='') => `pages/belajar/index.html?subtes=${subtest}&kategori=${category}${slot?'&halaman='+slot:''}`;
  function starter(id, home={}) {
    const route=parse(id); if(!route)return null;
    const subtest=get(route.subtest);
    if (!route.slot) return {title:`${({materi:'Materi','contoh-soal':'Contoh Soal','latihan-soal':'Latihan Soal'})[route.category]} ${subtest.title}`,description:`Pilih konten ${subtest.title} yang ingin dipelajari.`};
    if(route.slot!=='pengenalan')return null;
    const profile=route.subtest==='pu'?home.generalReasoning:null;
    const info=(home.testGroups||[]).flatMap(group=>group.subtests||[]).find(item=>item.title===subtest.title);
    const sections=[{heading:'Mengenal '+subtest.title,content:[{type:'paragraph',text:profile?.description||subtest.description},{type:'note',label:'Kelompok tes',text:subtest.group}]}];
    if(info)sections.push({heading:'Jumlah soal dan waktu',content:[{type:'paragraph',text:`${info.questions} soal dengan waktu ${String(info.minutes).replace('.',',')} menit. Informasi mengikuti kerangka tes yang tercantum pada beranda.`}]});
    if(profile?.components?.length)sections.push({heading:'Kemampuan yang diukur',content:profile.components.flatMap(item=>[{type:'subheading',text:item.title},{type:'paragraph',text:item.description},{type:'note',label:'Alokasi',text:`${item.questions} soal · ${item.minutes} menit`}])});
    if(route.subtest==='pu'){const images=(home.images||[]).filter(item=>['reasoning','components'].includes(item.placement));if(images.length)sections.push({heading:'Ilustrasi subtes',content:images.map(item=>({...item,type:'image'}))});}
    sections.push({heading:'Mulai belajar',content:[{type:'paragraph',text:'Pelajari materi yang tersedia, amati contoh soal beserta pembahasannya, kemudian kerjakan latihan soal.'}]});
    return {title:'Pengenalan Subtes '+subtest.title,description:subtest.description,category:'materi',sections};
  }
  const cleanContent = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const {number, ...content} = value;
    return content;
  };
  const canRemovePage = id => !!parse(id)?.slot && parse(id).slot!=='pengenalan';
  const slug = title => String(title).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,120).replace(/-$/,'') || 'halaman';
  const titleId = (subtest,category,title,occupied=[]) => {
    let name=slug(title);if(name==='pengenalan'||/^page-/.test(name))name='halaman-'+name;
    const base=pageId(subtest,category,name),ids=new Set(occupied);let id=base;
    while(ids.has(id))id=base+'-'+globalThis.crypto.randomUUID().slice(0,8);
    return id;
  };
  const roles=['superadmin','admin','teacher_admin','teacher','user'];
  const reviewRoles = content => Array.isArray(content?.settings?.answerReviewRoles)?content.settings.answerReviewRoles:content?.settings?.showAnswerReview===true?[...roles]:[];
  const validReviewRoles = value => Array.isArray(value)&&new Set(value).size===value.length&&value.every(role=>roles.includes(role));
  const readerContent = (content,role) => {
    const page=structuredClone(content);
    if(page.category==='latihan-soal'){
      const enabled=reviewRoles(page).includes(role);
      page.settings={...page.settings,showAnswerReview:enabled};
      if(!enabled)page.questions=(page.questions||[]).map(({answer,explanation,explanationRichText,...question})=>question);
    }
    return page;
  };
  const tableColumnLimits={min:10,max:600,default:160};
  const tableLayout = table => {
    const value=table?.layout||{},count=table?.headers?.length||0;
    return {columnWidths:Array.from({length:count},(_,i)=>Number.isInteger(value.columnWidths?.[i])&&value.columnWidths[i]>=tableColumnLimits.min&&value.columnWidths[i]<=tableColumnLimits.max?value.columnWidths[i]:160),columnAlignments:Array.from({length:count},(_,i)=>['left','center','right'].includes(value.columnAlignments?.[i])?value.columnAlignments[i]:'left'),density:value.density==='compact'?'compact':'comfortable',verticalAlign:value.verticalAlign==='middle'?'middle':'top',firstColumnHeader:value.firstColumnHeader!==false,striped:value.striped!==false};
  };
  const validTableLayout = (value,count) => value===undefined || !!value&&typeof value==='object'&&!Array.isArray(value)
    && (value.columnWidths===undefined||Array.isArray(value.columnWidths)&&value.columnWidths.length===count&&value.columnWidths.every(n=>Number.isInteger(n)&&n>=tableColumnLimits.min&&n<=tableColumnLimits.max))
    && (value.columnAlignments===undefined||Array.isArray(value.columnAlignments)&&value.columnAlignments.length===count&&value.columnAlignments.every(a=>['left','center','right'].includes(a)))
    && (value.density===undefined||['compact','comfortable'].includes(value.density))
    && (value.verticalAlign===undefined||['top','middle'].includes(value.verticalAlign))
    && ['firstColumnHeader','striped'].every(key=>value[key]===undefined||typeof value[key]==='boolean');
  // Unknown/deleted IDs are ignored; new pages retain the title-based fallback order.
  const orderPages = (rows, order) => {
    const positions=new Map();
    if(Array.isArray(order))for(const id of order)if(typeof id==='string'&&!positions.has(id))positions.set(id,positions.size);
    return [...rows].sort((a,b)=>(positions.get(a.id)??Infinity)-(positions.get(b.id)??Infinity)||
      (a.id.endsWith('/pengenalan')?-1:b.id.endsWith('/pengenalan')?1:String(a.title).localeCompare(String(b.title),'id')));
  };
  const navigationDefaults = () => Object.fromEntries(categories.map(category=>[category,true]));
  const navigationVisibility = value => Object.fromEntries(categories.map(category=>[category,value?.[category]!==false]));
  const validNavigation = value => !!value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).length===categories.length && categories.every(category=>typeof value[category]==='boolean');
  // Convert legacy information in memory. Saving remains an explicit action.
  function homeSections(home={}) {
    const existing=Array.isArray(home.sections)?structuredClone(home.sections):[];
    if(home.homeContentVersion===1)return existing;
    const framework=home.framework||{},copy=home.homeCopy||{},intro=String(framework.description||home.description||'');
    const sections=[{heading:copy.overviewTitle||'Gambaran UTBK–SNBT',content:[{type:'paragraph',text:intro}]}];
    for(const group of Array.isArray(home.testGroups)?home.testGroups:[]){
      const content=[{type:'paragraph',text:String(group.description||'')}];
      if(Array.isArray(group.subtests)&&group.subtests.length)content.push({type:'table',headers:['Subtes','Jumlah soal','Waktu'],rows:group.subtests.map(item=>[String(item.title||''),`${item.questions} soal`,`${String(item.minutes).replace('.',',')} menit`])});
      sections.push({heading:String(group.title||'Kelompok tes'),content});
    }
    return [...sections,...existing];
  }
  globalThis.learningCatalog={homeSections,orderPages,categories,subtests,get,pageId,parse,url,starter,cleanContent,canRemovePage,canonicalId,legacyId,staticPath,navigationDefaults,navigationVisibility,validNavigation,slug,titleId,roles,reviewRoles,validReviewRoles,readerContent,tableLayout,validTableLayout,tableColumnLimits};
})();
