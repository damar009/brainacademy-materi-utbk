(function () {
  const base = document.querySelector('base')?.href || location.href;
  const root = new URL('./', base);
  const catalog = globalThis.learningCatalog;
  const destinationPattern = /^(?:index\.html|pages\/(?:pu\/)?(?:materi|contoh-soal|latihan-soal)(?:\/page-[1-9][0-9]{0,8})?\/index\.html|pages\/belajar\/index\.html|pages\/admin\/(?:index|profile|roles)\.html)$/;
  function safeDestination(value) {
    if (!value) return null;
    try {
      const target = new URL(value, root);
      if (target.origin !== root.origin || !target.pathname.startsWith(root.pathname)) return null;
      const path = target.pathname.slice(root.pathname.length);
      return destinationPattern.test(path) ? path + target.search + target.hash : null;
    } catch { return null }
  }
  function loginUrl(next = location.href) {
    const url = new URL('pages/login/index.html', root);
    const destination = safeDestination(next);
    if (destination) url.searchParams.set('next', destination);
    return url.href;
  }
  function postLoginDestination() {
    return new URL(safeDestination(new URLSearchParams(location.search).get('next')) || 'index.html', root).href;
  }
  const sessionKey = 'nalar_supabase_session';
  let configPromise;
  const config = () => configPromise ??= fetch(new URL('assets/supabase-config.json', base), {cache:'no-store'})
    .then(response => response.ok ? response.json() : null)
    .then(value => value && /^https:\/\/[^/]+\.supabase\.co\/?$/.test(value.url || '') && value.publishableKey ? {
      url:value.url.replace(/\/$/, ''), key:value.publishableKey
    } : null);
  const stored = () => { try { return JSON.parse(localStorage.getItem(sessionKey) || 'null') } catch { return null } };
  const remember = session => session ? localStorage.setItem(sessionKey, JSON.stringify(session)) : localStorage.removeItem(sessionKey);
  async function request(path, {method='GET', body, token, headers={}}={}) {
    const settings = await config();
    if (!settings) throw new Error('Supabase belum dikonfigurasi. Isi assets/supabase-config.json.');
    const response = await fetch(settings.url + path, {method, headers:{apikey:settings.key, ...(token ? {Authorization:`Bearer ${token}`} : {}), ...headers}, body});
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.msg || data?.error_description || data?.message || data?.error || `HTTP ${response.status}`);
    return data;
  }
  async function accessToken() {
    let session = stored();
    if (!session) return null;
    if (Date.now() < session.expires_at * 1000 - 60000) return session.access_token;
    try {
      session = await request('/auth/v1/token?grant_type=refresh_token', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({refresh_token:session.refresh_token})});
      remember({...session, expires_at:Math.floor(Date.now()/1000)+session.expires_in});
      return session.access_token;
    } catch { remember(null); return null }
  }
  const localPage = async id => {
    const response = await fetch(new URL(`pages/${id}/file.json`, base), {cache:'no-store'});
    if (!response.ok) { if(response.status===404) { const fallback=catalog.starter(id, id.endsWith('/pengenalan')?await localPage('beranda'):{}); if(fallback)return fallback; } throw new Error(`Konten ${id} tidak ditemukan.`); }
    return response.json();
  };
  async function page(id) {
    id=catalog.canonicalId(id);
    if (id!=='beranda' && !catalog.parse(id)) throw new Error('Halaman tidak valid.');
    if (await config()) {
      const publicPage = id==='beranda' || !catalog.parse(id)?.slot;
      const token = publicPage ? null : await accessToken();
      if (!publicPage && !token) throw new Error('Masuk untuk mengakses materi.');
      let rows = await request(`/rest/v1/pages?id=eq.${encodeURIComponent(id)}&select=content,deleted_at`, {token});
      if(!rows.length&&id.startsWith('pu/'))rows=await request(`/rest/v1/pages?id=eq.${encodeURIComponent(catalog.legacyId(id))}&select=content,deleted_at`,{token});
      if (rows.length && rows[0].deleted_at) throw new Error('Halaman sudah dipindahkan ke Sampah.');
      if (rows.length) return catalog.cleanContent(rows[0].content);
      const fallback=catalog.starter(id,id.endsWith('/pengenalan')?await page('beranda'):{});
      if(fallback)return fallback;
      throw new Error('Konten belum tersedia di Supabase.');
    }
    return catalog.cleanContent(await localPage(id));
  }
  async function summaries(section, subtest='pu') {
    if (!catalog.categories.includes(section) || !catalog.get(subtest)) throw new Error('Kategori atau subtes tidak valid.');
    let rows;
    if (await config()) rows=await request(`/rest/v1/rpc/page_summaries?section_id=${section}&subtest_id=${subtest}`);
    else {
      const response=await fetch(new URL(`api/summaries?section=${section}&subtest=${subtest}`,root),{cache:'no-store'});
      if(!response.ok)throw new Error('Daftar konten belum dapat dimuat.');
      rows=await response.json();
    }
    rows=rows.map(row=>({...row,id:catalog.canonicalId(row.id)}));
    if(section==='materi') {
      const id=catalog.pageId(subtest,section,'pengenalan');
      if(!rows.some(item=>item.id===id))rows.unshift({id,title:'Pengenalan Subtes '+catalog.get(subtest).title,description:catalog.get(subtest).description});
    }
    return rows.sort((a,b)=>a.id.endsWith('/pengenalan')?-1:b.id.endsWith('/pengenalan')?1:Number(a.id.match(/page-(\d+)$/)?.[1]||0)-Number(b.id.match(/page-(\d+)$/)?.[1]||0));
  }
  async function editor() {
    const token = await accessToken();
    if (!token) return null;
    const user = await request('/auth/v1/user', {token});
    const rows = await request(`/rest/v1/editors?user_id=eq.${encodeURIComponent(user.id)}&select=user_id,role,status,full_name`, {token});
    return rows.length ? {...user, editorRole:rows[0].role, editorStatus:rows[0].status, fullName:rows[0].full_name} : null;
  }
  const navigationColumns={'materi':'materi','contoh-soal':'contoh_soal','latihan-soal':'latihan_soal'};
  async function navigation(subtest='pu', visibility) {
    if (!catalog.get(subtest)) throw new Error('Subtes tidak valid.');
    const saving=visibility!==undefined;
    if (saving && !catalog.validNavigation(visibility)) throw new Error('Pengaturan navigasi tidak valid.');
    let token;
    if (saving && await config()) {
      const account=await editor();
      if (!account || account.editorStatus!=='active' || !['superadmin','admin'].includes(account.editorRole)) throw new Error('Hanya admin dan superadmin yang dapat mengatur navigasi.');
      token=await accessToken();
    }
    if (!await config()) {
      const response=await fetch(new URL(`api/navigation/${subtest}`,root),{cache:'no-store',credentials:'same-origin',...(saving?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(visibility)}:{})});
      const body=await response.json();
      if (!response.ok) throw new Error(body.error || 'Pengaturan navigasi belum dapat dimuat.');
      return catalog.navigationVisibility(body);
    }
    try {
      if (saving) {
        const row={subtest,...Object.fromEntries(catalog.categories.map(category=>[navigationColumns[category],visibility[category]]))};
        await request('/rest/v1/subtest_navigation?on_conflict=subtest',{method:'POST',token,headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row)});
        return catalog.navigationVisibility(visibility);
      }
      const rows=await request(`/rest/v1/subtest_navigation?subtest=eq.${subtest}&select=materi,contoh_soal,latihan_soal`);
      return catalog.navigationVisibility(Object.fromEntries(catalog.categories.map(category=>[category,rows[0]?.[navigationColumns[category]]])));
    } catch(error) {
      if (/could not find.*subtest_navigation|relation.*subtest_navigation.*does not exist/i.test(error.message)) throw new Error('Pengaturan navigasi belum tersedia. Jalankan supabase/upgrade-navigation-visibility.sql di Supabase terlebih dahulu.');
      throw error;
    }
  }
  async function login(email, password) {
    const session = await request('/auth/v1/token?grant_type=password', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email,password})});
    remember({...session, expires_at:Math.floor(Date.now()/1000)+session.expires_in});
    try { const user=await editor();if (!user) throw new Error('Email ini belum didaftarkan untuk mengakses laman.');return user; }
    catch (error) { remember(null); throw error }
  }
  async function acceptInvite(fragment, password) {
    const params = new URLSearchParams(fragment.replace(/^#/, ''));
    const access = params.get('access_token');
    const refresh = params.get('refresh_token');
    const expires = Number(params.get('expires_in')) || 3600;
    if (!access || !refresh) throw new Error('Tautan undangan tidak valid atau sudah kedaluwarsa. Minta undangan baru.');
    remember({access_token:access, refresh_token:refresh, expires_at:Math.floor(Date.now()/1000)+expires});
    try {
      if (!await editor()) throw new Error('Akun ini belum diberi akses editor.');
      await request('/auth/v1/user', {method:'PUT', token:access, headers:{'Content-Type':'application/json'}, body:JSON.stringify({password})});
    } catch (error) { remember(null); throw error }
  }
  async function save(id, content) {
    id=catalog.canonicalId(id);
    const token = await accessToken();
    if (!token) throw new Error('Sesi habis. Masuk kembali.');
    const account = await editor();
    if (!account || account.editorStatus !== 'active' || !['superadmin','admin','teacher_admin'].includes(account.editorRole)) throw new Error('Peran ini tidak dapat mengelola konten.');
    await request('/rest/v1/pages?on_conflict=id', {method:'POST', token, headers:{'Content-Type':'application/json', Prefer:'resolution=merge-duplicates,return=minimal'}, body:JSON.stringify({id,content:catalog.cleanContent(content)})});
  }
  async function trash(category, subtest='pu') {
    if (!catalog.categories.includes(category) || !catalog.get(subtest)) throw new Error('Kategori atau subtes tidak valid.');
    if (!await config()) {
      const response = await fetch(new URL(`api/trash?section=${category}&subtest=${subtest}`,root),{credentials:'same-origin',cache:'no-store'});
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Sampah halaman tidak dapat dimuat.');
      return body;
    }
    const token = await accessToken();
    const account = token ? await editor() : null;
    if (!account || account.editorStatus !== 'active' || !['superadmin','admin','teacher_admin'].includes(account.editorRole)) throw new Error('Akun ini tidak dapat mengelola Sampah halaman.');
    const prefix = catalog.pageId(subtest,category)+'/page-';
    return request(`/rest/v1/pages?deleted_at=not.is.null&id=like.${prefix}*&select=id,title:content->>title,deleted_at&order=deleted_at.desc`,{token});
  }
  async function archivePage(id, restore=false) {
    id=catalog.canonicalId(id);
    if (!catalog.canRemovePage(id)) throw new Error('Halaman sistem tidak dapat dihapus atau dipulihkan.');
    const token = await accessToken();
    const account = token ? await editor() : null;
    if (!account || account.editorStatus !== 'active' || !['superadmin','admin','teacher_admin'].includes(account.editorRole)) throw new Error('Akun ini tidak dapat menghapus atau memulihkan halaman.');
    const rows = await request(`/rest/v1/pages?id=eq.${encodeURIComponent(id)}&deleted_at=${restore?'not.is.null':'is.null'}&select=id`, {
      method:'PATCH',token,headers:{'Content-Type':'application/json',Prefer:'return=representation'},
      body:JSON.stringify({deleted_at:restore?null:new Date().toISOString()}),
    });
    if (!rows.length) throw new Error('Halaman tidak ditemukan atau statusnya sudah berubah. Muat ulang daftar.');
  }
  async function purge(id) {
    id=catalog.canonicalId(id);
    if (!catalog.canRemovePage(id)) throw new Error('Halaman sistem tidak dapat dihapus permanen.');
    const token = await accessToken();
    const account = token ? await editor() : null;
    if (!account || account.editorStatus !== 'active' || !['superadmin','admin','teacher_admin'].includes(account.editorRole)) throw new Error('Akun ini tidak dapat menghapus halaman permanen.');
    await request('/rest/v1/rpc/purge_page', {method:'POST',token,headers:{'Content-Type':'application/json'},body:JSON.stringify({page_id:id})});
  }
  async function upload(id, file) {
    id=catalog.canonicalId(id);
    const token = await accessToken();
    if (!token) throw new Error('Sesi habis. Masuk kembali.');
    const account = await editor();
    if (!account || account.editorStatus !== 'active' || !['superadmin','admin','teacher_admin'].includes(account.editorRole)) throw new Error('Peran ini tidak dapat mengunggah gambar.');
    const settings = await config();
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/webp' ? 'webp' : null;
    if (!ext) throw new Error('Gunakan gambar PNG, JPG, atau WebP.');
    const name = `${id}/${crypto.randomUUID()}.${ext}`;
    const response = await fetch(`${settings.url}/storage/v1/object/materi-images/${name}`, {method:'POST', headers:{apikey:settings.key, Authorization:`Bearer ${token}`, 'Content-Type':file.type, 'x-upsert':'false'}, body:file});
    if (!response.ok) {const result=await response.json().catch(()=>({}));throw new Error(result.message || result.error || 'Unggah gagal.');}
    return `${settings.url}/storage/v1/object/public/materi-images/${name}`;
  }
  function imageUrl(src) {
    src=catalog.staticPath(src);
    if (/^pages\/[a-z0-9/-]+\/images\/[a-z0-9-]+\.(png|jpg|webp)$/.test(src)) return src;
    // The configured Storage URL is the only accepted remote image origin.
    return settingsValue && src.startsWith(`${settingsValue.url}/storage/v1/object/public/materi-images/`) && /^https:\/\/[^"'<>\s]+\.(png|jpg|webp)$/.test(src) ? src : '';
  }
  let settingsValue = null;
  const ready = config().then(value => (settingsValue=value, value));
  async function logout() {
    const token=await accessToken();
    if(token) await request('/auth/v1/logout', {method:'POST', token}).catch(()=>{});
    remember(null);
  }
  window.contentStore = {ready, config, page, summaries, editor, navigation, login, loginUrl, postLoginDestination, acceptInvite, save, trash, remove:id=>archivePage(id), restore:id=>archivePage(id,true), purge, upload, imageUrl, logout, accessToken, request};
})();
