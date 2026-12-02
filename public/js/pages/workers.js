// Trabalhadores disponíveis: lista com filtros reais e perfil público.
import { html, raw } from '../lib/dom.js';
import { pageHead, loading, empty, workerCard, chips, rows, availText, audioPlayer, btn, choose, submit, openWhatsApp, avatar, repLine, scamNote } from '../ui/components.js';
import { toast } from '../router.js';
import { CATEGORIES, ALL_SERVICES, CITIES, AVAILABILITY } from '../data/catalog.js';
import { listPublicWorkers, getPublicWorker, getWorkerContact, recommendWorker, recommendationState } from '../services/workers.js';
import { state } from '../state.js';

export async function list(ctx) {
  const q = ctx.query;
  const f = { category: q.get('categoria') || '', service: q.get('servico') || '', city: q.get('cidade') || '', availability: q.get('disp') || '' };
  const active = Object.entries({ Área: f.category, Serviço: f.service, Cidade: f.city, Disponibilidade: AVAILABILITY.find((a) => a[0] === f.availability)?.[1] || '' }).filter((x) => x[1]);
  const filters = html`<details class="filtros"><summary class="btn btn-line big">Filtrar</summary>
    <form class="box" data-form="filter">
      ${choose({ name: 'categoria', label: 'Área', options: CATEGORIES.map((c) => c.name), value: f.category, any: true })}
      <div class="fld"><label for="f-servico">Serviço</label><select id="f-servico" name="servico"><option value="">Qualquer</option>
        ${ALL_SERVICES.map((c) => html`<optgroup label="${c.name}">${c.services.map((s) => html`<option value="${s}" ${raw(s === f.service ? 'selected' : '')}>${s}</option>`)}</optgroup>`)}</select></div>
      ${choose({ name: 'cidade', label: 'Cidade', options: CITIES, value: f.city, any: true })}
      ${choose({ name: 'disp', label: 'Disponibilidade', options: AVAILABILITY, value: f.availability, any: true })}
      <div class="act">${submit('Mostrar resultados')}</div></form></details>`;
  ctx.forms.filter = (fd) => {
    const p = new URLSearchParams();
    [['categoria'], ['servico'], ['cidade'], ['disp']].forEach(([k]) => { if (fd.get(k)) p.set(k, fd.get(k)); });
    ctx.nav('/trabalhadores' + (p.toString() ? '?' + p : ''));
  };
  ctx.render(html`<div class="page">${pageHead({ back: '/quero-contratar', title: 'Trabalhadores disponíveis' })}${filters}${loading()}</div>`, { title: 'Trabalhadores disponíveis' });
  const rowsData = await listPublicWorkers(f);
  ctx.render(html`<div class="page">${pageHead({ back: '/quero-contratar', title: 'Trabalhadores disponíveis', sub: rowsData.length === 1 ? '1 pessoa encontrada' : `${rowsData.length} pessoas encontradas` })}
    ${filters}${active.length ? html`<p>${active.map(([k, v]) => html`<span class="chip">${k}: ${v}</span>`)} <a class="textlink" href="/trabalhadores">Limpar filtros</a></p>` : ''}
    ${rowsData.length ? html`<ul class="pcs">${rowsData.map(workerCard)}</ul>`
      : empty('Não achamos ninguém com esses filtros.', html`<a class="btn btn-line big" href="/trabalhadores">Ver todos</a>`)}</div>`, { title: 'Trabalhadores disponíveis' });
}

export async function profile(ctx) {
  const id = ctx.params.id;
  ctx.render(loading());
  const w = await getPublicWorker(id);
  if (!w) return ctx.render(html`<div class="page">${pageHead({ back: '/trabalhadores', title: 'Perfil não encontrado', sub: 'Esta pessoa não está mais disponível.' })}${btn({ label: 'Ver trabalhadores disponíveis', href: '/trabalhadores' })}</div>`);
  let st = { recommended: false, own: false }, confirming = false;
  if (state.user) st = await recommendationState(id);
  const needLogin = () => { ctx.nav('/entrar?next=' + encodeURIComponent(location.pathname)); return true; };
  ctx.actions.wa = () => {
    if (!state.user) return needLogin();
    return openWhatsApp(() => getWorkerContact(id), `Olá ${w.name || ''}, vi seu perfil no Mão na Roda.`);
  };
  ctx.actions['rec-ask'] = () => { if (!state.user) return needLogin(); confirming = true; ctx.render(view()); };
  ctx.actions['rec-no'] = () => { confirming = false; ctx.render(view()); };
  ctx.actions['rec-yes'] = async () => {
    try { w.recommendation_count = await recommendWorker(id); st.recommended = true; toast('Indicação enviada. Obrigado!', 'ok'); }
    catch (e) { if (e?.code === '23505') { st.recommended = true; toast('Você já indicou este profissional.', 'ok'); } else throw e; }
    confirming = false; ctx.render(view());
  };
  const recBox = () => st.own ? html`<p class="note">Este é o seu perfil.</p>`
    : st.recommended ? html`<p class="box"><b>✓ Você já indicou este profissional.</b></p>`
    : confirming ? html`<div class="box"><p><b>Você conhece e recomenda este profissional?</b></p><div class="act">${btn({ label: 'Indicar', act: 'rec-yes' })}${btn({ label: 'Cancelar', act: 'rec-no', kind: 'btn-line' })}</div></div>`
    : btn({ label: '👍 Indicar este profissional', act: 'rec-ask', kind: 'btn-g' });
  const view = () => html`<div class="page">${pageHead({ back: '/trabalhadores', title: w.name || 'Trabalhador' })}
    <div class="form"><div class="box">
      <p>${avatar(w.photo_url, w.name)}</p>${repLine(w)}
      ${rows([['Área', w.category], ['Serviços', chips(w.services)], ['Cidade', w.city + (w.neighborhood ? ' — ' + w.neighborhood : '') + ((w.available_cities || []).length ? ' (também em ' + w.available_cities.join(', ') + ')' : '')], ['Disponibilidade', availText(w)], ['Sobre o trabalho', w.description]])}
      ${audioPlayer(w.audio_url)}</div>
    ${recBox()}
    <div class="act">${btn({ label: 'Falar pelo WhatsApp', act: 'wa' })}${btn({ label: 'Denunciar', href: `/denunciar/worker/${id}`, kind: 'btn-line' })}</div>
    ${scamNote()}${state.user ? '' : html`<p class="note">Para falar com a pessoa ou indicar, você precisa entrar na sua conta.</p>`}</div></div>`;
  ctx.render(view(), { title: w.name || 'Perfil' });
}
