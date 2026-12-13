# PostFlow Clientes

Sistema multi-clientes separado da fábrica de apps para organizar empresas, contas sociais, pedidos de posts, aprovações, publicações e leads.

## MVP atual

- Cadastro de clientes/empresas
- Contas sociais por cliente, sem armazenar senhas
- Pedidos de posts com briefing, prazo, objetivo e status
- Fila do Muse com pedidos aprovados
- Registro do link publicado
- Leads manuais e página pública de captação
- Busca, edição, exclusão, exportação e importação JSON
- Com Supabase ligado: login por convite, dados no banco com RLS por empresa
- Sem config: dados salvos no navegador (`localStorage`, demonstração)

## Segurança

Nunca solicitar ou armazenar senha de Facebook/Instagram. O acesso deve ser por convite de administrador, acesso assistido autorizado ou conexão oficial da plataforma. Nenhum post real é publicado automaticamente pelo MVP; a publicação só é registrada depois da aprovação do cliente.

## Rodar localmente

```bash
python3 -m http.server 8000
```

Abra `http://localhost:8000`.

## Vercel

O projeto é estático e já contém `vercel.json`. Depois de conectar a conta Vercel, importe este repositório do GitHub ou execute o deploy do projeto. Não há variáveis de ambiente nesta versão.

## Supabase (código completo, ligando a config)

Banco, login, RLS por empresa, fila do Muse (`agent_jobs`), captação pública
de leads (`?capture=<slug>`) e bucket privado de artes estão prontos e o app
já usa o banco quando `supabase-config.js` tem URL + chave publishable:
tela de login, CRUD no banco, fila real, realtime e logout. Sem config, segue
em modo demonstração local (`localStorage`), com selo na tela.

- Schema: `supabase/migrations/202612130001_postflow_schema.sql`
- Teste com a conta do Jonas: `supabase/seed-teste-jonas.sql`
- Muse operando a fila: `tools/claude-queue.mjs` (chave secreta só por ambiente)
- Testes: `node tests/run-tests.mjs`
- Passo a passo e segurança: [`docs/SUPABASE.md`](docs/SUPABASE.md)
