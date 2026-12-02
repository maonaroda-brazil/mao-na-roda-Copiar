-- =====================================================================
-- TESTES DA MIGRAÇÃO 2. STATUS: NÃO EXECUTADO.
-- Rode DEPOIS das migrações 1 e 2. SQL Editor > New query > colar > Run.
-- Tudo roda numa transação com ROLLBACK no fim. Veja a aba "Messages":
-- deve haver "OK T21" ... "OK T41". Qualquer "FALHOU" interrompe o teste.
-- =====================================================================
begin;

insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '5535900000001'),   -- Ana (trabalhadora e interessada)
  ('00000000-0000-0000-0000-0000000000b2', '5535900000002'),   -- Bia (contratante)
  ('00000000-0000-0000-0000-0000000000d4', '5535900000004'),   -- Dan (outra pessoa)
  ('00000000-0000-0000-0000-0000000000c3', '5535900000003');   -- Carlos (administrador)
insert into public.admin_roles (user_id) values ('00000000-0000-0000-0000-0000000000c3');
-- (migração 3) o WhatsApp agora é informado pela pessoa; aqui copiamos o número de teste para o perfil
update public.profiles p set phone = u.phone from auth.users u where u.id = p.id;
update public.profiles set name = 'Ana' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set name = 'Bia' where id = '00000000-0000-0000-0000-0000000000b2';
update public.profiles set name = 'Dan' where id = '00000000-0000-0000-0000-0000000000d4';

-- ===== como ANA =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

insert into public.workers (user_id, category, services, city, contact_consent, photo_consent, photo_url)
values ('00000000-0000-0000-0000-0000000000a1', 'Construção', array['Pedreiro'], 'Monte Belo', true, false, 'http://x/foto.jpg');

do $$ begin
  perform public.accept_terms('v1', 'Ana Silva');
  perform public.accept_terms('v1', 'Ana Silva');
  if (select count(*) from public.consents where user_id = auth.uid()) <> 2 then raise exception 'FALHOU T21: consentimentos (esperado 2, sem duplicar)'; end if;
  if (select name from public.profiles where id = auth.uid()) <> 'Ana Silva' then raise exception 'FALHOU T22: nome não salvo'; end if;
  raise notice 'OK T21/T22: aceite dos termos grava consentimento e nome, sem duplicar';
  begin
    insert into public.consents (user_id, kind, version) values (auth.uid(), 'termos', 'v9');
    raise exception 'FALHOU T23: usuário gravou consentimento direto';
  exception when insufficient_privilege then raise notice 'OK T23: consentimento só pela função'; end;
end $$;

-- Storage: só na própria pasta
do $$ begin
  insert into storage.objects (bucket_id, name, owner) values ('worker-photos', '00000000-0000-0000-0000-0000000000a1/a.jpg', auth.uid());
  raise notice 'OK T24: upload na própria pasta';
  begin
    insert into storage.objects (bucket_id, name, owner) values ('worker-photos', '00000000-0000-0000-0000-0000000000b2/a.jpg', auth.uid());
    raise exception 'FALHOU T25: upload na pasta de outra pessoa';
  exception when insufficient_privilege then raise notice 'OK T25: não grava na pasta de outra pessoa'; end;
end $$;
reset role;

-- ===== como BIA: publica oportunidade =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
insert into public.opportunities (id, creator_user_id, title, type, category, city, payment_type)
values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000b2', 'Ajudante', 'diaria', 'Construção', 'Monte Belo', 'a_combinar');

do $$ begin
  begin
    insert into public.interests (opportunity_id, user_id) values ('00000000-0000-0000-0000-00000000f001', auth.uid());
    raise exception 'FALHOU T26: dono demonstrou interesse na própria oportunidade';
  exception when insufficient_privilege then raise notice 'OK T26: ninguém se interessa pela própria oportunidade'; end;
end $$;
reset role;

-- ===== como ANA: demonstra interesse =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
insert into public.interests (opportunity_id, user_id) values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000a1');

do $$ begin
  begin
    insert into public.interests (opportunity_id, user_id) values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000a1');
    raise exception 'FALHOU T27: interesse duplicado aceito';
  exception when unique_violation then raise notice 'OK T27: interesse duplicado bloqueado'; end;
  begin
    insert into public.interests (opportunity_id, user_id) values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000d4');
    raise exception 'FALHOU T28: Ana registrou interesse em nome de outra pessoa';
  exception when insufficient_privilege then raise notice 'OK T28: não dá para registrar interesse em nome de outro'; end;
  begin
    perform public.get_interested_contact((select id from public.interests limit 1));
    raise exception 'FALHOU T29: interessada pegou o próprio telefone via função do dono';
  exception when insufficient_privilege then raise notice 'OK T29: só o dono da oportunidade acessa contato de interessados'; end;
end $$;
reset role;

-- ===== como DAN (outra pessoa) =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.interests) <> 0 then raise exception 'FALHOU T30: Dan enxerga interesses alheios'; end if;
  begin
    perform * from public.list_interested('00000000-0000-0000-0000-00000000f001');
    raise exception 'FALHOU T31: Dan listou interessados';
  exception when insufficient_privilege then raise notice 'OK T30/T31: terceiros não veem interesses nem a lista'; end;
end $$;
reset role;

-- ===== como BIA: vê interessados, pega contato, marca status =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
do $$
declare v text; iid uuid;
begin
  if (select count(*) from public.list_interested('00000000-0000-0000-0000-00000000f001')) <> 1 then raise exception 'FALHOU T32: dono não vê o interessado'; end if;
  select interest_id into iid from public.list_interested('00000000-0000-0000-0000-00000000f001');
  v := public.get_interested_contact(iid);
  if v <> '5535900000001' then raise exception 'FALHOU T33: contato do interessado incorreto'; end if;
  raise notice 'OK T32/T33: dono vê interessados e o contato deles';
  update public.interests set status = 'contatado' where id = iid;
  begin
    update public.interests set status = 'enviado' where id = iid;
    raise exception 'FALHOU T34: status voltou para enviado';
  exception when insufficient_privilege then raise notice 'OK T34: dono só muda status para visto/contatado'; end;
  v := public.get_worker_contact((select id from public.public_workers limit 1));
  if v <> '5535900000001' then raise exception 'FALHOU T35: contato do trabalhador'; end if;
  raise notice 'OK T35: contato do trabalhador liberado a quem está logado';
end $$;
reset role;

-- Foto só pública com autorização; trabalhador sem consentimento não aparece
set local role anon;
do $$ begin
  if (select photo_url from public.public_workers limit 1) is not null then raise exception 'FALHOU T36: foto pública sem autorização'; end if;
  raise notice 'OK T36: foto não aparece sem autorização';
end $$;
reset role;
update public.workers set contact_consent = false;
set local role anon;
do $$ begin
  if (select count(*) from public.public_workers) <> 0 then raise exception 'FALHOU T37: trabalhador sem autorização de contato aparece'; end if;
  raise notice 'OK T37: sem autorização de contato, não aparece na lista';
end $$;
reset role;
update public.workers set contact_consent = true;

-- ===== ADMIN bloqueia Dan; Dan não publica =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (public.admin_stats() ->> 'users')::int <> 5 and (public.admin_stats() ->> 'users')::int <> 4 then raise exception 'FALHOU T38: admin_stats'; end if;
  update public.profiles set status = 'bloqueado' where id = '00000000-0000-0000-0000-0000000000d4';
  if (select count(*) from public.contact_logs) < 3 then raise exception 'FALHOU T38: registro de contatos'; end if;
  raise notice 'OK T38: admin vê estatísticas e o registro de contatos';
end $$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  begin
    insert into public.opportunities (creator_user_id, title, type, city, payment_type) values (auth.uid(), 'x', 'diaria', 'Areado', 'a_combinar');
    raise exception 'FALHOU T39: usuário bloqueado publicou';
  exception when insufficient_privilege then raise notice 'OK T39: usuário bloqueado não publica'; end;
end $$;
reset role;

-- Usuário comum não lê o registro de contatos nem as estatísticas
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.contact_logs) <> 0 then raise exception 'FALHOU T40: usuário lê registro de contatos'; end if;
  begin perform public.admin_stats(); raise exception 'FALHOU T40: usuário chamou admin_stats';
  exception when insufficient_privilege then raise notice 'OK T40: registro de contatos e estatísticas só para admin'; end;
  perform public.delete_my_account();
end $$;
reset role;

do $$ begin
  if exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000a1') then raise exception 'FALHOU T41: conta não foi apagada'; end if;
  if exists (select 1 from public.interests) then raise exception 'FALHOU T41: interesses não foram apagados junto'; end if;
  if (select count(*) from public.contact_logs where requester_user_id is null) = 0 and (select count(*) from public.contact_logs where target_user_id is null) = 0 then
    raise exception 'FALHOU T41: registro de contatos deveria ficar anonimizado'; end if;
  raise notice 'OK T41: exclusão de conta apaga os dados em cascata e anonimiza o registro de contatos';
end $$;

rollback;
