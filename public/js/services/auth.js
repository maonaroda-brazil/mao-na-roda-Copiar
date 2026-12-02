import { sb, ok } from './client.js';

// Login por E-MAIL e SENHA (Supabase Auth). Sem SMS. A recuperação de senha é feita por e-mail.
export const normEmail = (e) => String(e || '').trim().toLowerCase();
export const emailOk = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e);

export async function signUp({ email, password, name }) {
  const e = normEmail(email);
  if (!emailOk(e)) throw new Error('MNR: Digite um e-mail válido. Exemplo: maria@gmail.com');
  if (String(password || '').length < 8) throw new Error('MNR: A senha precisa ter pelo menos 8 caracteres.');
  const data = ok(await sb.auth.signUp({ email: e, password, options: { data: { name: String(name || '').trim() } } }));
  if (!data.session) throw new Error('MNR: Conta criada! Enviamos um e-mail para confirmar. Abra o e-mail, toque no link e depois entre aqui.');
  return data.session;
}
export async function signIn({ email, password }) {
  const e = normEmail(email);
  if (!e || !password) throw new Error('MNR: Digite o e-mail e a senha.');
  return ok(await sb.auth.signInWithPassword({ email: e, password })).session;
}
// "Esqueci a senha": o Supabase envia um e-mail com um link que abre /nova-senha.
export async function requestPasswordReset(email) {
  const e = normEmail(email);
  if (!emailOk(e)) throw new Error('MNR: Digite um e-mail válido.');
  ok(await sb.auth.resetPasswordForEmail(e, { redirectTo: location.origin + '/nova-senha' }));
}
export async function changePassword(newPassword) {
  if (String(newPassword || '').length < 8) throw new Error('MNR: A senha precisa ter pelo menos 8 caracteres.');
  ok(await sb.auth.updateUser({ password: newPassword }));
}
export async function getSession() { return (await sb.auth.getSession()).data.session; }
export function onAuthChange(cb) { return sb.auth.onAuthStateChange(cb); }
export async function signOut() { await sb.auth.signOut(); }
