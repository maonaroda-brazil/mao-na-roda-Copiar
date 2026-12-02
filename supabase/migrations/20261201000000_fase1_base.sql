-- =====================================================================
-- MÃO NA RODA — FASE 1: banco de dados, relações e segurança
-- Rode UMA vez no Supabase: SQL Editor > New query > colar > Run.
-- STATUS: NÃO TESTADO (não havia PostgreSQL no ambiente de desenvolvimento).
-- =====================================================================

-- ---------- TIPOS (listas fechadas de opções) ------------------------
create type public.user_status       as enum ('ativo', 'bloqueado');
create type public.worker_status     as enum ('disponivel', 'indisponivel', 'pausado', 'bloqueado');
create type public.availability_kind as enum ('disponivel', 'alguns_dias', 'data_especifica');
create type public.opp_type          as enum ('diaria', 'temporario', 'freelancer', 'fixo');
create type public.opp_status        as enum ('aberta', 'pausada', 'preenchida', 'encerrada', 'bloqueada');
create type public.pay_type          as enum ('hora', 'dia', 'servico', 'mes', 'a_combinar');
create type public.report_target     as enum ('worker', 'opportunity', 'user');
create type public.report_status     as enum ('pendente', 'em_analise', 'resolvida', 'descartada');

-- ---------- TABELAS ---------------------------------------------------

-- USUÁRIOS: uma linha por pessoa. O id é o MESMO id do login (auth.users).
-- Assim existe uma única conta por pessoa, qualquer que seja a função dela.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text,
  phone       text unique,
  city        text,
  status      public.user_status not null default 'ativo',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint profiles_name_len check (name is null or char_length(name) between 1 and 120)
);

-- TRABALHADORES: perfil de quem oferece trabalho. No máximo um por usuário.
create table public.workers (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null unique references public.profiles (id) on delete cascade,
  category          text not null,
  services          text[] not null default '{}',
  description       text,
  city              text not null,
  available_cities  text[] not null default '{}',
  availability      public.availability_kind not null default 'disponivel',
  availability_note text,
  availability_date date,
  photo_url         text,
  audio_url         text,
  status            public.worker_status not null default 'disponivel',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint workers_services_max check (cardinality(services) <= 30),
  constraint workers_desc_len check (description is null or char_length(description) <= 2000)
);

-- OPORTUNIDADES: publicadas por qualquer usuário (creator_user_id).
create table public.opportunities (
  id                    uuid primary key default gen_random_uuid(),
  creator_user_id       uuid not null references public.profiles (id) on delete cascade,
  title                 text not null,
  role                  text,
  type                  public.opp_type not null,
  category              text,
  description           text,
  description_audio_url text,
  city                  text not null,
  location              text,
  date                  date,
  start_time            time,
  end_time              time,
  period_start          date,
  period_end            date,
  payment_amount        numeric(12, 2),
  payment_type          public.pay_type not null default 'a_combinar',
  status                public.opp_status not null default 'aberta',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint opp_title_len check (char_length(title) between 1 and 150),
  constraint opp_desc_len check (description is null or char_length(description) <= 2000),
  constraint opp_amount_pos check (payment_amount is null or payment_amount >= 0),
  constraint opp_period_ok check (period_start is null or period_end is null or period_end >= period_start)
);

-- DENÚNCIAS: quem denuncia (reporter) e o alvo (trabalhador, oportunidade ou usuário).
create table public.reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_user_id uuid not null references public.profiles (id) on delete cascade,
  target_type      public.report_target not null,
  target_id        uuid not null,
  reason           text not null,
  description      text,
  status           public.report_status not null default 'pendente',
  created_at       timestamptz not null default now(),
  resolved_at      timestamptz,
  resolved_by      uuid references public.profiles (id) on delete set null,
  constraint reports_reason_len check (char_length(reason) between 1 and 200),
  constraint reports_desc_len check (description is null or char_length(description) <= 2000)
);

-- ADMINISTRADORES: quem está nesta tabela é administrador.
-- NINGUÉM consegue escrever aqui pelo site. Só pelo SQL Editor do Supabase.
create table public.admin_roles (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------- ÍNDICES (buscas rápidas) ---------------------------------
create index workers_status_city_idx on public.workers (status, city);
create index workers_category_idx    on public.workers (category);
create index workers_services_idx    on public.workers using gin (services);
create index opp_status_type_idx     on public.opportunities (status, type);
create index opp_city_idx            on public.opportunities (city);
create index opp_category_idx        on public.opportunities (category);
create index opp_date_idx            on public.opportunities (date);
create index opp_creator_idx         on public.opportunities (creator_user_id);
create index reports_status_idx      on public.reports (status);

-- ---------- FUNÇÕES AUXILIARES ---------------------------------------

-- A pessoa logada é administradora?
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admin_roles where user_id = auth.uid());
$$;

-- A pessoa logada tem conta ativa (não bloqueada)?
create or replace function public.is_active_user()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'ativo');
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Quando alguém faz o primeiro login, a linha em "profiles" é criada sozinha.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, phone, name)
  values (new.id, new.phone, nullif(new.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Usuário comum NÃO pode mudar o próprio telefone, status ou id.
create or replace function public.protect_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.id is distinct from old.id
       or new.phone is distinct from old.phone
       or new.status is distinct from old.status
       or new.created_at is distinct from old.created_at then
      raise exception 'Alteração não permitida.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Usuário comum NÃO pode se bloquear/desbloquear nem trocar o dono do perfil.
create or replace function public.protect_worker()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      if new.status = 'bloqueado' then
        raise exception 'Alteração não permitida.' using errcode = '42501';
      end if;
    else
      if new.user_id is distinct from old.user_id then
        raise exception 'Alteração não permitida.' using errcode = '42501';
      end if;
      if new.status is distinct from old.status
         and (new.status = 'bloqueado' or old.status = 'bloqueado') then
        raise exception 'Alteração não permitida.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.protect_opportunity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      if new.status = 'bloqueada' then
        raise exception 'Alteração não permitida.' using errcode = '42501';
      end if;
    else
      if new.creator_user_id is distinct from old.creator_user_id then
        raise exception 'Alteração não permitida.' using errcode = '42501';
      end if;
      if new.status is distinct from old.status
         and (new.status = 'bloqueada' or old.status = 'bloqueada') then
        raise exception 'Alteração não permitida.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Ao resolver/descartar uma denúncia, registra quando e por quem.
create or replace function public.report_resolve()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status in ('resolvida', 'descartada') and old.status not in ('resolvida', 'descartada') then
    new.resolved_at = now();
    new.resolved_by = auth.uid();
  end if;
  return new;
end;
$$;

-- ---------- GATILHOS -------------------------------------------------
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger profiles_protect  before update on public.profiles
  for each row execute function public.protect_profile();
create trigger workers_protect   before insert or update on public.workers
  for each row execute function public.protect_worker();
create trigger opp_protect       before insert or update on public.opportunities
  for each row execute function public.protect_opportunity();
create trigger reports_resolve   before update on public.reports
  for each row execute function public.report_resolve();

create trigger profiles_updated  before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger workers_updated   before update on public.workers
  for each row execute function public.set_updated_at();
create trigger opp_updated       before update on public.opportunities
  for each row execute function public.set_updated_at();

-- ---------- SEGURANÇA: LINHA POR LINHA (RLS) -------------------------
alter table public.profiles      enable row level security;
alter table public.workers       enable row level security;
alter table public.opportunities enable row level security;
alter table public.reports       enable row level security;
alter table public.admin_roles   enable row level security;

-- Visitante sem login não toca nas tabelas. Só nas "vitrines" (views) abaixo.
revoke all on public.profiles, public.workers, public.opportunities,
              public.reports, public.admin_roles from anon;

-- PROFILES: cada pessoa vê e altera só o próprio. Administrador vê/altera todos.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());
-- (sem política de insert/delete: o perfil nasce pelo gatilho e some junto com a conta)

-- WORKERS: o dono e o administrador. A lista pública é a view public_workers.
create policy workers_select on public.workers for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy workers_insert on public.workers for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_active_user());
create policy workers_update on public.workers for update to authenticated
  using (user_id = (select auth.uid()) or public.is_admin())
  with check ((user_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());
create policy workers_delete on public.workers for delete to authenticated
  using (user_id = (select auth.uid()));

-- OPPORTUNITIES: o criador e o administrador. A lista pública é a view public_opportunities.
create policy opp_select on public.opportunities for select to authenticated
  using (creator_user_id = (select auth.uid()) or public.is_admin());
create policy opp_insert on public.opportunities for insert to authenticated
  with check (creator_user_id = (select auth.uid()) and public.is_active_user());
create policy opp_update on public.opportunities for update to authenticated
  using (creator_user_id = (select auth.uid()) or public.is_admin())
  with check ((creator_user_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());
-- (sem delete: a oportunidade é "encerrada", não apagada)

-- REPORTS: qualquer pessoa logada denuncia; só vê as próprias; só admin muda o status.
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_user_id = (select auth.uid()) and public.is_active_user() and status = 'pendente');
create policy reports_select on public.reports for select to authenticated
  using (reporter_user_id = (select auth.uid()) or public.is_admin());
create policy reports_update on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ADMIN_ROLES: cada pessoa só vê se ELA é admin (para o site saber). Ninguém escreve.
create policy admin_roles_select on public.admin_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- ---------- VITRINES PÚBLICAS (sem telefone, sem dados internos) -----
-- Estas views mostram SÓ colunas seguras e SÓ registros disponíveis/abertos.
-- Observação: o Supabase pode alertar "Security Definer View". É proposital:
-- é assim que a vitrine mostra o nome sem abrir a tabela de usuários.
create view public.public_workers with (security_invoker = false) as
  select w.id, p.name, w.category, w.services, w.description, w.city,
         w.available_cities, w.availability, w.availability_note,
         w.availability_date, w.photo_url, w.audio_url, w.created_at
  from public.workers w
  join public.profiles p on p.id = w.user_id
  where w.status = 'disponivel' and p.status = 'ativo';

create view public.public_opportunities with (security_invoker = false) as
  select o.id, o.title, o.role, o.type, o.category, o.description,
         o.description_audio_url, o.city, o.location, o.date, o.start_time,
         o.end_time, o.period_start, o.period_end, o.payment_amount,
         o.payment_type, o.status, o.created_at, p.name as creator_name
  from public.opportunities o
  join public.profiles p on p.id = o.creator_user_id
  where o.status = 'aberta' and p.status = 'ativo';

grant select on public.public_workers, public.public_opportunities to anon, authenticated;

-- ---------- CONTATO (WhatsApp) SOB CONTROLE --------------------------
-- O telefone NUNCA aparece nas vitrines. Só quem está logado pede o contato,
-- e só de trabalhador disponível / oportunidade aberta.
create or replace function public.get_worker_contact(p_worker_id uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'Entre na sua conta para ver o contato.' using errcode = '42501';
  end if;
  select p.phone into v
  from public.workers w join public.profiles p on p.id = w.user_id
  where w.id = p_worker_id and w.status = 'disponivel' and p.status = 'ativo';
  return v;
end;
$$;

create or replace function public.get_opportunity_contact(p_opportunity_id uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v text;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'Entre na sua conta para ver o contato.' using errcode = '42501';
  end if;
  select p.phone into v
  from public.opportunities o join public.profiles p on p.id = o.creator_user_id
  where o.id = p_opportunity_id and o.status = 'aberta' and p.status = 'ativo';
  return v;
end;
$$;

revoke execute on function public.get_worker_contact(uuid)      from public, anon;
revoke execute on function public.get_opportunity_contact(uuid) from public, anon;
grant  execute on function public.get_worker_contact(uuid)      to authenticated;
grant  execute on function public.get_opportunity_contact(uuid) to authenticated;
