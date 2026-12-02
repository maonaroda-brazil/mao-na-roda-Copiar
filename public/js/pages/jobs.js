// PROCURAR TRABALHO: oportunidades abertas, filtros e "Tenho interesse".
import { html, raw } from '../lib/dom.js';
import { pageHead, loading, empty, oppCard, oppRows, rows, audioPlayer, btn, choose, field, submit, ill, openWhatsApp, badge, scamNote } from '../ui/components.js';
import { CATEGORIES, CITIES, OPP_TYPES, TYPE_LABEL } from '../data/catalog.js';
import { listPublicOpportunities, getPublicOpportunity, getOpportunityContact, getMyOpportunity } from '../services/opportunities.js';
import { addInterest, getMyInterest } from '../services/interests.js';
import { state } from '../state.js';
import { parseMoney } from '../lib/format.js';
import { toast, fail } from '../router.js';

export function choose_type(ctx) {
  ctx.render(html`<div class="page">${pageHead({ back: '/', title: 'Que tipo de trabalho você procura?', sub: 'Toque em uma opção.' })}
    <div class="opts">${OPP_TYPES.map((t) => html`<a class="opt" href="/oportunidades?tipo=${t.value}"><span class="t">${ill(t.ill)}</span><span><strong>${t.label}</strong><span class="d">${t.desc}</span></span></a>`)}</div>
    <div class="act">${btn({ label: 'Ver todas as oportunidades', href: '/oportunidades', kind: 'btn-line' })}</div></div>`, { title: 'Procurar trabalho' });
}

export async function list(ctx) {
  const q = ctx.query;
  const f = { type: q.get('tipo') || '', category: q.get('categoria') || '', city: q.get('cidade') || '', from: q.get('data') || '', minValue: q.get('valor') || '' };
  const minNum = f.minValue ? parseMoney(f.minValue) : null;
  const active = [['Tipo', TYPE_LABEL[f.type]], ['Área', f.category], ['Cidade', f.city], ['A partir de', f.from && f.from.split('-').reverse().join('/')], ['Valor mínimo', f.minValue && 'R$ ' + f.minValue]].filter((x) => x[1]);
  const filters = html`<details class="filtros" ${raw(active.length ? '' : '')}><summary class="btn btn-line big">Filtrar</summary>
    <form class="box" data-form="filter" novalidate>
      ${choose({ name: 'tipo', label: 'Tipo de trabalho', options: OPP_TYPES.map((t) => [t.value, t.label]), value: f.type, any: true })}
      ${choose({ name: 'categoria', label: 'Área', options: CATEGORIES.map((c) => c.name), value: f.category, any: true })}
      ${choose({ name: 'cidade', label: 'Cidade', options: CITIES, value: f.city, any: true })}
      ${field({ name: 'data', label: 'A partir de qual data?', type: 'date', value: f.from })}
      ${field({ name: 'valor', label: 'Valor mínimo em reais', value: f.minValue, placeholder: 'Ex.: 100', attrs: 'inputmode="decimal"' })}
      <p class="err" role="alert" tabindex="-1" hidden></p><div class="act">${submit('Mostrar resultados')}</div></form></details>`;
  ctx.forms.filter = (fd, form) => {
    if (fd.get('valor') && !Number.isFinite(parseMoney(fd.get('valor')))) return fail(new Error('MNR: Digite o valor só com números.'), form);
    const p = new URLSearchParams();
    [['tipo', 'tipo'], ['categoria', 'categoria'], ['cidade', 'cidade'], ['data', 'data'], ['valor', 'valor']].forEach(([k]) => { if (fd.get(k)) p.set(k, String(fd.get(k)).trim()); });
    ctx.nav('/oportunidades' + (p.toString() ? '?' + p : ''));
  };
  ctx.render(html`<div class="page">${pageHead({ back: '/procurar-trabalho', title: 'Oportunidades' })}${filters}${loading()}</div>`, { title: 'Oportunidades' });
  const data = await listPublicOpportunities({ ...f, minValue: Number.isFinite(minNum) ? minNum : null });
  ctx.render(html`<div class="page">${pageHead({ back: '/procurar-trabalho', title: 'Oportunidades', sub: data.length === 1 ? '1 oportunidade encontrada' : `${data.length} oportunidades encontradas` })}
    ${filters}${active.length ? html`<p>${active.map(([k, v]) => html`<span class="chip">${k}: ${v}</span>`)} <a class="textlink" href="/oportunidades">Limpar filtros</a></p>` : ''}
    ${data.length ? html`<ul class="pcs">${data.map(oppCard)}</ul>` : empty('Não achamos oportunidades com esses filtros.', html`<a class="btn btn-line big" href="/oportunidades">Ver todas</a>`)}</div>`, { title: 'Oportunidades' });
}

export async function detail(ctx) {
  const id = ctx.params.id;
  ctx.render(loading());
  const o = await getPublicOpportunity(id);
  if (!o) return ctx.render(html`<div class="page">${pageHead({ back: '/oportunidades', title: 'Oportunidade não encontrada', sub: 'Ela pode ter sido encerrada.' })}${btn({ label: 'Ver oportunidades', href: '/oportunidades' })}</div>`);
  let mine = false, interest = null;
  if (state.user) {
    const own = await getMyOpportunity(id, state.user.id);
    mine = Boolean(own);
    if (!mine) interest = await getMyInterest(id, state.user.id);
  }
  const view = () => html`<div class="page">${pageHead({ back: '/oportunidades', title: o.title })}
    <div class="form"><div class="box">${rows([...oppRows(o), ['Quem publicou', o.creator_name], ['Descrição', o.description]])}${audioPlayer(o.description_audio_url)}</div>
    ${mine ? html`<div class="box"><p><b>Esta é a sua oportunidade.</b></p>${btn({ label: 'Ver pessoas interessadas', href: `/minha-area/oportunidades/${id}` })}</div>` : html`
      <div class="act">${interest ? html`<p class="box"><b>✓ Você já demonstrou interesse.</b> ${badge(interest.status)}</p>` : btn({ label: 'Tenho interesse', act: 'interest' })}
      ${btn({ label: 'Falar pelo WhatsApp', act: 'wa', kind: 'btn-line' })}${btn({ label: 'Denunciar', href: `/denunciar/opportunity/${id}`, kind: 'btn-line' })}</div>
      ${scamNote()}${state.user ? '' : html`<p class="note">Para demonstrar interesse ou falar com a pessoa, você precisa entrar na sua conta.</p>`}`}</div></div>`;
  const needLogin = () => { ctx.nav('/entrar?next=' + encodeURIComponent(location.pathname)); return true; };
  ctx.actions.interest = async () => {
    if (!state.user) return needLogin();
    try { await addInterest(id, state.user.id); }
    catch (e) { if (e?.code !== '23505') throw e; }
    interest = await getMyInterest(id, state.user.id);
    toast('Interesse enviado! Quem publicou poderá falar com você.', 'ok');
    ctx.render(view());
  };
  ctx.actions.wa = () => state.user ? openWhatsApp(() => getOpportunityContact(id), `Olá, vi a oportunidade "${o.title}" no Mão na Roda.`) : needLogin();
  ctx.render(view(), { title: o.title });
}
