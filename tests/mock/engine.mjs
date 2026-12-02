// SIMULAÇÃO do Supabase (NÃO é o Supabase real). Reproduz, em memória, as regras escritas nos arquivos SQL
// (colunas, enums, NOT NULL, unique, RLS, gatilhos, funções RPC) para testar o site sem PostgreSQL.
// As colunas/enums/tabelas vêm do próprio SQL (scripts/schema.mjs): se o JS usar um nome errado, aqui também dá erro.
import { loadSchema } from '../../scripts/schema.mjs';
import { randomUUID } from 'node:crypto';

const S = loadSchema(process.cwd());
const err = (message, code = 'P0001') => ({ data: null, error: { message, code } });
const MNR = (m) => err('MNR: ' + m, '42501');

export class Engine {
  constructor() { this.reset(); }
  reset() {
    this.t = Object.fromEntries(Object.keys(S.tables).map((k) => [k, []]));
    this.users = new Map(); // email -> {id,password}
    this.files = new Map(); // bucket/path -> {type,size,owner}
    this.codes = new Map();
    this.log = [];
  }
  isAdmin(uid) { return !!uid && this.t.admin_roles.some((r) => r.user_id === uid); }
  prof(uid) { return this.t.profiles.find((p) => p.id === uid); }
  active(uid) { const p = this.prof(uid); return !!uid && !!p && p.status === 'ativo'; }

  // ---------- AUTH (usuário + senha; o e-mail é só o formato técnico user@dominio) ----------
  signUp(email, password, meta = {}) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '')) return err('Unable to validate email address: invalid format', '422');
    if (String(password || '').length < 6) return err('Password should be at least 6 characters', '422');
    if (this.users.has(email.toLowerCase())) return err('User already registered', '422');
    const id = randomUUID();
    email = email.toLowerCase();
    this.users.set(email, { id, password });
    const now = new Date().toISOString();
    this.t.profiles.push({ id, email, name: (meta.name || '').trim().slice(0, 120) || null, phone: null, city: null, status: 'ativo', created_at: now, updated_at: now });
    const session = { access_token: id, user: { id, email } };
    return { data: { user: session.user, session }, error: null };
  }
  signIn(email, password) {
    const u = this.users.get(String(email).toLowerCase());
    if (!u || u.password !== password) return err('Invalid login credentials', '400');
    const session = { access_token: u.id, user: { id: u.id, email } };
    return { data: { user: session.user, session }, error: null };
  }
  requestReset(email) { this.resets = this.resets || []; if (this.users.has(String(email).toLowerCase())) this.resets.push(String(email).toLowerCase()); return { data: {}, error: null }; }
  setPassword(uid, password) {
    if (!uid) return err('not authenticated', '401');
    if (String(password || '').length < 6) return err('Password should be at least 6 characters', '422');
    for (const u of this.users.values()) if (u.id === uid) u.password = password;
    return { data: {}, error: null };
  }
  makeAdmin(uid) { if (this.t.admin_roles.length) return err('duplicate key value violates unique constraint "admin_roles_single"', '23505'); this.t.admin_roles.push({ user_id: uid }); return { ok: 1 }; }

  // ---------- helpers de dados ----------
  defaultFor(col) {
    const d = col.default; if (d === undefined) return undefined;
    if (/gen_random_uuid/.test(d)) return randomUUID();
    if (/now\(\)/.test(d)) return new Date().toISOString();
    if (/^'\{\}'/.test(d)) return [];
    if (/^true$/i.test(d)) return true; if (/^false$/i.test(d)) return false;
    const m = d.match(/^'([^']*)'/); return m ? m[1] : undefined;
  }
  checkRow(table, row) {
    const T = S.tables[table];
    for (const [k, v] of Object.entries(row)) {
      const c = T.cols[k]; if (!c) return `Could not find the '${k}' column of '${table}' in the schema cache`;
      if (S.enums[c.type] && v != null && !S.enums[c.type].includes(v)) return `invalid input value for enum ${c.type}: "${v}"`;
    }
    for (const [k, c] of Object.entries(T.cols)) if (c.notnull && (row[k] === undefined || row[k] === null)) return `null value in column "${k}" of relation "${table}" violates not-null constraint`;
    if (table === 'opportunities') {
      if (row.title.length < 1 || row.title.length > 150) return 'opp_title_len';
      if (row.payment_amount != null && row.payment_amount < 0) return 'opp_amount_pos';
      if (row.period_start && row.period_end && row.period_end < row.period_start) return 'opp_period_ok';
    }
    return null;
  }
  // ---------- RLS ----------
  canSee(table, row, uid) {
    if (!uid) return false;
    const adm = this.isAdmin(uid);
    switch (table) {
      case 'profiles': return row.id === uid || adm;
      case 'workers': return row.user_id === uid || adm;
      case 'opportunities': return row.creator_user_id === uid || adm;
      case 'reports': return row.reporter_user_id === uid || adm;
      case 'admin_roles': return row.user_id === uid || adm;
      case 'consents': return row.user_id === uid || adm;
      case 'contact_logs': case 'admin_actions': return adm;
      case 'recommendations': return row.recommender_user_id === uid || adm;
      case 'interests': return row.user_id === uid || adm || this.ownsOpp(row.opportunity_id, uid);
    }
    return false;
  }
  ownsOpp(oid, uid) { return this.t.opportunities.some((o) => o.id === oid && o.creator_user_id === uid); }
  canWrite(table, kind, row, uid, newRow) {
    if (!uid) return false;
    const adm = this.isAdmin(uid);
    if (['admin_roles', 'consents', 'contact_logs', 'admin_actions', 'recommendations'].includes(table)) return false;
    switch (table) {
      case 'profiles': return kind === 'update' && (row.id === uid || adm);
      case 'workers':
        if (kind === 'insert') return row.user_id === uid && this.active(uid);
        if (kind === 'update') return (row.user_id === uid || adm) && (adm || (newRow.user_id === uid && this.active(uid)));
        return row.user_id === uid;
      case 'opportunities':
        if (kind === 'insert') return row.creator_user_id === uid && this.active(uid);
        if (kind === 'update') return (row.creator_user_id === uid || adm) && (adm || (newRow.creator_user_id === uid && this.active(uid)));
        return false;
      case 'reports':
        if (kind === 'insert') return row.reporter_user_id === uid && this.active(uid) && row.status === 'pendente';
        return kind === 'update' && adm;
      case 'interests':
        if (kind === 'insert') { const o = this.t.opportunities.find((x) => x.id === row.opportunity_id); return row.user_id === uid && this.active(uid) && !!o && o.status === 'aberta' && o.creator_user_id !== uid && row.status === 'enviado'; }
        if (kind === 'update') return this.ownsOpp(row.opportunity_id, uid) || adm;
        return row.user_id === uid || adm;
    }
    return false;
  }
  trigger(table, kind, oldRow, row, uid) {
    const adm = this.isAdmin(uid);
    if (table === 'profiles' && kind === 'update' && !adm) for (const k of ['id', 'email', 'status', 'created_at']) if (row[k] !== oldRow[k]) return 'Alteração não permitida.';
    if (table === 'profiles' && kind === 'update' && row.phone != null && !/^\+?[0-9]{10,15}$/.test(row.phone)) return 'profiles_phone_fmt';
    if (table === 'profiles' && kind === 'update' && row.status !== 'ativo' && this.isAdmin(row.id)) return 'MNR: A conta do administrador não pode ser suspensa ou bloqueada.';
    if (table === 'workers' && !adm) {
      if (kind === 'insert' && row.status === 'bloqueado') return 'Alteração não permitida.';
      if (kind === 'update') { if (row.user_id !== oldRow.user_id) return 'Alteração não permitida.'; if (row.status !== oldRow.status && (row.status === 'bloqueado' || oldRow.status === 'bloqueado')) return 'Alteração não permitida.'; }
    }
    if (table === 'opportunities' && !adm) {
      const H = ['bloqueada', 'removida'];
      if (kind === 'insert' && H.includes(row.status)) return 'Alteração não permitida.';
      if (kind === 'update') { if (row.creator_user_id !== oldRow.creator_user_id) return 'Alteração não permitida.'; if (row.status !== oldRow.status && (H.includes(row.status) || H.includes(oldRow.status))) return 'Alteração não permitida.'; }
    }
    if (table === 'interests' && kind === 'update' && !adm && (row.opportunity_id !== oldRow.opportunity_id || row.user_id !== oldRow.user_id || !['visto', 'contatado'].includes(row.status))) return 'Alteração não permitida.';
    if (table === 'reports' && kind === 'update' && row.status !== oldRow.status) row.resolved_at = ['resolvida', 'descartada'].includes(row.status) ? new Date().toISOString() : null;
    if (kind === 'update' && S.tables[table]?.cols.updated_at) row.updated_at = new Date().toISOString();
    if (kind === 'update' && adm && row.status !== oldRow.status && ['profiles', 'workers', 'opportunities', 'reports'].includes(table)) this.pendingLog = { table, row: { ...row }, old: oldRow.status, uid };
    return null;
  }
  // ---------- views ----------
  view(name) {
    if (name === 'public_workers') return this.t.workers.filter((w) => w.status === 'disponivel' && w.contact_consent && this.active(w.user_id)).map((w) => ({
      id: w.id, name: this.prof(w.user_id).name, category: w.category, services: w.services, description: w.description, city: w.city, neighborhood: w.neighborhood,
      available_cities: w.available_cities, all_cities: [...w.available_cities, w.city], availability: w.availability, availability_note: w.availability_note,
      availability_date: w.availability_date, photo_url: w.photo_consent ? w.photo_url : null, audio_url: w.audio_url, created_at: w.created_at,
      recommendation_count: this.t.recommendations.filter((r) => r.worker_id === w.id).length,
      reputation: (() => { const n = this.t.recommendations.filter((r) => r.worker_id === w.id).length; return n >= 10 ? 'muito_indicado' : n >= 3 ? 'indicado' : 'novo'; })() }));
    const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    return this.t.opportunities.filter((o) => o.status === 'aberta' && this.active(o.creator_user_id) && !((o.period_end || o.date) && (o.period_end || o.date) < hoje)).map((o) => ({
      id: o.id, title: o.title, role: o.role, type: o.type, category: o.category, description: o.description, description_audio_url: o.description_audio_url,
      city: o.city, location: o.location, date: o.date, start_time: o.start_time, end_time: o.end_time, period_start: o.period_start, period_end: o.period_end,
      payment_amount: o.payment_amount, payment_type: o.payment_type, status: o.status, created_at: o.created_at, creator_name: (o.contact_name && String(o.contact_name).trim()) || this.prof(o.creator_user_id).name }));
  }
  // ---------- consultas ----------
  match(row, f) {
    const v = row[f.col];
    switch (f.op) {
      case 'eq': return v === f.val; case 'neq': return v !== f.val;
      case 'in': return f.val.includes(v);
      case 'contains': return Array.isArray(v) && f.val.every((x) => v.includes(x));
      case 'ilike': { const re = new RegExp('^' + String(f.val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$', 'i'); return v != null && re.test(String(v)); }
      case 'gte': return v != null && v >= f.val; case 'lte': return v != null && v <= f.val;
    }
    return true;
  }
  query(q, uid) {
    const isView = !!S.views[q.table]; const T = S.tables[q.table];
    if (!isView && !T) return err(`relation "public.${q.table}" does not exist`, '42P01');
    const known = isView ? S.views[q.table] : Object.keys(T.cols);
    for (const f of q.filters || []) if (!known.includes(f.col)) return err(`column ${q.table}.${f.col} does not exist`, '42703');
    if (q.order && !known.includes(q.order.col)) return err(`column ${q.table}.${q.order.col} does not exist`, '42703');
    const wanted = q.columns && q.columns !== '*' ? q.columns.split(',').map((s) => s.trim()) : null;
    if (wanted) for (const c of wanted) if (!known.includes(c)) return err(`column ${q.table}.${c} does not exist`, '42703');
    const pick = (r) => wanted ? Object.fromEntries(wanted.map((c) => [c, r[c]])) : { ...r };
    const fin = (rows) => {
      if (q.single === 'single') return rows.length === 1 ? { data: rows[0], error: null } : err('JSON object requested, multiple (or no) rows returned', 'PGRST116');
      if (q.single === 'maybe') return rows.length > 1 ? err('multiple rows', 'PGRST116') : { data: rows[0] || null, error: null };
      return { data: rows, error: null };
    };
    if (q.kind === 'select') {
      if (!isView && !uid) return err('permission denied for table ' + q.table, '42501');
      let rows = isView ? this.view(q.table) : this.t[q.table].filter((r) => this.canSee(q.table, r, uid));
      rows = rows.filter((r) => (q.filters || []).every((f) => this.match(r, f)));
      if (q.order) rows = [...rows].sort((a, b) => (a[q.order.col] > b[q.order.col] ? 1 : -1) * (q.order.asc ? 1 : -1));
      if (q.limit) rows = rows.slice(0, q.limit);
      return fin(rows.map(pick));
    }
    if (isView) return err('cannot modify a view', '42809');
    if (!uid) return err('permission denied for table ' + q.table, '42501');
    if (q.kind === 'insert') {
      const out = [];
      for (const raw of [].concat(q.values)) {
        const row = { ...raw };
        for (const [k, c] of Object.entries(T.cols)) if (row[k] === undefined) { const d = this.defaultFor(c); if (d !== undefined) row[k] = d; }
        const bad = this.checkRow(q.table, row); if (bad) return err(bad, '23502');
        if (!this.canWrite(q.table, 'insert', row, uid, row)) return err(`new row violates row-level security policy for table "${q.table}"`, '42501');
        const tr = this.trigger(q.table, 'insert', null, row, uid); if (tr) return err(tr, '42501');
        for (const u of T.uniques) if (this.t[q.table].some((r) => u.every((c) => r[c] === row[c]))) return err(`duplicate key value violates unique constraint on (${u.join(',')})`, '23505');
        for (const [k, c] of Object.entries(T.cols)) if ((c.unique || c.pk) && row[k] != null && this.t[q.table].some((r) => r[k] === row[k])) return err(`duplicate key value violates unique constraint "${q.table}_${k}_key"`, '23505');
        this.t[q.table].push(row); out.push(row);
      }
      return q.columns ? fin(out.map(pick)) : { data: null, error: null };
    }
    const targets = this.t[q.table].filter((r) => (q.filters || []).every((f) => this.match(r, f)) && this.canSee(q.table, r, uid));
    if (q.kind === 'update') {
      const done = [];
      for (const r of targets) {
        const nr = { ...r, ...q.values };
        const bad = this.checkRow(q.table, nr); if (bad) return err(bad, '23502');
        if (!this.canWrite(q.table, 'update', r, uid, nr)) { if (this.canSee(q.table, r, uid) && !this.canWriteUsing(q.table, r, uid)) continue; return err(`new row violates row-level security policy for table "${q.table}"`, '42501'); }
        const tr = this.trigger(q.table, 'update', r, nr, uid); if (tr) return err(tr, '42501');
        Object.assign(r, nr); done.push(r);
        if (this.pendingLog) { this.writeLog(this.pendingLog); this.pendingLog = null; }
      }
      return q.columns ? fin(done.map(pick)) : { data: null, error: null };
    }
    if (q.kind === 'delete') {
      let n = 0;
      for (const r of targets) if (this.canWrite(q.table, 'delete', r, uid, r)) { this.t[q.table].splice(this.t[q.table].indexOf(r), 1); n++; if (q.table === 'opportunities') this.t.interests = this.t.interests.filter((i) => i.opportunity_id !== r.id); }
      return { data: null, error: null };
    }
    return err('operação desconhecida');
  }
  writeLog({ table, row, old, uid }) {
    const pre = { profiles: 'usuario_', workers: 'trabalhador_', opportunities: 'publicacao_', reports: 'denuncia_' }[table];
    const type = { profiles: 'user', workers: 'worker', opportunities: 'opportunity', reports: 'report' }[table];
    const label = table === 'profiles' ? `${row.name || 'sem nome'} <${row.email}>` : table === 'workers' ? `${row.category} em ${row.city}` : table === 'opportunities' ? `${row.title} em ${row.city}` : row.reason;
    this.t.admin_actions.push({ id: randomUUID(), admin_user_id: uid, admin_email: this.prof(uid)?.email, action: pre + row.status, target_type: type, target_id: row.id, target_label: label, details: `de ${old} para ${row.status}`, created_at: new Date().toISOString() });
  }
  canWriteUsing(table, r, uid) { return this.canWrite(table, 'update', r, uid, { ...r }); }

  // ---------- RPC ----------
  rpc(name, args, uid) {
    const fn = S.functions[name]; if (!fn) return err(`Could not find the function public.${name} in the schema cache`, 'PGRST202');
    const given = Object.keys(args || {}).sort().join(','), need = [...fn.params].sort().join(',');
    if (given !== need) return err(`Could not find the function public.${name}(${given}) in the schema cache`, 'PGRST202');
    const adm = this.isAdmin(uid);
    const contact = (kind, ref, target, phoneOf) => { this.t.contact_logs.push({ id: randomUUID(), requester_user_id: uid, target_user_id: target, kind, ref_id: ref, created_at: new Date().toISOString() }); return { data: phoneOf, error: null }; };
    if (name === 'recommend_worker') {
      if (!uid || !this.active(uid)) return MNR('Entre na sua conta para indicar.');
      const w = this.t.workers.find((x) => x.id === args.p_worker_id && x.status === 'disponivel' && x.contact_consent && this.active(x.user_id));
      if (!w) return MNR('Este profissional não está disponível.');
      if (w.user_id === uid) return MNR('Você não pode indicar a si mesmo.');
      if (this.t.recommendations.some((r) => r.worker_id === w.id && r.recommender_user_id === uid)) return { data: null, error: { message: 'MNR: Você já indicou este profissional.', code: '23505' } };
      this.t.recommendations.push({ id: randomUUID(), recommender_user_id: uid, worker_id: w.id, created_at: new Date().toISOString() });
      return { data: this.t.recommendations.filter((r) => r.worker_id === w.id).length, error: null };
    }
    if (name === 'recommendation_state') {
      return { data: { recommended: this.t.recommendations.some((r) => r.worker_id === args.p_worker_id && r.recommender_user_id === uid), own: this.t.workers.some((x) => x.id === args.p_worker_id && x.user_id === uid) }, error: null };
    }
    if (name === 'accept_terms') {
      if (!uid) return MNR('Entre na sua conta.');
      if (!args.p_name || !args.p_name.trim()) return MNR('Escreva seu nome.');
      this.prof(uid).name = args.p_name.trim().slice(0, 120);
      for (const kind of ['termos', 'privacidade']) if (!this.t.consents.some((c) => c.user_id === uid && c.kind === kind && c.version === args.p_version)) this.t.consents.push({ id: randomUUID(), user_id: uid, kind, version: args.p_version, accepted_at: new Date().toISOString() });
      return { data: null, error: null };
    }
    if (name === 'delete_my_account') {
      if (!uid) return MNR('Entre na sua conta.');
      const oppIds = this.t.opportunities.filter((o) => o.creator_user_id === uid).map((o) => o.id);
      this.t.interests = this.t.interests.filter((i) => i.user_id !== uid && !oppIds.includes(i.opportunity_id));
      for (const k of ['workers', 'opportunities', 'reports', 'consents']) this.t[k] = this.t[k].filter((r) => (r.user_id ?? r.creator_user_id ?? r.reporter_user_id) !== uid);
      this.t.contact_logs.forEach((l) => { if (l.requester_user_id === uid) l.requester_user_id = null; if (l.target_user_id === uid) l.target_user_id = null; });
      this.t.profiles = this.t.profiles.filter((x) => x.id !== uid); for (const [k, u] of this.users) if (u.id === uid) this.users.delete(k);
      return { data: null, error: null };
    }
    if (name === 'admin_stats') {
      if (!adm) return MNR('Acesso restrito.');
      const c = (k, f = () => true) => this.t[k].filter(f).length;
      return { data: { users: c('profiles'), users_blocked: c('profiles', (p) => p.status === 'bloqueado'), users_suspended: c('profiles', (p) => p.status === 'suspenso'),
        workers: c('workers'), workers_available: c('workers', (w) => w.status === 'disponivel'), contractors: new Set(this.t.opportunities.map((o) => o.creator_user_id)).size,
        opportunities: c('opportunities'), opportunities_open: c('opportunities', (o) => o.status === 'aberta'), opportunities_closed: c('opportunities', (o) => ['encerrada', 'preenchida'].includes(o.status)),
        opportunities_hidden: c('opportunities', (o) => ['bloqueada', 'removida'].includes(o.status)), interests: c('interests'), reports_total: c('reports'), reports_pending: c('reports', (r) => r.status === 'pendente') }, error: null };
    }
    if (name === 'get_worker_contact' || name === 'get_opportunity_contact') {
      if (!uid || !this.active(uid)) return MNR('Entre na sua conta para falar com esta pessoa.');
      if (name === 'get_worker_contact') { const w = this.t.workers.find((x) => x.id === args.p_worker_id && x.status === 'disponivel' && x.contact_consent && this.active(x.user_id)); if (!w) return MNR('Este contato não está disponível.'); if (!this.prof(w.user_id).phone) return MNR('Esta pessoa ainda não informou um WhatsApp.'); return contact('worker', w.id, w.user_id, this.prof(w.user_id).phone); }
      const o = this.t.opportunities.find((x) => x.id === args.p_opportunity_id && x.status === 'aberta' && this.active(x.creator_user_id)); if (!o) return MNR('Este contato não está disponível.'); if (!this.prof(o.creator_user_id).phone) return MNR('Esta pessoa ainda não informou um WhatsApp.'); return contact('opportunity', o.id, o.creator_user_id, this.prof(o.creator_user_id).phone);
    }
    if (name === 'list_interested') {
      if (!uid || !(this.ownsOpp(args.p_opportunity_id, uid) || adm)) return MNR('Você não tem permissão para ver esta lista.');
      return { data: this.t.interests.filter((i) => i.opportunity_id === args.p_opportunity_id).map((i) => ({ interest_id: i.id, name: this.prof(i.user_id).name, city: this.prof(i.user_id).city, status: i.status, created_at: i.created_at, worker_id: this.t.workers.find((w) => w.user_id === i.user_id && w.status === 'disponivel' && w.contact_consent)?.id || null })), error: null };
    }
    if (name === 'get_interested_contact') {
      if (!uid || !this.active(uid)) return MNR('Entre na sua conta para ver o contato.');
      const i = this.t.interests.find((x) => x.id === args.p_interest_id);
      if (!i || !this.active(i.user_id) || !this.ownsOpp(i.opportunity_id, uid)) return MNR('Este contato não está disponível.');
      if (!this.prof(i.user_id).phone) return MNR('Esta pessoa ainda não informou um WhatsApp.');
      return contact('interest', i.id, i.user_id, this.prof(i.user_id).phone);
    }
    return err('função sem simulação: ' + name);
  }
  // ---------- STORAGE ----------
  upload(bucket, path, type, size, uid) {
    const b = S.buckets[bucket]; if (!b) return err('Bucket not found', '404');
    if (!uid || path.split('/')[0] !== uid || !this.active(uid)) return err('new row violates row-level security policy', '403');
    if (!b.mimes.includes(type)) return err('mime type ' + type + ' is not supported', '415');
    if (size > b.limit) return err('The object exceeded the maximum allowed size', '413');
    this.files.set(bucket + '/' + path, { type, size, owner: uid }); return { data: { path }, error: null };
  }
  removeFiles(bucket, paths, uid) { for (const p of paths) if (p.split('/')[0] === uid) this.files.delete(bucket + '/' + p); return { data: [], error: null }; }
  listFiles(bucket, folder, uid) {
    if (folder !== uid) return { data: [], error: null };
    return { data: [...this.files.keys()].filter((k) => k.startsWith(bucket + '/' + folder + '/')).map((k) => ({ name: k.split('/').pop() })), error: null };
  }
}
