import { sb, ok } from './client.js';

const PUB = 'id,name,category,services,description,city,neighborhood,available_cities,all_cities,availability,availability_note,availability_date,photo_url,audio_url,created_at,recommendation_count,reputation';

// Lista pública (view public_workers): sem telefone, só quem está disponível e autorizou contato.
export async function listPublicWorkers({ category, service, city, availability } = {}) {
  let q = sb.from('public_workers').select(PUB);
  if (category) q = q.eq('category', category);
  if (service) q = q.contains('services', [service]);
  if (city) q = q.contains('all_cities', [city]);
  if (availability) q = q.eq('availability', availability);
  return ok(await q.order('created_at', { ascending: false }).limit(60));
}
export async function getPublicWorker(id) { return ok(await sb.from('public_workers').select(PUB).eq('id', id).maybeSingle()); }

export async function getMyWorker(uid) { return ok(await sb.from('workers').select('*').eq('user_id', uid).maybeSingle()); }
export async function createWorker(row) { return ok(await sb.from('workers').insert(row).select('id').single()); }
export async function updateWorker(id, patch) { ok(await sb.from('workers').update(patch).eq('id', id)); }
export async function setWorkerStatus(id, status) { await updateWorker(id, { status }); }
export async function deleteWorker(id) { ok(await sb.from('workers').delete().eq('id', id)); }
// Telefone: só pela função segura do banco (exige login e autorização do trabalhador).
export async function getWorkerContact(workerId) { return ok(await sb.rpc('get_worker_contact', { p_worker_id: workerId })); }
// Indicações: tudo validado e contado pelo banco.
export async function recommendWorker(workerId) { return ok(await sb.rpc('recommend_worker', { p_worker_id: workerId })); }
export async function recommendationState(workerId) { return ok(await sb.rpc('recommendation_state', { p_worker_id: workerId })); }
