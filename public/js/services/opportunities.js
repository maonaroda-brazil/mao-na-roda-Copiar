import { sb, ok } from './client.js';

const PUB = 'id,title,role,type,category,description,description_audio_url,city,location,date,start_time,end_time,period_start,period_end,payment_amount,payment_type,status,created_at,creator_name';

export async function listPublicOpportunities({ type, category, city, from, minValue } = {}) {
  let q = sb.from('public_opportunities').select(PUB);
  if (type) q = q.eq('type', type);
  if (category) q = q.eq('category', category);
  if (city) q = q.eq('city', city);
  if (from) q = q.or(`date.gte.${from},date.is.null`);
  if (minValue != null && minValue !== '') q = q.gte('payment_amount', minValue);
  return ok(await q.order('created_at', { ascending: false }).limit(60));
}
export async function getPublicOpportunity(id) { return ok(await sb.from('public_opportunities').select(PUB).eq('id', id).maybeSingle()); }

export async function createOpportunity(row) { return ok(await sb.from('opportunities').insert(row).select('id').single()); }
export async function myOpportunities(uid) {
  return ok(await sb.from('opportunities').select('*').eq('creator_user_id', uid).order('created_at', { ascending: false }));
}
export async function getMyOpportunity(id, uid) {
  return ok(await sb.from('opportunities').select('*').eq('id', id).eq('creator_user_id', uid).maybeSingle());
}
export async function setOpportunityStatus(id, status) { ok(await sb.from('opportunities').update({ status }).eq('id', id)); }
export async function getOpportunityContact(id) { return ok(await sb.rpc('get_opportunity_contact', { p_opportunity_id: id })); }
export async function updateOpportunity(id, patch) { ok(await sb.from('opportunities').update(patch).eq('id', id)); }
