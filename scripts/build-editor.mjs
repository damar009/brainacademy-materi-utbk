import {build} from 'esbuild';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const result=await build({entryPoints:['pages/admin/rich-text.js'],bundle:true,minify:true,format:'iife',target:'es2020',outfile:'assets/vendor/editor-rich.js',metafile:true,legalComments:'none',banner:{js:'/*! Third-party licenses: editor-rich.LICENSE.txt */'}});
const packages=[...new Set(Object.keys(result.metafile.inputs).map(path=>path.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean))].sort();
const licenses=[];
for(const name of packages){
 const directory=join('node_modules',name),info=JSON.parse(await readFile(join(directory,'package.json'),'utf8'));
 const files=(await readdir(directory)).filter(name=>/^(license|copying|third_party_licenses)(\.|$)/i.test(name)).sort();
 if(!files.length)throw Error('No license file found for '+name);
 const contents=await Promise.all(files.map(file=>readFile(join(directory,file),'utf8')));
 licenses.push(`${name}@${info.version}\n${'='.repeat(72)}\n${contents.join('\n\n')}`);
}
await writeFile('assets/vendor/editor-rich.LICENSE.txt',licenses.join('\n\n'));
console.log(`Built rich editor with ${packages.length} dependency license notices.`);
