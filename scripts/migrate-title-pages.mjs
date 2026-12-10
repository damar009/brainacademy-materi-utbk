/* Local JSON migration. Content and image URLs stay unchanged; aliases contain IDs only. */
import '../assets/js/catalog.js';
import {readFile,writeFile,readdir,mkdir,rename,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {webcrypto} from 'node:crypto';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
export async function migrateTitlePages(root){
  const catalog=globalThis.learningCatalog,aliasFile=join(root,'.data/page-aliases.json');
  let aliases={};try{aliases=JSON.parse(await readFile(aliasFile,'utf8'))}catch(error){if(error.code!=='ENOENT')throw error}
  const records=[],occupied=new Set(Object.keys(aliases));
  for(const base of ['pages','.data/deleted-pages'])for(const subtest of catalog.subtests)for(const category of catalog.categories){
    const parent=catalog.pageId(subtest.id,category);let entries=[];
    try{entries=await readdir(join(root,base,parent),{withFileTypes:true})}catch(error){if(error.code!=='ENOENT')throw error}
    for(const entry of entries){if(!entry.isDirectory())continue;const id=parent+'/'+entry.name;if(!catalog.parse(id))continue;
      const file=join(root,base,id,'file.json');try{const content=JSON.parse(await readFile(file,'utf8'));occupied.add(id);records.push({base,id,file,content})}catch(error){if(error.code!=='ENOENT')throw error}
    }
  }
  const moves=[];
  for(const record of records){if(!/\/page-[1-9][0-9]*$/.test(record.id))continue;
    const route=catalog.parse(record.id),id=catalog.titleId(route.subtest,route.category,record.content.title,[...occupied]);occupied.add(id);
    const target=join(root,record.base,id,'file.json');try{await stat(target);throw Error('Tujuan migrasi sudah ada: '+id)}catch(error){if(error.code!=='ENOENT')throw error}
    moves.push({...record,idNew:id,target});
  }
  await mkdir(join(root,'.data'),{recursive:true});const completed=[];
  try{
    for(const move of moves){await mkdir(join(root,move.base,move.idNew),{recursive:true});await rename(move.file,move.target);completed.push(move);aliases[move.id]=move.idNew;}
    await writeFile(aliasFile+'.tmp',JSON.stringify(aliases,null,2)+'\n',{mode:0o600});await rename(aliasFile+'.tmp',aliasFile);
  }catch(error){for(const move of completed.reverse())await rename(move.target,move.file);throw error}
  return {moved:moves.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)console.log(await migrateTitlePages(resolve(process.argv[2]||'.')));
