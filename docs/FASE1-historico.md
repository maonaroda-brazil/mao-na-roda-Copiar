> **ARQUIVO HISTÓRICO — DESATUALIZADO.** Descreve a Fase 1, que usava login por SMS. O login agora é por e-mail e senha (sem SMS). Veja `README.md`, `docs/CONFIGURACAO.md` e `docs/ADMIN.md`.

# Mão na Roda — Fase 1: banco de dados + autenticação

**Estado geral: NÃO TESTADO.** Neste ambiente não havia PostgreSQL, nem acesso à internet, nem um projeto Supabase seu. Os arquivos foram escritos com cuidado, mas nada foi executado. A Fase 1 só é considerada concluída quando você rodar os testes (seção 6) e eles passarem.

O site atual (`mao-na-roda.html`) **não foi alterado**.

---

## 1. Como cada parte vai se conectar (plano das próximas fases)

O visual atual é mantido. Ele passa a ser um projeto com os mesmos arquivos de tela e estilo, em JavaScript simples (sem framework novo), publicado na Vercel. Endereços como `/quero-trabalhar` passam a ser reais.

| Parte do site | Hoje | Como fica |
|---|---|---|
| Entrar (hoje "em preparação") | não existe | Tela simples: WhatsApp → código → pronto. Cria a conta na primeira vez. |
| Quero trabalhar (5 passos) | guarda só no navegador | No fim, grava em `workers` ligado ao usuário logado. Nome e cidade vão em `profiles`. O telefone vem do próprio login. |
| Trabalhadores disponíveis + filtros | lista de exemplo | Consulta a vitrine `public_workers` com os filtros no próprio banco. |
| Perfil do trabalhador | tela local | Lê `public_workers`. O botão de contato chama `get_worker_contact` e abre o WhatsApp. |
| Quero contratar → publicar | guarda só no navegador | Grava em `opportunities` com status `aberta`. |
| Procurar trabalho + filtros | lista de exemplo | Consulta `public_opportunities` (só abertas). |
| Tenho interesse | guarda no navegador | Nova tabela `interests` (migração própria, Fase 5). |
| Minha área | não existe | Lê só o que é do usuário (as regras do banco garantem isso). |
| /admin | não existe | Confere `admin_roles` no banco. Painel na Fase 7. |

## 2. O que foi criado

**Tabelas**
- `profiles` (usuários): id, nome, telefone, cidade, status, datas. O id é o mesmo do login, então há **uma conta por pessoa**.
- `workers` (trabalhadores): usuário, categoria, serviços, descrição, cidade, cidades aceitas, disponibilidade, foto, áudio, status. **Um por usuário.**
- `opportunities` (oportunidades): criador, título, tipo, categoria, descrição, cidade, data, horário, período, valor, forma de pagamento, status.
- `reports` (denúncias): quem denunciou, alvo (trabalhador, oportunidade ou usuário), motivo, status e data de resolução.
- `admin_roles` (administradores): quem está aqui é administrador.

**Relações**
- `profiles.id → auth.users.id`
- `workers.user_id → profiles.id`
- `opportunities.creator_user_id → profiles.id`
- `reports.reporter_user_id → profiles.id`
- `admin_roles.user_id → profiles.id`

A mesma pessoa pode ter perfil de trabalhador **e** publicar oportunidades, com uma conta só. Perfil de "contratante" não precisa de tabela: quem publica oportunidade é contratante.

**Status:** trabalhador (disponível, indisponível, pausado, bloqueado); oportunidade (aberta, pausada, preenchida, encerrada, bloqueada); denúncia (pendente, em análise, resolvida, descartada); usuário (ativo, bloqueado).

**Vitrines públicas:** `public_workers` e `public_opportunities` mostram só colunas seguras e só registros disponíveis ou abertos. O telefone nunca aparece nelas.

## 3. Como funciona a autenticação

1. A pessoa informa o WhatsApp e recebe um código (SMS ou WhatsApp).
2. Digita o código. Se estiver certo, o Supabase cria a sessão.
3. Na primeira vez, um gatilho cria a linha dela em `profiles`. Nas próximas, entra na mesma conta (o telefone é único).
4. A sessão fica salva no aparelho e é renovada sozinha. Fechar a aba ou o navegador não desloga. Só **Sair** encerra. (Opções de duração máxima da sessão ficam em Authentication, e algumas dependem do plano.)
5. Código no site: `src/lib/supabase.js` (`sendCode`, `verifyCode`, `currentUser`, `signOut`, `isAdmin`).

Sem senha e sem e-mail.

## 4. Segurança (regras do banco, não só do site)

| Quem | Pode | Não pode |
|---|---|---|
| Visitante sem login | ver as vitrines | ler as tabelas, ver contato |
| Usuário logado | ler e editar o próprio perfil, trabalhador e oportunidades; criar denúncia; pedir contato | ver ou editar dados de outros; mudar o próprio status ou telefone; se bloquear ou desbloquear; virar administrador |
| Administrador | ler e alterar usuários, trabalhadores, oportunidades e denúncias | (virar administrador só pelo SQL Editor) |

O telefone só sai por `get_worker_contact` e `get_opportunity_contact`, que exigem login e só funcionam para trabalhador disponível ou oportunidade aberta.

## 5. O que você precisa fazer no Supabase

Os nomes dos menus podem mudar um pouco com o tempo.

1. **Criar o projeto:** entre em supabase.com e clique em **New project**. Nome: `mao-na-roda`. Crie uma senha do banco e **guarde-a**. Em **Region**, escolha **South America (São Paulo)**. Clique em **Create new project** e aguarde.
2. **Criar as tabelas:** menu da esquerda → **SQL Editor** → **New query**. Abra `supabase/migrations/20261201000000_fase1_base.sql`, copie tudo, cole e clique em **Run**. O esperado é "Success".
3. **Ligar o login por telefone:** **Authentication** → **Providers** (ou **Sign In / Providers**) → **Phone** → ative.
   - **Para testar sem gastar com SMS:** procure o campo de números de teste (algo como *Test Phone Numbers and OTPs*) e preencha, por exemplo, `5535900000001=123456`. Esse número entra com o código 123456, sem enviar mensagem.
   - **Para uso real:** escolha um provedor (Twilio, MessageBird, Vonage...) e preencha as credenciais que ele fornece. O envio por WhatsApp costuma exigir o Twilio. Isso é cobrado por mensagem.
4. **Copiar as chaves públicas:** **Project Settings** → **API**. Copie **Project URL** e a chave **anon / public** e envie para mim. **Nunca** envie a `service_role` nem a senha do banco.
5. **Criar o primeiro administrador** (depois de entrar uma vez no site com o seu número): **SQL Editor** → rode
   `insert into public.admin_roles (user_id) select id from public.profiles where phone = '55SEUNUMEROCOMDDD';`
6. **Rodar os testes** (seção 6).

## 6. Testes

**NÃO EXECUTADOS.** Para rodar: **SQL Editor** → **New query** → cole `supabase/tests/fase1_rls_test.sql` → **Run** → olhe a aba **Messages**. Tudo roda numa transação que desfaz no final, sem deixar dados.

Esperado: de `OK T1` a `OK T18`. Se aparecer `FALHOU` ou um erro, copie a mensagem para mim.

O que os testes verificam: criação automática do perfil; ninguém cadastra em nome de outro; usuário não se bloqueia nem vira administrador; cada pessoa só vê o que é dela; visitante só vê as vitrines e não vê contato; oportunidade encerrada some; administrador vê tudo, altera denúncias e bloqueia trabalhador.

**Ainda NÃO TESTADO e fora destes arquivos:** o login real com código (precisa do seu Supabase configurado), a sessão persistente depois de fechar o navegador, e o envio de SMS ou WhatsApp.

## 7. Arquivos

Criados:
- `supabase/migrations/20261201000000_fase1_base.sql`
- `supabase/tests/fase1_rls_test.sql`
- `src/lib/supabase.js`
- `.env.example`
- `README-FASE1.md`

Alterados: nenhum.

## 8. Ainda pendente (fases futuras)

- Fotos e áudios: bucket de armazenamento com regras próprias (Fase 2).
- Tabela `interests` para "Tenho interesse" (Fase 5).
- LGPD: termo de consentimento, exclusão da conta, autorização de foto pública e registro de quem pediu um contato.
- Indicadores do painel (função própria, Fase 7).
