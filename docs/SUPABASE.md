# PostFlow no Supabase — banco, login e fila do Muse

Estado: **código completo e testado; falta ligar a config pública do projeto
`postflow-clientes` e aplicar a migration nele**. Não há conexão/token
Supabase salvo no Muse nem credencial neste repositório. Sem config válida o
site segue no modo demonstração local (`localStorage`), com selo na tela.
Projetos antigos do Supabase devem ser apagados, mantendo só
`postflow-clientes` (exclusão é no Dashboard/navegador da conta).

## O que já está pronto neste projeto

- `supabase/migrations/202612130001_postflow_schema.sql` — schema completo:
  `profiles`, `clients`, `client_members`, `social_accounts`, `post_orders`,
  `leads`, `agent_jobs` (fila do Muse) e `activity_log`.
- Login Supabase Auth + perfil automático; cadastro público desligado no
  `supabase/config.toml` (entrada por convite).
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

## O que falta e depende do Jonas (uma vez)

1. Criar conta grátis em supabase.com e um projeto (ex.: `postflow-clientes`,
   região São Paulo/`sa-east-1` se disponível). A senha do banco é definida
   pelo Jonas na criação e guardada por ele — nunca no chat nem no GitHub.
2. Gerar um Personal Access Token em Account → Access Tokens e colar **só no
   link seguro do Muse** (nunca no chat). Com ele o Muse aplica a migration
   e confere o projeto pela Management API. Escopo mínimo: organização/projeto
   com Database leitura+escrita e Project settings/API keys leitura.
3. Passar ao Muse apenas os valores públicos do projeto: URL
   (`https://<ref>.supabase.co`) e chave publishable/anon. A chave
   secret/service_role, se for usada para operar a fila, vai só para o cofre
   seguro — jamais para navegador, GitHub ou chat.
4. Criar o usuário do Jonas no Auth (convite) e rodar uma vez no SQL Editor:

   ```sql
   update public.profiles set is_platform_admin = true
   where email = 'EMAIL_DO_JONAS';
   ```

5. No Dashboard → Authentication: manter signup público desligado, Site URL
   `https://postflow-clientes.vercel.app` e redirect da mesma origem.
   Clientes entram por convite e são ligados à empresa em `client_members`.

## Aplicar o schema (depois do projeto criado)

```bash
supabase link --project-ref <REF_DO_PROJETO>
supabase db push
```

Alternativa sem CLI: colar a migration no SQL Editor do Dashboard e executar.

## Ligar o site

1. Copiar `supabase-config.example.js` para `supabase-config.js` com URL +
   chave publishable (valores públicos).
2. Carregar no `index.html`, antes de `app.js`: o CDN
   `@supabase/supabase-js@2`, `supabase-config.js` e `postflow-supabase.js`.
3. Pronto no código: `app.js` usa `PostFlowSupabase` (login, CRUD, fila,
   realtime, captação por `?capture=<slug>`) quando há config; sem config,
   modo local. Depois de ligar, testar com dois usuários (admin + cliente)
   provando que um cliente não vê o outro, e rodar
   `supabase/seed-teste-jonas.sql` para o teste inicial do Jonas.

## Como o Muse opera no sistema

O Muse não roda dentro do Supabase: ele lê a fila `agent_jobs` daqui,
executa (produzir arte/legenda, publicar após aprovação, registrar link e
leads) e grava resultado/status de volta. Sem job aprovado, nada é publicado.
Senha de Facebook/Instagram continua proibida: acesso por convite de
administrador, acesso assistido autorizado ou conexão oficial.
