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

function edgeFor(role = 'superadmin', status = 'active') {
  let handler;
  const created = [], inserted = [], changed = [];
  const owner = {id:'owner',email:'owner@example.test',created_at:'2025-01-01T00:00:00Z'};
  const client = {
    auth:{
      getUser:async()=>({data:{user:owner}}),
      admin:{
        listUsers:async()=>({data:{users:[]}}),
        createUser:async input=>{created.push(input);return {data:{user:{id:'new-user'}}}},
        getUserById:async()=>({data:{user:owner}}),
        updateUserById:async(_id,input)=>{changed.push(input);return {}},
      },
    },
    from:()=>({
      select:()=>({
        eq:()=>({single:async()=>({data:{role,status}})}),
        order:async()=>({data:[{user_id:'owner',role,status}]}),
      }),
      insert:async input=>{inserted.push(input);return {}},
      update:()=>({eq:()=>({eq:()=>({select:async()=>({data:[{user_id:'owner'}]})})})}),
    }),
  };
  vm.runInNewContext(edgeSource, {
    createClient:()=>client,
    Deno:{env:{get:key=>key==='SUPABASE_URL'?'https://example.test':key==='SUPABASE_SERVICE_ROLE_KEY'?'test-secret':undefined},serve:fn=>{handler=fn}},
    Response,console,
  });
  return {created,inserted,changed,request:async input=>{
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
