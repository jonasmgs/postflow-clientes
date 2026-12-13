/*
 * PostFlow × Supabase — camada de integração (navegador).
 * Requer, nesta ordem: @supabase/supabase-js v2 (CDN), supabase-config.js
 * com window.POSTFLOW_SUPABASE_CONFIG = { url, publishableKey }, e este arquivo.
 * Sem config válida, isConfigured() = false e o app segue no modo local atual.
 * Só chave publishable/anon aqui. Secret/service_role é só do Muse/servidor.
 */
(function () {
  'use strict';
  var cfg = window.POSTFLOW_SUPABASE_CONFIG || {};
  var client = null;

  // Link do e-mail (convite/magic link) chega no hash da URL
  // (#access_token=...&type=invite|magiclink). Captura ANTES de criar o
  // cliente, porque o supabase-js consome e limpa o hash ao iniciar.
  var authCallback = (function () {
    try {
      var hash = (window.location && window.location.hash || '').replace(/^#/, '');
      if (!hash) return null;
      var params = new URLSearchParams(hash);
      if (!params.get('type') && !params.get('error')) return null;
      return {
        type: params.get('type') || '',
        error: params.get('error') || '',
        errorCode: params.get('error_code') || '',
        errorDescription: (params.get('error_description') || '').replace(/\+/g, ' ')
      };
    } catch (e) { return null; }
  })();

  function siteRedirectUrl() {
    return window.location.origin + window.location.pathname;
  }

  function isConfigured() {
    return Boolean(cfg.url && cfg.publishableKey &&
      cfg.url.indexOf('SEU-PROJECT-REF') === -1 &&
      cfg.publishableKey.indexOf('...') === -1 &&
      window.supabase && window.supabase.createClient);
  }
  function init() {
    if (!isConfigured()) return null;
    if (!client) client = window.supabase.createClient(cfg.url, cfg.publishableKey, {
      auth: { detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, flowType: 'implicit' }
    });
    return client;
  }
  function must() {
    var c = init();
    if (!c) throw new Error('Supabase não configurado (supabase-config.js).');
    return c;
  }
  function unwrap(result) {
    if (result.error) throw result.error;
    return result.data;
  }

  // Mapeamento banco (snake_case) <-> tela atual (camelCase)
  var TABLES = {
    clients: { table: 'clients', fields: {
      id: 'id', name: 'name', segment: 'segment', contact: 'contact', phone: 'phone',
      email: 'email', notes: 'notes', status: 'status', slug: 'slug',
      captureEnabled: 'capture_enabled' } },
    accounts: { table: 'social_accounts', fields: {
      id: 'id', clientId: 'client_id', platform: 'platform', handle: 'handle',
      url: 'url', access: 'access_method', status: 'status' } },
    orders: { table: 'post_orders', fields: {
      id: 'id', clientId: 'client_id', title: 'title', platform: 'platform',
      format: 'format', objective: 'objective', brief: 'brief', caption: 'caption',
      due: 'due_date', status: 'status', publishedUrl: 'published_url',
      assetPath: 'asset_path' } },
    leads: { table: 'leads', fields: {
      id: 'id', clientId: 'client_id', name: 'name', phone: 'phone',
      interest: 'interest', source: 'source', status: 'status', createdAt: 'created_at' } }
  };
  function toRow(kind, obj) {
    var map = TABLES[kind].fields, row = {};
    Object.keys(map).forEach(function (k) {
      if (obj[k] !== undefined && obj[k] !== '') row[map[k]] = obj[k];
      else if (obj[k] === '' && k !== 'due') row[map[k]] = '';
    });
    if (!obj.due && kind === 'orders') row.due_date = null;
    return row;
  }
  function fromRow(kind, row) {
    var map = TABLES[kind].fields, obj = {};
    Object.keys(map).forEach(function (k) { obj[k] = row[map[k]] == null ? '' : row[map[k]]; });
    if (kind === 'leads' && obj.createdAt) obj.createdAt = String(obj.createdAt).slice(0, 10);
    if (kind === 'orders' && obj.due) obj.due = String(obj.due).slice(0, 10);
    return obj;
  }
  function slugify(name) {
    return String(name || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'cliente';
  }

  async function loadAll() {
    var c = must(), out = {};
    for (var kind of Object.keys(TABLES)) {
      var rows = unwrap(await c.from(TABLES[kind].table).select('*').order('created_at'));
      out[kind] = rows.map(function (r) { return fromRow(kind, r); });
    }
    return out;
  }
  async function create(kind, obj) {
    var row = toRow(kind, obj); delete row.id; delete row.created_at;
    if (kind === 'clients' && !row.slug) row.slug = slugify(row.name) + '-' + Math.random().toString(36).slice(2, 7);
    var data = unwrap(await must().from(TABLES[kind].table).insert(row).select().single());
    return fromRow(kind, data);
  }
  async function update(kind, id, obj) {
    var row = toRow(kind, obj); delete row.id; delete row.created_at;
    var data = unwrap(await must().from(TABLES[kind].table).update(row).eq('id', id).select().single());
    return fromRow(kind, data);
  }
  async function remove(kind, id) {
    unwrap(await must().from(TABLES[kind].table).delete().eq('id', id));
  }
  async function listQueue() {
    return unwrap(await must().from('agent_jobs').select('*')
      .in('status', ['queued', 'claimed', 'running', 'waiting_approval'])
      .order('priority').order('created_at'));
  }
  async function myProfile() {
    var session = unwrap(await must().auth.getSession()).session;
    if (!session) return null;
    var rows = unwrap(await must().from('profiles').select('*').eq('id', session.user.id));
    return rows[0] || null;
  }
  async function claimNextJob(worker) {
    var rows = unwrap(await must().rpc('claim_next_agent_job', { p_worker: worker || 'claude' }));
    return rows && rows[0] ? rows[0] : null;
  }
  async function finishJob(jobId, status, result, error) {
    return unwrap(await must().rpc('finish_agent_job', {
      p_job_id: jobId, p_status: status, p_result: result || {}, p_error: error || '' }));
  }
  function subscribeChanges(cb) {
    var c = must();
    return c.channel('postflow-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_orders' }, cb)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, cb)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'agent_jobs' }, cb)
      .subscribe();
  }
  async function submitPublicLead(clientSlug, name, phone, interest) {
    return unwrap(await must().rpc('submit_public_lead', {
      p_client_slug: clientSlug, p_name: name, p_phone: phone, p_interest: interest }));
  }

  window.PostFlowSupabase = {
    isConfigured: isConfigured,
    client: init,
    // Acesso só por código, sem cadastro e sem e-mail na tela.
    // O código digitado é conferido NO SERVIDOR: ele é a senha da conta
    // de acesso (cfg.accessEmails: cliente e admin separados) no Auth,
    // no Dashboard. O código não existe em nenhum arquivo do frontend;
    // aqui só vai o que o usuário digitou, direto para o Auth conferir
    // (hash no servidor + limite de tentativas do Supabase).
    // Normaliza maiúsculas/espaços. Só a conta cuja senha confere abre sessão.
    signInWithAccessCode: function (code) {
      var emails = (cfg.accessEmails && cfg.accessEmails.length ? cfg.accessEmails : [cfg.accessEmail]).filter(Boolean);
      if (!emails.length) return Promise.reject(new Error('Conta de acesso não configurada.'));
      var password = String(code || '').trim().toUpperCase(); function attempt(i) { return must().auth.signInWithPassword({
        email: emails[i],
        password: password
      }).then(function (r) { if (!r.error) return unwrap(r); if (i + 1 < emails.length) return attempt(i + 1); return unwrap(r); }); } return attempt(0);
    },
    authCallback: function () { return authCallback; },
    signOut: function () { return must().auth.signOut().then(unwrap); },
    getSession: function () {
      return must().auth.getSession().then(function (r) { return unwrap(r).session; });
    },
    onAuthChange: function (cb) {
      return must().auth.onAuthStateChange(function (event, session) { cb(session, event); });
    },
    loadAll: loadAll, create: create, update: update, remove: remove,
    listQueue: listQueue, submitPublicLead: submitPublicLead, slugify: slugify,
    myProfile: myProfile, claimNextJob: claimNextJob, finishJob: finishJob,
    subscribeChanges: subscribeChanges
  };
})();
