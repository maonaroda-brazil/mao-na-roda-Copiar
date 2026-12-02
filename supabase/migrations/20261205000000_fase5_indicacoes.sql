-- Fase 5: indicações de profissionais (reputação calculada pelo banco) e
-- vagas com data vencida deixam de aparecer. Não apaga nada.

create table public.recommendations (
  id                  uuid primary key default gen_random_uuid(),
  recommender_user_id uuid not null references public.profiles (id) on delete cascade,
  worker_id           uuid not null references public.workers (id) on delete cascade,
  created_at          timestamptz not null default now(),
  unique (recommender_user_id, worker_id)          -- uma indicação por pessoa, por profissional
);
create index recommendations_worker_idx on public.recommendations (worker_id);

alter table public.recommendations enable row level security;
revoke all on public.recommendations from anon;
revoke insert, update, delete on public.recommendations from authenticated;   -- só a função abaixo grava
grant select on public.recommendations to authenticated;
create policy recommendations_select on public.recommendations for select to authenticated
  using (recommender_user_id = (select auth.uid()) or public.is_admin());

-- Indicar: valida login, disponibilidade, não ser a própria pessoa e não repetir.
create or replace function public.recommend_worker(p_worker_id uuid)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare v_owner uuid;
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'MNR: Entre na sua conta para indicar.' using errcode = '42501';
  end if;
  select w.user_id into v_owner
  from public.workers w join public.profiles p on p.id = w.user_id
  where w.id = p_worker_id and w.status = 'disponivel' and w.contact_consent and p.status::text = 'ativo';
  if v_owner is null then
    raise exception 'MNR: Este profissional não está disponível.' using errcode = '42501';
  end if;
  if v_owner = auth.uid() then
    raise exception 'MNR: Você não pode indicar a si mesmo.' using errcode = '42501';
  end if;
  begin
    insert into public.recommendations (recommender_user_id, worker_id) values (auth.uid(), p_worker_id);
  exception when unique_violation then
    raise exception 'MNR: Você já indicou este profissional.' using errcode = '23505';
  end;
  return (select count(*)::int from public.recommendations where worker_id = p_worker_id);
end;
$$;

-- Para a tela: eu já indiquei? este perfil é meu?
create or replace function public.recommendation_state(p_worker_id uuid)
returns json
language sql stable security definer set search_path = ''
as $$
  select json_build_object(
    'recommended', exists (select 1 from public.recommendations r where r.worker_id = p_worker_id and r.recommender_user_id = auth.uid()),
    'own',         exists (select 1 from public.workers w where w.id = p_worker_id and w.user_id = auth.uid()));
$$;

revoke execute on function public.recommend_worker(uuid)       from public, anon;
revoke execute on function public.recommendation_state(uuid)   from public, anon;
grant  execute on function public.recommend_worker(uuid)       to authenticated;
grant  execute on function public.recommendation_state(uuid)   to authenticated;

-- Vitrine de trabalhadores: contagem e nível calculados aqui (ninguém edita).
create or replace view public.public_workers with (security_invoker = false) as
  select w.id, p.name, w.category, w.services, w.description, w.city, w.neighborhood,
         w.available_cities, array_append(w.available_cities, w.city) as all_cities,
         w.availability, w.availability_note, w.availability_date,
         case when w.photo_consent then w.photo_url end as photo_url,
         w.audio_url, w.created_at,
         (select count(*)::int from public.recommendations r where r.worker_id = w.id) as recommendation_count,
         case when (select count(*) from public.recommendations r where r.worker_id = w.id) >= 10 then 'muito_indicado'
              when (select count(*) from public.recommendations r where r.worker_id = w.id) >= 3  then 'indicado'
              else 'novo' end as reputation
  from public.workers w
  join public.profiles p on p.id = w.user_id
  where w.status = 'disponivel' and w.contact_consent and p.status::text = 'ativo';
grant select on public.public_workers to anon, authenticated;

-- Vagas: some quando a data (ou o fim do período) já passou. "De imediato" (sem data) continua.
create or replace view public.public_opportunities with (security_invoker = false) as
  select o.id, o.title, o.role, o.type, o.category, o.description,
         o.description_audio_url, o.city, o.location, o.date, o.start_time,
         o.end_time, o.period_start, o.period_end, o.payment_amount,
         o.payment_type, o.status, o.created_at,
         coalesce(nullif(btrim(o.contact_name), ''), p.name) as creator_name
  from public.opportunities o
  join public.profiles p on p.id = o.creator_user_id
  where o.status = 'aberta' and p.status::text = 'ativo'
    and (coalesce(o.period_end, o.date) is null
         or coalesce(o.period_end, o.date) >= (now() at time zone 'America/Sao_Paulo')::date);
grant select on public.public_opportunities to anon, authenticated;
