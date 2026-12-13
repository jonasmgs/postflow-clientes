-- Seed do acesso ADMIN do Jonas (conta separada da conta do cliente).
-- Pré-requisito: criar no Dashboard > Authentication > Users o usuário
-- jonas@postflow-clientes.app com Auto Confirm e a senha/código do Jonas
-- (o código não fica em nenhum arquivo do repositório).
-- O código do cliente abre só acesso@postflow-clientes.app (member);
-- o código do Jonas abre só esta conta (admin + is_platform_admin).

update public.profiles
set display_name = 'Jonas', is_platform_admin = true
where email = 'jonas@postflow-clientes.app';

insert into public.client_members (client_id, user_id, role)
select c.id, p.id, 'admin'
from public.clients c
join public.profiles p on p.email = 'jonas@postflow-clientes.app'
where c.slug = 'empresa-teste'
on conflict (client_id, user_id) do update set role = 'admin';

-- Conferência: cliente member sem admin da plataforma; Jonas admin com.
select p.email, c.slug as empresa, m.role, p.is_platform_admin
from public.client_members m
join public.profiles p on p.id = m.user_id
join public.clients c on c.id = m.client_id
where c.slug = 'empresa-teste'
  and p.email in ('acesso@postflow-clientes.app', 'jonas@postflow-clientes.app')
order by p.email;
