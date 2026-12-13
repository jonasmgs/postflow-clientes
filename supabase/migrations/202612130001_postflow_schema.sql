-- PostFlow Clientes — schema inicial (banco + login + fila do Muse)
-- Aplicar uma única vez em projeto Supabase novo:
--   supabase link --project-ref <REF> && supabase db push
-- ou colar no SQL Editor do Dashboard.
-- Segurança: RLS em todas as tabelas expostas; anon só chama a RPC de captação;
-- secret/service_role nunca vai para o navegador (só Muse/servidor).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  display_name text not null default '',
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------- clients
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(trim(name)) between 1 and 160),
  segment text not null default '',
  contact text not null default '',
  phone text not null default '',
  email text not null default '',
  notes text not null default '',
  status text not null default 'Ativo' check (status in ('Ativo','Pausado','Encerrado')),
  capture_enabled boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_members (
  client_id uuid not null references public.clients(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  primary key (client_id, user_id)
);

-- ----------------------------------------------------------- social accounts
-- Nunca guardar senha de Facebook/Instagram: só perfil + método de acesso.
create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  platform text not null check (platform in ('Instagram','Facebook','TikTok','Google Perfil da Empresa','YouTube','Outra')),
  handle text not null check (char_length(trim(handle)) between 1 and 200),
  url text not null default '',
  access_method text not null default 'A definir'
    check (access_method in ('Convite de administrador','Acesso assistido','Conexão oficial','A definir')),
  status text not null default 'Pendente' check (status in ('Pendente','Conectada','Pausada')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- --------------------------------------------------------------- post orders
create table public.post_orders (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  social_account_id uuid references public.social_accounts(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 240),
  platform text not null default 'Instagram',
  format text not null default 'Post com arte',
  objective text not null default '',
  brief text not null default '',
  caption text not null default '',
  asset_path text not null default '',
  due_date date,
  status text not null default 'Novo'
    check (status in ('Novo','Em produção','Aguardando aprovação','Aprovado','Publicado','Cancelado')),
  published_url text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- --------------------------------------------------------------------- leads
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  post_order_id uuid references public.post_orders(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 160),
  phone text not null check (char_length(trim(phone)) between 8 and 32),
  interest text not null default '',
  source text not null default 'Manual',
  status text not null default 'Novo'
    check (status in ('Novo','Em atendimento','Proposta enviada','Fechado','Perdido')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- --------------------------------------------------------------- fila do Muse
create table public.agent_jobs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  post_order_id uuid references public.post_orders(id) on delete cascade,
  job_type text not null check (job_type in ('produce_post','publish_post','capture_leads','custom')),
  status text not null default 'queued'
    check (status in ('queued','claimed','running','waiting_approval','completed','failed','cancelled')),
  priority integer not null default 100,
  payload jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  error text not null default '',
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  claimed_by text,
  claimed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null default '',
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index clients_status_idx on public.clients(status);
create index client_members_user_idx on public.client_members(user_id);
create index social_accounts_client_idx on public.social_accounts(client_id);
create index post_orders_client_status_idx on public.post_orders(client_id, status, due_date);
create index leads_client_status_idx on public.leads(client_id, status, created_at desc);
create index agent_jobs_queue_idx on public.agent_jobs(status, priority, available_at, created_at);
create unique index agent_jobs_one_active_per_order
  on public.agent_jobs(post_order_id, job_type)
  where post_order_id is not null and status in ('queued','claimed','running','waiting_approval');
create index activity_log_client_idx on public.activity_log(client_id, created_at desc);

-- ------------------------------------------------------------ updated_at etc
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','clients','social_accounts','post_orders','leads','agent_jobs'] loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- Perfil automático ao criar usuário no Supabase Auth (convite ou cadastro).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, display_name)
  values (new.id, coalesce(new.email,''), coalesce(new.raw_user_meta_data->>'display_name',''))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ninguém promove a si mesmo a admin pelo navegador.
create or replace function public.guard_profile_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_platform_admin is distinct from old.is_platform_admin
     and auth.uid() is not null and auth.role() <> 'service_role'
     and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_platform_admin) then
    raise exception 'somente admin da plataforma altera is_platform_admin';
  end if;
  return new;
end $$;
create trigger profiles_guard_admin before update on public.profiles
  for each row execute function public.guard_profile_admin();

-- ------------------------------------------------------------------ helpers
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_platform_admin from public.profiles p where p.id = auth.uid()), false)
$$;

create or replace function public.is_client_member(p_client_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or exists (
    select 1 from public.client_members m
    where m.client_id = p_client_id and m.user_id = auth.uid())
$$;

create or replace function public.can_edit_client(p_client_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or exists (
    select 1 from public.client_members m
    where m.client_id = p_client_id and m.user_id = auth.uid()
      and m.role in ('owner','admin','member'))
$$;

create or replace function public.can_manage_client(p_client_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or exists (
    select 1 from public.client_members m
    where m.client_id = p_client_id and m.user_id = auth.uid()
      and m.role in ('owner','admin'))
$$;

-- Cliente aprova, mas não marca Publicado/Cancelado nem troca de empresa.
create or replace function public.guard_post_order_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and auth.role() <> 'service_role' and not public.is_platform_admin() then
    if new.client_id is distinct from old.client_id then
      raise exception 'cliente não pode trocar a empresa do pedido';
    end if;
    if new.status in ('Publicado','Cancelado') and old.status is distinct from new.status then
      raise exception 'publicação/cancelamento é registrado pela operação (Muse/admin)';
    end if;
  end if;
  return new;
end $$;
create trigger post_orders_guard before update on public.post_orders
  for each row execute function public.guard_post_order_update();

-- ------------------------------------------------------- enfileirar p/ Muse
create or replace function public.enqueue_agent_job()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_type text;
begin
  if tg_op = 'INSERT' and new.status = 'Novo' then
    v_type := 'produce_post';
  elsif tg_op = 'UPDATE' and new.status = 'Aprovado' and old.status is distinct from 'Aprovado' then
    v_type := 'publish_post';
  elsif tg_op = 'UPDATE' and new.status = 'Cancelado' and old.status is distinct from 'Cancelado' then
    update public.agent_jobs set status = 'cancelled', updated_at = now()
     where post_order_id = new.id and status in ('queued','waiting_approval');
    return new;
  else
    return new;
  end if;

  insert into public.agent_jobs(client_id, post_order_id, job_type, payload)
  values (new.client_id, new.id, v_type, jsonb_build_object(
    'title', new.title, 'platform', new.platform, 'format', new.format,
    'objective', new.objective, 'brief', new.brief, 'caption', new.caption,
    'due_date', new.due_date))
  on conflict (post_order_id, job_type)
    where post_order_id is not null and status in ('queued','claimed','running','waiting_approval')
  do nothing;
  return new;
end $$;

create trigger post_orders_enqueue_insert after insert on public.post_orders
  for each row execute function public.enqueue_agent_job();
create trigger post_orders_enqueue_update after update of status on public.post_orders
  for each row execute function public.enqueue_agent_job();

-- Muse pega o próximo job sem dois trabalhadores pegarem o mesmo.
-- Só service_role (chave secreta no servidor/Muse) ou admin logado.
create or replace function public.claim_next_agent_job(p_worker text default 'claude')
returns setof public.agent_jobs
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'sem permissão para operar a fila';
  end if;
  return query
  update public.agent_jobs j
     set status = 'claimed', claimed_by = p_worker, claimed_at = now(),
         attempts = j.attempts + 1, updated_at = now()
   where j.id = (
     select id from public.agent_jobs
      where status = 'queued' and available_at <= now()
      order by priority asc, created_at asc
      for update skip locked limit 1)
  returning j.*;
end $$;

create or replace function public.finish_agent_job(
  p_job_id uuid, p_status text, p_result jsonb default '{}'::jsonb, p_error text default '')
returns public.agent_jobs
language plpgsql security definer set search_path = public as $$
declare v_job public.agent_jobs;
begin
  if auth.uid() is not null and auth.role() <> 'service_role' and not public.is_platform_admin() then
    raise exception 'sem permissão para operar a fila';
  end if;
  if p_status not in ('completed','failed','waiting_approval','queued','cancelled') then
    raise exception 'status final inválido: %', p_status;
  end if;
  update public.agent_jobs
     set status = p_status, result = coalesce(p_result,'{}'::jsonb),
         error = coalesce(p_error,''), updated_at = now(),
         completed_at = case when p_status in ('completed','failed','cancelled') then now() else null end
   where id = p_job_id
  returning * into v_job;
  if v_job.id is null then raise exception 'job não encontrado'; end if;
  return v_job;
end $$;

-- ---------------------------------------------------------- captação pública
-- Visitante sem login só executa esta RPC; não lê nenhuma tabela.
create or replace function public.submit_public_lead(
  p_client_slug text, p_name text, p_phone text, p_interest text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_client public.clients; v_id uuid;
begin
  if char_length(trim(coalesce(p_name,''))) not between 1 and 160
     or char_length(trim(coalesce(p_phone,''))) not between 8 and 32
     or char_length(coalesce(p_interest,'')) > 2000 then
    raise exception 'dados do lead inválidos';
  end if;
  select * into v_client from public.clients
   where slug = p_client_slug and status = 'Ativo' and capture_enabled;
  if v_client.id is null then raise exception 'captação indisponível para esta empresa'; end if;
  insert into public.leads(client_id, name, phone, interest, source, status)
  values (v_client.id, trim(p_name), trim(p_phone), coalesce(p_interest,''), 'Página de captação', 'Novo')
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.client_members enable row level security;
alter table public.social_accounts enable row level security;
alter table public.post_orders enable row level security;
alter table public.leads enable row level security;
alter table public.agent_jobs enable row level security;
alter table public.activity_log enable row level security;

revoke all on all tables in schema public from anon;
revoke all on public.profiles, public.clients, public.client_members,
  public.social_accounts, public.post_orders, public.leads,
  public.agent_jobs, public.activity_log from authenticated;
grant select, insert, update, delete on public.profiles, public.clients,
  public.client_members, public.social_accounts, public.post_orders,
  public.leads, public.agent_jobs to authenticated;
grant select, insert on public.activity_log to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_platform_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_platform_admin())
  with check (id = auth.uid() or public.is_platform_admin());

create policy clients_select on public.clients for select to authenticated
  using (public.is_client_member(id));
create policy clients_insert on public.clients for insert to authenticated
  with check (public.is_platform_admin());
create policy clients_update on public.clients for update to authenticated
  using (public.can_manage_client(id)) with check (public.can_manage_client(id));
create policy clients_delete on public.clients for delete to authenticated
  using (public.is_platform_admin());

create policy members_select on public.client_members for select to authenticated
  using (user_id = auth.uid() or public.can_manage_client(client_id));
create policy members_write on public.client_members for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy accounts_select on public.social_accounts for select to authenticated
  using (public.is_client_member(client_id));
create policy accounts_insert on public.social_accounts for insert to authenticated
  with check (public.can_edit_client(client_id));
create policy accounts_update on public.social_accounts for update to authenticated
  using (public.can_edit_client(client_id)) with check (public.can_edit_client(client_id));
create policy accounts_delete on public.social_accounts for delete to authenticated
  using (public.can_manage_client(client_id));

create policy orders_select on public.post_orders for select to authenticated
  using (public.is_client_member(client_id));
create policy orders_insert on public.post_orders for insert to authenticated
  with check (public.can_edit_client(client_id));
create policy orders_update on public.post_orders for update to authenticated
  using (public.can_edit_client(client_id)) with check (public.can_edit_client(client_id));
create policy orders_delete on public.post_orders for delete to authenticated
  using (public.can_manage_client(client_id));

create policy leads_select on public.leads for select to authenticated
  using (public.is_client_member(client_id));
create policy leads_insert on public.leads for insert to authenticated
  with check (public.can_edit_client(client_id));
create policy leads_update on public.leads for update to authenticated
  using (public.can_edit_client(client_id)) with check (public.can_edit_client(client_id));
create policy leads_delete on public.leads for delete to authenticated
  using (public.can_manage_client(client_id));

-- Fila: cliente acompanha; só admin/Muse (service_role) opera.
create policy jobs_select on public.agent_jobs for select to authenticated
  using (public.is_client_member(client_id));
create policy jobs_write on public.agent_jobs for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy activity_select on public.activity_log for select to authenticated
  using (client_id is null and public.is_platform_admin() or public.is_client_member(client_id));
create policy activity_insert on public.activity_log for insert to authenticated
  with check (actor_id = auth.uid() and (client_id is null or public.can_edit_client(client_id)));

revoke all on function public.claim_next_agent_job(text) from public, anon;
revoke all on function public.finish_agent_job(uuid,text,jsonb,text) from public, anon;
grant execute on function public.claim_next_agent_job(text) to authenticated, service_role;
grant execute on function public.finish_agent_job(uuid,text,jsonb,text) to authenticated, service_role;
revoke all on function public.submit_public_lead(text,text,text,text) from public;
grant execute on function public.submit_public_lead(text,text,text,text) to anon, authenticated;

-- ------------------------------------------------------------- artes (privado)
insert into storage.buckets(id, name, public)
values ('postflow-assets','postflow-assets',false)
on conflict (id) do nothing;
-- Caminho: <client_id>/<arquivo>. Membro da empresa lê/escreve só na pasta dela.
create policy postflow_assets_select on storage.objects for select to authenticated
  using (bucket_id = 'postflow-assets'
         and public.is_client_member(((storage.foldername(name))[1])::uuid));
create policy postflow_assets_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'postflow-assets'
         and public.can_edit_client(((storage.foldername(name))[1])::uuid));
create policy postflow_assets_update on storage.objects for update to authenticated
  using (bucket_id = 'postflow-assets'
         and public.can_edit_client(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'postflow-assets'
         and public.can_edit_client(((storage.foldername(name))[1])::uuid));
create policy postflow_assets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'postflow-assets'
         and public.can_manage_client(((storage.foldername(name))[1])::uuid));

-- Realtime para painel/fila atualizarem sem recarregar (RLS continua valendo).
alter publication supabase_realtime add table public.post_orders;
alter publication supabase_realtime add table public.leads;
alter publication supabase_realtime add table public.agent_jobs;
