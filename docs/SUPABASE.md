# PostFlow no Supabase — banco, login e fila do Muse

Estado: **projeto `postflow-clientes` criado, migration aplicada e config
pública ligada** (`supabase-config.js` com URL + chave publishable, no ar na
Vercel). Não há token/secret Supabase neste repositório. Sem config válida o
site segue no modo demonstração local (`localStorage`), com selo na tela.
Projetos antigos do Supabase foram apagados, mantendo só `postflow-clientes`.

Teste de captação em 13/12/2026 (slug `empresa-teste`, empresa ativa com
`capture_enabled`): chamada anônima à RPC `submit_public_lead` retornou HTTP
200 com o id do lead de teste (“Teste captação Muse”, origem “Página de
captação”, status Novo), e GET anônimo em `clients`/`leads` retornou 401
(permission denied) — visitante só envia lead, não lê tabela nenhuma.
Link público: `https://postflow-clientes.vercel.app/?capture=empresa-teste`.

## O que já está pronto neste projeto

- `supabase/migrations/202612130001_postflow_schema.sql` — schema completo:
  `profiles`, `clients`, `client_members`, `social_accounts`, `post_orders`,
  `leads`, `agent_jobs` (fila do Muse) e `activity_log`.
- Acesso só por código (decisão do Jonas: só o cliente usa): tela com um
  campo só, sem cadastro, sem e-mail e sem senha. Verificação segura no
  servidor: o código digitado é a senha da conta de acesso
  `acesso@postflow-clientes.app` no Supabase Auth (hash + limite de
  tentativas no servidor); o código não existe em nenhum arquivo do
  frontend/repositório — só é definido no Dashboard pelo admin e pode ser
  trocado lá a qualquer momento. Entrada normaliza maiúsculas/espaços.
  A conta de acesso é ligada à empresa do cliente em `client_members`
  (`supabase/seed-acesso-cliente.sql`) e só vê essa empresa (RLS).
- RLS em todas as tabelas: admin da plataforma vê tudo; cada cliente só vê a
  própria empresa (`client_members`); visitante sem login só envia lead pela
  RPC `submit_public_lead` (captação por `slug`, se `capture_enabled`).
- Fila automática: pedido novo gera job `produce_post`; pedido aprovado gera
  `publish_post`; cancelado cancela jobs pendentes. Muse pega com
  `claim_next_agent_job()` (sem dois pegarem o mesmo) e fecha com
  `finish_agent_job()` — só admin logado ou chave secreta no servidor.
- Bucket privado `postflow-assets` para artes, pasta por empresa.
- `postflow-supabase.js` — integração do navegador (auth, CRUD, fila, lead
  público) com mapeamento para as telas atuais. Sem `supabase-config.js`
  válido, ela fica desligada e nada quebra.
- `.env.example` e `supabase-config.example.js` só com nomes/placeholders.

## O que falta conferir (uma vez)

Projeto criado, migration aplicada e config pública ligada já estão feitos
(ver teste de captação acima). A senha do banco fica guardada pelo Jonas —
nunca no chat nem no GitHub. A chave secret/service_role, se for usada para
operar a fila, vai só para o cofre seguro — jamais para navegador, GitHub ou
chat. Restam as conferências de login:

1. Criar o usuário do Jonas no Auth (convite), se ainda não existir, e rodar
   uma vez no SQL Editor:

   ```sql
   update public.profiles set is_platform_admin = true
   where email = 'EMAIL_DO_JONAS';
   ```

2. Criar a conta de acesso no Dashboard → Authentication → Users → Add
   user: e-mail `acesso@postflow-clientes.app`, senha = código de acesso
   definido pelo Jonas (maiúsculas, sem espaços), "Auto Confirm User"
   marcado. Depois rodar `supabase/seed-acesso-cliente.sql` no SQL Editor
   (ajustar o slug para a empresa real do cliente). Manter signup público
   desligado e Site URL `https://postflow-clientes.vercel.app` com Redirect
   URLs `https://postflow-clientes.vercel.app/**`.
3. Testar com dois usuários (admin + cliente) provando que um cliente não vê
   o outro. O seed `supabase/seed-teste-jonas.sql` (slug `cliente-piloto`)
   continua disponível; o teste de captação já feito usou `empresa-teste`.

## Schema e site (já ligados)

A migration `202612130001_postflow_schema.sql` já foi aplicada no projeto e
`supabase-config.js` (URL + chave publishable) já está no repositório e no ar.
Para reaplicar em outro projeto: `supabase link --project-ref <REF>` +
`supabase db push`, ou colar a migration no SQL Editor. O `index.html` carrega
o CDN `@supabase/supabase-js@2`, `supabase-config.js` e `postflow-supabase.js`
antes de `app.js`; sem config válida, o app volta ao modo local.

## Como o Muse opera no sistema

O Muse não roda dentro do Supabase: ele lê a fila `agent_jobs` daqui,
executa (produzir arte/legenda, publicar após aprovação, registrar link e
leads) e grava resultado/status de volta. Sem job aprovado, nada é publicado.
Senha de Facebook/Instagram continua proibida: acesso por convite de
administrador, acesso assistido autorizado ou conexão oficial.
