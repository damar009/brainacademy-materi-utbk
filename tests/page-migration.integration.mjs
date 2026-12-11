import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid,bucket_id text);`);
const legacyRedaction=sql=>sql.replaceAll("q.value - 'answer' - 'explanation' - 'explanationRichText'", "q.value - 'answer' - 'explanation'");
const setup=legacyRedaction(await readFile(process.cwd()+'/supabase/setup.sql','utf8'));
const migration=legacyRedaction(await readFile(process.cwd()+'/supabase/upgrade-title-pages-review.sql','utf8'));
await db.exec(setup.slice(0,setup.lastIndexOf('-- Setelah upgrade-pu-prefix.sql')));
const users={superadmin:'00000000-0000-0000-0000-000000000001',admin:'00000000-0000-0000-0000-000000000002',teacher_admin:'00000000-0000-0000-0000-000000000003',teacher:'00000000-0000-0000-0000-000000000004',user:'00000000-0000-0000-0000-000000000005'};
for(const [role,id] of Object.entries(users)){await db.query('insert into auth.users values($1)',[id]);await db.query('insert into public.editors(user_id,role) values($1,$2)',[id,role]);}
const content={title:'Silogisme Kategoris',description:'Demo',category:'materi',sections:[{heading:'Konsep',content:[{type:'paragraph',text:'Tetap'}]}]};
await db.query('insert into pages(id,content) values($1,$2),($3,$2)',['pu/materi/page-20',content,'pu/materi/page-21']);
await db.exec(`create schema migration_backups;create table migration_backups.pu_assets_before_20261208 as select * from pages;`);
await db.query('insert into migration_backups.pu_assets_before_20261208(id,content) values($1,$2)',['pu/materi/page-99',content]);
await db.exec(migration);
assert.equal((await db.query('select * from migration_backups.pu_assets_before_20261208 where id=$1',['pu/materi/page-99'])).rows.length,0);
const rows=(await db.query('select id from pages order by id')).rows;
assert.equal(rows[0].id,'pu/materi/silogisme-kategoris');assert.match(rows[1].id,/silogisme-kategoris-[a-f0-9]{8}/);
await db.exec(migration); // rerunnable
async function asRole(role){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[users[role]||'']);await db.exec(`set role ${role==='anon'?'anon':'authenticated'}`);}
const richMigration=await readFile(process.cwd()+'/supabase/upgrade-rich-question-review.sql','utf8');
await db.exec(richMigration);await db.exec(richMigration); // legacy upgrade and safe rerun
await asRole('teacher');assert.equal((await db.query('select * from get_page($1)', ['pu/materi/page-20'])).rows[0].id,rows[0].id);
assert.equal((await db.query('select * from pages')).rows.length,0,'raw table blocks readers');
await asRole('admin');
const practice={title:'Latihan Rahasia',description:'Demo',category:'latihan-soal',settings:{showAnswerReview:true,answerReviewRoles:['teacher']},questions:[{prompt:'Q?',options:['A','B'],answer:'A',explanation:'Rahasia',explanationRichText:{version:1,source:'Rahasia',doc:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Rahasia'}]}]}}}]};
await assert.rejects(db.query('select save_page($1,$2,true)',['pu/latihan-soal/page-99',practice]));
await db.query('select save_page($1,$2,true)',['pu/latihan-soal/latihan-rahasia',practice]);
await assert.rejects(db.query('select save_page($1,$2,true)',['pu/latihan-soal/latihan-rahasia',practice]));
for(const role of Object.keys(users)){
 await asRole(role);const page=(await db.query('select * from get_page($1)', ['pu/latihan-soal/latihan-rahasia'])).rows[0].content;
 const nullEdit=(await db.query('select * from get_page($1,null)',['pu/latihan-soal/latihan-rahasia'])).rows[0].content;assert.equal(Object.hasOwn(nullEdit.questions[0],'answer'),role==='teacher');
 assert.equal(page.settings.showAnswerReview,role==='teacher');assert.equal(Object.hasOwn(page.questions[0],'answer'),role==='teacher');assert.equal(Object.hasOwn(page.questions[0],'explanation'),role==='teacher');assert.equal(Object.hasOwn(page.questions[0],'explanationRichText'),role==='teacher');assert.equal(Object.hasOwn(nullEdit.questions[0],'explanationRichText'),role==='teacher');
 if(['teacher','user'].includes(role)){assert.equal((await db.query('select * from pages')).rows.length,0);await assert.rejects(db.query('select * from get_page($1,true)',['pu/latihan-soal/latihan-rahasia']));}
}
// Each role can independently be granted review, with both the answer and its
// rich metadata excluded from every other reader-facing response.
for(const granted of Object.keys(users)){
 await asRole('admin');
 await db.query('select save_page($1,$2)',['pu/latihan-soal/latihan-rahasia',{...practice,settings:{showAnswerReview:true,answerReviewRoles:[granted]}}]);
 for(const role of Object.keys(users)){
  await asRole(role);const page=(await db.query('select * from get_page($1)', ['pu/latihan-soal/latihan-rahasia'])).rows[0].content;
  for(const field of ['answer','explanation','explanationRichText'])assert.equal(Object.hasOwn(page.questions[0],field),role===granted,`${granted}: ${role} ${field}`);
 }
}
await asRole('admin');await db.query('select save_page($1,$2)',['pu/latihan-soal/latihan-rahasia',practice]);
await asRole('teacher_admin');await assert.rejects(db.query('update pages set content=$1 where id=$2',[{...practice,settings:{showAnswerReview:true,answerReviewRoles:['user']}},'pu/latihan-soal/latihan-rahasia']));
await db.query('select save_page($1,$2)',['pu/latihan-soal/latihan-rahasia',{...practice,description:'Updated content'}]);
await asRole('anon');await assert.rejects(db.query('select * from get_page($1)',['pu/latihan-soal/latihan-rahasia']));
await asRole('admin');await assert.rejects(db.query('select purge_page($1)',[rows[0].id]));
await db.query('update pages set deleted_at=now() where id=$1',[rows[0].id]);await db.query('select purge_page($1)',[rows[0].id]);
await db.exec('reset role');assert.equal((await db.query('select * from page_aliases where alias=$1',['pu/materi/page-20'])).rows.length,0);assert.equal((await db.query('select * from migration_backups.pu_assets_before_20261208 where id=$1',['pu/materi/page-20'])).rows.length,0);
// Upgrade direct deletion without changing existing rows, then exercise the role matrix.
const directMigration=await readFile(process.cwd()+'/supabase/upgrade-direct-page-delete.sql','utf8');
const before=(await db.query('select count(*)::int as n from pages')).rows[0].n;
await db.exec(directMigration);await db.exec(directMigration);
assert.equal((await db.query('select count(*)::int as n from pages')).rows[0].n,before);
for(const role of ['superadmin','admin','teacher_admin','teacher','user','anon']){
 await db.exec('reset role');
 const id='pk/materi/hapus-'+role.replaceAll('_','-');
 await db.query('insert into pages(id,content) values($1,$2)',[id,content]);
 await db.query('insert into page_aliases(alias,page_id) values($1,$2)',['pk/materi/alias-'+role.replaceAll('_','-'),id]);
 await db.query('insert into migration_backups.pu_assets_before_20261208(id,content) values($1,$2)',['pk/materi/alias-'+role.replaceAll('_','-'),content]);
 await db.query("insert into pages(id,content) values('pk/materi',$1) on conflict(id) do update set content=excluded.content",[{title:'Materi PK',description:'Kept',pageOrder:[id,'pk/materi/alias-'+role.replaceAll('_','-'),'pk/materi/keep']}]);
 await asRole(role);
 if(['superadmin','admin','teacher_admin'].includes(role)){
  await db.query('select purge_page($1)',[id]);
  await assert.rejects(db.query('select purge_page($1)',[id]),/tidak ditemukan/);
  for(const protectedId of ['beranda','pk/materi','pk/materi/pengenalan'])await assert.rejects(db.query('select purge_page($1)',[protectedId]),/Halaman sistem/);
  await db.exec('reset role');
  assert.equal((await db.query('select * from pages where id=$1',[id])).rows.length,0);
  assert.equal((await db.query('select * from page_aliases where page_id=$1',[id])).rows.length,0);
  assert.equal((await db.query('select * from migration_backups.pu_assets_before_20261208 where id=$1',['pk/materi/alias-'+role.replaceAll('_','-')])).rows.length,0);
  assert.deepEqual((await db.query("select content->'pageOrder' as ids from pages where id='pk/materi'")).rows[0].ids,['pk/materi/keep']);
 }else{
  await assert.rejects(db.query('select purge_page($1)',[id]));
  await db.exec('reset role');assert.equal((await db.query('select * from pages where id=$1',[id])).rows.length,1);
 }
}
// Any cleanup failure must roll back the page, aliases, and order together.
await db.exec('reset role');
await db.query('insert into pages(id,content) values($1,$2)',['pk/materi/atomic-delete',content]);
await db.query('insert into page_aliases(alias,page_id) values($1,$2)',['pk/materi/atomic-alias','pk/materi/atomic-delete']);
await db.query('insert into migration_backups.pu_assets_before_20261208(id,content) values($1,$2)',['pk/materi/atomic-alias',content]);
await db.query("update pages set content=$1 where id='pk/materi'",[{title:'Materi PK',pageOrder:['pk/materi/atomic-delete']}]);
await db.exec(`create function migration_backups.reject_fixture_delete() returns trigger language plpgsql as $$begin raise exception 'fixture cleanup failure';end;$$;
 create trigger reject_fixture_delete before delete on migration_backups.pu_assets_before_20261208 for each row execute function migration_backups.reject_fixture_delete();`);
await asRole('admin');await assert.rejects(db.query('select purge_page($1)',['pk/materi/atomic-delete']),/fixture cleanup failure/);
await db.exec('reset role');
assert.equal((await db.query("select * from pages where id='pk/materi/atomic-delete'")).rows.length,1);
assert.equal((await db.query("select * from page_aliases where alias='pk/materi/atomic-alias'")).rows.length,1);
assert.deepEqual((await db.query("select content->'pageOrder' as ids from pages where id='pk/materi'")).rows[0].ids,['pk/materi/atomic-delete']);
await db.exec('drop trigger reject_fixture_delete on migration_backups.pu_assets_before_20261208;drop function migration_backups.reject_fixture_delete();');
// Previously archived rows remain explicitly manageable; migration never purges them in bulk.
await db.query('insert into pages(id,content,deleted_at) values($1,$2,now())',['pk/materi/arsip-lama',content]);
await asRole('admin');await db.query('select purge_page($1)',['pk/materi/arsip-lama']);
await db.exec('reset role');assert.equal((await db.query("select * from pages where id='pk/materi/arsip-lama'")).rows.length,0);
await db.exec(await readFile(process.cwd()+'/supabase/seed-dummy-subtests.sql','utf8'));
assert.equal((await db.query("select count(*)::int as n from pages where id like '%-dummy-%'")).rows[0].n,90);
await db.exec(await readFile(process.cwd()+'/supabase/seed-dummy-subtests.sql','utf8'));
assert.equal((await db.query("select count(*)::int as n from pages where id like '%-dummy-%'")).rows[0].n,90);
console.log('PostgreSQL integration passed: migrations, duplicate titles, aliases, role matrix, direct API restrictions, teacher-admin guard, direct active/archived deletion, order/alias/migration-backup cleanup.');
await db.close();
