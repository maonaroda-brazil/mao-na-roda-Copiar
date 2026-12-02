// QUERO CONTRATAR: procurar trabalhador ou publicar uma oportunidade (em etapas).
import { html } from '../lib/dom.js';
import { pageHead, catGrid, field, area, radios, errBox, submit, btn, ill, rows, audioPlayer } from '../ui/components.js';
import { recorderBlock, bindRecorder } from '../ui/recorder.js';
import { state, getDraft, patchDraft, clearDraft, files, refreshProfile } from '../state.js';
import { CITIES, OPP_TYPES, TYPE_LABEL, PAY_TYPES, catById, catByName } from '../data/catalog.js';
import { createOpportunity } from '../services/opportunities.js';
import { saveWhatsApp } from '../services/profile.js';
import { uploadFile, removeByUrl } from '../services/storage.js';
import { fail } from '../router.js';
import { todayISO, parseMoney, maskPhone, fmtMoney, fmtDate, fmtTime } from '../lib/format.js';

const D = 'job', TOTAL = 9;
const step = (n) => `Passo ${n} de ${TOTAL}`;
const BASE = '/quero-contratar/publicar';
const isLong = (t) => t === 'temporario' || t === 'fixo';

function need(ctx, ...fields) {
  const d = getDraft(D);
  const go = !d.type ? BASE : (fields.includes('cat') && !catByName(d.category)) ? BASE + '/categoria' : null;
  if (go) { ctx.nav(go, { replace: true }); return null; }
  return d;
}

export function hub(ctx) {
  ctx.render(html`<div class="page">${pageHead({ back: '/', title: 'O que você quer fazer?' })}
    <div class="opts">
      <a class="opt" href="/trabalhadores"><span class="t">${ill('pessoa')}</span><span><strong>Procurar um trabalhador</strong><span class="d">Para encontrar alguém que já está cadastrado.</span></span></a>
      <a class="opt" href="${BASE}"><span class="t">${ill('anuncio')}</span><span><strong>Publicar uma oportunidade</strong><span class="d">Para criar uma nova diária, trabalho temporário, freelancer ou vaga fixa.</span></span></a>
    </div></div>`, { title: 'Quero contratar' });
}

// Passo 1: tipo de trabalho
export function type(ctx) {
  ctx.actions['pick-type'] = (el) => { patchDraft(D, { type: el.dataset.value }); ctx.nav(BASE + '/categoria'); };
  ctx.render(html`<div class="page">${pageHead({ back: '/quero-contratar', title: 'Que tipo de trabalho você precisa?', sub: 'Toque em uma opção.', step: step(1) })}
    <div class="opts">${OPP_TYPES.map((t) => html`<button type="button" class="opt" data-act="pick-type" data-value="${t.value}"><span class="t">${ill(t.ill)}</span><span><strong>${t.label}</strong><span class="d">${t.desc}</span><span class="d">${t.ex}</span></span></button>`)}</div></div>`, { title: 'Tipo de trabalho' });
}
// Passo 2: área
export function category(ctx) {
  const d = need(ctx); if (!d) return;
  ctx.actions['pick-cat'] = (el) => {
    const c = catById(el.dataset.id);
    if (getDraft(D).category !== c.name) patchDraft(D, { category: c.name, role: '' });
    ctx.nav(BASE + '/quem');
  };
  ctx.render(html`<div class="page">${pageHead({ back: BASE, title: 'Em qual área?', sub: 'Toque na área do trabalho.', step: step(2) })}${catGrid('pick-cat')}</div>`, { title: 'Área do trabalho' });
}
// Passo 3: quem você procura
export function who(ctx) {
  const d = need(ctx, 'cat'); if (!d) return;
  const cat = catByName(d.category), only = cat.id === 'outros';
  const known = cat.services.includes(d.role);
  ctx.render(html`<div class="page">${pageHead({ back: BASE + '/categoria', title: 'Quem você procura?', sub: html`Área: <b>${cat.name}</b>`, step: step(3) })}
    <form class="form" data-form="who" novalidate>
      ${only ? '' : radios({ name: 'role', legend: 'Escolha uma opção', options: cat.services, value: known ? d.role : '' })}
      ${field({ name: 'other', label: only ? 'Qual trabalho?' : 'Outro (se não estiver na lista)', value: known ? '' : d.role || '', placeholder: 'Ex.: Pedreiro' })}
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  ctx.forms.who = (fd, form) => {
    const role = String(fd.get('other') || '').trim() || fd.get('role');
    if (!role) return fail(new Error('MNR: Escolha ou escreva quem você procura.'), form);
    patchDraft(D, { role: String(role).slice(0, 100) });
    ctx.nav(BASE + '/local');
  };
}
// Passo 4: cidade e bairro
export function place(ctx) {
  const d = need(ctx, 'cat'); if (!d) return;
  ctx.render(html`<div class="page">${pageHead({ back: BASE + '/quem', title: 'Onde será o trabalho?', step: step(4) })}
    <form class="form" data-form="place" novalidate>
      ${radios({ name: 'city', legend: 'Cidade', options: CITIES, value: d.city || '' })}
      ${field({ name: 'location', label: 'Bairro ou região (se quiser)', value: d.location || '' })}
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  ctx.forms.place = (fd, form) => {
    if (!fd.get('city')) return fail(new Error('MNR: Escolha a cidade.'), form);
    patchDraft(D, { city: fd.get('city'), location: String(fd.get('location') || '').trim() });
    ctx.nav(BASE + '/quando');
  };
}
// Passo 5: data e horário
export function when(ctx) {
  const d = need(ctx, 'cat'); if (!d) return;
  const long = isLong(d.type);
  ctx.render(html`<div class="page">${pageHead({ back: BASE + '/local', title: 'Quando?', step: step(5) })}
    <form class="form" data-form="when" novalidate>
      ${radios({ name: 'when', legend: 'Para quando?', options: [['data', 'Escolher uma data'], ['imediato', 'De imediato']], value: d.when || (d.date ? 'data' : '') })}
      <div data-only-if="when=data">${field({ name: 'date', label: long ? 'Começa em' : 'Data', type: 'date', value: d.date || '', attrs: `min="${todayISO()}"` })}
      ${long ? field({ name: 'dateEnd', label: 'Termina em (se souber)', type: 'date', value: d.dateEnd || '', attrs: `min="${todayISO()}"` }) : ''}</div>
      ${field({ name: 'start', label: 'Horário de início (se quiser)', type: 'time', value: d.start || '' })}
      ${field({ name: 'end', label: 'Horário de saída (se quiser)', type: 'time', value: d.end || '' })}
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  ctx.forms.when = (fd, form) => {
    const w = fd.get('when'), now = w === 'imediato';
    const date = now ? '' : (fd.get('date') || ''), end = now ? '' : (fd.get('dateEnd') || '');
    if (!w) return fail(new Error('MNR: Escolha uma data ou "De imediato".'), form);
    if (!now && !date) return fail(new Error('MNR: Escolha a data.'), form);
    if (!now && date < todayISO()) return fail(new Error('MNR: A data não pode ser no passado.'), form);
    if (end && end < date) return fail(new Error('MNR: A data final não pode ser antes da inicial.'), form);
    patchDraft(D, { when: w, date, dateEnd: long ? end : '', start: fd.get('start') || '', end: fd.get('end') || '' });
    ctx.nav(BASE + '/valor');
  };
}
// Passo 6: valor e forma de pagamento
export function pay(ctx) {
  const d = need(ctx, 'cat'); if (!d) return;
  ctx.render(html`<div class="page">${pageHead({ back: BASE + '/quando', title: 'Quanto vai pagar?', sub: 'Se preferir, escolha "A combinar".', step: step(6) })}
    <form class="form" data-form="pay" novalidate>
      ${radios({ name: 'payType', legend: 'Forma de pagamento', options: PAY_TYPES, value: d.payType || '' })}
      ${field({ name: 'amount', label: 'Valor em reais (ou escreva "A combinar")', value: d.amount || '', placeholder: 'Ex.: 150 ou A combinar', attrs: 'inputmode="text" autocomplete="off"' })}
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  ctx.forms.pay = (fd, form) => {
    let pt = fd.get('payType'), raw = String(fd.get('amount') || '').trim();
    if (/combinar/i.test(raw)) { pt = 'a_combinar'; raw = ''; }
    if (!pt) return fail(new Error('MNR: Escolha a forma de pagamento.'), form);
    if (pt !== 'a_combinar' && !raw) return fail(new Error('MNR: Digite o valor ou escolha "A combinar".'), form);
    const n = raw ? parseMoney(raw) : null;
    if (raw && (!Number.isFinite(n) || n < 0)) return fail(new Error('MNR: Digite o valor só com números. Exemplo: 150'), form);
    patchDraft(D, { payType: pt, amount: pt === 'a_combinar' ? '' : raw });
    ctx.nav(BASE + '/descricao');
  };
}
// Passo 7: descrição e áudio
export function describe(ctx) {
  const d = need(ctx, 'cat'); if (!d) return;
  ctx.render(html`<div class="page">${pageHead({ back: BASE + '/valor', title: 'Conte sobre o trabalho', sub: 'Escreva ou grave um áudio.', step: step(7) })}
    <form class="form" data-form="desc" novalidate>
      ${area({ name: 'description', label: 'O que a pessoa vai fazer?', value: d.description || '', placeholder: 'Escreva do seu jeito' })}
      ${recorderBlock('jobAudio', 'Ou grave um áudio (se quiser)')}
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  bindRecorder(ctx);
  ctx.forms.desc = (fd, form) => {
    const description = String(fd.get('description') || '').trim();
    if (!description && !files.jobAudio) return fail(new Error('MNR: Escreva sobre o trabalho ou grave um áudio.'), form);
    patchDraft(D, { description });
    ctx.nav(BASE + '/contato');
  };
}
// Passo 8: contato (dados da conta)
export function contact(ctx) {
  const d = need(ctx, 'cat'); if (!d) return;
  ctx.render(html`<div class="page">${pageHead({ back: BASE + '/descricao', title: 'Como falar com você?', sub: 'Pessoas que entraram no Mão na Roda poderão falar com você pelo WhatsApp.', step: step(8) })}
    <form class="form" data-form="contact" novalidate>
      ${field({ name: 'name', label: 'Nome que aparece na vaga', value: d.name || state.profile?.name || '', autocomplete: 'off', placeholder: 'Seu nome, da empresa ou da instituição' })}
      <p class="note">Esse nome aparece só na vaga. O nome da sua conta não muda.</p>
      ${field({ name: 'phone', label: 'Seu WhatsApp com DDD', type: 'tel', value: maskPhone(state.profile?.phone), placeholder: '(35) 98888-7777', autocomplete: 'tel-national', attrs: 'inputmode="tel"' })}
      ${errBox()}<div class="act">${submit('Ver como ficou →')}</div></form></div>`);
  ctx.forms.contact = async (fd, form) => {
    const name = String(fd.get('name') || '').trim();
    if (!name) return fail(new Error('MNR: Escreva seu nome.'), form);
    await saveWhatsApp(state.user.id, fd.get('phone')); await refreshProfile();
    patchDraft(D, { name });
    ctx.nav(BASE + '/revisao');
  };
}
// Passo 9: revisar e publicar
export function review(ctx) {
  const d = need(ctx, 'cat'); if (!d) return;
  if (!d.role || !d.city || !(d.date || d.when === 'imediato') || !d.payType || !d.name) return ctx.nav(BASE + '/quem', { replace: true });
  const amount = d.amount ? parseMoney(d.amount) : null;
  ctx.render(html`<div class="page">${pageHead({ back: BASE + '/contato', title: 'Confira sua oportunidade', sub: 'Assim as pessoas vão ver.', step: step(9) })}
    <div class="form"><div class="box">${rows([['Trabalho', d.role], ['Tipo', TYPE_LABEL[d.type]], ['Área', d.category], ['Local', d.city + (d.location ? ' — ' + d.location : '')],
      ['Data', d.date ? fmtDate(d.date) + (d.dateEnd ? ' a ' + fmtDate(d.dateEnd) : '') : 'De imediato'], ['Horário', d.start ? fmtTime(d.start) + (d.end ? ' às ' + fmtTime(d.end) : '') : ''],
      ['Valor', fmtMoney(amount, d.payType)], ['Descrição', d.description], ['Contato', d.name + ' — ' + maskPhone(state.profile?.phone)]])}
      ${files.jobAudio ? html`<audio controls src="${URL.createObjectURL(files.jobAudio)}"></audio>` : ''}</div>
    ${errBox()}<div class="act">${btn({ label: 'Publicar oportunidade', act: 'publish' })}${btn({ label: 'Voltar e corrigir', href: BASE + '/quem', kind: 'btn-line' })}</div></div></div>`);
  ctx.actions.publish = async () => {
    const uid = state.user.id, cur = getDraft(D);
    let audio = null;
    try {
      if (files.jobAudio) audio = await uploadFile('opportunity-audio', uid, files.jobAudio);
      const amt = cur.amount && cur.payType !== 'a_combinar' ? parseMoney(cur.amount) : null;
      const row = await createOpportunity({
        creator_user_id: uid, title: cur.role, role: cur.role, type: cur.type, category: cur.category, description: cur.description || null,
        description_audio_url: audio, city: cur.city, location: cur.location || null, date: cur.date || null,
        start_time: cur.start || null, end_time: cur.end || null, period_start: isLong(cur.type) && cur.date ? cur.date : null, period_end: cur.dateEnd || null,
        payment_amount: amt, payment_type: cur.payType, contact_name: cur.name || null,
      });
      clearDraft(D);
      await refreshProfile();
      ctx.nav(`${BASE}/pronto?id=${row.id}`);
    } catch (e) { if (audio) await removeByUrl('opportunity-audio', audio).catch(() => {}); throw e; }
  };
}
export function done(ctx) {
  const id = ctx.query.get('id');
  ctx.render(html`<div class="page"><h1>Pronto!</h1><p class="sub">Sua oportunidade foi publicada. Agora ela já aparece em "Procurar trabalho".</p>
    <div class="act">${id ? btn({ label: 'Ver minha oportunidade', href: `/minha-area/oportunidades/${id}` }) : ''}${btn({ label: 'Procurar trabalhadores', href: '/trabalhadores', kind: 'btn-line' })}${btn({ label: 'Publicar outra oportunidade', href: BASE, kind: 'btn-line' })}${btn({ label: 'Voltar para o início', href: '/', kind: 'btn-line' })}</div></div>`);
}
