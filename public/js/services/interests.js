import { sb, ok } from './client.js';

export async function addInterest(opportunityId, uid) {
  ok(await sb.from('interests').insert({ opportunity_id: opportunityId, user_id: uid }));
}
export async function getMyInterest(opportunityId, uid) {
  return ok(await sb.from('interests').select('id,status,created_at').eq('opportunity_id', opportunityId).eq('user_id', uid).maybeSingle());
}
export async function myInterests(uid) {
  return ok(await sb.from('interests').select('id,opportunity_id,status,created_at').eq('user_id', uid).order('created_at', { ascending: false }));
}
export async function withdrawInterest(id) { ok(await sb.from('interests').delete().eq('id', id)); }
// Só o dono da oportunidade consegue (a função do banco confere).
export async function listInterested(opportunityId) { return ok(await sb.rpc('list_interested', { p_opportunity_id: opportunityId })); }
export async function getInterestedContact(interestId) { return ok(await sb.rpc('get_interested_contact', { p_interest_id: interestId })); }
export async function setInterestStatus(id, status) { ok(await sb.from('interests').update({ status }).eq('id', id)); }
export async function countInterestsFor(opportunityIds) {
  if (!opportunityIds.length) return {};
  const rows = ok(await sb.from('interests').select('opportunity_id').in('opportunity_id', opportunityIds));
  return rows.reduce((m, r) => ((m[r.opportunity_id] = (m[r.opportunity_id] || 0) + 1), m), {});
}
