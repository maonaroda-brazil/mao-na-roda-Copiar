-- =====================================================================
-- TESTES DA MIGRAÇÃO 3 (e-mail+senha, administrador único, histórico). STATUS: NÃO EXECUTADO.
-- Rode DEPOIS das migrações 1, 2 e 3. SQL Editor > New query > colar > Run.
-- Roda numa transação com ROLLBACK no fim. Veja a aba "Messages": "OK T51" ... "OK T62".
-- =====================================================================
begin;

-- contas criadas como o Supabase Auth faz no cadastro por e-mail/senha (com o nome nos metadados)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'Ana.Silva@exemplo.com',  '{"name":"Ana Silva"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'bia@exemplo.com',        '{"name":"Bia"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'carlos@exemplo.com',     '{"name":"Carlos Brito"}');

do $$ begin
  if (select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1') <> 'ana.silva@exemplo.com' then raise exception 'FALHOU T51: e-mail do perfil não veio do cadastro'; end if;
  if (select name from public.profiles where id = '00000000-0000-0000-0000-0000000000c3') <> 'Carlos Brito' then raise exception 'FALHOU T51b: nome não veio do cadastro'; end if;
  raise notice 'OK T51: perfil criado a partir do cadastro (e-mail e nome)';
end $$;

insert into public.admin_roles (user_id) values ('00000000-0000-0000-0000-0000000000c3');
do $$ begin
  begin insert into public.admin_roles (user_id) values ('00000000-0000-0000-0000-0000000000b2'); raise exception 'FALHOU T54: segundo admin foi aceito';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK T54: só pode existir 1 administrador';
end $$;

-- ===== como ANA (usuária comum) =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$ begin
  update public.profiles set phone = '+5535988887777' where id = auth.uid();
  if (select phone from public.profiles where id = auth.uid()) <> '+5535988887777' then raise exception 'FALHOU T55: não conseguiu salvar o próprio WhatsApp'; end if;
  raise notice 'OK T55: usuária salva o próprio WhatsApp';
end $$;
do $$ begin
  begin update public.profiles set email = 'outro@exemplo.com' where id = auth.uid(); raise exception 'FALHOU T56: mudou o próprio e-mail';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin update public.profiles set status = 'ativo', phone = 'abc' where id = auth.uid(); raise exception 'FALHOU T56b: aceitou telefone inválido';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK T56: e-mail do perfil fixo e telefone validado';
end $$;
do $$ begin
  begin insert into public.admin_roles (user_id) values (auth.uid()); raise exception 'FALHOU T57: usuária virou admin';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin perform public.admin_stats(); raise exception 'FALHOU T58: usuária viu estatísticas';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  if (select count(*) from public.admin_actions) <> 0 then raise exception 'FALHOU T58b: usuária viu o histórico'; end if;
  raise notice 'OK T57/T58: usuária comum não é admin e não vê o painel';
end $$;
reset role;

-- ===== como CARLOS (administrador) =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;
insert into public.opportunities (creator_user_id, title, type, city) values ('00000000-0000-0000-0000-0000000000b2', 'Pedreiro', 'diaria', 'Muzambinho');
do $$ declare o uuid; begin
  select id into o from public.opportunities limit 1;
  update public.opportunities set status = 'bloqueada' where id = o;      -- ocultar
  update public.opportunities set status = 'aberta' where id = o;         -- reativar
  update public.opportunities set status = 'removida' where id = o;       -- excluir (preservando o registro)
  if (select count(*) from public.opportunities where id = o) <> 1 then raise exception 'FALHOU T59: o registro foi apagado de verdade'; end if;
  if (select count(*) from public.admin_actions where target_id = o) <> 3 then raise exception 'FALHOU T60: histórico não registrou as 3 ações'; end if;
  raise notice 'OK T59/T60: ocultar, reativar e remover registram no histórico e preservam o registro';
end $$;
do $$ begin
  update public.profiles set status = 'suspenso' where id = '00000000-0000-0000-0000-0000000000b2';
  update public.profiles set status = 'ativo'    where id = '00000000-0000-0000-0000-0000000000b2';
  if (select count(*) from public.admin_actions where action in ('usuario_suspenso', 'usuario_ativo')) <> 2 then raise exception 'FALHOU T61: suspensão/reativação sem histórico'; end if;
  if (select admin_email from public.admin_actions limit 1) <> 'carlos@exemplo.com' then raise exception 'FALHOU T61b: histórico sem o e-mail do administrador'; end if;
  begin update public.profiles set status = 'bloqueado' where id = auth.uid(); raise exception 'FALHOU T62: admin se bloqueou';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  begin delete from public.admin_actions; raise exception 'FALHOU T62b: apagou o histórico';
  exception when others then if sqlerrm like 'FALHOU%' then raise; end if; end;
  raise notice 'OK T61/T62: suspensão e reativação registradas; admin não se bloqueia; histórico não é apagável';
end $$;
reset role;

rollback;
