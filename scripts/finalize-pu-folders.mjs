import {readFile,readdir,writeFile,rename,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {migratePUFolders} from './migrate-pu-folders.mjs';
import '../assets/js/catalog.js';
const normalize=value=>typeof value==='string'?globalThis.learningCatalog.staticPath(value):Array.isArray(value)?value.map(normalize):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,normalize(item)])):value;
export async function finalizePUFolders(root=process.cwd()){
  await migratePUFolders(root);
  // Verify every HTML alias has a real destination before removing its folder.
  async function verify(from,to){
    let entries;try{entries=await readdir(from,{withFileTypes:true})}catch(error){if(error.code==='ENOENT')return;throw error}
    for(const entry of entries){
      const source=join(from,entry.name),target=join(to,entry.name);
      if(entry.isDirectory())await verify(source,target);
      else if(entry.name==='index.html')await readFile(target);
      else if(!Buffer.from(await readFile(source)).equals(await readFile(target)))throw new Error(`Aset PU berbeda: ${source}`);
    }
  }
  for(const category of globalThis.learningCatalog.categories)await verify(join(root,'pages',category),join(root,'pages','pu',category));
  const changes=[];
  async function plan(folder){
    let entries;try{entries=await readdir(folder,{withFileTypes:true})}catch(error){if(error.code==='ENOENT')return;throw error}
    for(const entry of entries){const file=join(folder,entry.name);if(entry.isDirectory())await plan(file);else if(entry.name==='file.json'){
      const old=await readFile(file,'utf8'),data=JSON.parse(old),next=normalize(data);
      if(JSON.stringify(data)!==JSON.stringify(next))changes.push({file,text:JSON.stringify(next,null,2)+'\n'});
    }}
  }
  await plan(join(root,'pages'));await plan(join(root,'.data','deleted-pages'));
  for(const {file,text} of changes){await writeFile(file+'.pu-tmp',text,{flag:'wx',mode:0o600});await rename(file+'.pu-tmp',file)}
  for(const base of ['pages',join('.data','deleted-pages')])for(const category of globalThis.learningCatalog.categories)await rm(join(root,base,category),{recursive:true,force:true});
  return {updated:changes.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const result=await finalizePUFolders();console.log(`Finalisasi PU: ${result.updated} file referensi diperbarui; folder lama dihapus setelah verifikasi.`)}
