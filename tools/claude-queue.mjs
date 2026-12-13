#!/usr/bin/env node
/*
 * Fila do Muse — PostFlow.
 * O Muse não roda dentro do Supabase: ele lê agent_jobs daqui, executa
 * (produzir arte/legenda, publicar após aprovação, registrar link/leads)
 * e grava o resultado de volta.
 *
 * Uso (chave secreta só por variável de ambiente, nunca em arquivo/chat):
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=... \
 *     node tools/claude-queue.mjs list
 *     node tools/claude-queue.mjs claim
 *     node tools/claude-queue.mjs finish <job_id> '{"caption":"..."}'
 *     node tools/claude-queue.mjs waiting <job_id> '{"note":"aguardando cliente"}'
 *     node tools/claude-queue.mjs fail <job_id> "motivo"
 * Publicação real continua exigindo pedido Aprovado pelo cliente.
 */
const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const key = process.env.SUPABASE_SECRET_KEY || '';
if (!url || !key) {
  console.error('Defina SUPABASE_URL e SUPABASE_SECRET_KEY no ambiente (cofre seguro).');
  process.exit(2);
}
const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  'Content-Type': 'application/json',
};
async function call(path, options = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, { ...options, headers });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(data)}`);
  return data;
}
const [cmd, arg, extra] = process.argv.slice(2);
try {
  if (cmd === 'list') {
    const jobs = await call('agent_jobs?status=in.(queued,claimed,running,waiting_approval)&order=priority.asc,created_at.asc&select=*');
    console.log(JSON.stringify(jobs, null, 2));
  } else if (cmd === 'claim') {
    const jobs = await call('rpc/claim_next_agent_job', {
      method: 'POST', body: JSON.stringify({ p_worker: 'claude' }),
    });
    console.log(JSON.stringify(jobs?.[0] ?? null, null, 2));
  } else if (['finish', 'waiting', 'fail'].includes(cmd)) {
    if (!arg) throw new Error(`Uso: ${cmd} <job_id> [resultado_json|motivo]`);
    const status = cmd === 'finish' ? 'completed' : cmd === 'waiting' ? 'waiting_approval' : 'failed';
    let result = {};
    if (cmd !== 'fail' && extra) result = JSON.parse(extra);
    const job = await call('rpc/finish_agent_job', {
      method: 'POST',
      body: JSON.stringify({
        p_job_id: arg, p_status: status, p_result: result,
        p_error: cmd === 'fail' ? (extra || '') : '',
      }),
    });
    console.log(JSON.stringify(job, null, 2));
  } else {
    console.error('Comandos: list | claim | finish <id> <json> | waiting <id> <json> | fail <id> <motivo>');
    process.exit(2);
  }
} catch (e) {
  console.error('Erro na fila:', e.message);
  process.exit(1);
}
