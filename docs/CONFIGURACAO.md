# Configuração passo a passo (Supabase + Vercel + GitHub)

Seus endereços:
- Repositório: https://github.com/maonaroda-brazil/mao-na-roda-Copiar
- Supabase (painel): https://supabase.com/dashboard/project/ygculdklaandkkfpjgvi
- Supabase (endereço do projeto / `SUPABASE_URL`): https://ygculdklaandkkfpjgvi.supabase.co
- Vercel: https://vercel.com/new

**Não existe SMS em nenhuma etapa.** A pessoa cria um usuário e uma senha; só isso.

## 1. Supabase — login por e-mail e senha (sem SMS)
Painel → **Authentication**:
1. **Sign In / Providers → Email**: **ligado**. Deixe **Phone desligado** (nenhum SMS, nenhum Twilio).
2. **Confirm email**: para o lançamento menos burocrático, deixe **desligado** (a conta já nasce pronta). Se ligar, cada pessoa precisa abrir um e-mail antes de entrar. O site funciona nos dois casos.
3. Em **Password**, defina o tamanho mínimo da senha como **8**.
4. **URL Configuration**: em *Site URL* coloque o endereço do site na Vercel e, em *Redirect URLs*, adicione `https://SEU-SITE.vercel.app/nova-senha` (é para onde vai o link de "Esqueci minha senha").
5. **E-mails de recuperação:** o Supabase envia de graça, mas com limite baixo por hora no envio padrão. Para uso real, configure um SMTP próprio em *Authentication → SMTP Settings* (ex.: Resend, Brevo — têm plano grátis).

## 2. Supabase — rodar o SQL (nesta ordem)
**SQL Editor → New query**, cole e execute um arquivo por vez:
1. `supabase/migrations/20261201000000_fase1_base.sql`
2. `supabase/migrations/20261202000000_fase2_funcionalidades.sql`
3. `supabase/migrations/20261203000000_fase3_usuario_senha_admin.sql`

Nada disso foi executado ainda: se aparecer erro, **pare e me envie a mensagem completa**. Use um projeto novo/vazio. O alerta "Security Definer View" nas views públicas é proposital.

## 3. Storage
O SQL da fase 2 cria os buckets `worker-photos`, `worker-audio`, `opportunity-audio` (3 MB / 5 MB, só imagem/áudio, cada pessoa só grava na própria pasta). Confira em *Storage*.

## 4. Seu acesso de administrador
Veja `docs/ADMIN.md` (passo a passo). Resumo: crie a conta pelo site em `/cadastrar` com o SEU e-mail e a SUA senha; depois troque o e-mail em `supabase/admin-setup.sql` e rode no SQL Editor.

## 5. Variáveis de ambiente
| Nome | Valor |
|---|---|
| `SUPABASE_URL` | `https://ygculdklaandkkfpjgvi.supabase.co` |
| `SUPABASE_ANON_KEY` | chave **pública** (Supabase → Project Settings → API Keys → anon / publishable) |

Local: arquivo `.env` (copie de `.env.example`). Vercel: *Settings → Environment Variables*. Depois de mudar, faça novo deploy.
**Nunca** use a chave `service_role`/secret no site, nem coloque senhas no GitHub.

## 6. GitHub e Vercel
1. Envie o conteúdo da pasta para https://github.com/maonaroda-brazil/mao-na-roda-Copiar (o `.gitignore` já impede o envio de `.env`).
2. Em https://vercel.com/new, importe esse repositório (Framework: *Other*; o `vercel.json` já define comando e pasta `public`).
3. Cadastre as 2 variáveis do passo 5 antes de publicar.

## 7. Testar de verdade
Siga `docs/TESTES-REAIS.md` e rode os SQL de `supabase/tests/` (leia o comentário no topo de cada arquivo).
