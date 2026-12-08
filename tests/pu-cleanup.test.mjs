import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {finalizePUFolders} from '../scripts/finalize-pu-folders.mjs';
const read=name=>fs.readFile(new URL('../'+name,import.meta.url),'utf8');
const source=await read('assets/js/catalog.js'),c={};vm.runInNewContext(source,c);
const format=c.learningCatalog.staticPath;

test('static PU paths normalize without modifying Storage or unrelated domains',()=>{
 for(const prefix of ['pages','/pages','/brainacademy-materi-utbk/pages','https://damar009.github.io/brainacademy-materi-utbk/pages']){
  assert.equal(format(prefix+'/contoh-soal/page-2/images/a.png'),prefix+'/pu/contoh-soal/page-2/images/a.png');
 }
 for(const value of ['https://other.test/pages/materi/a.png','https://demo.supabase.co/storage/v1/object/public/materi-images/materi/page-1/a.png','legacy/pages/materi/a.png','pages/pu/materi/a.png','pages/pk/materi/a.png'])assert.equal(format(value),value);
});

const html=await read('404.html'),redirect=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function route(pathname){let target;vm.runInNewContext(redirect,{location:{pathname,search:'?next=keep',hash:'#bagian-3',replace:value=>{target=value}}});return target}
test('GitHub Pages fallback redirects old page and image links, preserving queries and anchors',()=>{
 for(const base of ['/','/brainacademy-materi-utbk/']){
  assert.equal(route(base+'pages/materi/page-1/index.html'),base+'pages/pu/materi/page-1/index.html?next=keep#bagian-3');
  assert.equal(route(base+'pages/contoh-soal/'),base+'pages/pu/contoh-soal/index.html?next=keep#bagian-3');
  assert.equal(route(base+'pages/latihan-soal/page-20'),base+'pages/pu/latihan-soal/page-20/index.html?next=keep#bagian-3');
  assert.equal(route(base+'pages/contoh-soal/page-2/images/abc.png'),base+'pages/pu/contoh-soal/page-2/images/abc.png?next=keep#bagian-3');
 }
 for(const bad of ['/random','/pages/materi/page-0/index.html','/pages/materi/../admin/index.html','/pages/contoh-soal/pengenalan/index.html','/pages/pu/materi/page-1/index.html','/legacy/pages/materi/page-1/index.html']){
  // Archive URLs are intentionally excluded from the compatibility redirect.
  assert.equal(route(bad),undefined);
 }
});

test('finalization removes old folders only after assets exist and migrates nested live/trash references',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pu-final-'));
 try{
  const file='materi/page-1/file.json';
  const data={src:'pages/materi/page-1/images/a.png',blocks:[{url:'/pages/contoh-soal/page-2/index.html',keep:null}],storage:'https://demo.supabase.co/storage/v1/object/public/materi-images/materi/image.png'};
  for(const base of ['pages','.data/deleted-pages']){await fs.mkdir(path.dirname(path.join(dir,base,file)),{recursive:true});await fs.writeFile(path.join(dir,base,file),JSON.stringify(data))}
  await fs.mkdir(path.join(dir,'pages/materi/page-1/images'));await fs.writeFile(path.join(dir,'pages/materi/page-1/images/a.png'),'bytes');
  await fs.writeFile(path.join(dir,'pages/materi/page-1/index.html'),'old');
  await fs.mkdir(path.join(dir,'pages/pu/materi/page-1'),{recursive:true});await fs.writeFile(path.join(dir,'pages/pu/materi/page-1/index.html'),'new');
  await finalizePUFolders(dir);
  for(const base of ['pages','.data/deleted-pages']){
   await assert.rejects(fs.stat(path.join(dir,base,'materi')),{code:'ENOENT'});
   const saved=JSON.parse(await fs.readFile(path.join(dir,base,'pu',file),'utf8'));
   assert.equal(saved.src,'pages/pu/materi/page-1/images/a.png');assert.equal(saved.blocks[0].url,'/pages/pu/contoh-soal/page-2/index.html');assert.equal(saved.storage,data.storage);
  }
  assert.equal(await fs.readFile(path.join(dir,'pages/pu/materi/page-1/images/a.png'),'utf8'),'bytes');
  assert.equal((await finalizePUFolders(dir)).updated,0);
 }finally{await fs.rm(dir,{recursive:true,force:true})}
});
