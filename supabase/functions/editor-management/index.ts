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

async function listEditors() {
  const { data: memberships, error } = await admin.from('editors').select('user_id,role').order('role', { ascending: false });
  if (error) throw error;
  return await Promise.all((memberships || []).map(async membership => {
    const { data, error: userError } = await admin.auth.admin.getUserById(membership.user_id);
    if (userError) throw userError;
    return { id: membership.user_id, email: data.user.email, role: membership.role };
  }));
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
    if (!token) return response({ error: 'Masuk sebagai superadmin terlebih dahulu.' }, 401, corsOrigin);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return response({ error: 'Sesi tidak valid. Masuk kembali.' }, 401, corsOrigin);
    const { data: membership, error: roleError } = await admin.from('editors')
      .select('role').eq('user_id', auth.user.id).single();
    if (roleError || membership?.role !== 'superadmin')
      return response({ error: 'Hanya superadmin yang dapat mengelola editor.' }, 403, corsOrigin);

    const input = await request.json();
    if (input?.action === 'list') return response({ admins: await listEditors() }, 200, corsOrigin);

    if (input?.action === 'add') {
      const email = String(input.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
        return response({ error: 'Alamat email tidak valid.' }, 400, corsOrigin);
      let user = await findUser(email);
      let invited = false;
      let activationLink: string | null = null;
      const redirectTo = `${siteOrigin}/pu_testing/pages/admin/accept.html`;
      if (!user) {
        const invite = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
        if (!invite.error) {
          user = invite.data.user;
          invited = true;
        } else if (invite.error.status === 429
          || ['over_email_send_rate_limit', 'email_address_not_authorized'].includes(invite.error.code || '')) {
          // generateLink does not send email, so it works with the default mailer's limits.
          const link = await admin.auth.admin.generateLink({ type: 'invite', email, options: { redirectTo } });
          if (link.error) throw link.error;
          if (!link.data.user || !link.data.properties?.action_link) throw new Error('Tautan aktivasi gagal dibuat.');
          user = link.data.user;
          activationLink = link.data.properties.action_link;
        } else throw invite.error;
      } else if (!user.email_confirmed_at) {
        const link = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo } });
        if (link.error) throw link.error;
        if (!link.data.properties?.action_link) throw new Error('Tautan aktivasi gagal dibuat.');
        activationLink = link.data.properties.action_link;
      }
      if (!user) throw new Error('Akun editor tidak berhasil dibuat.');
      const { error } = await admin.from('editors').insert({ user_id: user.id, role: 'admin' });
      if (error) {
        if (error.code === '23505') {
          if (activationLink) return response({ invited: false, activationLink, admins: await listEditors() }, 200, corsOrigin);
          return response({ error: 'Akun ini sudah memiliki akses editor.' }, 409, corsOrigin);
        }
        throw error;
      }
      return response({ invited, activationLink, admins: await listEditors() }, 200, corsOrigin);
    }

    if (input?.action === 'remove') {
      const id = String(input.id || '');
      if (!/^[0-9a-f-]{36}$/i.test(id)) return response({ error: 'ID editor tidak valid.' }, 400, corsOrigin);
      const { data, error } = await admin.from('editors').delete()
        .eq('user_id', id).eq('role', 'admin').select('user_id');
      if (error) throw error;
      if (!data?.length) return response({ error: 'Akses editor tidak ditemukan.' }, 404, corsOrigin);
      return response({ admins: await listEditors() }, 200, corsOrigin);
    }
    return response({ error: 'Aksi tidak dikenal.' }, 400, corsOrigin);
  } catch (error) {
    console.error(error);
    return response({ error: error instanceof Error ? error.message : 'Pengelolaan editor gagal.' }, 500, corsOrigin);
  }
});
