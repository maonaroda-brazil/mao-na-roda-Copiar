# Roteiro de testes no ambiente REAL (você executa)

Use **dois navegadores** (ex.: Chrome normal e janela anônima) e **três contas** de teste (e-mails de teste: dois seus ou de amigos, e a sua conta de administrador). Marque cada item.

| # | Teste | Como fazer | Esperado | Resultado |
|---|---|---|---|---|
| 1 | Criar conta | /cadastrar → nome, e-mail, senha, aceitar termos | Cai em *Minha área*. Auth → Users tem 1 usuário (com o seu e-mail); `profiles` 1 linha; `consents` 2 linhas. **Nenhum SMS/e-mail enviado.** | ☐ |
| 2 | Sair e entrar | *Sair* → Entrar com e-mail e senha; tentar senha errada | Mesma conta; senha errada mostra "Usuário ou senha incorretos" | ☐ |
| 3 | Recuperar sessão | Fechar o navegador todo e abrir o site | Segue logado | ☐ |
| 4 | Cadastrar trabalhador | Quero trabalhar → 7 passos (informa o WhatsApp no passo 5) | Linha em `workers`; `profiles.phone` preenchido; arquivos no Storage na pasta do seu id | ☐ |
| 5 | Editar trabalhador | Minha área → Editar cadastro | Continua 1 linha | ☐ |
| 6 | Ver em outro navegador | Janela anônima → *Trabalhadores* | Aparece **sem WhatsApp** (inspecione a página); falar pelo WhatsApp pede login | ☐ |
| 7 | Criar oportunidade | 2ª conta → Quero contratar → publicar | Linha em `opportunities` | ☐ |
| 8 | Achar em Procurar trabalho | 1ª conta | Aparece | ☐ |
| 9 | Mostrar interesse | *Tenho interesse*; recarregar; tentar de novo | 1 linha em `interests`, sem duplicar | ☐ |
| 10 | Contratante vê interessado | 2ª conta → Minhas oportunidades | Aparece o nome | ☐ |
| 11 | Contato seguro | *Falar pelo WhatsApp* | Abre `wa.me` com o número certo; `contact_logs` ganha linhas | ☐ |
| 12 | Encerrar | 2ª conta → Encerrar | `status = encerrada` | ☐ |
| 13 | Some da lista | Outros navegadores | Não aparece | ☐ |
| 14 | Permissões | Rodar `supabase/tests/fase1_rls_test.sql`, `fase2_test.sql`, `fase3_test.sql` no SQL Editor | Mensagens "OK T..." e nenhum "FALHOU" | ☐ |
| 15 | Acesso indevido | Sem login abrir `/minha-area`, `/admin`; com conta comum abrir `/admin` | *Entrar* / "Acesso restrito" | ☐ |
| 16 | Admin | Criar sua conta, rodar `admin-setup.sql` (com o seu e-mail), abrir `/admin` | Painel com números | ☐ |
| 17 | Segundo admin | Tentar inserir outro em `admin_roles` (SQL) | Erro `admin_roles_single` | ☐ |
| 18 | Usuário comum no painel | Conta comum → digitar `/admin/usuarios` | "Acesso restrito"; Network não retorna dados | ☐ |
| 19 | Consultar usuários | /admin/usuarios, buscar, abrir perfil | Lista, perfil, publicações, denúncias | ☐ |
| 20 | Ocultar/reativar/excluir publicação | /admin/oportunidades | Some/volta nas listas; excluir mantém linha (`removida`) | ☐ |
| 21 | Suspender/bloquear/reativar | /admin/usuarios | Perfil e publicações somem das listas; ao reativar voltam; admin não se bloqueia | ☐ |
| 22 | Denúncia | Conta comum denuncia; admin age | Entra na fila; ação funciona | ☐ |
| 23 | Histórico | /admin/historico e tabela `admin_actions` | Cada ação com data, o seu e-mail e "de X para Y"; usuário comum não vê | ☐ |
| 24 | Persistência | Recarregar / outro navegador | Dados continuam | ☐ |
| 25 | Excluir conta | Minha área → Excluir minha conta | Linhas e arquivos somem; Auth sem o usuário | ☐ |
| 26 | Limites de arquivo | Foto > 3 MB, áudio > 5 MB, `.exe` | Recusado com mensagem clara | ☐ |
| 27 | Celular | Repetir 1, 4, 7, 9 e gravar áudio no celular | Funciona | ☐ |
| 29 | Esqueci a senha | Entrar → *Esqueci minha senha* → e-mail → abrir o link recebido → nova senha | E-mail chega; link abre `/nova-senha`; entra com a nova senha | ☐ |
| 28 | Mudar senha | Minha área → Mudar minha senha; entrar com a nova | Funciona; a antiga não | ☐ |

Anote qualquer mensagem de erro **exata** e envie.
