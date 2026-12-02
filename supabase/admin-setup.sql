-- =====================================================================
-- TORNAR A SUA CONTA O ADMINISTRADOR (rodar UMA vez, no SQL Editor do Supabase)
-- ANTES: crie a conta pelo site (/cadastrar) com o SEU e-mail e a SUA senha.
-- TROQUE o e-mail abaixo pelo seu. Esta consulta NÃO contém senha.
-- A trava "admin_roles_single" impede que exista mais de um administrador.
-- =====================================================================
insert into public.admin_roles (user_id)
select id from public.profiles where email = lower('SEU-EMAIL@exemplo.com');

-- Conferir (deve mostrar 1 linha, com o seu e-mail):
select p.email, p.name, a.created_at
from public.admin_roles a join public.profiles p on p.id = a.user_id;
