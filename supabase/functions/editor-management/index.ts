import { createClient } from 'npm:@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL')!;
const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default
  || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!url || !secret) throw new Error('Supabase function secrets are unavailable.');

const admin = createClient(url, secret, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const siteOrigin = 'https://damar009.github.io';
const allowedOrigin = (origin: string | null) => origin === siteOrigin
  || /^http:\/\/localhost(?::\d+)?$/.test(origin || '');

function response(body: unknown, status = 200, origin = siteOrigin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    },
  });
}

async function findUser(email: string) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find(user => user.email?.toLowerCase() === email);
    if (user) return user;
    if (data.users.length < 1000) return null;
  }
}

const rank: Record<string, number> = {superadmin: 5, admin: 4, teacher_admin: 3, teacher: 2, user: 1};
const initialPasswords: Record<string, string> = {
  user: 'user123456', teacher: 'teacher123', teacher_admin: 'teacher_admin123', admin: 'admin123',
};

async function visibleMemberships(viewerRole: string, viewerId: string) {
  const { data: memberships, error } = await admin.from('editors')
    .select('user_id,role,status,full_name,created_by').order('role', { ascending: false });
  if (error) throw error;
  const rows = memberships || [];
  if (viewerRole === 'superadmin') return rows;
  if (viewerRole === 'admin') return rows.filter(m => (rank[m.role] || 0) < rank.admin);
  const teachers = new Set(rows.filter(m => m.role === 'teacher' && m.created_by === viewerId).map(m => m.user_id));
  return rows.filter(m => {
    if (viewerRole === 'teacher') return m.role === 'user' && m.created_by === viewerId;
    if (viewerRole === 'teacher_admin') return (m.role === 'teacher' || m.role === 'user')
      && (m.created_by === viewerId || m.role === 'user' && teachers.has(m.created_by));
    return false;
  });
}

async function listEditors(viewerRole: string, viewerId: string) {
  const memberships = await visibleMemberships(viewerRole, viewerId);
  return await Promise.all(memberships.map(async membership => {
    const { data, error: userError } = await admin.auth.admin.getUserById(membership.user_id);
    if (userError) throw userError;
    return { id: membership.user_id, email: data.user.email, role: membership.role, status: membership.status, full_name: membership.full_name, created_at: data.user.created_at };
  }));
}

async function listRecoverableAccounts() {
  const { data: memberships, error } = await admin.from('editors').select('user_id').order('user_id');
  if (error) throw error;
  const members = new Set((memberships || []).map(item => item.user_id));
  const accounts = [];
  for (let page = 1; ; page++) {
    const { data, error: usersError } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (usersError) throw usersError;
    for (const user of data.users) {
      if (user.email && !members.has(user.id) && !('deleted_at' in user && user.deleted_at))
        accounts.push({ id: user.id, email: user.email, created_at: user.created_at });
    }
    if (data.users.length < 1000) return accounts;
  }
}

Deno.serve(async request => {
  const origin = request.headers.get('Origin');
  if (origin && !allowedOrigin(origin)) return response({ error: 'Origin tidak diizinkan.' }, 403, siteOrigin);
  const corsOrigin = origin || siteOrigin;
  if (request.method === 'OPTIONS') return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      Vary: 'Origin',
    },
  });
  if (request.method !== 'POST') return response({ error: 'Metode tidak diizinkan.' }, 405, corsOrigin);

  try {
    const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return response({ error: 'Masuk terlebih dahulu.' }, 401, corsOrigin);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return response({ error: 'Sesi tidak valid. Masuk kembali.' }, 401, corsOrigin);
    const input = await request.json();
    const { data: membership, error: roleError } = await admin.from('editors')
      .select('role,status').eq('user_id', auth.user.id).single();

    if (input?.action === 'activate') {
      if (roleError || !membership || !rank[membership.role] || membership.role === 'superadmin' || membership.status !== 'pending')
        return response({ error: 'Akun ini tidak menunggu aktivasi.' }, 403, corsOrigin);
      const password = String(input.password || '');
      if (password.length < 10) return response({ error: 'Sandi baru minimal 10 karakter.' }, 400, corsOrigin);
      if (password === initialPasswords[membership.role]) return response({ error: 'Gunakan sandi pribadi yang berbeda dari sandi awal.' }, 400, corsOrigin);
      const { error: passwordError } = await admin.auth.admin.updateUserById(auth.user.id, { password });
      if (passwordError) throw passwordError;
      const { data, error } = await admin.from('editors').update({ status: 'active' })
        .eq('user_id', auth.user.id).eq('status', 'pending').select('user_id');
      if (error) throw error;
      if (!data?.length) return response({ error: 'Aktivasi akun tidak ditemukan.' }, 409, corsOrigin);
      return response({ ok: true }, 200, corsOrigin);
    }

    if (roleError || !membership || membership.status !== 'active' || (rank[membership.role] || 0) < 2)
      return response({ error: 'Akun ini tidak dapat mengelola pengguna.' }, 403, corsOrigin);
    if (input?.action === 'list') return response({ admins: await listEditors(membership.role, auth.user.id) }, 200, corsOrigin);

    if (input?.action === 'recoverable' || input?.action === 'recover') {
      if (membership.role !== 'superadmin')
        return response({ error: 'Hanya superadmin yang dapat memulihkan akun.' }, 403, corsOrigin);
      if (input.action === 'recoverable')
        return response({ accounts: await listRecoverableAccounts() }, 200, corsOrigin);
      const id = String(input.id || '');
      const role = String(input.role || '');
      if (!/^[0-9a-f-]{36}$/i.test(id) || id === auth.user.id || !Object.hasOwn(initialPasswords, role))
        return response({ error: 'Akun atau role pemulihan tidak valid.' }, 400, corsOrigin);
      const fullName = typeof input.fullName === 'string' ? input.fullName.trim().replace(/\s+/g, ' ') : '';
      if (fullName.length > 120 || role === 'user' && fullName.length < 2)
        return response({ error: 'Nama lengkap user wajib diisi (2–120 karakter).' }, 400, corsOrigin);
      const { data: existing, error: membershipError } = await admin.from('editors')
        .select('user_id').eq('user_id', id).maybeSingle();
      if (membershipError) throw membershipError;
      if (existing) return response({ error: 'Akun sudah memiliki role. Gunakan pengelolaan akun yang tersedia.' }, 409, corsOrigin);
      const { data: target, error: userError } = await admin.auth.admin.getUserById(id);
      if (userError || !target.user?.email || 'deleted_at' in target.user && target.user.deleted_at)
        return response({ error: 'Akun Auth tidak tersedia untuk dipulihkan.' }, 404, corsOrigin);
      const createdBy = String(input.createdBy || auth.user.id);
      const manager = createdBy === auth.user.id ? { data: membership, error: null }
        : await admin.from('editors').select('role,status').eq('user_id', createdBy).maybeSingle();
      if (manager.error) throw manager.error;
      if (!manager.data || manager.data.status !== 'active' || !(rank[manager.data.role] > rank[role]))
        return response({ error: 'Pengelola harus akun aktif dengan role di atas akun yang dipulihkan.' }, 400, corsOrigin);
      const { error: insertError } = await admin.from('editors').insert({
        user_id: id, role, status: 'pending', full_name: fullName || null, created_by: createdBy,
      });
      if (insertError) {
        if (insertError.code === '23505') return response({ error: 'Akun sudah dipulihkan. Muat ulang daftar akun.' }, 409, corsOrigin);
        throw insertError;
      }
      const temporaryPassword = initialPasswords[role];
      const { error: passwordError } = await admin.auth.admin.updateUserById(id, { password: temporaryPassword });
      if (passwordError) {
        const { error: rollbackError } = await admin.from('editors').delete()
          .eq('user_id', id).eq('status', 'pending').eq('created_by', createdBy);
        if (rollbackError) throw new Error('Pemulihan belum selesai. Akun tetap menunggu ganti sandi; periksa data akses sebelum mencoba lagi.');
        throw passwordError;
      }
      return response({ id, email: target.user.email, role, temporaryPassword }, 200, corsOrigin);
    }

    if (input?.action === 'create') {
      const role = String(input.role || 'admin');
      if (!rank[role] || rank[role] >= rank[membership.role])
        return response({ error: 'Peran yang dipilih harus berada di bawah peran Anda.' }, 403, corsOrigin);
      const email = String(input.email || '').trim().toLowerCase();
      const fullName = typeof input.fullName === 'string' ? input.fullName.trim().replace(/\s+/g, ' ') : '';
      if (role === 'user' && (fullName.length < 2 || fullName.length > 120))
        return response({ error: 'Nama lengkap user wajib diisi (2–120 karakter).' }, 400, corsOrigin);
      const password = initialPasswords[role];
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
        return response({ error: 'Alamat email tidak valid.' }, 400, corsOrigin);
      const existing = await findUser(email);
      if (existing) return response({ error: 'Email ini sudah ada di Supabase Auth. Gunakan email lain atau minta superadmin memulihkan akun.' }, 409, corsOrigin);
      const created = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
      });
      if (created?.error) throw created.error;
      const userId = created.data.user?.id;
      if (!userId) throw new Error('Akun admin gagal dibuat.');
      const { error: membershipError } = await admin.from('editors').insert({
        user_id: userId, role, status: 'pending', full_name: fullName || null, created_by: auth.user.id,
      });
      if (membershipError) {
        await admin.auth.admin.deleteUser(userId);
        throw membershipError;
      }
      return response({ admins: await listEditors(membership.role, auth.user.id) }, 200, corsOrigin);
    }

    if (input?.action === 'change-role') {
      if (membership.role !== 'superadmin')
        return response({ error: 'Hanya superadmin yang dapat mengubah role akun lain.' }, 403, corsOrigin);
      const id = String(input.id || '');
      if (!/^[0-9a-f-]{36}$/i.test(id) || id === auth.user.id)
        return response({ error: 'Akun tidak valid untuk tindakan ini.' }, 400, corsOrigin);
      const { data: target, error: lookupError } = await admin.from('editors')
        .select('role,status').eq('user_id', id).maybeSingle();
      if (lookupError) throw lookupError;
      if (!target || target.role === 'superadmin')
        return response({ error: 'Akun ini tidak dapat diubah.' }, 403, corsOrigin);
      const role = String(input.role || '');
      if (!rank[role] || role === 'superadmin')
        return response({ error: 'Role tidak valid.' }, 400, corsOrigin);
      const fullName = typeof input.fullName === 'string' ? input.fullName.trim().replace(/\s+/g, ' ') : '';
      if (role === 'user' && (fullName.length < 2 || fullName.length > 120))
        return response({ error: 'Nama lengkap user wajib diisi (2–120 karakter).' }, 400, corsOrigin);
      const { error } = await admin.from('editors').update({ role, full_name: fullName || null })
        .eq('user_id', id).neq('role', 'superadmin');
      if (error) throw error;
      return response({ admins: await listEditors('superadmin', auth.user.id) }, 200, corsOrigin);
    }

    if (input?.action === 'reset') {
      if ((rank[membership.role] || 0) < rank.teacher_admin)
        return response({ error: 'Hanya teacher admin, admin, dan superadmin yang dapat mereset sandi akun lain.' }, 403, corsOrigin);
      const id = String(input.id || '');
      if (!/^[0-9a-f-]{36}$/i.test(id) || id === auth.user.id)
        return response({ error: 'Akun tidak valid untuk tindakan ini.' }, 400, corsOrigin);
      const { data: target, error: lookupError } = await admin.from('editors')
        .select('role,status').eq('user_id', id).maybeSingle();
      if (lookupError) throw lookupError;
      const visible = await visibleMemberships(membership.role, auth.user.id);
      if (!target || !initialPasswords[target.role] || rank[target.role] >= rank[membership.role] || !visible.some(m => m.user_id === id))
        return response({ error: 'Akun ini tidak dapat direset oleh peran Anda.' }, 403, corsOrigin);
      const temporaryPassword = initialPasswords[target.role];
      const { error: statusError } = await admin.from('editors').update({ status: 'pending' })
        .eq('user_id', id).neq('role', 'superadmin');
      if (statusError) throw statusError;
      const { error: passwordError } = await admin.auth.admin.updateUserById(id, { password: temporaryPassword });
      if (passwordError) {
        await admin.from('editors').update({ status: target.status }).eq('user_id', id);
        throw passwordError;
      }
      return response({ temporaryPassword }, 200, corsOrigin);
    }

    if (input?.action === 'remove') {
      const id = String(input.id || '');
      if (!/^[0-9a-f-]{36}$/i.test(id) || id === auth.user.id)
        return response({ error: 'Akun tidak valid untuk tindakan ini.' }, 400, corsOrigin);
      const { data: target, error: lookupError } = await admin.from('editors')
        .select('role').eq('user_id', id).maybeSingle();
      if (lookupError) throw lookupError;
      const visible = await visibleMemberships(membership.role, auth.user.id);
      if (!target || (rank[target.role] || 0) >= rank[membership.role] || !visible.some(m => m.user_id === id))
        return response({ error: 'Akun ini tidak dapat dihapus oleh peran Anda.' }, 403, corsOrigin);
      // editors.user_id memiliki ON DELETE CASCADE ke auth.users.id.
      // created_by memakai ON DELETE SET NULL: akun bawahan tetap ada.
      // Hapus akun Auth agar email bisa dipakai lagi saat pendaftaran ulang.
      const { error: deleteError } = await admin.auth.admin.deleteUser(id, false);
      if (deleteError) {
        if (/storage|objects_owner|foreign key/i.test(deleteError.message))
          return response({ error: 'Akun belum dihapus karena masih memiliki berkas di Storage. Pindahkan kepemilikan berkas tersebut terlebih dahulu, lalu coba lagi.' }, 409, corsOrigin);
        throw deleteError;
      }
      return response({ admins: await listEditors(membership.role, auth.user.id) }, 200, corsOrigin);
    }
    return response({ error: 'Aksi tidak dikenal.' }, 400, corsOrigin);
  } catch (error) {
    console.error(error);
    return response({ error: error instanceof Error ? error.message : 'Pengelolaan editor gagal.' }, 500, corsOrigin);
  }
});
