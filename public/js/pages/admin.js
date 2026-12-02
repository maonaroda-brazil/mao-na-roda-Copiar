// ADMINISTRAÇÃO: só para a conta em admin_roles. A proteção REAL está no banco (RLS, gatilhos e admin_stats);
// esta tela só esconde o que a pessoa não pode ver. Toda ação de status é registrada pelo banco em admin_actions.
import { html } from '../lib/dom.js';
import { pageHead, loading, empty, badge, btn, field, choose, submit } from '../ui/components.js';
import * as api from '../services/admin.js';
import { STATUS_LABEL, TYPE_LABEL, CITIES, CATEGORIES } from '../data/catalog.js';
import { fmtDate, maskPhone } from '../lib/format.js';
import { state } from '../state.js';
import { toast } from '../router.js';

const A = '/admin';
const NAV = html`<div class="act navadm"><a class="btn btn-line" href="${A}/usuarios">Usuários</a> <a class="btn btn-line" href="${A}/oportunidades">Publicações</a> <a class="btn btn-line" href="${A}/trabalhadores">Trabalhadores</a> <a class="btn btn-line" href="${A}/denuncias">Denúncias</a> <a class="btn btn-line" href="${A}/historico">Histórico</a></div>`;
const shell = (title, body, back = A) => html`<div class="page">${pageHead({ back, backLabel: back === A ? 'Painel' : 'Voltar', title })}${body}</div>`;
const nm = (m, id) => (m[id] ? `${m[id].name || 'Sem nome'} (${m[id].email || '?'})` : 'Usuário removido');
const when = (iso) => fmtDate(String(iso).slice(0, 10));
const LABEL = { usuario: 'Usuário', worker: 'Trabalhador', opportunity: 'Publicação', user: 'Usuário', report: 'Denúncia' };

const SETTERS = { user: api.setUserStatus, worker: api.setWorkerStatus, opp: api.setOpportunityStatus, rep: api.setReportStatus };
// Botão com confirmação em 2 passos (evita toque sem querer). key = "tipo:id:novoStatus"
function confirmer(ctx, rerender, after) {
  let key = null;
  const ask = (k, label, kind = 'btn-line') => key === k
    ? html`<span class="inl">${btn({ label: 'Confirmar: ' + label, act: 'adm-yes', big: false, attrs: `data-k="${k}"` })} ${btn({ label: 'Cancelar', act: 'adm-no', kind: 'btn-line', big: false })}</span>`
    : btn({ label, act: 'adm-ask', kind, big: false, attrs: `data-k="${k}"` });
  ctx.actions['adm-ask'] = (el) => { key = el.dataset.k; rerender(); };
  ctx.actions['adm-no'] = () => { key = null; rerender(); };
  ctx.actions['adm-yes'] = async (el) => {
    const [type, id, st] = el.dataset.k.split(':'); key = null;
    await SETTERS[type](id, st); await after(); toast('Pronto. A ação foi registrada no histórico.', 'ok');
  };
  return ask;
}
// Botões de ação conforme o tipo e o status atual.
const userBtns = (ask, u) => u.id === state.user?.id ? html`<span class="note">Esta é a sua conta de administrador.</span>` : html`
  ${u.status !== 'ativo' ? ask(`user:${u.id}:ativo`, 'Reativar conta', 'btn-g') : ''}
  ${u.status === 'ativo' ? ask(`user:${u.id}:suspenso`, 'Suspender conta') : ''}
  ${u.status !== 'bloqueado' ? ask(`user:${u.id}:bloqueado`, 'Bloquear conta') : ''}`;
const oppBtns = (ask, o) => html`
  ${['bloqueada', 'removida'].includes(o.status) ? ask(`opp:${o.id}:aberta`, 'Reativar publicação', 'btn-g') : ''}
  ${!['bloqueada', 'removida'].includes(o.status) ? ask(`opp:${o.id}:bloqueada`, 'Ocultar publicação') : ''}
  ${o.status !== 'removida' ? ask(`opp:${o.id}:removida`, 'Excluir publicação') : ''}`;

export async function dashboard(ctx) {
  ctx.render(loading());
  const s = await api.stats();
  const card = (n, label, href) => href ? html`<a class="box stat" href="${href}"><b>${n}</b><span>${label}</span></a>` : html`<div class="box stat"><b>${n}</b><span>${label}</span></div>`;
  ctx.render(shell('Administração', html`${NAV}<div class="stats">
    ${card(s.users, 'Usuários cadastrados', A + '/usuarios')}${card(s.workers, 'Trabalhadores', A + '/trabalhadores')}${card(s.contractors, 'Contratantes (já publicaram)', A + '/oportunidades')}${card(s.workers_available, 'Trabalhadores disponíveis')}
    ${card(s.opportunities, 'Publicações', A + '/oportunidades')}${card(s.opportunities_open, 'Publicações ativas')}${card(s.opportunities_closed, 'Publicações encerradas')}${card(s.opportunities_hidden, 'Ocultas ou excluídas')}
    ${card(s.interests, 'Interesses registrados')}${card(s.reports_pending, 'Denúncias pendentes', A + '/denuncias?status=pendente')}${card(s.reports_total, 'Denúncias recebidas', A + '/denuncias?status=')}${card(s.users_blocked + s.users_suspended, 'Bloqueados ou suspensos', A + '/usuarios?status=bloqueado')}</div>`, '/minha-area'), { title: 'Administração' });
}

export async function users(ctx) {
  const q = ctx.query.get('q') || '', st = ctx.query.get('status') || '';
  let list = [];
  const view = () => shell('Usuários', html`${NAV}<form class="box" data-form="search" novalidate>${field({ name: 'q', label: 'Procurar por nome ou e-mail', value: q })}
    ${choose({ name: 'status', label: 'Situação', options: [['ativo', 'Ativos'], ['suspenso', 'Suspensos'], ['bloqueado', 'Bloqueados']], value: st, any: true, anyLabel: 'Todas' })}<div class="act">${submit('Procurar')}</div></form>
    ${list.length ? html`<ul class="pcs">${list.map((u) => html`<li class="box pc"><h2>${u.name || 'Sem nome'} <span class="note">${u.email}</span></h2><p>${u.city || 'sem cidade'} · desde ${when(u.created_at)}</p><p>${badge(u.status)}</p>
      <div class="act"><a class="btn btn-line" href="${A}/usuarios/${u.id}">Ver perfil e publicações</a>${userBtns(ask, u)}</div></li>`)}</ul>` : empty('Nenhum usuário encontrado.')}`);
  const reload = async () => { list = await api.listUsers({ q, status: st }); ctx.render(view()); };
  const ask = confirmer(ctx, () => ctx.render(view()), reload);
  ctx.forms.search = (fd) => ctx.nav(`${A}/usuarios?q=${encodeURIComponent(fd.get('q') || '')}&status=${fd.get('status') || ''}`);
  ctx.render(loading()); await reload(); ctx.render(view(), { title: 'Usuários' });
}

export async function userDetail(ctx) {
  const id = ctx.params.id; let u = null, w = null, opps = [], about = [], mine = [], names = {};
  const view = () => !u ? shell('Usuário não encontrado', empty('Esse usuário não existe.'), A + '/usuarios') : shell(u.name || 'Usuário', html`
    <div class="box"><p><b>${u.email}</b> · ${badge(u.status)}</p><p>Cidade: ${u.city || '—'} · WhatsApp: ${u.phone ? maskPhone(u.phone) : 'não informado'} · Cadastro: ${when(u.created_at)}</p><div class="act">${userBtns(ask, u)}</div></div>
    <h2>Perfil de trabalhador</h2>${w ? html`<div class="box"><p>${w.category} · ${(w.services || []).join(', ')} · ${w.city}</p><p>${badge(w.status)}</p></div>` : empty('Não tem perfil de trabalhador.')}
    <h2>Publicações (${opps.length})</h2>${opps.length ? html`<ul class="pcs">${opps.map((o) => html`<li class="box pc"><h3>${o.title}</h3><p>${TYPE_LABEL[o.type] || o.type} · ${o.city} · ${when(o.created_at)}</p><p>${badge(o.status)}</p><div class="act">${oppBtns(ask, o)}</div></li>`)}</ul>` : empty('Nenhuma publicação.')}
    <h2>Denúncias sobre este usuário (${about.length})</h2>${about.length ? html`<ul class="pcs">${about.map((r) => html`<li class="box pc"><b>${r.reason}</b> · ${LABEL[r.target_type]} · ${badge(r.status)}<p>Por ${nm(names, r.reporter_user_id)} em ${when(r.created_at)}</p></li>`)}</ul>` : empty('Nenhuma.')}
    <h2>Denúncias feitas por este usuário (${mine.length})</h2>${mine.length ? html`<ul class="pcs">${mine.map((r) => html`<li class="box pc"><b>${r.reason}</b> · ${badge(r.status)} · ${when(r.created_at)}</li>`)}</ul>` : empty('Nenhuma.')}`, A + '/usuarios');
  const load = async () => {
    [u, w, opps] = await Promise.all([api.getUser(id), api.userWorker(id), api.userOpportunities(id)]);
    about = await api.reportsFor([{ id }, ...(w ? [{ id: w.id }] : []), ...opps.map((o) => ({ id: o.id }))]); mine = await api.reportsBy(id);
    names = await api.profilesByIds(about.map((r) => r.reporter_user_id));
  };
  const ask = confirmer(ctx, () => ctx.render(view()), async () => { await load(); ctx.render(view()); });
  ctx.render(loading()); await load(); ctx.render(view(), { title: 'Usuário' });
}

export async function workers(ctx) {
  let list = [], names = {};
  const view = () => shell('Trabalhadores', html`${NAV}${list.length ? html`<ul class="pcs">${list.map((w) => html`<li class="box pc"><h2>${nm(names, w.user_id)}</h2><p>${w.category} · ${(w.services || []).join(', ')} · ${w.city}</p><p>${badge(w.status)}</p>
    <div class="act"><a class="btn btn-line" href="${A}/usuarios/${w.user_id}">Ver usuário</a>${w.status === 'bloqueado' ? ask(`worker:${w.id}:disponivel`, 'Reativar perfil', 'btn-g') : ask(`worker:${w.id}:bloqueado`, 'Ocultar perfil')}</div></li>`)}</ul>` : empty('Nenhum trabalhador cadastrado.')}`);
  const load = async () => { list = await api.listWorkers(); names = await api.profilesByIds(list.map((w) => w.user_id)); };
  const ask = confirmer(ctx, () => ctx.render(view()), async () => { await load(); ctx.render(view()); });
  ctx.render(loading()); await load(); ctx.render(view(), { title: 'Trabalhadores' });
}

export async function opportunities(ctx) {
  const f = { q: ctx.query.get('q') || '', city: ctx.query.get('cidade') || '', category: ctx.query.get('categoria') || '', status: ctx.query.get('status') || '' };
  let list = [], names = {};
  const view = () => shell('Publicações', html`${NAV}<form class="box" data-form="search" novalidate>
    ${field({ name: 'q', label: 'Usuário (nome ou e-mail)', value: f.q })}${choose({ name: 'cidade', label: 'Cidade', options: CITIES, value: f.city, any: true, anyLabel: 'Todas' })}
    ${choose({ name: 'categoria', label: 'Categoria', options: CATEGORIES.map((c) => c.name), value: f.category, any: true, anyLabel: 'Todas' })}
    ${choose({ name: 'status', label: 'Situação', options: ['aberta', 'pausada', 'preenchida', 'encerrada', 'bloqueada', 'removida'].map((s) => [s, STATUS_LABEL[s] || s]), value: f.status, any: true, anyLabel: 'Todas' })}<div class="act">${submit('Procurar')}</div></form>
    ${list.length ? html`<ul class="pcs">${list.map((o) => html`<li class="box pc"><h2>${o.title}</h2><p>${TYPE_LABEL[o.type] || o.type} · ${o.category || 'sem categoria'} · ${o.city}</p><p>Responsável: <b>${nm(names, o.creator_user_id)}</b> · criada em ${when(o.created_at)}</p><p>${badge(o.status)}</p>
      <div class="act"><a class="btn btn-line" href="${A}/usuarios/${o.creator_user_id}">Ver responsável</a>${oppBtns(ask, o)}</div></li>`)}</ul>` : empty('Nenhuma publicação encontrada.')}`);
  const load = async () => { list = await api.listOpportunities(f); names = await api.profilesByIds(list.map((o) => o.creator_user_id)); };
  const ask = confirmer(ctx, () => ctx.render(view()), async () => { await load(); ctx.render(view()); });
  ctx.forms.search = (fd) => ctx.nav(`${A}/oportunidades?q=${encodeURIComponent(fd.get('q') || '')}&cidade=${encodeURIComponent(fd.get('cidade') || '')}&categoria=${encodeURIComponent(fd.get('categoria') || '')}&status=${fd.get('status') || ''}`);
  ctx.render(loading()); await load(); ctx.render(view(), { title: 'Publicações' });
}

export async function reports(ctx) {
  const filter = ctx.query.has('status') ? ctx.query.get('status') : 'pendente';
  let list = [], names = {}, targets = {};
  const tgt = (r) => targets[r.target_type + ':' + r.target_id];
  const label = (r) => { const t = tgt(r); return !t ? '(não encontrado)' : r.target_type === 'worker' ? `Trabalhador: ${nm(names, t.user_id)} (${t.category}, ${t.city})` : r.target_type === 'opportunity' ? `Publicação: ${t.title} (${t.city}) · ${STATUS_LABEL[t.status] || t.status}` : `Usuário: ${nm(names, t.id)}`; };
  const actions = (r) => {
    const t = tgt(r), open = ['pendente', 'em_analise'].includes(r.status);
    const decide = [];
    if (r.target_type === 'opportunity' && t) decide.push(t.status === 'aberta' ? [ask(`opp:${t.id}:bloqueada`, 'Ocultar publicação'), ask(`opp:${t.id}:removida`, 'Excluir publicação')] : [ask(`opp:${t.id}:aberta`, 'Reativar publicação', 'btn-g')]);
    if (r.target_type === 'worker' && t) decide.push(t.status === 'bloqueado' ? [ask(`worker:${t.id}:disponivel`, 'Reativar perfil', 'btn-g')] : [ask(`worker:${t.id}:bloqueado`, 'Ocultar perfil')]);
    const uid = r.target_type === 'user' ? r.target_id : t?.user_id || t?.creator_user_id;
    if (uid && uid !== state.user?.id) decide.push([ask(`user:${uid}:suspenso`, 'Suspender conta'), ask(`user:${uid}:bloqueado`, 'Bloquear conta')]);
    return html`<div class="act">
      ${r.status === 'pendente' ? ask(`rep:${r.id}:em_analise`, 'Marcar em análise') : ''}
      ${open ? html`${ask(`rep:${r.id}:resolvida`, 'Resolver (agir)', 'btn-g')} ${ask(`rep:${r.id}:descartada`, 'Aprovar publicação / descartar')}` : ''}
      ${decide.flat()}</div>`;
  };
  const view = () => shell('Denúncias', html`${NAV}<p>${[['pendente', 'Pendentes'], ['em_analise', 'Em análise'], ['resolvida', 'Resolvidas'], ['descartada', 'Descartadas'], ['', 'Todas']].map(([s, l]) => html`<a class="chip" href="${A}/denuncias?status=${s}">${l}</a>`)}</p>
    ${list.length ? html`<ul class="pcs">${list.map((r) => html`<li class="box pc"><h2>${r.reason}</h2><p>${label(r)}</p><p>Denunciado por <b>${nm(names, r.reporter_user_id)}</b> em ${when(r.created_at)}</p>
      ${r.description ? html`<p>${r.description}</p>` : ''}<p>${badge(r.status)}</p>${actions(r)}</li>`)}</ul>` : empty('Nenhuma denúncia nesta lista.')}`);
  const load = async () => {
    list = await api.listReports(filter);
    const w = await api.workersByIds(list.filter((r) => r.target_type === 'worker').map((r) => r.target_id));
    const o = await api.opportunitiesByIds(list.filter((r) => r.target_type === 'opportunity').map((r) => r.target_id));
    names = await api.profilesByIds([...list.map((r) => r.reporter_user_id), ...Object.values(w).map((x) => x.user_id), ...Object.values(o).map((x) => x.creator_user_id), ...list.filter((r) => r.target_type === 'user').map((r) => r.target_id)]);
    targets = {};
    list.forEach((r) => { targets[r.target_type + ':' + r.target_id] = r.target_type === 'worker' ? w[r.target_id] : r.target_type === 'opportunity' ? o[r.target_id] : names[r.target_id]; });
  };
  const ask = confirmer(ctx, () => ctx.render(view()), async () => { await load(); ctx.render(view()); });
  ctx.render(loading()); await load(); ctx.render(view(), { title: 'Denúncias' });
}

export async function history(ctx) {
  ctx.render(loading());
  const list = await api.listActions(200);
  ctx.render(shell('Histórico administrativo', html`${NAV}<p class="note">Registro automático feito pelo banco de dados. Não pode ser apagado nem alterado pelo site.</p>
    ${list.length ? html`<ul class="pcs">${list.map((a) => html`<li class="box pc"><h2>${a.action.replace(/_/g, ' ')}</h2><p>${LABEL[a.target_type] || a.target_type}: ${a.target_label || a.target_id}</p><p>${a.details || ''}</p><p class="note">Por <b>${a.admin_email || 'admin'}</b> em ${new Date(a.created_at).toLocaleString('pt-BR')}</p></li>`)}</ul>` : empty('Nenhuma ação registrada ainda.')}`), { title: 'Histórico' });
}
