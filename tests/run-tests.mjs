#!/usr/bin/env node
/* Testes do PostFlow sem rede: integração Supabase com cliente falso,
   estrutura da página, migration e ausência de segredos no repo. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log('ok -', name); };
const okAsync = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

// ---- cliente Supabase falso que registra chamadas
function fakeSupabase() {
  const calls = [];
  const rows = {
    clients: [{ id: 'c1', name: 'Piloto', segment: '', contact: '', phone: '', email: '', notes: '', status: 'Ativo', slug: 'piloto', capture_enabled: true }],
    social_accounts: [], post_orders: [], leads: [],
    profiles: [{ id: 'u1', email: 'gastroon@gmail.com', is_platform_admin: true }],
  };
  function builder(table) {
    const b = {
      _op: 'select', _row: null,
      select() { return b; }, order() { return b; }, in() { return b; },
      eq() { return b; },
      insert(row) { b._op = 'insert'; b._row = row; calls.push(['insert', table, row]); return b; },
      update(row) { b._op = 'update'; b._row = row; calls.push(['update', table, row]); return b; },
      delete() { b._op = 'delete'; calls.push(['delete', table]); return b; },
      single() {
        const base = { id: 'novo-id', created_at: '2026-12-13T00:00:00Z', ...b._row };
        return Promise.resolve({ data: base, error: null });
      },
      then(resolve) {
        const data = b._op === 'select' ? (rows[table] || []) : null;
        resolve({ data, error: null });
      },
    };
    return b;
  }
  const client = {
    from: (t) => builder(t),
    rpc: (name, args) => { calls.push(['rpc', name, args]);
      return Promise.resolve({ data: name === 'claim_next_agent_job' ? [{ id: 'j1', job_type: 'produce_post' }] : 'ok', error: null }); },
    auth: {
      signInWithPassword: (c) => { calls.push(['signIn', c.email]); return Promise.resolve({ data: { session: { user: { id: 'u1', email: c.email } } }, error: null }); },
      signUp: (c) => { calls.push(['signUp', c.email, c.options && c.options.emailRedirectTo]); return Promise.resolve({ data: { user: { id: 'u2', email: c.email, identities: [{ id: 'i1' }] }, session: null }, error: null }); },
      resetPasswordForEmail: (email, opts) => { calls.push(['resetPassword', email, opts && opts.redirectTo]); return Promise.resolve({ data: {}, error: null }); },
      updateUser: (attrs) => { calls.push(['updateUser', Object.keys(attrs)]); return Promise.resolve({ data: { user: { id: 'u1' } }, error: null }); },
      signOut: () => Promise.resolve({ data: {}, error: null }),
      getSession: () => Promise.resolve({ data: { session: { user: { id: 'u1', email: 'gastroon@gmail.com' } } }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    channel: () => { const ch = { on: () => ch, subscribe: () => ch }; return ch; },
  };
  return { calls, createClient: () => client };
}

function loadIntegration(config, hash = '') {
  const fake = fakeSupabase();
  const sandbox = { window: { POSTFLOW_SUPABASE_CONFIG: config, supabase: fake,
    location: { hash, origin: 'https://postflow-clientes.vercel.app', pathname: '/' } },
    URLSearchParams, console };
  vm.createContext(sandbox);
  vm.runInContext(read('postflow-supabase.js'), sandbox);
  return { api: sandbox.window.PostFlowSupabase, calls: fake.calls };
}

await okAsync('sem config fica desligado (modo local)', async () => {
  const { api } = loadIntegration({ url: '', publishableKey: '' });
  assert.equal(api.isConfigured(), false);
});
await okAsync('login + perfil admin', async () => {
  const { api } = loadIntegration({ url: 'https://x.supabase.co', publishableKey: 'sb_publishable_teste' });
  assert.equal(api.isConfigured(), true);
  const r = await api.signIn('gastroon@gmail.com', 'senha-do-teste');
  assert.equal(r.session.user.email, 'gastroon@gmail.com');
  const p = await api.myProfile();
  assert.equal(p.is_platform_admin, true);
});
await okAsync('loadAll mapeia banco -> tela', async () => {
  const { api } = loadIntegration({ url: 'https://x.supabase.co', publishableKey: 'sb_publishable_teste' });
  const data = await api.loadAll();
  assert.equal(data.clients[0].name, 'Piloto');
  assert.equal(data.clients[0].captureEnabled, true);
});
await okAsync('criar pedido grava snake_case e gera fila via trigger (rpc claim)', async () => {
  const { api, calls } = loadIntegration({ url: 'https://x.supabase.co', publishableKey: 'sb_publishable_teste' });
  await api.create('orders', { clientId: 'c1', title: 'Post teste', status: 'Novo', due: '2026-12-16' });
  const ins = calls.find((c) => c[0] === 'insert' && c[1] === 'post_orders');
  assert.equal(ins[2].client_id, 'c1');
  assert.equal(ins[2].due_date, '2026-12-16');
  const job = await api.claimNextJob('claude');
  assert.equal(job.job_type, 'produce_post');
  await api.finishJob('j1', 'waiting_approval', { caption: 'oi' });
  assert.ok(calls.some((c) => c[0] === 'rpc' && c[1] === 'finish_agent_job'));
});
await okAsync('lead público vai pela RPC com slug', async () => {
  const { api, calls } = loadIntegration({ url: 'https://x.supabase.co', publishableKey: 'sb_publishable_teste' });
  await api.submitPublicLead('piloto', 'Maria', '51999990000', 'Preço?');
  const rpc = calls.find((c) => c[0] === 'rpc' && c[1] === 'submit_public_lead');
  assert.equal(rpc[2].p_client_slug, 'piloto');
});
await okAsync('cadastro, primeiro acesso e definir senha do convite', async () => {
  const { api, calls } = loadIntegration(
    { url: 'https://x.supabase.co', publishableKey: 'sb_publishable_teste' },
    '#access_token=tok&type=invite');
  assert.equal(api.authCallback().type, 'invite');
  const su = await api.signUp('novo@exemplo.com', 'senha-teste');
  assert.equal(su.user.identities.length, 1);
  assert.ok(calls.some((c) => c[0] === 'signUp' && c[2] === 'https://postflow-clientes.vercel.app/'));
  await api.requestPasswordReset('gastroon@gmail.com');
  assert.ok(calls.some((c) => c[0] === 'resetPassword' && c[2] === 'https://postflow-clientes.vercel.app/'));
  await api.updatePassword('nova-senha-teste');
  assert.ok(calls.some((c) => c[0] === 'updateUser' && c[1].includes('password')));
  const expired = loadIntegration(
    { url: 'https://x.supabase.co', publishableKey: 'sb_publishable_teste' },
    '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid');
  assert.equal(expired.api.authCallback().errorCode, 'otp_expired');
});
ok('página tem login, scripts na ordem e fila', () => {
  const html = read('index.html');
  for (const s of ['loginOverlay', 'loginForm', 'logoutBtn', 'refreshQueueBtn', 'captureForm',
                   'authModeToggle', 'forgotPasswordBtn', 'loginConfirmLabel'])
    assert.ok(html.includes(s), s);
  const order = ['supabase-js@2', 'supabase-config.js', 'postflow-supabase.js', 'app.js']
    .map((s) => html.indexOf(s));
  assert.ok(order.every((v, i) => v > -1 && (i === 0 || v > order[i - 1])), 'ordem dos scripts');
});
ok('app liga banco/login/fila/captação e mantém modo local', () => {
  const app = read('app.js');
  for (const s of ['PostFlowSupabase.isConfigured', 'signIn', 'signUp', 'requestPasswordReset',
                   'updatePassword', 'set-password', 'authCallback', 'refreshRemote', 'listQueue',
                   'submitPublicLead', 'captureSlug', 'localStorage'])
    assert.ok(app.includes(s), s);
});
ok('migration tem RLS, fila, RPC pública e sem senha social', () => {
  const sql = read('supabase/migrations/202612130001_postflow_schema.sql');
  for (const s of ['enable row level security', 'claim_next_agent_job', 'finish_agent_job',
                   'submit_public_lead', 'enqueue_agent_job', 'postflow-assets'])
    assert.ok(sql.includes(s), s);
  assert.ok(!/password\s+text/i.test(sql), 'nenhuma coluna de senha');
});
ok('nenhum segredo real no repositório', () => {
  const skip = new Set(['.git', 'provas']);
  const walk = (dir) => readdirSync(dir).flatMap((n) => {
    if (skip.has(n)) return [];
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
  for (const f of walk(root)) {
    const txt = readFileSync(f, 'utf8');
    assert.ok(!new RegExp('sb_' + 'secret_[A-Za-z0-9]').test(txt), f);
    assert.ok(!new RegExp('service_' + 'role.{0,40}eyJ').test(txt), f);
  }
});
console.log(`\n${passed} testes passaram.`);
