// Peças de tela reutilizáveis: mesmas classes e visual do protótipo aprovado.
import { html, raw } from '../lib/dom.js';
import { ILL } from '../data/illustrations.js';
import { CATEGORIES, STATUS_LABEL, AVAIL_LABEL, TYPE_LABEL } from '../data/catalog.js';
import { fmtDate, fmtMoney, fmtPeriod, fmtTime } from '../lib/format.js';

export const ill = (id) => raw(ILL[id] || ILL.outros);
export const pageHead = ({ back, backLabel = 'Voltar', title, sub, step }) => html`
  ${back ? html`<a class="back" href="${back}">← ${backLabel}</a>` : ''}
  ${step ? html`<p class="stp">${step}</p>` : ''}
  <h1>${title}</h1>
  ${sub ? html`<p class="sub">${sub}</p>` : ''}`;
export const errBox = () => html`<p class="err" role="alert" tabindex="-1" hidden></p>`;
export const loading = (text = 'Carregando...') => html`<div class="page"><p class="note" role="status">${text}</p></div>`;
export const empty = (text, actionHtml = '') => html`<div class="box"><p>${text}</p>${actionHtml}</div>`;
export const chips = (arr) => html`<div>${(arr || []).map((x) => html`<span class="chip">${x}</span>`)}</div>`;
export const badge = (status, label) => html`<span class="badge${['disponivel', 'aberta', 'ativo', 'resolvida', 'contatado'].includes(status) ? '' : ' o'}">${label || STATUS_LABEL[status] || status}</span>`;
export const btn = ({ label, href, act, kind = 'btn-g', big = true, attrs = '' }) => href
  ? html`<a class="btn ${kind}${big ? ' big' : ''}" href="${href}">${label}</a>`
  : html`<button type="button" class="btn ${kind}${big ? ' big' : ''}" data-act="${act}" ${raw(attrs)}>${label}</button>`;
export const submit = (label = 'Continuar →', kind = 'btn-g') => html`<button type="submit" class="btn ${kind} big">${label}</button>`;

// ---- campos ----
export const field = ({ name, label, value = '', type = 'text', hint, placeholder, required, attrs = '', autocomplete = 'off', readonly }) => html`
  <div class="fld"><label for="f-${name}">${label}</label>
    ${hint ? html`<p class="note">${hint}</p>` : ''}
    <input type="${type}" id="f-${name}" name="${name}" value="${value}" autocomplete="${autocomplete}" ${raw(required ? 'required' : '')} ${raw(readonly ? 'readonly' : '')} ${placeholder ? raw(`placeholder="${placeholder.replace(/"/g, '')}"`) : ''} ${raw(attrs)}></div>`;
export const area = ({ name, label, value = '', hint, placeholder = '', rows = 4 }) => html`
  <div class="fld"><label for="f-${name}">${label}</label>${hint ? html`<p class="note">${hint}</p>` : ''}
    <textarea id="f-${name}" name="${name}" rows="${rows}" placeholder="${placeholder}">${value}</textarea></div>`;
export const choose = ({ name, label, options, value = '', any, anyLabel = 'Qualquer' }) => html`
  <div class="fld"><label for="f-${name}">${label}</label>
    <select id="f-${name}" name="${name}">${any ? html`<option value="">${anyLabel}</option>` : html`<option value="">Escolha uma</option>`}
      ${options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return html`<option value="${v}" ${raw(v === value ? 'selected' : '')}>${l}</option>`; })}</select></div>`;
export const radios = ({ name, legend, options, value = '', extra = '' }) => html`
  <fieldset class="fld"><legend>${legend}</legend>
    ${options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return html`<label class="rd"><input type="radio" name="${name}" value="${v}" ${raw(v === value ? 'checked' : '')}> ${l}</label>`; })}${extra}</fieldset>`;
export const checks = ({ name, legend, options, values = [] }) => html`
  <fieldset class="fld"><legend>${legend}</legend>
    ${options.map((o) => html`<label class="rd"><input type="checkbox" name="${name}" value="${o}" ${raw(values.includes(o) ? 'checked' : '')}> ${o}</label>`)}</fieldset>`;
export const consent = ({ name, text, checked }) => html`<label class="rd fld"><input type="checkbox" name="${name}" ${raw(checked ? 'checked' : '')}> <span>${text}</span></label>`;

// ---- grade de categorias (todos os quadrinhos com o mesmo tamanho) ----
export const catGrid = (act = 'pick-cat') => html`<ul class="grid">${CATEGORIES.map((c) => html`
  <li><button type="button" class="cat" data-act="${act}" data-id="${c.id}"><span class="t">${ill(c.id)}</span><span class="n">${c.name}</span></button></li>`)}</ul>`;

// ---- cartões ----
export const availText = (w) => w.availability === 'alguns_dias' ? 'Alguns dias' + (w.availability_note ? ': ' + w.availability_note : '')
  : w.availability === 'data_especifica' ? 'Somente em ' + fmtDate(w.availability_date) : AVAIL_LABEL[w.availability] || '';
export const avatar = (url, name, cls = '') => url
  ? html`<img class="av ${cls}" src="${url}" alt="Foto de ${name || 'trabalhador'}" loading="lazy">`
  : html`<span class="av avd ${cls}" role="img" aria-label="Sem foto"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4.2" fill="currentColor"/><path d="M3.5 21c0-4.6 3.8-7.5 8.5-7.5s8.5 2.9 8.5 7.5z" fill="currentColor"/></svg></span>`;
const REP = { indicado: 'Indicado', muito_indicado: 'Muito indicado' };
export const repLine = (w) => { const n = w.recommendation_count || 0; return html`<p class="rep">👍 <b>${n}</b> ${n === 1 ? 'pessoa indicou' : 'pessoas indicaram'}${REP[w.reputation] ? html` <span class="badge">${REP[w.reputation]}</span>` : ''}</p>`; };
export const workerCard = (w) => html`<li class="box pc">
  <div class="wh">${avatar(w.photo_url, w.name, 'sm')}<h2>${w.name || 'Trabalhador'}</h2></div>${chips([w.category, ...(w.services || [])])}${repLine(w)}
  <p>Cidade: <b>${w.city}${w.neighborhood ? ' — ' + w.neighborhood : ''}</b></p><p><span class="badge${w.availability === 'disponivel' ? '' : ' o'}">${availText(w)}</span></p>
  <a class="btn btn-line big" href="/trabalhadores/${w.id}">Ver perfil</a></li>`;
export const oppCard = (o) => html`<li class="box pc">
  <h2>${o.title}</h2><p><span class="badge">${TYPE_LABEL[o.type] || o.type}</span>${!o.date && !o.period_start ? html` <span class="badge now">⚡ De imediato</span>` : ''}</p>
  <p>Local: <b>${o.city}</b></p><p>Data: <b>${fmtPeriod(o)}</b></p><p>Valor: <b>${fmtMoney(o.payment_amount, o.payment_type)}</b></p>
  <a class="btn btn-line big" href="/oportunidades/${o.id}">Ver oportunidade</a></li>`;
export const oppRows = (o) => [
  ['Tipo de trabalho', TYPE_LABEL[o.type] || o.type], ['Categoria', o.category], ['Local', o.city + (o.location ? ' — ' + o.location : '')],
  ['Data', fmtPeriod(o)], ['Horário', o.start_time ? fmtTime(o.start_time) + (o.end_time ? ' às ' + fmtTime(o.end_time) : '') : ''],
  ['Valor', fmtMoney(o.payment_amount, o.payment_type)],
];
export const rows = (list) => html`<dl class="rows">${list.filter((x) => x[1] != null && x[1] !== '').map((x) => html`<dt>${x[0]}</dt><dd>${x[1]}</dd>`)}</dl>`;
export const scamNote = () => html`<p class="note">⚠️ Nunca pague para conseguir trabalho. Se pedirem dinheiro antes, toque em Denunciar. <a class="textlink" href="/seguranca">Ver dicas de segurança</a></p>`;
export const audioPlayer = (url) => url ? html`<audio controls preload="none" src="${url}"></audio>` : '';

// Abre o WhatsApp depois de buscar o número (a aba é aberta no clique para não ser bloqueada).
export async function openWhatsApp(getPhone, text) {
  const w = window.open('about:blank', '_blank');
  try {
    const { waLink } = await import('../lib/format.js');
    const phone = await getPhone();
    const url = waLink(phone, text);
    if (w) { w.opener = null; w.location.href = url; } else location.href = url;
  } catch (e) { if (w) w.close(); throw e; }
}
