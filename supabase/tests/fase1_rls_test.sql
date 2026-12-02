-- =====================================================================
-- TESTES DA FASE 1 (segurança do banco). STATUS: NÃO EXECUTADO.
-- Como rodar: Supabase > SQL Editor > New query > colar > Run.
-- Tudo roda dentro de uma transação e termina em ROLLBACK: não deixa dados.
-- Cada teste imprime "OK" ou interrompe com "FALHOU". Veja a aba "Messages".
-- Se o INSERT em auth.users reclamar de alguma coluna, me envie a mensagem.
-- =====================================================================
begin;

insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '5535900000001'),   -- Ana (trabalhadora)
  ('00000000-0000-0000-0000-0000000000b2', '5535900000002'),   -- Bia (contratante)
  ('00000000-0000-0000-0000-0000000000c3', '5535900000003');   -- Carlos (administrador)

insert into public.admin_roles (user_id) values ('00000000-0000-0000-0000-0000000000c3');
-- (migração 3) o WhatsApp agora é informado pela pessoa; aqui copiamos o número de teste para o perfil
update public.profiles p set phone = u.phone from auth.users u where u.id = p.id;
update public.profiles set name = 'Ana',    city = 'Monte Belo' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set name = 'Bia',    city = 'Guaxupé'    where id = '00000000-0000-0000-0000-0000000000b2';
update public.profiles set name = 'Carlos'                      where id = '00000000-0000-0000-0000-0000000000c3';

do $$ begin
  if (select count(*) from public.profiles) <> 3 then raise exception 'FALHOU T1: perfis não foram criados pelo gatilho'; end if;
  raise notice 'OK T1: cada login gerou um perfil';
end $$;

-- ===== como ANA =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

insert into public.workers (user_id, category, services, city, description)
values ('00000000-0000-0000-0000-0000000000a1', 'Construção', array['Pedreiro','Pintor'], 'Monte Belo', 'Faço reformas.');

-- Se a migração 2 já foi aplicada, a vitrine exige contact_consent: ativamos para este teste.
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'workers' and column_name = 'contact_consent') then
    execute 'update public.workers set contact_consent = true, photo_consent = false where user_id = ''00000000-0000-0000-0000-0000000000a1''';
  end if;
end $$;

do $$ begin
  begin
    insert into public.workers (user_id, category, city) values ('00000000-0000-0000-0000-0000000000b2', 'Limpeza', 'Guaxupé');
    raise exception 'FALHOU T2: Ana criou trabalhador em nome da Bia';
  exception when insufficient_privilege then raise notice 'OK T2: não dá para cadastrar em nome de outra pessoa'; end;
end $$;

do $$ begin
  begin
    update public.workers set status = 'bloqueado' where user_id = '00000000-0000-0000-0000-0000000000a1';
    raise exception 'FALHOU T3: usuário se bloqueou/alterou status proibido';
  exception when insufficient_privilege then raise notice 'OK T3: usuário não mexe no status de bloqueio'; end;
end $$;

do $$ begin
  begin
    update public.profiles set status = 'bloqueado' where id = '00000000-0000-0000-0000-0000000000a1';
    raise exception 'FALHOU T4: usuário alterou o próprio status';
  exception when insufficient_privilege then raise notice 'OK T4: usuário não altera o próprio status de conta'; end;
end $$;

do $$ begin
  begin
    insert into public.admin_roles (user_id) values ('00000000-0000-0000-0000-0000000000a1');
    raise exception 'FALHOU T5: usuário virou administrador';
  exception when insufficient_privilege then raise notice 'OK T5: usuário não vira administrador'; end;
end $$;

reset role;

-- ===== como BIA =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;

insert into public.opportunities (creator_user_id, title, type, category, city, payment_type, payment_amount)
values ('00000000-0000-0000-0000-0000000000b2', 'Ajudante de pedreiro', 'diaria', 'Construção', 'Monte Belo', 'dia', 120);

do $$
declare n int;
begin
  update public.workers set description = 'invadido' where user_id = '00000000-0000-0000-0000-0000000000a1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHOU T6: Bia alterou o trabalhador da Ana'; end if;
  raise notice 'OK T6: não dá para editar o perfil de outra pessoa';
end $$;

do $$ begin
  if (select count(*) from public.workers) <> 0 then raise exception 'FALHOU T7: Bia leu a tabela de trabalhadores'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'FALHOU T8: Bia enxerga perfis de outras pessoas'; end if;
  raise notice 'OK T7/T8: cada um enxerga só os próprios dados nas tabelas';
end $$;

do $$ declare v text; begin
  select public.get_worker_contact((select id from public.public_workers limit 1)) into v;
  if v is distinct from '5535900000001' then raise exception 'FALHOU T9: contato não liberado para quem está logado'; end if;
  raise notice 'OK T9: pessoa logada consegue pedir o contato';
end $$;

insert into public.reports (reporter_user_id, target_type, target_id, reason)
values ('00000000-0000-0000-0000-0000000000b2', 'worker', (select id from public.public_workers limit 1), 'Teste');

reset role;

-- ===== como VISITANTE (sem login) =====
select set_config('request.jwt.claims', '', true);
set local role anon;

do $$ begin
  if (select count(*) from public.public_workers) <> 1 then raise exception 'FALHOU T10: vitrine de trabalhadores'; end if;
  if (select count(*) from public.public_opportunities) <> 1 then raise exception 'FALHOU T11: vitrine de oportunidades'; end if;
  raise notice 'OK T10/T11: visitante vê as vitrines';
  begin
    perform 1 from public.workers;
    raise exception 'FALHOU T12: visitante leu a tabela de trabalhadores';
  exception when insufficient_privilege then raise notice 'OK T12: visitante não lê a tabela de trabalhadores'; end;
  begin
    perform public.get_worker_contact((select id from public.public_workers limit 1));
    raise exception 'FALHOU T13: visitante pegou contato';
  exception when insufficient_privilege then raise notice 'OK T13: visitante não vê contato'; end;
end $$;

reset role;

-- ===== como BIA: encerra a oportunidade =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
set local role authenticated;
update public.opportunities set status = 'encerrada' where creator_user_id = '00000000-0000-0000-0000-0000000000b2';
reset role;

select set_config('request.jwt.claims', '', true);
set local role anon;
do $$ begin
  if (select count(*) from public.public_opportunities) <> 0 then raise exception 'FALHOU T14: oportunidade encerrada continua pública'; end if;
  raise notice 'OK T14: oportunidade encerrada some da vitrine';
end $$;
reset role;

-- ===== como CARLOS (administrador) =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;

do $$ begin
  if (select count(*) from public.profiles) <> 3 then raise exception 'FALHOU T15: admin não vê todos os usuários'; end if;
  if (select count(*) from public.reports) <> 1 then raise exception 'FALHOU T16: admin não vê denúncias'; end if;
  raise notice 'OK T15/T16: administrador vê tudo';
end $$;

update public.reports set status = 'resolvida';
do $$ begin
  if (select resolved_at from public.reports limit 1) is null then raise exception 'FALHOU T17: denúncia sem data de resolução'; end if;
  raise notice 'OK T17: administrador altera denúncia';
end $$;

update public.workers set status = 'bloqueado';
reset role;

select set_config('request.jwt.claims', '', true);
set local role anon;
do $$ begin
  if (select count(*) from public.public_workers) <> 0 then raise exception 'FALHOU T18: trabalhador bloqueado continua público'; end if;
  raise notice 'OK T18: administrador bloqueia e o trabalhador sai da vitrine';
end $$;
reset role;

rollback;
