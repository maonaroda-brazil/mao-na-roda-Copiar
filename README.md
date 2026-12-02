# Mão na Roda

Plataforma de oportunidades de trabalho, simples e acessível. Site estático (sem build de framework) + Supabase (login por e-mail e senha, banco, arquivos) hospedado na Vercel.

> **Estado honesto do projeto:** o código do site e os SQL estão escritos e foram testados **contra uma simulação** do Supabase (`tests/mock`). Nada foi executado no **Supabase real** ainda: SQL, RLS, criação de contas no Supabase Auth, Storage e sessão em navegadores reais estão **NÃO TESTADOS**. Siga `docs/TESTES-REAIS.md` depois de configurar.

## Estrutura

```
public/                     ← o que vai ao ar
  index.html                  casca da página (cabeçalho, <main>, rodapé, aviso)
  css/base.css, app.css       visual aprovado (bege + bolinhas, botões verde/azul/amarelo)
  js/app.js, boot.js          entrada; sessão, cabeçalho, rotas
  js/routes.js                TODAS as rotas e quem pode abrir cada uma
  js/router.js, state.js      navegação sem recarregar, proteção de telas, sessão e rascunhos
  js/services/                ÚNICO lugar que fala com o Supabase (client, auth, profile,
                              workers, opportunities, interests, reports, storage, admin)
  js/pages/                   telas (home, auth, worker-flow, workers, hire, jobs, my-area, admin, report, legal)
  js/ui/                      componentes e gravador de áudio
  js/data/, js/lib/           listas (cidades, categorias), formatação, erros
  js/config.js                GERADO a partir das variáveis de ambiente
supabase/migrations/        ← SQL, rodar na ordem (fase1_base, fase2_funcionalidades, fase3_usuario_senha_admin)
supabase/admin-setup.sql    ← torna a SUA conta (pelo e-mail) a administradora (sem senha dentro)
supabase/tests/             SQL de teste de permissões (rodar no SQL Editor)
scripts/                    build-config, dev-server, check-contract, audit-static
tests/                      simulação do Supabase + testes de ponta a ponta + auditoria de botões
docs/                       CONFIGURACAO, ADMIN, TESTES-REAIS, AUDITORIA, MAPA-BOTOES, PENDENCIAS
vercel.json, package.json, .env.example
```

## Rodar no seu computador

```
cp .env.example .env      # preencha SUPABASE_URL e SUPABASE_ANON_KEY
npm run dev               # http://localhost:3000
```

## Publicar na Vercel

1. Suba a pasta para um repositório no GitHub e importe na Vercel (sem framework).
2. Em *Settings → Environment Variables*, cadastre `SUPABASE_URL` (`https://ygculdklaandkkfpjgvi.supabase.co`) e `SUPABASE_ANON_KEY` (chave pública).
3. O `vercel.json` já define o comando de build (gera `config.js`), a pasta `public` e o redirecionamento das rotas.

Passo a passo completo (Supabase incluído): `docs/CONFIGURACAO.md`.

## Testes automáticos (na simulação)

```
npm run check     # nomes do JavaScript x nomes do SQL
npm test          # check + auditoria estática + 15 testes + auditoria de botões
```
Precisam de Node 18+ e Python com Playwright/Chromium. **Resultados são da simulação, não do Supabase real.**

## Segurança em uma frase
Só a chave pública (`anon`) está no site. Quem protege os dados são as regras do banco (RLS) e funções seguras; o WhatsApp nunca aparece nas listas, só por função que exige login e deixa registro.
