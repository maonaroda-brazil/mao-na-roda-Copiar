# Administração exclusiva (Carlos Brito)

## Como funciona a sua conta
- Usa **a mesma conta** do site (não existe segunda conta). Nome: **Carlos Brito**. Você entra com o **seu e-mail** e a **sua senha**, como todo mundo.
- Autenticação real do **Supabase Auth**. A senha é só sua: não existe senha em arquivo, no código nem no GitHub.
- "Esqueci minha senha" funciona por e-mail (precisa do SMTP/redirect do passo 1 de `CONFIGURACAO.md`).

## Passo a passo para virar administrador
1. Faça `CONFIGURACAO.md` (passo 1) e rode as 3 migrações SQL.
2. **Antes de divulgar o site**, abra `/cadastrar` e crie a sua conta (nome, seu e-mail, sua senha).
3. No Supabase → SQL Editor, abra `supabase/admin-setup.sql`, **troque `SEU-EMAIL@exemplo.com` pelo seu e-mail** e rode. Deve aparecer 1 linha com o seu e-mail.
4. Saia e entre de novo. Em *Minha área* aparece **Administração**.

## Por que só você consegue (e usuário comum não)
- O poder de administrador é **uma linha na tabela `admin_roles`**. Ninguém grava nessa tabela pelo site; só o SQL Editor, com a sua conta do Supabase.
- Um índice único (`admin_roles_single`) impede **mais de um** administrador.
- Leituras e alterações administrativas passam pelas regras do banco (`is_admin()` nas políticas RLS, gatilhos e `admin_stats`). Esconder o botão não é a proteção: se um usuário comum digitar `/admin` ou chamar a API, o banco recusa e a tela mostra "Acesso restrito".
- Usuário comum não muda o próprio e-mail de perfil, status ou nível de acesso (`protect_profile`) nem oculta/restaura publicações (`protect_opportunity`).
- A conta do administrador não pode ser suspensa/bloqueada (`protect_admin_self`).

## O que o painel faz
Números (usuários, trabalhadores, contratantes, publicações ativas/encerradas/ocultas, interesses, denúncias, bloqueados/suspensos) · **Usuários** (busca, perfil, publicações, denúncias, suspender, bloquear, reativar) · **Publicações** (busca por usuário/cidade/categoria/situação, responsável e data, ocultar, excluir, reativar) · **Trabalhadores** · **Denúncias** (fila: em análise, resolver, aprovar/descartar, agir sobre publicação, perfil ou conta) · **Histórico**.

**Excluir publicação** não apaga o registro: marca como `removida` (some para todos, o dono ainda vê, você pode reativar). Isso preserva a auditoria.

## Histórico administrativo
Tabela `admin_actions`, preenchida **pelo próprio banco** (gatilhos) quando um administrador muda o status de usuário, trabalhador, publicação ou denúncia: data, e-mail do administrador, ação, alvo e "de X para Y". Ninguém edita ou apaga esse histórico pelo site.

## Limites
- A conta do **Supabase** (painel do projeto) é separada e tem o poder máximo: proteja-a com senha forte e verificação em duas etapas.
- Tudo isto foi testado só na simulação; o roteiro real está em `TESTES-REAIS.md`.
