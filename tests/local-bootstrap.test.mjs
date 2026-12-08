import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as fs from 'node:fs/promises';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import os from 'node:os';

const catalog=await fs.readFile(new URL('../assets/js/catalog.js',import.meta.url),'utf8');
const source=(await fs.readFile(new URL('../server.mjs',import.meta.url),'utf8'))
  .replace(/^import .*;\n/gm,'').replace(/server.listen\([^\n]+\n?/,'');
async function boot(dir,env={}){
  const context={...fs,...crypto,...path,process:{env,cwd:()=>dir},console,http:{createServer:handler=>handler},Buffer,URL};
  context.resolve=(...args)=>path.resolve(dir,...args);
  vm.createContext(context);vm.runInContext(catalog,context);
  return vm.runInContext('(async()=>{'+source+';return {accounts,verifyPassword}})()',context);
}
async function isolated(run){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bootstrap-test-'));
  try{await run(dir)}finally{await fs.rm(dir,{recursive:true,force:true})}
}
const credentials=()=>({NALAR_BOOTSTRAP_EMAIL:'owner@example.test',NALAR_BOOTSTRAP_PASSWORD:crypto.randomBytes(24).toString('base64url')});

test('new local installs fail without both private bootstrap variables and create no account',async()=>{
  const configured=credentials();
  for(const env of [{},{NALAR_BOOTSTRAP_EMAIL:configured.NALAR_BOOTSTRAP_EMAIL},{NALAR_BOOTSTRAP_PASSWORD:configured.NALAR_BOOTSTRAP_PASSWORD}]){
    await isolated(async dir=>{
      await assert.rejects(boot(dir,env),/memerlukan NALAR_BOOTSTRAP_EMAIL dan NALAR_BOOTSTRAP_PASSWORD/);
      await assert.rejects(fs.stat(path.join(dir,'.data','admin-users.json')),{code:'ENOENT'});
    });
  }
});

test('invalid bootstrap values do not get persisted or exposed in validation errors',async()=>{
  const configured=credentials();
  for(const [env,message] of [
    [{...configured,NALAR_BOOTSTRAP_EMAIL:'invalid-address'},/email yang valid/],
    [{...configured,NALAR_BOOTSTRAP_PASSWORD:crypto.randomBytes(3).toString('hex')},/minimal 10 karakter/],
  ]){
    await isolated(async dir=>{
      await assert.rejects(boot(dir,env),error=>{
        assert.match(error.message,message);
        assert.equal(error.message.includes(env.NALAR_BOOTSTRAP_PASSWORD),false);
        assert.equal(error.message.includes(env.NALAR_BOOTSTRAP_EMAIL),false);
        return true;
      });
      await assert.rejects(fs.stat(path.join(dir,'.data','admin-users.json')),{code:'ENOENT'});
    });
  }
});

test('bootstrap creates exactly one superadmin and stores only the password hash',async()=>{
  await isolated(async dir=>{
    const env=credentials();env.NALAR_BOOTSTRAP_EMAIL=' Owner@Example.Test ';
    const app=await boot(dir,env);
    assert.equal(app.accounts.length,1);assert.equal(app.accounts[0].role,'superadmin');
    assert.equal(app.accounts[0].email,'owner@example.test');
    assert.equal(app.verifyPassword(env.NALAR_BOOTSTRAP_PASSWORD,app.accounts[0].passwordHash),true);
    const file=path.join(dir,'.data','admin-users.json'),stored=await fs.readFile(file,'utf8');
    assert.equal(stored.includes(env.NALAR_BOOTSTRAP_PASSWORD),false);
    assert.equal((await fs.stat(file)).mode&0o777,0o600);
  });
});

test('existing accounts restart without bootstrap variables and ignore later bootstrap changes',async()=>{
  await isolated(async dir=>{
    const env=credentials(),first=await boot(dir,env),original=JSON.stringify(first.accounts);
    const withoutVariables=await boot(dir);
    assert.equal(JSON.stringify(withoutVariables.accounts),original);
    const changed=credentials();changed.NALAR_BOOTSTRAP_EMAIL='different@example.test';
    const withChangedVariables=await boot(dir,changed);
    assert.equal(JSON.stringify(withChangedVariables.accounts),original);
    assert.equal(withChangedVariables.verifyPassword(env.NALAR_BOOTSTRAP_PASSWORD,withChangedVariables.accounts[0].passwordHash),true);
    assert.equal(withChangedVariables.verifyPassword(changed.NALAR_BOOTSTRAP_PASSWORD,withChangedVariables.accounts[0].passwordHash),false);
  });
});

test('corrupted account data is never replaced by bootstrap credentials',async()=>{
  await isolated(async dir=>{
    await fs.mkdir(path.join(dir,'.data'));
    const file=path.join(dir,'.data','admin-users.json');await fs.writeFile(file,'invalid JSON');
    await assert.rejects(boot(dir,credentials()));assert.equal(await fs.readFile(file,'utf8'),'invalid JSON');
  });
});
