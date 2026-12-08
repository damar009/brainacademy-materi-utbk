import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const defaultsContext = {};
vm.runInNewContext(await readFile(new URL('../assets/js/account-defaults.js', import.meta.url), 'utf8'), defaultsContext);
const defaults = defaultsContext.accountDefaults;
// Execute the Edge Function with a fake Auth/database service, without network or real accounts.
const edgeSource = (await readFile(new URL('../supabase/functions/editor-management/index.ts', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '')
  .replace(/:\s*(?:Record<string, (?:number|string)>|string(?: \| null)?|unknown)/g, '')
  .replace(/Deno\.env\.get\('SUPABASE_URL'\)!/, "Deno.env.get('SUPABASE_URL')");

function edgeFor(role = 'superadmin', status = 'active', rows = [], options = {}) {
  let handler;
  const created = [], inserted = [], changed = [], deleted = [], updates = [];
  const owner = {id:options.ownerId||'owner',email:'owner@example.test',created_at:'2025-01-01T00:00:00Z'};
  const client = {
    auth:{
      getUser:async()=>({data:{user:owner}}),
      admin:{
        listUsers:async({page,perPage})=>({data:{users:(options.authUsers||[]).slice((page-1)*perPage,page*perPage)}}),
        createUser:async input=>{created.push(input);return {data:{user:{id:'new-user'}}}},
        getUserById:async id=>options.authUsers?{data:{user:options.authUsers.find(user=>user.id===id)||null}}:{data:{user:{...owner,id,email:id+'@example.test'}}},
        deleteUser:async id=>{deleted.push(id);return {}},
        updateUserById:async(_id,input)=>{changed.push(input);return {error:options.passwordError}},
      },
    },
    from:()=>({
      select:()=>({
        eq:(_column,id)=>({single:async()=>({data:{role,status}}),maybeSingle:async()=>({data:rows.find(row=>row.user_id===id)?{...rows.find(row=>row.user_id===id)}:null})}),
        order:async()=>({data:rows.length?rows:[{user_id:'owner',role,status}]}),
      }),
      insert:async input=>{inserted.push(input);if(options.insertError)return {error:options.insertError};if(options.persistMembership)rows.push({...input});return {}},
      delete:()=>{const filters=[];const query={eq(key,value){filters.push([key,value]);return query},then(resolve,reject){for(let i=rows.length-1;i>=0;i--)if(filters.every(([key,value])=>rows[i][key]===value))rows.splice(i,1);return Promise.resolve({}).then(resolve,reject)}};return query},
      update:values=>{
        let id='owner';
        const query={
          eq(column,value){if(column==='user_id')id=value;return query},
          neq(){return query},
          async select(){updates.push({id,values:{...values}});const row=rows.find(row=>row.user_id===id);if(row)Object.assign(row,values);return {data:[{user_id:id}]}},
          then(resolve,reject){return query.select().then(resolve,reject)},
        };
        return query;
      },
    }),
  };
  vm.runInNewContext(edgeSource, {
    createClient:()=>client,
    Deno:{env:{get:key=>key==='SUPABASE_URL'?'https://example.test':key==='SUPABASE_SERVICE_ROLE_KEY'?'test-secret':undefined},serve:fn=>{handler=fn}},
    Response,console,
  });
  return {created,inserted,changed,deleted,updates,request:async input=>{
    const response=await handler(new Request('https://example.test/functions/v1/editor-management', {
      method:'POST',headers:{Authorization:'Bearer token','Content-Type':'application/json'},body:JSON.stringify(input),
    }));
    return {status:response.status,body:await response.json()};
  }};
}

test('all new account roles use the requested server defaults, ignoring submitted passwords', async()=>{
  assert.deepEqual({...defaults}, {user:'user123456',teacher:'teacher123',teacher_admin:'teacher_admin123',admin:'admin123'});
  for (const [role,password] of Object.entries(defaults)) {
    const edge=edgeFor();
    const result=await edge.request({action:'create',role,email:'new@example.test',fullName:'Nama User',password:'custom-password-ignored'});
    assert.equal(result.status,200);
    assert.equal(edge.created[0].password,password);
    assert.equal(edge.inserted[0].role,role);
    assert.equal(edge.inserted[0].status,'pending');
    assert.equal(edge.inserted[0].created_by,'owner');
    assert.equal(result.body.admins[0].created_at,'2025-01-01T00:00:00Z');
  }
});

test('creation still enforces role hierarchy, active membership, and user name', async()=>{
  const teacher=edgeFor('teacher');
  assert.equal((await teacher.request({action:'create',role:'user',email:'new@example.test',fullName:'Nama User'})).status,200);
  for (const role of ['teacher','teacher_admin','admin','superadmin']) {
    assert.equal((await teacher.request({action:'create',role,email:'new@example.test',fullName:'Nama User'})).status,403);
  }
  assert.equal(teacher.created.length,1);
  assert.equal((await edgeFor('teacher','pending').request({action:'create',role:'user'})).status,403);
  assert.equal((await edgeFor().request({action:'create',role:'user',email:'new@example.test'})).status,400);
});

test('activation requires a personal password different from the initial default', async()=>{
  const edge=edgeFor('user','pending');
  assert.equal((await edge.request({action:'activate',password:defaults.user})).status,400);
  assert.equal((await edge.request({action:'activate',password:'personal-password'})).status,200);
  assert.equal(edge.changed.length,1);
});

const rolesSource=(await readFile(new URL('../pages/admin/roles.js', import.meta.url),'utf8')).replace(/boot\(\);\s*$/,'');
function rolesContext() {
  const elements=new Map();
  const element=id=>{
    if (!elements.has(id)) elements.set(id,{textContent:'',innerHTML:'',hidden:false,addEventListener(){}});
    return elements.get(id);
  };
  const context={document:{getElementById:element},window:{accountDefaults:defaults}};
  vm.runInNewContext(rolesSource,context);
  return {context,element};
}

test('each role has its own group and sorting retains missing dates last',()=>{
  const {context,element}=rolesContext();
  context.accounts=[
    {id:'1',role:'user',full_name:'Zaki',email:'a@example.test',created_at:'2026-03-01',status:'active'},
    {id:'2',role:'user',full_name:'Ana',email:'z@example.test',created_at:'2026-01-01',status:'pending'},
    {id:'3',role:'user',full_name:'Budi',email:'b@example.test',status:'active'},
  ];
  const sorted=order=>Array.from(vm.runInNewContext(`sortAccounts(accounts, '${order}').map(item=>item.id)`,context));
  assert.deepEqual(sorted('name-asc'),['2','3','1']);
  assert.deepEqual(sorted('name-desc'),['1','3','2']);
  assert.deepEqual(sorted('email-asc'),['1','3','2']);
  assert.deepEqual(sorted('created-desc'),['1','2','3']);
  assert.deepEqual(sorted('created-asc'),['2','1','3']);
  assert.deepEqual(sorted('status'),['2','3','1']);
  vm.runInNewContext('render(accounts)',context);
  const html=element('roles-list').innerHTML;
  assert.equal((html.match(/data-role-group=/g)||[]).length,5);
  assert.match(html,/data-sort-role="user"/);
  assert.match(html,/Belum ada akun pada role ini/);
  assert.equal(context.accounts[0].id,'1');
});

const accountId = number => `00000000-0000-4000-8000-${String(number).padStart(12,'0')}`;
const hierarchy = [
  {user_id:accountId(1),role:'teacher',created_by:'owner'},
  {user_id:accountId(2),role:'user',created_by:'owner'},
  {user_id:accountId(3),role:'user',created_by:accountId(1)},
  {user_id:accountId(4),role:'teacher',created_by:'other'},
  {user_id:accountId(5),role:'user',created_by:accountId(4)},
  {user_id:accountId(6),role:'teacher_admin',created_by:'other'},
  {user_id:accountId(7),role:'admin',created_by:'other'},
  {user_id:accountId(8),role:'superadmin',created_by:null},
  {user_id:accountId(9),role:'user',created_by:null},
];

test('account lists are scoped by creator and teacher descendants on the server', async()=>{
  for (const [role,numbers] of [
    ['teacher',[2]], ['teacher_admin',[1,2,3]],
    ['admin',[1,2,3,4,5,6,9]], ['superadmin',[1,2,3,4,5,6,7,8,9]],
  ]) {
    const result=await edgeFor(role,'active',hierarchy).request({action:'list'});
    assert.equal(result.status,200);
    assert.deepEqual(result.body.admins.map(item=>item.id),numbers.map(accountId));
  }
});

test('forged deletion requests cannot reach accounts outside the visible hierarchy', async()=>{
  for (const [role,allowed,blocked] of [
    ['teacher',[2],[1,3,4,5,6,7,8,9]],
    ['teacher_admin',[1,2,3],[4,5,6,7,8,9]],
    ['admin',[1,2,3,4,5,6,9],[7,8]],
  ]) {
    const edge=edgeFor(role,'active',hierarchy);
    for (const number of blocked) assert.equal((await edge.request({action:'remove',id:accountId(number)})).status,403);
    assert.equal(edge.deleted.length,0);
    for (const number of allowed) assert.equal((await edge.request({action:'remove',id:accountId(number)})).status,200);
    assert.deepEqual(edge.deleted,allowed.map(accountId));
  }
});

test('deletion unlinks the creator without cascading to subordinate accounts', async()=>{
  const migration=await readFile(new URL('../supabase/upgrade-account-ownership.sql',import.meta.url),'utf8');
  assert.match(migration,/created_by uuid references auth\.users\(id\) on delete set null/i);
  const source=await readFile(new URL('../supabase/setup.sql',import.meta.url),'utf8');
  assert.match(source,/created_by uuid references auth\.users\(id\) on delete set null/i);
  for (const number of [1,6,7]) {
    const rows=hierarchy.map(row=>({...row}));
    rows.push({user_id:accountId(10),role:'user',created_by:accountId(number)});
    const edge=edgeFor('superadmin','active',rows);
    assert.equal((await edge.request({action:'remove',id:accountId(number)})).status,200);
    assert.deepEqual(edge.deleted,[accountId(number)]);
  }
});


test('manual reset enforces role and ownership, uses role defaults, and requires activation', async()=>{
  for (const [role,allowed,blocked] of [
    ['teacher_admin',[1,2,3],[4,5,6,7,8,9]],
    ['admin',[1,2,3,4,5,6,9],[7,8]],
    ['superadmin',[1,2,3,4,5,6,7,9],[8]],
    ['teacher',[],[1,2,3,4,5,6,7,8,9]],
    ['user',[],[1,2,3,4,5,6,7,8,9]],
  ]) {
    const rows=hierarchy.map(row=>({...row,status:'active'}));
    const edge=edgeFor(role,'active',rows);
    for (const number of blocked) assert.equal((await edge.request({action:'reset',id:accountId(number)})).status,403);
    assert.equal(edge.changed.length,0);
    assert.equal(edge.updates.length,0);
    for (const number of allowed) {
      const result=await edge.request({action:'reset',id:accountId(number),password:'ignored-custom-password'});
      assert.equal(result.status,200);
      const target=rows.find(row=>row.user_id===accountId(number));
      assert.equal(result.body.temporaryPassword,defaults[target.role]);
      assert.equal(edge.changed.at(-1).password,defaults[target.role]);
      assert.equal(target.status,'pending');
    }
  }
  const inactive=edgeFor('admin','pending',hierarchy);
  assert.equal((await inactive.request({action:'reset',id:accountId(1)})).status,403);
  assert.equal(inactive.changed.length,0);
  const self=edgeFor();
  assert.equal((await self.request({action:'reset',id:'owner'})).status,400);
  assert.equal(self.changed.length,0);
});

test('failed manual password reset restores the previous activation status',async()=>{
  const rows=[{user_id:accountId(2),role:'user',status:'active'}];
  const edge=edgeFor('admin','active',rows,{passwordError:new Error('Auth update failed')});
  const result=await edge.request({action:'reset',id:accountId(2)});
  assert.equal(result.status,500);
  assert.equal(rows[0].status,'active');
  assert.deepEqual(edge.updates.map(update=>update.values.status),['pending','active']);
});


const orphanId=accountId(40);
const orphanUser={id:orphanId,email:'former@example.test',created_at:'2026-01-01T00:00:00Z'};
test('only superadmin can list and recover Auth accounts without application membership',async()=>{
  for(const role of ['admin','teacher_admin','teacher','user']){
    const edge=edgeFor(role,'active',[],{authUsers:[orphanUser]});
    assert.equal((await edge.request({action:'recoverable'})).status,403);
    assert.equal((await edge.request({action:'recover',id:orphanId,role:'user',fullName:'Former User'})).status,403);
    assert.equal(edge.inserted.length,0);assert.equal(edge.changed.length,0);
  }
  const edge=edgeFor('superadmin','active',[{user_id:accountId(1),role:'teacher'}],{authUsers:[
    orphanUser,{id:accountId(1),email:'member@example.test'},
    {id:accountId(41),email:'deleted@example.test',deleted_at:'2026-01-01'},
  ]});
  const result=await edge.request({action:'recoverable'});
  assert.equal(result.status,200);
  assert.deepEqual(result.body.accounts,[orphanUser]);
});

test('recovery preserves Auth identity, assigns a valid manager, and requires a new personal password',async()=>{
  const rows=[{user_id:accountId(1),role:'teacher',status:'active'}];
  const edge=edgeFor('superadmin','active',rows,{authUsers:[orphanUser],persistMembership:true});
  const result=await edge.request({action:'recover',id:orphanId,role:'user',fullName:'Former User',createdBy:accountId(1)});
  assert.equal(result.status,200);assert.equal(result.body.id,orphanId);
  assert.equal(result.body.temporaryPassword,defaults.user);
  assert.equal(edge.created.length,0);assert.equal(edge.deleted.length,0);
  const restored=rows.find(row=>row.user_id===orphanId);
  assert.equal(restored.created_by,accountId(1));assert.equal(restored.status,'pending');
  const activation=edgeFor('user','pending',rows,{ownerId:orphanId});
  assert.equal((await activation.request({action:'activate',password:defaults.user})).status,400);
  assert.equal((await activation.request({action:'activate',password:'new-personal-password'})).status,200);
  assert.equal(restored.status,'active');
});

test('recovery refuses existing memberships, unavailable Auth users, elevated roles, and invalid managers',async()=>{
  const member=edgeFor('superadmin','active',[{user_id:orphanId,role:'admin'}],{authUsers:[orphanUser]});
  assert.equal((await member.request({action:'recover',id:orphanId,role:'user',fullName:'Former User'})).status,409);
  assert.equal(member.changed.length,0);
  for(const [input,rows,users,expected] of [
    [{role:'superadmin'},[],[orphanUser],400],
    [{role:'user',fullName:''},[],[orphanUser],400],
    [{role:'teacher'},[],[],404],
    [{role:'teacher',createdBy:accountId(1)},[{user_id:accountId(1),role:'teacher',status:'active'}],[orphanUser],400],
    [{role:'user',createdBy:accountId(1)},[{user_id:accountId(1),role:'teacher',status:'pending'}],[orphanUser],400],
  ]){
    const edge=edgeFor('superadmin','active',rows,{authUsers:users});
    assert.equal((await edge.request({action:'recover',id:orphanId,...input})).status,expected);
    assert.equal(edge.changed.length,0);assert.equal(edge.inserted.length,0);
  }
});

test('recovery does not change credentials on concurrent insert and rolls back membership on Auth failure',async()=>{
  const conflict=edgeFor('superadmin','active',[],{authUsers:[orphanUser],insertError:{code:'23505'}});
  assert.equal((await conflict.request({action:'recover',id:orphanId,role:'teacher'})).status,409);
  assert.equal(conflict.changed.length,0);
  const rows=[];
  const failed=edgeFor('superadmin','active',rows,{authUsers:[orphanUser],persistMembership:true,passwordError:new Error('Auth unavailable')});
  assert.equal((await failed.request({action:'recover',id:orphanId,role:'teacher'})).status,500);
  assert.equal(rows.length,0);assert.equal(failed.deleted.length,0);
});
