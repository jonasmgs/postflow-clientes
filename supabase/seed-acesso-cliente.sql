-- PostFlow — liga a conta de acesso (login só por código) à empresa do cliente.
--
-- Antes, no Dashboard → Authentication → Users → Add user:
--   e-mail: acesso@postflow-clientes.app
--   senha:  o código de acesso definido pelo Jonas (maiúsculas, sem espaços)
--   marcar "Auto Confirm User".
-- O código NÃO fica neste arquivo nem no frontend: quem confere é o
-- Supabase Auth, no servidor. Trocar o código = trocar a senha dessa conta.
--
-- Depois rode este SQL no SQL Editor. Troque 'empresa-teste' pelo slug da
-- empresa real do cliente quando ela for cadastrada.

insert into public.client_members (client_id, user_id, role)
select c.id, p.id, 'member'
from public.clients c
join public.profiles p on p.email = 'acesso@postflow-clientes.app'
where c.slug = 'empresa-teste'
on conflict (client_id, user_id) do nothing;

-- Conferência: deve voltar 1 linha com a empresa ligada.
select p.email, c.slug as empresa, m.role
from public.client_members m
join public.profiles p on p.id = m.user_id
join public.clients c on c.id = m.client_id
where p.email = 'acesso@postflow-clientes.app';
