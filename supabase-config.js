// Config PÚBLICA do Supabase (URL + chave publishable/anon).
// Projeto postflow-clientes. Quem protege os dados é o RLS.
// NUNCA colocar secret/service_role aqui.
window.POSTFLOW_SUPABASE_CONFIG = {
  url: 'https://dzeaiflkuewufnxbhqtw.supabase.co',
  publishableKey: 'sb_publishable_PnfhzMVDZ5Of__i40H-CwA_dYIoZpZZ',
  // Contas de acesso separadas no Supabase Auth: cliente e admin (Jonas).
  // O código de cada um é a senha da própria conta, definida só no
  // Dashboard — nunca neste arquivo. O código do cliente não abre a
  // conta admin, e o código do admin não abre a conta do cliente.
  accessEmails: [
    'acesso@postflow-clientes.app',
    'jonas@postflow-clientes.app'
  ]
};
