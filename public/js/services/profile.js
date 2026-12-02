import { sb, ok } from './client.js';
import { toE164 } from '../lib/format.js';

const COLS = 'id,email,name,phone,city,status,created_at';
export async function getMyProfile(uid) { return ok(await sb.from('profiles').select(COLS).eq('id', uid).maybeSingle()); }
export async function updateMyProfile(uid, patch) { ok(await sb.from('profiles').update(patch).eq('id', uid)); }
export async function hasAcceptedTerms(uid, version) {
  const rows = ok(await sb.from('consents').select('id').eq('user_id', uid).eq('version', version).limit(1));
  return rows.length > 0;
}
export async function acceptTerms(version, name) { ok(await sb.rpc('accept_terms', { p_version: version, p_name: name })); }
export async function isAdmin(uid) {
  const row = ok(await sb.from('admin_roles').select('user_id').eq('user_id', uid).maybeSingle());
  return Boolean(row);
}
export async function deleteMyAccount() { ok(await sb.rpc('delete_my_account')); }
// WhatsApp de contato (opcional no cadastro, obrigatório para aparecer na lista ou publicar).
export async function saveWhatsApp(uid, input, extra = {}) {
  const e164 = toE164(input);
  if (!e164) throw new Error('MNR: Digite o WhatsApp com DDD. Exemplo: (35) 98888-7777');
  await updateMyProfile(uid, { phone: e164, ...extra });
  return e164;
}
