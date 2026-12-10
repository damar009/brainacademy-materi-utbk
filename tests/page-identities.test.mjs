import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile,mkdtemp,mkdir,writeFile,rm,stat} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {migrateTitlePages} from '../scripts/migrate-title-pages.mjs';
const source=await readFile(new URL('../assets/js/catalog.js',import.meta.url),'utf8');
const ctx={crypto:webcrypto,structuredClone};vm.runInNewContext(source,ctx);const catalog=ctx.learningCatalog;
test('page identities come from titles, reserve system routes, and avoid duplicate titles without a counter',()=>{
  const id=catalog.titleId('pu','materi','Silogisme Kategoris');assert.equal(id,'pu/materi/silogisme-kategoris');
  assert.match(catalog.titleId('pu','materi','Silogisme Kategoris',[id]),/^pu\/materi\/silogisme-kategoris-[a-f0-9]{8}$/);
  assert.equal(catalog.titleId('pu','materi','Pengenalan'),'pu/materi/halaman-pengenalan');
  assert.equal(catalog.parse(id).slot,'silogisme-kategoris');assert.equal(catalog.canRemovePage(id),true);
  assert.equal(catalog.canRemovePage('pu/materi/pengenalan'),false);
});
test('reader filtering is per page and removes both solution fields from unauthorized payloads',()=>{
  const page={category:'latihan-soal',settings:{showAnswerReview:true,answerReviewRoles:['teacher']},questions:[{prompt:'Q',answer:'A',explanation:'Secret'}]};
  assert.equal(catalog.readerContent(page,'teacher').questions[0].explanation,'Secret');
  for(const role of ['user','admin',null]){const visible=catalog.readerContent(page,role);assert.equal(visible.settings.showAnswerReview,false);assert.equal('answer' in visible.questions[0],false);assert.equal('explanation' in visible.questions[0],false);}
  assert.equal(page.questions[0].answer,'A');
  assert.equal(catalog.readerContent({...page,settings:{showAnswerReview:false,answerReviewRoles:['user']}},'user').settings.showAnswerReview,true);
  assert.equal(catalog.validReviewRoles(['teacher','teacher']),false);
});
test('local migration preserves active/trash content, old image URLs and title aliases, and is rerunnable',async()=>{
  const root=await mkdtemp(join(tmpdir(),'page-title-migration-'));
  try{
    const content={title:'Judul Sama',sections:[{content:[{type:'image',src:'pages/pu/materi/page-1/images/a.png'}]}]};
    for(const [base,id] of [['pages','pu/materi/page-1'],['.data/deleted-pages','pu/materi/page-20']]){const folder=join(root,base,id);await mkdir(folder,{recursive:true});await writeFile(join(folder,'file.json'),JSON.stringify(content));}
    assert.equal((await migrateTitlePages(root)).moved,2);assert.equal((await migrateTitlePages(root)).moved,0);
    const aliases=JSON.parse(await readFile(join(root,'.data/page-aliases.json'),'utf8'));
    assert.equal(aliases['pu/materi/page-1'],'pu/materi/judul-sama');assert.notEqual(aliases['pu/materi/page-20'],aliases['pu/materi/page-1']);
    for(const [base,old] of [['pages','pu/materi/page-1'],['.data/deleted-pages','pu/materi/page-20']]){assert.deepEqual(JSON.parse(await readFile(join(root,base,aliases[old],'file.json'),'utf8')),content);await assert.rejects(stat(join(root,base,old,'file.json')),{code:'ENOENT'});}
  }finally{await rm(root,{recursive:true,force:true})}
});
