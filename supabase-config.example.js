// Copie para supabase-config.js DEPOIS de criar o projeto e preencha só
// valores públicos. A chave publishable/anon pode ficar no navegador;
// quem protege os dados é o RLS. NUNCA coloque secret/service_role aqui.
window.POSTFLOW_SUPABASE_CONFIG = {
  url: 'https://SEU-PROJECT-REF.supabase.co',
  publishableKey: 'sb_publishable_...',
  // Contas de acesso separadas (cliente e admin): o código de cada uma é
  // a senha da própria conta no Supabase Auth, nunca escrita aqui.
  accessEmails: [
    'acesso@postflow-clientes.app',
    'jonas@postflow-clientes.app'
  ]
};
