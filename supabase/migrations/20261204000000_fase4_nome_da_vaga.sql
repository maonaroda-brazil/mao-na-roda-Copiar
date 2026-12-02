-- Fase 4: o nome mostrado na vaga ("Quem publicou") fica na própria vaga,
-- sem mudar o nome da conta de quem publica. Não apaga nada.
alter table public.opportunities add column contact_name text;
alter table public.opportunities add constraint opp_contact_name_len
  check (contact_name is null or char_length(contact_name) <= 120);

create or replace view public.public_opportunities with (security_invoker = false) as
  select o.id, o.title, o.role, o.type, o.category, o.description,
         o.description_audio_url, o.city, o.location, o.date, o.start_time,
         o.end_time, o.period_start, o.period_end, o.payment_amount,
         o.payment_type, o.status, o.created_at,
         coalesce(nullif(btrim(o.contact_name), ''), p.name) as creator_name
  from public.opportunities o
  join public.profiles p on p.id = o.creator_user_id
  where o.status = 'aberta' and p.status::text = 'ativo';
grant select on public.public_opportunities to anon, authenticated;
