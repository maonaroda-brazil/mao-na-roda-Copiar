// Funções do painel administrativo. A permissão é conferida PELO BANCO (admin_roles + RLS):
// mesmo que alguém chame estas funções direto, o banco recusa. O histórico é gravado pelo próprio banco.
import { sb, ok } from './client.js';

export async function stats() { return ok(await sb.rpc('admin_stats')); }

export async function profilesByIds(ids) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return {};
  const rows = ok(await sb.from('profiles').select('id,email,name,phone,city,status').in('id', uniq));
  return Object.fromEntries(rows.map((r) => [r.id, r]));
}
const USER_COLS = 'id,email,name,phone,city,status,created_at';
export async function listUsers({ q, status } = {}) {
  const run = async (col) => { let s = sb.from('profiles').select(USER_COLS).ilike(col, `%${q}%`); if (status) s = s.eq('status', status); return ok(await s.order('created_at', { ascending: false }).limit(100)); };
  if (!q) { let s = sb.from('profiles').select(USER_COLS); if (status) s = s.eq('status', status); return ok(await s.order('created_at', { ascending: false }).limit(100)); }
  const [a, b] = await Promise.all([run('email'), run('name')]);
  const seen = new Set(); return [...a, ...b].filter((u) => !seen.has(u.id) && seen.add(u.id));
}
export async function getUser(id) { return ok(await sb.from('profiles').select(USER_COLS).eq('id', id).maybeSingle()); }
export async function userWorker(id) { return ok(await sb.from('workers').select('id,user_id,category,services,city,status,created_at').eq('user_id', id).maybeSingle()); }
export async function userOpportunities(id) { return ok(await sb.from('opportunities').select(OPP_COLS).eq('creator_user_id', id).order('created_at', { ascending: false })); }
export async function reportsFor(targets) { // targets: [{type,id}]
  const ids = targets.map((t) => t.id); if (!ids.length) return [];
  return ok(await sb.from('reports').select(REP_COLS).in('target_id', ids).order('created_at', { ascending: false }));
}
export async function reportsBy(id) { return ok(await sb.from('reports').select(REP_COLS).eq('reporter_user_id', id).order('created_at', { ascending: false })); }

export async function listWorkers() { return ok(await sb.from('workers').select('id,user_id,category,services,city,status,created_at').order('created_at', { ascending: false }).limit(100)); }

const OPP_COLS = 'id,creator_user_id,title,category,type,city,status,created_at';
export async function listOpportunities({ q, city, category, status } = {}) {
  let ids = null;
  if (q) { const us = await listUsers({ q }); ids = us.map((u) => u.id); if (!ids.length) return []; }
  let s = sb.from('opportunities').select(OPP_COLS);
  if (ids) s = s.in('creator_user_id', ids);
  if (city) s = s.eq('city', city);
  if (category) s = s.eq('category', category);
  if (status) s = s.eq('status', status);
  return ok(await s.order('created_at', { ascending: false }).limit(100));
}
const REP_COLS = 'id,reporter_user_id,target_type,target_id,reason,description,status,created_at,resolved_at';
export async function listReports(status) {
  let s = sb.from('reports').select(REP_COLS);
  if (status) s = s.eq('status', status);
  return ok(await s.order('created_at', { ascending: false }).limit(100));
}
// Mudanças de status. O banco recusa quem não é administrador e REGISTRA a ação em admin_actions.
export async function setUserStatus(id, status) { ok(await sb.from('profiles').update({ status }).eq('id', id)); }
export async function setWorkerStatus(id, status) { ok(await sb.from('workers').update({ status }).eq('id', id)); }
export async function setOpportunityStatus(id, status) { ok(await sb.from('opportunities').update({ status }).eq('id', id)); }
export async function setReportStatus(id, status) { ok(await sb.from('reports').update({ status }).eq('id', id)); }

export async function listActions(limit = 100) {
  return ok(await sb.from('admin_actions').select('id,admin_email,action,target_type,target_id,target_label,details,created_at').order('created_at', { ascending: false }).limit(limit));
}
export async function workersByIds(ids) {
  const uniq = [...new Set(ids)]; if (!uniq.length) return {};
  const rows = ok(await sb.from('workers').select('id,user_id,category,city,status').in('id', uniq));
  return Object.fromEntries(rows.map((r) => [r.id, r]));
}
export async function opportunitiesByIds(ids) {
  const uniq = [...new Set(ids)]; if (!uniq.length) return {};
  const rows = ok(await sb.from('opportunities').select('id,creator_user_id,title,city,status').in('id', uniq));
  return Object.fromEntries(rows.map((r) => [r.id, r]));
}
