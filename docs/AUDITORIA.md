# Auditoria técnica (Fase 1 → plataforma completa)

## Como foi verificada a compatibilidade HTML/JS ↔ SQL
`scripts/check-contract.mjs` lê os SQL (tabelas, colunas, enums, views, funções e parâmetros, buckets) e confere tudo que `public/js/services/*` e as páginas usam. Foi testado de propósito com erros plantados (detectou tabela e coluna inexistentes) e hoje **não acusa incompatibilidade**. Limite: é uma leitura de texto dos SQL, não substitui executar no PostgreSQL.

## Incompatibilidades e lacunas encontradas e corrigidas
| Problema | Correção |
|---|---|
| Fase 1 não tinha tabela de interesses, consentimento (LGPD) nem registro de contatos | Migração fase 2: `interests`, `consents`, `contact_logs`, colunas `contact_consent`/`photo_consent` |
| Views públicas mostravam trabalhador sem autorização de contato e foto sem autorização | Views recriadas: exigem `contact_consent`; foto só com `photo_consent`; adicionada `all_cities` (filtro de cidade sem consulta complexa) |
| Funções de contato antigas não registravam nem tinham mensagens para o usuário | Reescritas (`MNR:` = mensagem mostrada ao usuário, e registro em `contact_logs`) |
| Política de `interests` precisaria consultar tabela que o usuário não lê | Funções auxiliares `is_opportunity_owner` / `opportunity_accepts_interest` (security definer) |
| Teste SQL da fase 1 quebraria após a fase 2 (view exige consentimento) | `fase1_rls_test.sql` ajustado |
| Contratante precisa ver interessados e contato sem abrir `profiles` | RPCs `list_interested`, `get_interested_contact` |
| Excluir conta (LGPD) | RPC `delete_my_account` + site apaga arquivos antes |
| Painel admin precisa de números sem abrir tabelas | RPC `admin_stats` |
| Storage inexistente | Buckets, limites de tamanho/formato e política "só na própria pasta" |
| Endereços temporários do navegador (blob:) não podem ir ao banco | Upload real ao Storage e gravação do endereço permanente |
| Protótipo: botão QUERO TRABALHAR morto (função `top` colidia com `window.top`) | Renomeada; fluxo novo refeito sobre rotas reais |

## Riscos conhecidos (não resolvidos)
- `supabase-js` é carregado de `https://esm.sh/...@2` (CDN externa, versão não fixada). Fixar a versão (ex.: `@2.x.y`) e, idealmente, empacotar junto ao site.
- Buckets são **públicos**: quem tiver o endereço de uma foto antiga ainda a abre, mesmo depois do trabalhador retirar a autorização (o site apaga o arquivo ao trocar/remover, mas cópias de links não são controladas).
- Sem limite de requisições além do que o Supabase oferece (no Supabase: Authentication → Rate Limits, para tentativas de cadastro/entrada).
- Termos de uso e Política de privacidade são **rascunhos**; precisam de revisão jurídica.
- Content-Security-Policy está em modo "somente relatório" (`Report-Only`) para não quebrar nada; endurecer depois de testar em produção.
- O "primeiro admin" é inserido manualmente por SQL (de propósito).

## Fase 3 (e-mail e senha + administração)
- SMS removido por completo (nenhuma chamada a `signInWithOtp`/`verifyOtp`; o teste 24 confere).
- Login por **e-mail e senha** (Supabase Auth) com **recuperação de senha por e-mail** (`/esqueci-senha` e `/nova-senha`). O envio real do e-mail e o clique no link só podem ser verificados no Supabase real.
- Telefone deixou de ser identidade: virou o **WhatsApp** informado pela pessoa. Sem WhatsApp, o contato devolve "Esta pessoa ainda não informou um WhatsApp".
- Bairro do trabalhador adicionado (coluna `workers.neighborhood`, formulário, vitrine e perfil).
- Gatilhos de histórico (`admin_actions`) e de proteção só foram verificados na simulação e nos SQL de teste (não executados).
