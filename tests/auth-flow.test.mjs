import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const onlineSource = await readFile(new URL('../assets/js/online.js', import.meta.url), 'utf8');
const loginSource = await readFile(new URL('../pages/login/login.js', import.meta.url), 'utf8');
const profileSource = (await readFile(new URL('../pages/admin/profile.js', import.meta.url), 'utf8')).replace(/boot\(\);\s*$/, '');
const rolesSource = (await readFile(new URL('../pages/admin/roles.js', import.meta.url), 'utf8')).replace(/boot\(\);\s*$/, '');
const root = 'https://example.test/brainacademy-materi-utbk/';
const defaultsContext={};
vm.runInNewContext(await readFile(new URL('../assets/js/account-defaults.js', import.meta.url), 'utf8'), defaultsContext);
const accountDefaults=defaultsContext.accountDefaults;

test('password recovery explicitly targets the reset page inside the deployed project', async () => {
  const source = await readFile(new URL('../pages/admin/forgot.js', import.meta.url), 'utf8');
  for (const baseURI of [root, 'https://example.test/another-project/']) {
    let sent;
    const button = {disabled:false};
    const form = {querySelector:()=>button, addEventListener(_type, fn){this.submit=fn}, reset(){}};
    const elements = {'forgot-form':form, 'forgot-status':{textContent:''}, 'recovery-email':{value:'person@example.test'}};
    const context = {URL, encodeURIComponent,
      document:{baseURI, getElementById:id=>elements[id]},
      window:{contentStore:{config:async()=>({}), request:async(path, options)=>{sent={path,options}}}},
    };
    vm.runInNewContext(source, context);
    await form.submit({preventDefault(){}});
    const endpoint = new URL(sent.path, 'https://demo.supabase.co');
    assert.equal(endpoint.pathname, '/auth/v1/recover');
    assert.equal(endpoint.searchParams.get('redirect_to'), baseURI+'pages/admin/accept.html');
    assert.equal(sent.options.method, 'POST');
    assert.deepEqual(JSON.parse(sent.options.body), {email:'person@example.test'});
    assert.equal(button.disabled, false);
  }
});

test('login keeps only safe same-site destinations', async () => {
  const location = {href:root + 'pages/materi/page-1/index.html', search:''};
  const context = {
    URL, URLSearchParams, location, window:{},
    document:{querySelector:()=>({href:root})},
    localStorage:{getItem:()=>null,setItem(){},removeItem(){}},
    fetch:async()=>({ok:true,json:async()=>({url:'https://demo.supabase.co',publishableKey:'public'})}),
  };
  vm.runInNewContext(onlineSource, context);
  const store = context.window.contentStore;
  await store.ready;
  const login = new URL(store.loginUrl(location.href));
  assert.equal(login.pathname, '/brainacademy-materi-utbk/pages/login/index.html');
  assert.equal(login.searchParams.get('next'), 'pages/materi/page-1/index.html');
  location.search = '?next=pages%2Fmateri%2Fpage-1%2Findex.html%23bagian-2';
  assert.equal(store.postLoginDestination(), root + 'pages/materi/page-1/index.html#bagian-2');
  location.search = '?next=https%3A%2F%2Fevil.test%2F';
  assert.equal(store.postLoginDestination(), root + 'index.html');
  location.search = '?next=pages%2Fadmin%2F..%2F..%2Fsecret';
  assert.equal(store.postLoginDestination(), root + 'index.html');
});

async function submitLogin(roleStatus, destination) {
  const button = {disabled:false};
  const form = {querySelector:()=>button, addEventListener(_type, handler){this.submit=handler}};
  const elements = {
    'login-form':form, 'login-status':{textContent:''},
    'login-email':{value:'person@example.test'}, 'login-password':{value:'password'},
    'forgot-link':{hidden:false},
  };
  const location = {replace(url){this.redirect=url}};
  const context = {
    window:{addEventListener(){},accountDefaults,contentStore:{
      postLoginDestination:()=>destination,
      config:async()=>({url:'https://demo.supabase.co'}),
      editor:async()=>null,
      login:async()=>({editorStatus:roleStatus}),
    }},
    document:{getElementById:id=>elements[id],baseURI:root},
    location, URL, fetch:async()=>{throw new Error('Local API should not be called')},
  };
  vm.runInNewContext(loginSource, context);
  await form.submit({preventDefault(){}});
  return location.redirect;
}

test('successful login returns to the requested page', async () => {
  assert.equal(await submitLogin('active', root + 'pages/materi/page-1/index.html'), root + 'pages/materi/page-1/index.html');
  const pending = new URL(await submitLogin('pending', root + 'pages/contoh-soal/page-2/index.html'));
  assert.equal(pending.pathname, '/brainacademy-materi-utbk/pages/admin/activate.html');
  assert.equal(pending.searchParams.get('next'), 'pages/contoh-soal/page-2/index.html');
});

function profileFor(role, accounts=[]) {
  const elements = new Map(), requests=[];
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      hidden:true, textContent:'', innerHTML:'', value:'', required:false, options:[],
      addEventListener(_type,handler){this.handler=handler}, setAttribute(){},
      classList:{add(){},remove(){},toggle(){}},
      querySelector(){return element('child:' + id)},
    });
    return elements.get(id);
  };
  const location = {href:root + 'pages/admin/profile.html', replace(url){this.redirect=url}};
  const context = {
    window:{addEventListener(){},accountDefaults,contentStore:{
      config:async()=>({url:'https://demo.supabase.co'}),
      editor:async()=>({email:'person@example.test',fullName:'Nama Pengguna',editorRole:role,editorStatus:'active'}),
      accessToken:async()=>'token',
      request:async(_path,options)=>{const input=JSON.parse(options.body);requests.push(input);return input.action==='reset'?{temporaryPassword:accountDefaults.user}:{admins:accounts}},
    }},
    document:{getElementById:element,querySelector:()=>element('confirm'),addEventListener(){},baseURI:root},
    location, URL, FormData, setTimeout, clearTimeout, confirm:()=>true,
  };
  vm.runInNewContext(profileSource, context);
  return vm.runInNewContext('boot()', context).then(() => ({element,location,requests}));
}

test('profile exposes controls according to role', async () => {
  const user = await profileFor('user');
  assert.equal(user.element('email-card').hidden, true);
  assert.equal(user.element('account-management-panel').hidden, true);
  assert.equal(user.element('profile-editor-link').hidden, true);
  assert.equal(user.element('profile-roles-link').hidden, true);
  assert.equal(user.element('profile-email').textContent, 'person@example.test');

  const teacher = await profileFor('teacher');
  assert.equal(teacher.element('account-management-panel').hidden, false);
  assert.equal(teacher.element('new-account-role').innerHTML.includes('value="user"'), true);
  assert.equal(teacher.element('new-account-role').innerHTML.includes('value="admin"'), false);
  assert.equal(teacher.element('profile-editor-link').hidden, true);

  const admin = await profileFor('admin');
  assert.equal(admin.element('profile-editor-link').hidden, false);
  assert.equal(admin.element('profile-roles-link').hidden, true);

  const superadmin = await profileFor('superadmin');
  assert.equal(superadmin.element('profile-editor-link').hidden, false);
  assert.equal(superadmin.element('profile-roles-link').hidden, false);
  assert.equal(superadmin.element('account-management-panel').hidden, true);
});

function rolesFor(role, fixtures={}) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      hidden:true, textContent:'', innerHTML:'', value:'', disabled:false,
      addEventListener(_type, handler){this.handler=handler},
      querySelector(){return element('child:' + id)},
      scrollIntoView(){}, focus(){}, setAttribute(){},
      classList:{add(){},remove(){}},
    });
    return elements.get(id);
  };
  const requests = [];
  let accounts=[{id:'a'.repeat(36),email:'owner@example.test',role:'superadmin',status:'active'},
    {id:'b'.repeat(36),email:'learner@example.test',role:'user',status:'active',full_name:'Learner'}];
  const context = {
    window:{addEventListener(){},accountDefaults,contentStore:{
      config:async()=>({url:'https://demo.supabase.co'}),
      editor:async()=>({editorRole:role,editorStatus:'active'}),
      accessToken:async()=>'token',
      request:async(_path,options)=>{
        const input=JSON.parse(options.body);requests.push(input);
        if(input.action==='recoverable')return {accounts:fixtures.recoverable||[]};
        if(input.action==='recover')return {id:input.id,email:fixtures.recoverable.find(item=>item.id===input.id).email,role:input.role,temporaryPassword:accountDefaults[input.role]};
        if(input.action==='reset')return {temporaryPassword:'TEMP-ONLY-ONCE'};
        if(input.action==='remove')accounts=accounts.filter(item=>item.id!==input.id);
        return {admins:accounts};
      },
    }},
    document:{getElementById:element,querySelector:()=>element('create-name-input'),baseURI:root},
    location:{href:root+'pages/admin/roles.html',replace(){}},
    URL,FormData:class{constructor(form){return Object.entries(form.values||{})}},confirm:()=>true,fetch:async()=>{throw new Error('Local API should not be called')},
  };
  vm.runInNewContext(rolesSource,context);
  return {context,element,requests};
}

test('role management is superadmin-only and shows reset password once', async () => {
  const user=rolesFor('user');
  await vm.runInNewContext('boot()',user.context);
  assert.equal(user.element('roles-note').hidden,false);
  assert.equal(user.requests.length,0);

  const admin=rolesFor('superadmin');
  await vm.runInNewContext('boot()',admin.context);
  assert.equal(admin.element('roles-panel').hidden,false);
  assert.match(admin.element('roles-list').innerHTML,/learner@example\.test/);
  assert.doesNotMatch(admin.element('roles-list').innerHTML,/TEMP-ONLY-ONCE/);
  const rowStatus={textContent:'Aktif',classList:{add(){},remove(){}}};
  const card={querySelector:selector=>selector==='.role-card__status'?rowStatus:null};
  const button={dataset:{action:'reset',id:'b'.repeat(36),email:'learner@example.test'},disabled:false,closest:()=>card};
  await admin.element('roles-list').handler({target:{closest:()=>button}});
  assert.equal(admin.element('reset-password').textContent,'TEMP-ONLY-ONCE');
  assert.equal(admin.element('reset-result').hidden,false);
  assert.equal(rowStatus.textContent,'Menunggu ganti sandi');
  assert.equal(admin.requests.at(-1).action,'reset');

  const removeButton={dataset:{action:'remove',id:'b'.repeat(36),email:'learner@example.test'},disabled:false,closest:()=>card};
  await admin.element('roles-list').handler({target:{closest:()=>removeButton}});
  assert.equal(admin.requests.at(-1).action,'remove');
  assert.doesNotMatch(admin.element('roles-list').innerHTML,/learner@example\.test/);
  assert.equal(admin.element('account-count').textContent,1);
});


test('profile reset is available to teacher admins and admins, and shows the default with pending status',async()=>{
  const account={id:'00000000-0000-4000-8000-000000000002',email:'learner@example.test',role:'user',status:'active'};
  for(const role of ['teacher_admin','admin']){
    const profile=await profileFor(role,[account]);
    assert.match(profile.element('admin-list').innerHTML,/data-action="reset"/);
    const button={dataset:{action:'reset',id:account.id,email:account.email},disabled:false};
    await profile.element('admin-list').handler({target:{closest:()=>button}});
    assert.equal(profile.requests.at(-1).action,'reset');
    assert.equal(profile.element('manual-reset-password').textContent,accountDefaults.user);
    assert.equal(profile.element('manual-reset-result').hidden,false);
    assert.match(profile.element('admin-list').innerHTML,/Menunggu ganti sandi/);
    profile.element('dismiss-manual-reset').handler();
    assert.equal(profile.element('manual-reset-result').hidden,true);
    assert.equal(profile.element('manual-reset-password').textContent,'');
  }
  const teacher=await profileFor('teacher',[account]);
  assert.doesNotMatch(teacher.element('admin-list').innerHTML,/data-action="reset"/);
  const before=teacher.requests.length;
  await teacher.element('admin-list').handler({target:{closest:()=>({dataset:{action:'reset',id:account.id,email:account.email}})}});
  assert.equal(teacher.requests.length,before);
});


test('superadmin recovery form loads orphan accounts on demand and displays pending restored account',async()=>{
  const account={id:'00000000-0000-4000-8000-000000000040',email:'former@example.test',created_at:'2026-01-01T00:00:00Z'};
  const ui=rolesFor('superadmin',{recoverable:[account]});
  await vm.runInNewContext('boot()',ui.context);
  assert.equal(ui.requests.some(input=>input.action==='recoverable'),false);
  ui.element('recover-role').value='user';
  await ui.element('show-recover').handler();
  assert.match(ui.element('recover-id').innerHTML,/former@example.test/);
  assert.match(ui.element('recover-owner').innerHTML,/owner@example.test/);
  assert.equal(ui.element('recover-default-password').textContent,accountDefaults.user);
  assert.equal(ui.element('recover-name').required,true);
  const form={values:{id:account.id,role:'user',fullName:'Former User',createdBy:'a'.repeat(36)},reset(){}};
  await ui.element('recover-account-form').handler({preventDefault(){},currentTarget:form});
  assert.equal(ui.requests.at(-1).action,'recover');
  assert.equal(ui.element('reset-password').textContent,accountDefaults.user);
  assert.equal(ui.element('recover-account-panel').hidden,true);
  assert.match(ui.element('roles-list').innerHTML,/Former User/);
  assert.match(ui.element('roles-list').innerHTML,/Menunggu ganti sandi/);
});

test('login has password manager semantics and profile credentials are absent until explicitly opened',async()=>{
  const loginHtml=await readFile(new URL('../pages/login/index.html',import.meta.url),'utf8');
  assert.match(loginHtml,/<form[^>]*id="login-form"[^>]*method="post"/);
  assert.match(loginHtml,/<input[^>]*name="username"[^>]*autocomplete="username"/);
  assert.match(loginHtml,/<input[^>]*name="password"[^>]*autocomplete="current-password"/);
  const html=await readFile(new URL('../pages/admin/profile.html',import.meta.url),'utf8');
  for(const kind of ['email','password']){
    assert.match(html,new RegExp('<form[^>]*id="'+kind+'-form"[^>]*hidden></form>'));
    assert.match(html,new RegExp('<template id="'+kind+'-fields">'));
  }
});
