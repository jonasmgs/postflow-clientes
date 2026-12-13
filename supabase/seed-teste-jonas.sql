-- PostFlow — teste inicial com a conta do Jonas (rodar UMA vez no SQL Editor,
-- depois da migration e depois de criar o usuário do Jonas no Auth).
-- Idempotente: pode rodar de novo sem duplicar cliente/pedido de teste.

-- 1) Jonas vira admin da plataforma (vê todas as empresas).
update public.profiles
   set is_platform_admin = true
 where email = 'gastroon@gmail.com';

-- 2) Cliente piloto de teste, com captação pública ligada.
insert into public.clients (slug, name, segment, contact, email, notes, status, capture_enabled)
values ('cliente-piloto', 'Cliente Piloto (teste Jonas)', 'Comércio local',
        'Jonas', 'gastroon@gmail.com',
        'Empresa de teste para validar login, fila, posts e leads.', 'Ativo', true)
on conflict (slug) do update
   set capture_enabled = true, status = 'Ativo';

-- 3) Pedido de teste: nasce "Novo" e o trigger gera job produce_post na fila.
insert into public.post_orders (client_id, title, platform, format, objective, brief, status)
select c.id, 'Post de teste do sistema', 'Instagram + Facebook', 'Post com arte',
       'Validar o fluxo pedido → produção → aprovação → publicação',
       'Post simples de apresentação. Não publicar de verdade sem aprovação.',
       'Novo'
  from public.clients c
 where c.slug = 'cliente-piloto'
   and not exists (
     select 1 from public.post_orders o
      where o.client_id = c.id and o.title = 'Post de teste do sistema');

-- Conferência rápida:
-- select email, is_platform_admin from public.profiles;
-- select job_type, status, payload->>'title' as titulo from public.agent_jobs;
