// Transforma erros técnicos em mensagens simples. Mensagens do banco que
// começam com "MNR:" já são escritas para o usuário e aparecem como estão.
export function friendly(err) {
  const msg = String(err?.message || err || '');
  if (msg.startsWith('MNR:')) return msg.slice(4).trim();
  const code = String(err?.code || '');
  if (/invalid login credentials/i.test(msg)) return 'Usuário ou senha incorretos.';
  if (/already registered|already been registered|user_already_exists/i.test(msg)) return 'Já existe uma conta com esse e-mail. Toque em "Entrar".';
  if (/email not confirmed/i.test(msg)) return 'Confirme seu e-mail primeiro: abra o link que enviamos para você.';
  if (/same.*password|different from the old/i.test(msg)) return 'Escolha uma senha diferente da atual.';
  if (/password.*(short|weak|least)|weak_password/i.test(msg)) return 'A senha é muito fraca. Use pelo menos 8 caracteres.';
  if (err?.status === 429 || /rate limit|too many/i.test(msg)) return 'Muitas tentativas. Espere um pouco e tente de novo.';
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'Sem conexão com a internet. Verifique e tente de novo.';
  if (code === '23505') return 'Isso já foi registrado antes.';
  if (code === '42501' || /row-level security|permission denied/i.test(msg)) return 'Você não tem permissão para fazer isso.';
  if (/mime|size|exceeded|too large|payload/i.test(msg)) return 'Esse arquivo não pôde ser enviado. Tente outro, menor.';
  console.error('[Mão na Roda]', err);
  return 'Algo deu errado. Tente de novo.';
}
