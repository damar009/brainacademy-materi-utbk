import './assets/js/catalog.js';
const catalog=globalThis.learningCatalog;
import http from 'node:http';
import { readFile, writeFile, rename, realpath, mkdir, readdir, stat, unlink } from 'node:fs/promises';
import { createHash, randomBytes, timingSafeEqual, scryptSync } from 'node:crypto';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve('.');
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const localContentMode = process.env.NALAR_LOCAL_CONTENT === '1';
const accountFile=join(root,'.data','admin-users.json');
let accounts=[],pageAliases={};
const resolvePageId=id=>pageAliases[catalog.canonicalId(id)]||catalog.canonicalId(id);
function hashPassword(password){const salt=randomBytes(16).toString('hex');return `${salt}:${scryptSync(password,salt,64).toString('hex')}`}
function verifyPassword(password,stored){try{const [salt,hash]=stored.split(':');const actual=scryptSync(password,salt,64);const expected=Buffer.from(hash,'hex');return expected.length===actual.length&&timingSafeEqual(actual,expected)}catch{return false}}
async function saveAccounts(){const temp=`${accountFile}.${randomBytes(6).toString('hex')}.tmp`;await writeFile(temp,JSON.stringify(accounts,null,2)+'\n',{mode:0o600});await rename(temp,accountFile)}
async function initAccounts(){
  try{pageAliases=JSON.parse(await readFile(join(root,'.data/page-aliases.json'),'utf8'))}catch(error){if(error.code!=='ENOENT')throw error}
  await mkdir(join(root,'.data'),{recursive:true,mode:0o700});
  try{accounts=JSON.parse(await readFile(accountFile,'utf8'))}
  catch(error){
    if(error.code!=='ENOENT')throw error;
    const email=String(process.env.NALAR_BOOTSTRAP_EMAIL||'').trim().toLowerCase();
    const password=process.env.NALAR_BOOTSTRAP_PASSWORD;
    if(!email||!password)throw new Error('Instalasi lokal baru memerlukan NALAR_BOOTSTRAP_EMAIL dan NALAR_BOOTSTRAP_PASSWORD. Lihat panduan Server lokal di README.');
    if(!emailPattern.test(email))throw new Error('NALAR_BOOTSTRAP_EMAIL harus berupa alamat email yang valid.');
    if(password.length<10)throw new Error('NALAR_BOOTSTRAP_PASSWORD minimal 10 karakter.');
    accounts=[{id:randomBytes(16).toString('hex'),email,role:'superadmin',created_at:new Date().toISOString(),passwordHash:hashPassword(password)}];
    await saveAccounts();
  }
  if(!Array.isArray(accounts)||accounts.filter(a=>a.role==='superadmin').length!==1)throw new Error('Harus ada tepat satu super admin.');
}
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const categories = ['materi','contoh-soal','latihan-soal'];
const validPage = id => id==='beranda' || !!catalog.parse(id);
// Public visibility metadata is stored separately from learning content.
async function localNavigation(subtest){
  try{return catalog.navigationVisibility(JSON.parse(await readFile(join(root,'.data',`navigation-${subtest}.json`),'utf8')))}
  catch(error){if(error.code==='ENOENT')return catalog.navigationDefaults();throw error}
}
async function saveLocalNavigation(subtest,visibility){
  const file=join(root,'.data',`navigation-${subtest}.json`),temp=`${file}.${randomBytes(6).toString('hex')}.tmp`;
  await writeFile(temp,JSON.stringify(visibility,null,2)+'\n',{flag:'wx',mode:0o600});await rename(temp,file);
}
async function localPage(id){id=resolvePageId(id);try{return catalog.cleanContent(JSON.parse(await readFile(join(root,'pages',id,'file.json'),'utf8')))}catch(error){if(error.code!=='ENOENT')throw error;const fallback=catalog.starter(id,id.endsWith('/pengenalan')?await localPage('beranda'):{});if(fallback)return fallback;throw error}}
async function summaries(subtest,section,archived=false){const parent=catalog.pageId(subtest,section),base=archived?join(root,'.data','deleted-pages'):join(root,'pages');let entries=[];try{entries=await readdir(join(base,parent),{withFileTypes:true})}catch(error){if(error.code!=='ENOENT')throw error}const rows=[];for(const entry of entries){const id=parent+'/'+entry.name;if(!entry.isDirectory()||!validPage(id))continue;try{const file=join(base,id,'file.json');const data=archived?JSON.parse(await readFile(file,'utf8')):await localPage(id);rows.push({id,title:data.title,description:data.description,...(archived?{deleted_at:(await stat(file)).mtime.toISOString()}:{})})}catch(error){if(error.code!=='ENOENT')throw error}}return rows;}
async function archiveLocalPage(id,restore=false){
  if(!catalog.canRemovePage(id))return {status:403,error:'Halaman sistem tidak dapat dihapus atau dipulihkan.'};
  const live=join(root,'pages',id,'file.json'),archived=join(root,'.data','deleted-pages',id,'file.json');
  const source=restore?archived:live,target=restore?live:archived;
  try{await stat(target);return {status:409,error:'Halaman tujuan sudah ada. Muat ulang daftar.'}}catch(error){if(error.code!=='ENOENT')throw error}
  await mkdir(restore?join(root,'pages',id):join(root,'.data','deleted-pages',id),{recursive:true});
  try{await rename(source,target);return {status:200,ok:true}}catch(error){if(error.code==='ENOENT')return {status:404,error:'Halaman tidak ditemukan.'};throw error}
}
async function purgeLocalPage(id){
  if(!catalog.canRemovePage(id))return {status:403,error:'Halaman sistem tidak dapat dihapus permanen.'};
  const oldIds=[id,...Object.entries(pageAliases).filter(([,target])=>target===id).map(([alias])=>alias)];
  let removed=false;
  for(const base of ['pages','.data/deleted-pages'])try{await unlink(join(root,base,id,'file.json'));removed=true}catch(error){if(error.code!=='ENOENT')throw error}
  if(!removed)return {status:404,error:'Laman tidak ditemukan. Muat ulang daftar.'};
  pageAliases=Object.fromEntries(Object.entries(pageAliases).filter(([,target])=>target!==id));
  await mkdir(join(root,'.data'),{recursive:true});
  await writeFile(join(root,'.data/page-aliases.json'),JSON.stringify(pageAliases),{mode:0o600});
  const route=catalog.parse(id),overview=join(root,'pages',catalog.pageId(route.subtest,route.category),'file.json');
  try{
    const hub=JSON.parse(await readFile(overview,'utf8'));
    if(Array.isArray(hub.pageOrder)){hub.pageOrder=hub.pageOrder.filter(value=>!oldIds.includes(value));const temp=overview+'.'+randomBytes(6).toString('hex')+'.tmp';await writeFile(temp,JSON.stringify(hub,null,2)+'\n',{flag:'wx'});await rename(temp,overview);}
  }catch(error){if(error.code!=='ENOENT')throw error}
  return {status:200,ok:true};
}
const sessions = new Map();
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf'};
function send(res, status, body, type='application/json; charset=utf-8') {res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});res.end(type.startsWith('application/json')&&!Buffer.isBuffer(body)?JSON.stringify(body):body)}
function cookie(req) { const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('nalar_session=')); return raw?.slice(14) || ''; }
function currentUser(req){const id=cookie(req),session=sessions.get(id);if(!session)return null;if(session.expires<Date.now()){sessions.delete(id);return null}return accounts.find(a=>a.id===session.userId)||null}
function authed(req){return !!currentUser(req)}
function sameOrigin(req){const origin=req.headers.origin;if(!origin)return false;try{return new URL(origin).host===req.headers.host}catch{return false}}
async function bodyJSON(req){let text='';for await(const chunk of req){text+=chunk;if(text.length>500000)throw new Error('Data terlalu besar.')}return JSON.parse(text)}
function validate(id,data){
  if(!data||typeof data!=='object'||Array.isArray(data)||typeof data.title!=='string'||!data.title.trim()||typeof data.description!=='string')return 'Judul dan deskripsi wajib berupa teks.';
  const validImage=image=>image&&typeof image==='object'&&typeof image.src==='string'&&((resolvePageId(image.src.replace(/^pages\//,'').split('/images/')[0])===id||id.startsWith('pu/')&&image.src.startsWith(`pages/${catalog.legacyId(id)}/images/`))||id==='pu/materi/pengenalan'&&image.src.startsWith('pages/beranda/images/'))&&/^pages\/[a-z0-9/-]+\/images\/[a-f0-9]{24}\.(png|jpg|webp)$/.test(image.src)&&typeof image.alt==='string'&&(image.caption===undefined||typeof image.caption==='string')&&(image.placement===undefined||['overview','reasoning','components','map','categories'].includes(image.placement));
  const validImages=images=>images===undefined||Array.isArray(images)&&images.every(validImage);
  if(id==='beranda'){
    const validEntry=item=>item&&typeof item.title==='string'&&Number.isFinite(item.questions)&&Number.isFinite(item.minutes);
    const validSource=!data.source?.url||typeof data.source.label==='string'&&typeof data.source.url==='string'&&data.source.url.startsWith('https://');
    const validFramework=data.framework&&typeof data.framework.description==='string'&&Number.isFinite(data.framework.durationMinutes)&&Array.isArray(data.framework.groups);
    const validReasoning=data.generalReasoning&&typeof data.generalReasoning.description==='string'&&Number.isFinite(data.generalReasoning.totalQuestions)&&Number.isFinite(data.generalReasoning.totalMinutes)&&Array.isArray(data.generalReasoning.components)&&data.generalReasoning.components.every(item=>validEntry(item)&&typeof item.description==='string');
    const validGroups=Array.isArray(data.testGroups)&&data.testGroups.every(group=>group&&typeof group.title==='string'&&typeof group.description==='string'&&Array.isArray(group.subtests)&&group.subtests.every(validEntry));
    const validCategories=Array.isArray(data.categories)&&data.categories.every(item=>item&&categories.includes(item.id)&&typeof item.title==='string'&&typeof item.description==='string');
    const validCopy=!data.homeCopy||Object.values(data.homeCopy).every(value=>typeof value==='string');
    const validSections=data.sections===undefined||Array.isArray(data.sections)&&data.sections.every(section=>section&&typeof section.heading==='string'&&Array.isArray(section.content)&&section.content.length>0&&section.content.every(block=>{
      if(!block||typeof block.type!=='string')return false;
      if(['paragraph','subheading','definition','note','formula'].includes(block.type))return typeof block.text==='string';
      if(block.type==='image')return validImage(block);
      if(block.type==='table')return Array.isArray(block.headers)&&block.headers.length>0&&block.headers.every(x=>typeof x==='string')&&Array.isArray(block.rows)&&block.rows.every(row=>Array.isArray(row)&&row.length===block.headers.length&&row.every(x=>typeof x==='string'))&&catalog.validTableLayout(block.layout,block.headers.length);
      if(block.type==='list')return ['bullet','number','letter'].includes(block.style)&&Array.isArray(block.items)&&block.items.length>0&&block.items.every(item=>item&&typeof item.text==='string');
      return false;
    }));
    return validSource&&validFramework&&validReasoning&&validGroups&&validCategories&&validCopy&&validImages(data.images)&&validSections?null:'Struktur informasi Beranda tidak valid.';
  }
  const route=catalog.parse(id);
  if(!route)return 'Halaman tidak valid.';
  if(!route.slot)return null;
  if(data.category!==route.category)return 'Kategori halaman tidak cocok.';
  if(route.category==='materi'){
    const validLine=line=>line&&typeof line==='object'&&typeof line.text==='string'&&(line.label===undefined||typeof line.label==='string');
    const validTable=table=>Array.isArray(table.headers)&&table.headers.length>0&&table.headers.every(value=>typeof value==='string')&&Array.isArray(table.rows)&&table.rows.every(row=>Array.isArray(row)&&row.length===table.headers.length&&row.every(value=>typeof value==='string'));
    const validBlock=block=>{
      if(!block||typeof block!=='object')return false;
      if(block.type==='table')return validTable(block)&&catalog.validTableLayout(block.layout,block.headers.length);
      if(block.type==='image')return validImage(block);
      if(block.type==='formula')return typeof block.text==='string'&&block.text.trim().length>0;
      if(['paragraph','subheading'].includes(block.type))return typeof block.text==='string';
      if(['note','definition'].includes(block.type))return validLine(block);
      if(block.type==='list')return ['bullet','number','letter'].includes(block.style)&&Array.isArray(block.items)&&block.items.length>0&&block.items.every(item=>validLine(item)&&(item.details===undefined||Array.isArray(item.details)&&item.details.every(validLine)));
      return false;
    };
    return !Array.isArray(data.sections)||data.sections.length===0||data.sections.some(item=>typeof item.heading!=='string'||item.navTitle!==undefined&&typeof item.navTitle!=='string'||item.navGroup!==undefined&&typeof item.navGroup!=='string'||!Array.isArray(item.content)||item.content.length===0||!item.content.every(validBlock))?'Bagian atau blok konten materi tidak valid.':null;
  }
  const validQuestionBase=q=>q&&validImages(q.images)&&typeof q.prompt==='string'&&Array.isArray(q.options)&&q.options.every(x=>typeof x==='string')&&(q.options.length===0||q.options.length>=2);
  const validSolvedQuestion=q=>validQuestionBase(q)&&typeof q.answer==='string'&&q.answer.trim().length>0&&typeof q.explanation==='string';
  const validDraftQuestion=q=>validQuestionBase(q)&&(q.answer==null||typeof q.answer==='string')&&(q.explanation==null||typeof q.explanation==='string');
  if(route.category==='contoh-soal')return Array.isArray(data.questions)&&data.questions.length>0&&data.questions.every(validDraftQuestion)?null:'Contoh soal tidak valid. Periksa pertanyaan dan pilihan jawaban.';
  if(route.category==='latihan-soal'){
    const showReview=data.settings?.showAnswerReview;
    if(data.settings?.answerReviewRoles!==undefined&&!catalog.validReviewRoles(data.settings.answerReviewRoles))return 'Daftar role pembahasan tidak valid.';
    const validQuestions=Array.isArray(data.questions)&&data.questions.length>0&&data.questions.every(q=>validDraftQuestion(q)&&(q.topic==null||typeof q.topic==='string')&&(catalog.reviewRoles(data).length?validSolvedQuestion(q):true));
    return (showReview===true||showReview===false)&&validQuestions?null:'Latihan soal atau pengaturan pembahasan tidak valid.';
  }
  return 'Halaman tidak valid.';
}
async function serveContent(req,res,id,editing=false,raw=false){
  id=resolvePageId(id);
  if(!validPage(id))return send(res,404,{error:'Halaman tidak ditemukan.'});
  const user=currentUser(req),detail=id!=='beranda'&&!!catalog.parse(id)?.slot;
  if(detail&&!user)return send(res,401,{error:'Masuk untuk mengakses materi.'});
  if(editing&&!['superadmin','admin','teacher_admin'].includes(user?.role))return send(res,403,{error:'Akses editor ditolak.'});
  try{const content=await localPage(id);const visible=editing?content:catalog.readerContent(content,user?.role);return send(res,200,raw?visible:{id,content:visible});}
  catch(error){if(error.code==='ENOENT')return send(res,404,{error:'Halaman tidak ditemukan.'});throw error}
}
async function serve(req,res,path){
  path=catalog.staticPath(decodeURIComponent(path));
  if(localContentMode&&path==='/assets/supabase-config.json')return send(res,200,{});
  const jsonPage=path.match(/^\/pages\/(.+)\/file\.json$/);
  if(jsonPage&&validPage(jsonPage[1]))return serveContent(req,res,jsonPage[1],false,true);

  if(path!=='/'&&path!=='/index.html'&&!path.startsWith('/assets/')&&!path.startsWith('/pages/'))return send(res,403,{error:'Akses ditolak.'});
  const allowed=path.startsWith('/assets/')?join(root,'assets'):path.startsWith('/pages/')?join(root,'pages'):root;
  let target=resolve(root,path.replace(/^\/+/,''));
  if(target===root)target=join(root,'index.html');
  if(!target.startsWith(allowed+sep)&&!(allowed===root&&target===join(root,'index.html')))return send(res,403,{error:'Akses ditolak.'});
  try{
    const real=await realpath(target);
    if(!real.startsWith(allowed+sep)&&!(allowed===root&&real===join(root,'index.html')))return send(res,403,{error:'Akses ditolak.'});
    const data=await readFile(real);
    const type=mime[extname(real)]||'application/octet-stream';
    const isUniqueImage=/^\/pages\/(?:beranda|(?:materi|contoh-soal|latihan-soal)\/page-(?:[1-9]|1[0-9]|20))\/images\/[a-f0-9]{24}\.(?:png|jpg|webp)$/.test(path);
    const cache=path.startsWith('/assets/')?'public, max-age=300, must-revalidate':isUniqueImage?'public, max-age=31536000, immutable':type.startsWith('text/html')?'no-cache':'no-store';
    const etag=`"${createHash('sha1').update(data).digest('hex')}"`;
    const headers={'Content-Type':type,'Content-Length':data.length,'Cache-Control':cache,'ETag':etag,'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
    if(cache!=='no-store'&&req.headers['if-none-match']===etag){delete headers['Content-Length'];res.writeHead(304,headers);return res.end()}
    res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:data);
  }catch{send(res,404,{error:'Berkas tidak ditemukan.'})}
}
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,`http://${req.headers.host||'localhost'}`);let path=url.pathname.replace(/^\/api\/(pages|uploads)\/((?:materi|contoh-soal|latihan-soal)(?:\/|$))/, '/api/$1/pu/$2');path=path.replace(/^\/api\/(pages|uploads)\/(.+)$/,(_match,kind,id)=>'/api/'+kind+'/'+resolvePageId(id));if(path.startsWith('/api/')){const contentMatch=path.match(/^\/api\/content\/(.+)$/);if(contentMatch&&req.method==='GET')return serveContent(req,res,contentMatch[1],url.searchParams.get('editing')==='true');const navigationMatch=path.match(/^\/api\/navigation\/([a-z]+)$/);if(navigationMatch){const subtest=navigationMatch[1];if(!catalog.get(subtest))return send(res,400,{error:'Subtes tidak valid.'});if(req.method==='GET')return send(res,200,await localNavigation(subtest));if(req.method!=='PUT')return send(res,405,{error:'Metode tidak didukung.'});if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});const user=currentUser(req);if(!user)return send(res,401,{error:'Masuk sebagai admin terlebih dahulu.'});if(!['admin','superadmin'].includes(user.role))return send(res,403,{error:'Hanya admin dan superadmin yang dapat mengatur navigasi.'});const visibility=await bodyJSON(req);if(!catalog.validNavigation(visibility))return send(res,400,{error:'Pengaturan navigasi tidak valid.'});await saveLocalNavigation(subtest,visibility);return send(res,200,visibility)}if(path==='/api/summaries'&&req.method==='GET'){const subtest=url.searchParams.get('subtest'),section=url.searchParams.get('section');if(!catalog.get(subtest)||!categories.includes(section))return send(res,400,{error:'Subtes atau kategori tidak valid.'});return send(res,200,await summaries(subtest,section))}if(path==='/api/session'&&req.method==='GET'){const user=currentUser(req);return send(res,200,{authenticated:!!user,user:user?{email:user.email,role:user.role}:null})}if(path==='/api/login'&&req.method==='POST'){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});const input=await bodyJSON(req);const email=String(input.email||'').trim().toLowerCase();const user=accounts.find(a=>a.email===email);if(!user||!verifyPassword(String(input.password||''),user.passwordHash))return send(res,401,{error:'Email atau sandi salah.'});const id=randomBytes(32).toString('hex');sessions.set(id,{userId:user.id,expires:Date.now()+8*60*60*1000});res.setHeader('Set-Cookie',`nalar_session=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);return send(res,200,{ok:true})}const user=currentUser(req);if(!user)return send(res,401,{error:'Masuk sebagai admin terlebih dahulu.'});if(path==='/api/trash'&&req.method==='GET'){const subtest=url.searchParams.get('subtest'),section=url.searchParams.get('section');if(!catalog.get(subtest)||!categories.includes(section))return send(res,400,{error:'Subtes atau kategori tidak valid.'});return send(res,200,await summaries(subtest,section,true))}if(path==='/api/logout'&&req.method==='POST'){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});sessions.delete(cookie(req));res.setHeader('Set-Cookie','nalar_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return send(res,200,{ok:true})}if(path==='/api/account/password'&&req.method==='PUT'){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});const input=await bodyJSON(req);if(!verifyPassword(String(input.currentPassword||''),user.passwordHash))return send(res,400,{error:'Sandi saat ini salah.'});if(typeof input.newPassword!=='string'||input.newPassword.length<10)return send(res,400,{error:'Sandi baru minimal 10 karakter.'});user.passwordHash=hashPassword(input.newPassword);await saveAccounts();for(const [id,session] of sessions)if(session.userId===user.id&&id!==cookie(req))sessions.delete(id);return send(res,200,{ok:true})}if(path==='/api/admins'&&req.method==='GET'){if(user.role!=='superadmin')return send(res,403,{error:'Hanya super admin yang dapat melihat daftar admin.'});return send(res,200,{admins:accounts.map(({id,email,role,created_at})=>({id,email,role,created_at}))})}if(path==='/api/admins'&&req.method==='POST'){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});if(user.role!=='superadmin')return send(res,403,{error:'Hanya super admin yang dapat menambah admin.'});const input=await bodyJSON(req);const email=String(input.email||'').trim().toLowerCase(),password='admin123';if(!emailPattern.test(email))return send(res,400,{error:'Format email tidak valid.'});if(accounts.some(a=>a.email===email))return send(res,409,{error:'Email ini sudah terdaftar.'});accounts.push({id:randomBytes(16).toString('hex'),email,role:'admin',created_at:new Date().toISOString(),passwordHash:hashPassword(password)});await saveAccounts();return send(res,201,{ok:true})}if(path==='/api/account/email'&&req.method==='PUT'){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});const input=await bodyJSON(req);const email=String(input.email||'').trim().toLowerCase();if(!verifyPassword(String(input.password||''),user.passwordHash))return send(res,400,{error:'Sandi saat ini salah.'});if(!emailPattern.test(email))return send(res,400,{error:'Format email tidak valid.'});if(accounts.some(a=>a.id!==user.id&&a.email===email))return send(res,409,{error:'Email sudah digunakan.'});user.email=email;await saveAccounts();return send(res,200,{ok:true,email})}const adminMatch=path.match(/^\/api\/admins\/([a-f0-9]+)(?:\/password)?$/);if(adminMatch){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});if(user.role!=='superadmin')return send(res,403,{error:'Hanya super admin yang dapat mengelola admin.'});const target=accounts.find(a=>a.id===adminMatch[1]);if(!target)return send(res,404,{error:'Admin tidak ditemukan.'});if(target.role==='superadmin')return send(res,403,{error:'Akun super admin tidak dapat dihapus atau direset dari daftar admin.'});if(path.endsWith('/password')&&req.method==='PUT'){const input=await bodyJSON(req);if(typeof input.password!=='string'||input.password.length<10)return send(res,400,{error:'Sandi baru minimal 10 karakter.'});target.passwordHash=hashPassword(input.password);await saveAccounts();for(const [id,session] of sessions)if(session.userId===target.id)sessions.delete(id);return send(res,200,{ok:true})}if(req.method==='DELETE'){accounts=accounts.filter(a=>a.id!==target.id);await saveAccounts();for(const [id,session] of sessions)if(session.userId===target.id)sessions.delete(id);return send(res,200,{ok:true})}return send(res,405,{error:'Metode tidak didukung.'})}const uploadMatch=path.match(/^\/api\/uploads\/(.+)$/);if(uploadMatch&&req.method==='POST'){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});const pageId=uploadMatch[1];if(!validPage(pageId))return send(res,404,{error:'Halaman tidak ditemukan.'});const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>5*1024*1024)return send(res,413,{error:'Gambar maksimal 5 MB.'});chunks.push(chunk)}const file=Buffer.concat(chunks);if(file.length<12)return send(res,400,{error:'Berkas gambar tidak valid.'});const ext=file.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'png':file[0]===255&&file[1]===216&&file[2]===255?'jpg':file.toString('ascii',0,4)==='RIFF'&&file.toString('ascii',8,12)==='WEBP'?'webp':null;if(!ext)return send(res,400,{error:'Gunakan gambar PNG, JPG, atau WebP.'});const dir=join(root,'pages',pageId,'images');await mkdir(dir,{recursive:true});const name=`${randomBytes(12).toString('hex')}.${ext}`;await writeFile(join(dir,name),file,{flag:'wx',mode:0o644});return send(res,201,{src:`pages/${pageId}/images/${name}`})}const match=path.match(/^\/api\/pages\/(.+)$/);if(!match||!validPage(match[1]))return send(res,404,{error:'Halaman tidak ditemukan.'});if(!['superadmin','admin','teacher_admin'].includes(user.role))return send(res,403,{error:'Akses editor ditolak.'});const file=join(root,'pages',match[1],'file.json');if(req.method==='GET'){try{return send(res,200,await localPage(match[1]))}catch(error){if(error.code==='ENOENT')return send(res,404,{error:'Halaman tidak ditemukan.'});throw error}}if(req.method==='PUT'){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});try{await stat(join(root,'.data','deleted-pages',match[1],'file.json'));return send(res,409,{error:'ID halaman ada di Sampah. Pulihkan halaman terlebih dahulu.'})}catch(error){if(error.code!=='ENOENT')throw error}const data=catalog.cleanContent(await bodyJSON(req));if(user.role==='teacher_admin'&&catalog.parse(match[1])?.category==='latihan-soal'){
let previous=null;try{previous=await localPage(match[1])}catch(error){if(error.code!=='ENOENT')throw error}
if(JSON.stringify(catalog.reviewRoles(previous))!==JSON.stringify(catalog.reviewRoles(data)))return send(res,403,{error:'Hanya admin dan superadmin dapat mengatur pembahasan.'});
}
if(req.headers['x-create-page']==='true'){try{await stat(file);return send(res,409,{error:'Judul halaman sudah digunakan. Coba tambahkan lagi.'})}catch(error){if(error.code!=='ENOENT')throw error}}
const error=validate(match[1],data);if(error)return send(res,400,{error});await mkdir(join(root,'pages',match[1]),{recursive:true});const temp=`${file}.${randomBytes(6).toString('hex')}.tmp`;await writeFile(temp,JSON.stringify(data,null,2)+'\n',{flag:'wx'});await rename(temp,file);return send(res,200,{ok:true})}if(req.method==='POST'){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});if(!['superadmin','admin','teacher_admin'].includes(user.role))return send(res,403,{error:'Peran ini tidak dapat menghapus halaman permanen.'});if((await bodyJSON(req)).action!=='purge')return send(res,400,{error:'Aksi tidak valid.'});const result=await purgeLocalPage(match[1]);return send(res,result.status,result)}if(req.method==='DELETE'||req.method==='PATCH'){if(!sameOrigin(req))return send(res,403,{error:'Asal permintaan tidak valid.'});if(req.method==='PATCH'&&(await bodyJSON(req)).restore!==true)return send(res,400,{error:'Aksi tidak valid.'});const result=await (req.method==='DELETE'?purgeLocalPage(match[1]):archiveLocalPage(match[1],true));return send(res,result.status,result)}return send(res,405,{error:'Metode tidak didukung.'})}if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,{error:'Metode tidak didukung.'});if(path.startsWith('/.')||path.includes('/.'))return send(res,403,{error:'Akses ditolak.'});return await serve(req,res,path)}catch(error){console.error(error);send(res,400,{error:error instanceof SyntaxError?'Format JSON tidak valid.':error.message||'Permintaan gagal.'})}});
await initAccounts();
server.listen(port,host,()=>console.log(`Nalar UTBK berjalan di http://${host}:${port}`));
