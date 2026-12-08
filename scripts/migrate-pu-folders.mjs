import {readdir,readFile,mkdir,copyFile,unlink} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Preflight every collision before changing data. Keep old images as URL aliases.
export async function migratePUFolders(root=process.cwd()){
  const plan=[];
  async function walk(source,target){
    let entries;
    try{entries=await readdir(source,{withFileTypes:true})}catch(error){if(error.code==='ENOENT')return;throw error}
    for(const entry of entries){
      const from=join(source,entry.name),to=join(target,entry.name);
      if(entry.isDirectory()){await walk(from,to);continue}
      if(!entry.isFile()||entry.name==='index.html')continue;
      let exists=false;
      try{const dest=await readFile(to);exists=true;if(!dest.equals(await readFile(from)))throw new Error(`Konflik migrasi PU: ${to}. Tidak ada berkas yang ditimpa.`)}catch(error){if(error.code!=='ENOENT')throw error}
      plan.push({from,to,exists,move:entry.name==='file.json'});
    }
  }
  for(const base of ['pages',join('.data','deleted-pages')]){
    for(const category of ['materi','contoh-soal','latihan-soal'])await walk(join(root,base,category),join(root,base,'pu',category));
  }
  for(const item of plan){if(!item.exists){await mkdir(dirname(item.to),{recursive:true});await copyFile(item.from,item.to)}}
  for(const item of plan){if(item.move)await unlink(item.from)}
  return {moved:plan.filter(item=>item.move).length,copied:plan.filter(item=>!item.exists&&!item.move).length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const result=await migratePUFolders();console.log(`Migrasi PU: ${result.moved} file konten dipindah, ${result.copied} aset disalin. URL gambar lama dipertahankan.`);
}
