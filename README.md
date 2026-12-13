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
- Dados salvos no navegador (`localStorage`) nesta primeira versão

## Segurança

Nunca solicitar ou armazenar senha de Facebook/Instagram. O acesso deve ser por convite de administrador, acesso assistido autorizado ou conexão oficial da plataforma. Nenhum post real é publicado automaticamente pelo MVP; a publicação só é registrada depois da aprovação do cliente.

## Rodar localmente

```bash
python3 -m http.server 8000
```

Abra `http://localhost:8000`.

## Vercel

O projeto é estático e já contém `vercel.json`. Depois de conectar a conta Vercel, importe este repositório do GitHub ou execute o deploy do projeto. Não há variáveis de ambiente nesta versão.

## Próxima etapa para produção multiusuário

Migrar `localStorage` para banco hospedado com autenticação, permissões por cliente, armazenamento de artes e fila de execução. A interface e o modelo de dados do MVP já seguem essa separação: `clients`, `accounts`, `orders` e `leads`.
