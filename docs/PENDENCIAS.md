# Pendências que dependem de configuração externa (somente você pode fazer)

1. Supabase (https://supabase.com/dashboard/project/ygculdklaandkkfpjgvi): e-mail/senha ligado, Phone desligado, senha mínima 8 (Confirm email à sua escolha), Redirect URL `/nova-senha`, SMTP para os e-mails de recuperação; rodar as 3 migrações em ordem.
2. Criar a sua conta pelo site e rodar `supabase/admin-setup.sql` com o seu e-mail.
3. Variáveis de ambiente na Vercel (`SUPABASE_URL`, `SUPABASE_ANON_KEY`) e Site URL no Supabase.
4. GitHub: enviar o projeto para https://github.com/maonaroda-brazil/mao-na-roda-Copiar (se eu não conseguir enviar daqui, está explicado na resposta).
5. Fixar a versão do `supabase-js` (hoje `@2` via CDN).
6. Revisão jurídica de Termos e Privacidade; canal de contato do responsável pelos dados (LGPD).
7. Backups do banco e tempo de guarda de `contact_logs` e `admin_actions`.
8. Executar `docs/TESTES-REAIS.md` e os SQL de `supabase/tests/` (fase1, fase2, fase3) e reportar resultados.
9. Testar em celulares reais (iOS Safari: gravação de áudio e abertura do WhatsApp).
10. Configurar SMTP próprio para os e-mails de "Esqueci minha senha" (o envio padrão do Supabase tem limite baixo).
