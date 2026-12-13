// Config PÚBLICA do Supabase (URL + chave publishable/anon).
// Projeto postflow-clientes. Quem protege os dados é o RLS.
// NUNCA colocar secret/service_role aqui.
window.POSTFLOW_SUPABASE_CONFIG = {
  url: 'https://dzeaiflkuewufnxbhqtw.supabase.co',
  publishableKey: 'sb_publishable_PnfhzMVDZ5Of__i40H-CwA_dYIoZpZZ',
  // Conta de acesso do cliente no Supabase Auth. O código de acesso é a
  // senha dessa conta, definida só no Dashboard — nunca neste arquivo.
  accessEmail: 'acesso@postflow-clientes.app'
};
