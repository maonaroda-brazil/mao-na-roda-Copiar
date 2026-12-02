-- =====================================================================
-- MÃO NA RODA — MIGRAÇÃO 2: interesses, consentimentos, contatos seguros,
-- exclusão de conta, painel admin e armazenamento (fotos e áudios).
-- Rode DEPOIS da migração 1 (20261201000000_fase1_base.sql).
-- STATUS: NÃO EXECUTADO (sem PostgreSQL no ambiente de desenvolvimento).
-- Formatação importante: o verificador scripts/check-contract.mjs lê este
-- arquivo; mantenha "create table", colunas e "create or replace function"
-- no estilo atual.
-- =====================================================================

-- ---------- NOVOS TIPOS -----------------------------------------------
create type public.interest_status as enum ('enviado', 'visto', 'contatado');

-- ---------- COLUNAS NOVAS ---------------------------------------------
-- Consentimentos do trabalhador (LGPD): só aparece na lista se autorizar contato;
-- a foto só é pública se autorizar.
alter table public.workers add column contact_consent boolean not null default false;
alter table public.workers add column photo_consent   boolean not null default false;

-- ---------- NOVAS TABELAS ---------------------------------------------

-- INTERESSES: quem demonstrou interesse em qual oportunidade.
create table public.interests (
  id             uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  status         public.interest_status not null default 'enviado',
  created_at     timestamptz not null default now(),
  unique (opportunity_id, user_id)
);
create index interests_opp_idx  on public.interests (opportunity_id);
create index interests_user_idx on public.interests (user_id);

-- CONSENTIMENTOS: prova de que a pessoa aceitou os Termos e a Política (LGPD).
create table public.consents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null,
  version     text not null,
  accepted_at timestamptz not null default now(),
  unique (user_id, kind, version)
);

-- REGISTRO DE CONTATOS: quem pediu o telefone de quem (auditoria; só admin lê).
create table public.contact_logs (
  id                uuid primary key default gen_random_uuid(),
  requester_user_id uuid references public.profiles (id) on delete set null,
  target_user_id    uuid references public.profiles (id) on delete set null,
  kind              text not null,
  ref_id            uuid,
  created_at        timestamptz not null default now()
);

-- ---------- FUNÇÕES AUXILIARES (usadas nas políticas) ------------------
-- Estas funções existem porque uma política NÃO pode consultar outra tabela
-- que o usuário não pode ler. Elas rodam com direitos do dono (security definer).

create or replace function public.is_opportunity_owner(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.opportunities where id = p_id and creator_user_id = auth.uid());
$$;

create or replace function public.opportunity_accepts_interest(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.opportunities o
    join public.profiles p on p.id = o.creator_user_id
    where o.id = p_id and o.status = 'aberta' and p.status = 'ativo'
      and o.creator_user_id <> auth.uid()
  );
$$;

-- Protege colunas dos interesses: dono da oportunidade só muda o status
-- (para visto ou contatado); ninguém muda ids nem data.
create or replace function public.protect_interest()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.opportunity_id is distinct from old.opportunity_id
       or new.user_id is distinct from old.user_id
       or new.created_at is distinct from old.created_at
       or new.status not in ('visto', 'contatado') then
      raise exception 'Alteração não permitida.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger interests_protect before update on public.interests
  for each row execute function public.protect_interest();

-- ---------- SEGURANÇA (RLS) DAS NOVAS TABELAS --------------------------
alter table public.interests    enable row level security;
alter table public.consents     enable row level security;
alter table public.contact_logs enable row level security;

revoke all on public.interests, public.consents, public.contact_logs from anon;
-- Defesa extra: ninguém escreve em admin_roles / consents / contact_logs pelo site.
revoke insert, update, delete on public.admin_roles  from authenticated;
revoke insert, update, delete on public.consents     from authenticated;
revoke insert, update, delete on public.contact_logs from authenticated;

create policy interests_select on public.interests for select to authenticated
  using (user_id = (select auth.uid()) or public.is_opportunity_owner(opportunity_id) or public.is_admin());
create policy interests_insert on public.interests for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_active_user()
              and public.opportunity_accepts_interest(opportunity_id) and status = 'enviado');
create policy interests_update on public.interests for update to authenticated
  using (public.is_opportunity_owner(opportunity_id) or public.is_admin())
  with check (public.is_opportunity_owner(opportunity_id) or public.is_admin());
create policy interests_delete on public.interests for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy consents_select on public.consents for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy contact_logs_select on public.contact_logs for select to authenticated
  using (public.is_admin());

-- ---------- VITRINES PÚBLICAS (substitui as da migração 1) -------------
-- Mudanças: só lista quem AUTORIZOU contato; foto só se AUTORIZOU a foto;
-- all_cities permite filtrar por cidade sem consulta complexa.
drop view public.public_workers;
drop view public.public_opportunities;

create view public.public_workers with (security_invoker = false) as
  select w.id, p.name, w.category, w.services, w.description, w.city,
         w.available_cities, array_append(w.available_cities, w.city) as all_cities,
         w.availability, w.availability_note, w.availability_date,
         case when w.photo_consent then w.photo_url end as photo_url,
         w.audio_url, w.created_at
  from public.workers w
  join public.profiles p on p.id = w.user_id
  where w.status = 'disponivel' and w.contact_consent and p.status = 'ativo';

create view public.public_opportunities with (security_invoker = false) as
  select o.id, o.title, o.role, o.type, o.category, o.description,
         o.description_audio_url, o.city, o.location, o.date, o.start_time,
         o.end_time, o.period_start, o.period_end, o.payment_amount,
         o.payment_type, o.status, o.created_at, p.name as creator_name
  from public.opportunities o
  join public.profiles p on p.id = o.creator_user_id
  where o.status = 'aberta' and p.status = 'ativo';

grant select on public.public_workers, public.public_opportunities to anon, authenticated;

-- ---------- CONTATO (WhatsApp) COM REGISTRO ----------------------------
-- Substituem as da migração 1: agora exigem consentimento e deixam registro.
-- Mensagens que começam com "MNR:" são mostradas ao usuário pelo site.

create or replace function public.get_worker_contact(p_worker_id uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare v_phone text; v_target uuid;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'MNR: Entre na sua conta para falar com esta pessoa.' using errcode = '42501';
  end if;
  select p.phone, p.id into v_phone, v_target
  from public.workers w join public.profiles p on p.id = w.user_id
  where w.id = p_worker_id and w.status = 'disponivel' and w.contact_consent and p.status = 'ativo';
  if v_phone is null then
    raise exception 'MNR: Este contato não está disponível.' using errcode = '42501';
  end if;
  insert into public.contact_logs (requester_user_id, target_user_id, kind, ref_id)
  values (auth.uid(), v_target, 'worker', p_worker_id);
  return v_phone;
end;
$$;

create or replace function public.get_opportunity_contact(p_opportunity_id uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare v_phone text; v_target uuid;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'MNR: Entre na sua conta para falar com esta pessoa.' using errcode = '42501';
  end if;
  select p.phone, p.id into v_phone, v_target
  from public.opportunities o join public.profiles p on p.id = o.creator_user_id
  where o.id = p_opportunity_id and o.status = 'aberta' and p.status = 'ativo';
  if v_phone is null then
    raise exception 'MNR: Este contato não está disponível.' using errcode = '42501';
  end if;
  insert into public.contact_logs (requester_user_id, target_user_id, kind, ref_id)
  values (auth.uid(), v_target, 'opportunity', p_opportunity_id);
  return v_phone;
end;
$$;

-- INTERESSADOS: só o dono da oportunidade (ou admin) vê nome e cidade de quem se interessou.
create or replace function public.list_interested(p_opportunity_id uuid)
returns table (interest_id uuid, name text, city text, status public.interest_status,
               created_at timestamptz, worker_id uuid)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not (public.is_opportunity_owner(p_opportunity_id) or public.is_admin()) then
    raise exception 'MNR: Você não tem permissão para ver esta lista.' using errcode = '42501';
  end if;
  return query
    select i.id, p.name, p.city, i.status, i.created_at,
           (select w.id from public.workers w
             where w.user_id = i.user_id and w.status = 'disponivel' and w.contact_consent limit 1)
    from public.interests i
    join public.profiles p on p.id = i.user_id
    where i.opportunity_id = p_opportunity_id
    order by i.created_at desc;
end;
$$;

-- Telefone de quem demonstrou interesse: só o dono da oportunidade.
create or replace function public.get_interested_contact(p_interest_id uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare v_phone text; v_target uuid; v_opp uuid;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'MNR: Entre na sua conta para ver o contato.' using errcode = '42501';
  end if;
  select i.opportunity_id, p.phone, p.id into v_opp, v_phone, v_target
  from public.interests i join public.profiles p on p.id = i.user_id
  where i.id = p_interest_id and p.status = 'ativo';
  if v_opp is null or not public.is_opportunity_owner(v_opp) then
    raise exception 'MNR: Este contato não está disponível.' using errcode = '42501';
  end if;
  insert into public.contact_logs (requester_user_id, target_user_id, kind, ref_id)
  values (auth.uid(), v_target, 'interest', p_interest_id);
  return v_phone;
end;
$$;

-- ---------- CONSENTIMENTO E EXCLUSÃO DE CONTA (LGPD) -------------------
create or replace function public.accept_terms(p_version text, p_name text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'MNR: Entre na sua conta.' using errcode = '42501';
  end if;
  if p_name is null or char_length(btrim(p_name)) = 0 then
    raise exception 'MNR: Escreva seu nome.' using errcode = '22023';
  end if;
  update public.profiles set name = left(btrim(p_name), 120) where id = auth.uid();
  insert into public.consents (user_id, kind, version) values (auth.uid(), 'termos', p_version)
    on conflict (user_id, kind, version) do nothing;
  insert into public.consents (user_id, kind, version) values (auth.uid(), 'privacidade', p_version)
    on conflict (user_id, kind, version) do nothing;
end;
$$;

-- Apaga a conta e, em cascata, perfil, trabalhador, oportunidades, interesses,
-- denúncias feitas e consentimentos. O registro de contatos fica anonimizado.
-- (Os arquivos de foto e áudio são apagados pelo site ANTES de chamar esta função.)
create or replace function public.delete_my_account()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'MNR: Entre na sua conta.' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------- PAINEL ADMINISTRATIVO --------------------------------------
create or replace function public.admin_stats()
returns json
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'MNR: Acesso restrito.' using errcode = '42501';
  end if;
  return json_build_object(
    'users',               (select count(*) from public.profiles),
    'users_blocked',       (select count(*) from public.profiles where status = 'bloqueado'),
    'workers',             (select count(*) from public.workers),
    'workers_available',   (select count(*) from public.workers where status = 'disponivel'),
    'opportunities',       (select count(*) from public.opportunities),
    'opportunities_open',  (select count(*) from public.opportunities where status = 'aberta'),
    'interests',           (select count(*) from public.interests),
    'reports_pending',     (select count(*) from public.reports where status = 'pendente')
  );
end;
$$;

-- ---------- PERMISSÕES DAS FUNÇÕES -------------------------------------
revoke execute on function public.get_worker_contact(uuid)          from public, anon;
revoke execute on function public.get_opportunity_contact(uuid)     from public, anon;
revoke execute on function public.list_interested(uuid)             from public, anon;
revoke execute on function public.get_interested_contact(uuid)      from public, anon;
revoke execute on function public.accept_terms(text, text)          from public, anon;
revoke execute on function public.delete_my_account()               from public, anon;
revoke execute on function public.admin_stats()                     from public, anon;
grant  execute on function public.get_worker_contact(uuid)          to authenticated;
grant  execute on function public.get_opportunity_contact(uuid)     to authenticated;
grant  execute on function public.list_interested(uuid)             to authenticated;
grant  execute on function public.get_interested_contact(uuid)      to authenticated;
grant  execute on function public.accept_terms(text, text)          to authenticated;
grant  execute on function public.delete_my_account()               to authenticated;
grant  execute on function public.admin_stats()                     to authenticated;

-- ---------- ARMAZENAMENTO (Storage): fotos e áudios --------------------
-- Cada pessoa só grava na PRÓPRIA pasta (nome da pasta = id do usuário),
-- com limite de tamanho e formato. Buckets públicos: quem tem o endereço
-- (um nome aleatório difícil de adivinhar) consegue abrir o arquivo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('worker-photos',     'worker-photos',     true, 3145728,
     array['image/jpeg', 'image/png', 'image/webp']),
  ('worker-audio',      'worker-audio',      true, 5242880,
     array['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/aac', 'audio/x-m4a']),
  ('opportunity-audio', 'opportunity-audio', true, 5242880,
     array['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/aac', 'audio/x-m4a'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists mnr_storage_insert on storage.objects;
drop policy if exists mnr_storage_update on storage.objects;
drop policy if exists mnr_storage_delete on storage.objects;
drop policy if exists mnr_storage_select on storage.objects;

create policy mnr_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('worker-photos', 'worker-audio', 'opportunity-audio')
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.is_active_user());
create policy mnr_storage_update on storage.objects for update to authenticated
  using (bucket_id in ('worker-photos', 'worker-audio', 'opportunity-audio')
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('worker-photos', 'worker-audio', 'opportunity-audio')
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy mnr_storage_delete on storage.objects for delete to authenticated
  using (bucket_id in ('worker-photos', 'worker-audio', 'opportunity-audio')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy mnr_storage_select on storage.objects for select to authenticated
  using (bucket_id in ('worker-photos', 'worker-audio', 'opportunity-audio')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
