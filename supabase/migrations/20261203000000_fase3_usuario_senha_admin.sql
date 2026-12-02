-- =====================================================================
-- MIGRAÇÃO 3 — LOGIN POR E-MAIL E SENHA (SEM SMS) + ADMINISTRADOR ÚNICO + BAIRRO DO TRABALHADOR
-- STATUS: NÃO EXECUTADO. Rode DEPOIS das migrações 1 e 2.
-- * Login pelo Supabase Auth com e-mail e senha (recuperação de senha por e-mail). Sem SMS.
-- * Telefone deixa de ser login: vira só o WhatsApp de contato, informado pela pessoa.
-- * Um único administrador (tabela admin_roles com no máximo 1 linha).
-- * Toda mudança de status feita por administrador entra automaticamente em admin_actions.
-- =====================================================================

-- ---------- NOVOS VALORES DE STATUS ------------------------------------
alter type public.user_status add value if not exists 'suspenso';
alter type public.opp_status  add value if not exists 'removida';
-- (opp 'bloqueada' = oculta pelo administrador; 'removida' = excluída, mas o registro é preservado)

-- ---------- PERFIL: e-mail (cópia do login) e WhatsApp opcional --------
alter table public.profiles add column email text;
alter table public.profiles drop constraint if exists profiles_phone_key;
alter table public.profiles alter column phone drop not null;
alter table public.profiles add constraint profiles_phone_fmt
  check (phone is null or phone ~ '^\+?[0-9]{10,15}$');

-- ---------- TRABALHADOR: bairro ------------------------------------------
alter table public.workers add column neighborhood text;
alter table public.workers add constraint workers_neighborhood_len
  check (neighborhood is null or char_length(neighborhood) <= 100);

-- ---------- CRIAÇÃO DO PERFIL AO CADASTRAR -----------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, lower(new.email), nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 120), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Usuário comum não muda id, e-mail do perfil, status nem data de criação. O WhatsApp ele pode mudar.
create or replace function public.protect_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.status is distinct from old.status
       or new.created_at is distinct from old.created_at then
      raise exception 'Alteração não permitida.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Usuário comum também não oculta/remove (nem desfaz) publicações.
create or replace function public.protect_opportunity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      if new.status::text in ('bloqueada', 'removida') then
        raise exception 'Alteração não permitida.' using errcode = '42501';
      end if;
    else
      if new.creator_user_id is distinct from old.creator_user_id then
        raise exception 'Alteração não permitida.' using errcode = '42501';
      end if;
      if new.status is distinct from old.status
         and (new.status::text in ('bloqueada', 'removida') or old.status::text in ('bloqueada', 'removida')) then
        raise exception 'Alteração não permitida.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- ---------- ADMINISTRADOR ÚNICO ----------------------------------------
-- No máximo UMA linha em admin_roles. Só se insere pelo SQL Editor (veja supabase/admin-setup.sql).
create unique index admin_roles_single on public.admin_roles ((true));

-- ---------- HISTÓRICO ADMINISTRATIVO (auditoria) -----------------------
create table public.admin_actions (
  id            uuid primary key default gen_random_uuid(),
  admin_user_id uuid references public.profiles (id) on delete set null,
  admin_email   text,
  action        text not null,         -- ex.: usuario_bloqueado, publicacao_removida, denuncia_resolvida
  target_type   text not null,         -- user | worker | opportunity | report
  target_id     uuid not null,
  target_label  text,
  details       text,
  created_at    timestamptz not null default now()
);
create index admin_actions_created_idx on public.admin_actions (created_at desc);
alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from anon;
revoke insert, update, delete on public.admin_actions from authenticated;
create policy admin_actions_select on public.admin_actions for select to authenticated
  using (public.is_admin());
-- (sem política de escrita: só o gatilho abaixo grava; ninguém altera nem apaga o histórico pelo site)

-- Grava SOZINHO toda mudança de status feita por administrador. Não depende do site.
create or replace function public.log_admin_status_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_kind text; v_label text; v_mail text;
begin
  if auth.uid() is null or not public.is_admin() or new.status is not distinct from old.status then
    return new;
  end if;
  select email into v_mail from public.profiles where id = auth.uid();
  if tg_table_name = 'profiles' then
    v_kind := 'user'; v_label := coalesce(new.name, 'sem nome') || ' <' || coalesce(new.email, '') || '>';
  elsif tg_table_name = 'workers' then
    v_kind := 'worker'; v_label := new.category || ' em ' || new.city;
  elsif tg_table_name = 'opportunities' then
    v_kind := 'opportunity'; v_label := new.title || ' em ' || new.city;
  else
    v_kind := 'report'; v_label := new.reason;
  end if;
  insert into public.admin_actions (admin_user_id, admin_email, action, target_type, target_id, target_label, details)
  values (auth.uid(), v_mail,
          case tg_table_name
            when 'profiles'      then 'usuario_' || new.status::text
            when 'workers'       then 'trabalhador_' || new.status::text
            when 'opportunities' then 'publicacao_' || new.status::text
            else 'denuncia_' || new.status::text end,
          v_kind, new.id, v_label, 'de ' || old.status::text || ' para ' || new.status::text);
  return new;
end;
$$;
create trigger profiles_admin_log  after update on public.profiles      for each row execute function public.log_admin_status_change();
create trigger workers_admin_log   after update on public.workers       for each row execute function public.log_admin_status_change();
create trigger opp_admin_log       after update on public.opportunities for each row execute function public.log_admin_status_change();
create trigger reports_admin_log   after update on public.reports       for each row execute function public.log_admin_status_change();

-- Administrador não pode se bloquear/suspender (evita trancar a si mesmo).
create or replace function public.protect_admin_self()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status::text <> 'ativo' and exists (select 1 from public.admin_roles where user_id = new.id) then
    raise exception 'MNR: A conta do administrador não pode ser suspensa ou bloqueada.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger profiles_protect_admin before update on public.profiles
  for each row execute function public.protect_admin_self();

-- ---------- CONTATO: o WhatsApp agora é opcional --------------------------
create or replace function public.get_worker_contact(p_worker_id uuid)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare v_phone text; v_target uuid; v_found boolean;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'MNR: Entre na sua conta para falar com esta pessoa.' using errcode = '42501';
  end if;
  select p.phone, p.id, true into v_phone, v_target, v_found
  from public.workers w join public.profiles p on p.id = w.user_id
  where w.id = p_worker_id and w.status = 'disponivel' and w.contact_consent and p.status = 'ativo';
  if v_found is not true then
    raise exception 'MNR: Este contato não está disponível.' using errcode = '42501';
  end if;
  if v_phone is null then
    raise exception 'MNR: Esta pessoa ainda não informou um WhatsApp.' using errcode = '42501';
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
declare v_phone text; v_target uuid; v_found boolean;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'MNR: Entre na sua conta para falar com esta pessoa.' using errcode = '42501';
  end if;
  select p.phone, p.id, true into v_phone, v_target, v_found
  from public.opportunities o join public.profiles p on p.id = o.creator_user_id
  where o.id = p_opportunity_id and o.status = 'aberta' and p.status = 'ativo';
  if v_found is not true then
    raise exception 'MNR: Este contato não está disponível.' using errcode = '42501';
  end if;
  if v_phone is null then
    raise exception 'MNR: Esta pessoa ainda não informou um WhatsApp.' using errcode = '42501';
  end if;
  insert into public.contact_logs (requester_user_id, target_user_id, kind, ref_id)
  values (auth.uid(), v_target, 'opportunity', p_opportunity_id);
  return v_phone;
end;
$$;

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
  if v_phone is null then
    raise exception 'MNR: Esta pessoa ainda não informou um WhatsApp.' using errcode = '42501';
  end if;
  insert into public.contact_logs (requester_user_id, target_user_id, kind, ref_id)
  values (auth.uid(), v_target, 'interest', p_interest_id);
  return v_phone;
end;
$$;

-- ---------- PAINEL: NÚMEROS (substitui a versão da migração 2) ---------------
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
    'users_blocked',       (select count(*) from public.profiles where status::text = 'bloqueado'),
    'users_suspended',     (select count(*) from public.profiles where status::text = 'suspenso'),
    'workers',             (select count(*) from public.workers),
    'workers_available',   (select count(*) from public.workers where status = 'disponivel'),
    'contractors',         (select count(distinct creator_user_id) from public.opportunities),
    'opportunities',       (select count(*) from public.opportunities),
    'opportunities_open',  (select count(*) from public.opportunities where status = 'aberta'),
    'opportunities_closed',(select count(*) from public.opportunities where status::text in ('encerrada', 'preenchida')),
    'opportunities_hidden',(select count(*) from public.opportunities where status::text in ('bloqueada', 'removida')),
    'interests',           (select count(*) from public.interests),
    'reports_total',       (select count(*) from public.reports),
    'reports_pending',     (select count(*) from public.reports where status = 'pendente')
  );
end;
$$;

-- ---------- VITRINE DE TRABALHADORES (adiciona o bairro) ----------------
drop view public.public_workers;
create view public.public_workers with (security_invoker = false) as
  select w.id, p.name, w.category, w.services, w.description, w.city, w.neighborhood,
         w.available_cities, array_append(w.available_cities, w.city) as all_cities,
         w.availability, w.availability_note, w.availability_date,
         case when w.photo_consent then w.photo_url end as photo_url,
         w.audio_url, w.created_at
  from public.workers w
  join public.profiles p on p.id = w.user_id
  where w.status = 'disponivel' and w.contact_consent and p.status::text = 'ativo';
grant select on public.public_workers to anon, authenticated;

-- ---------- PERMISSÕES -------------------------------------------------------
revoke execute on function public.log_admin_status_change() from public, anon, authenticated;
revoke execute on function public.protect_admin_self()      from public, anon, authenticated;
