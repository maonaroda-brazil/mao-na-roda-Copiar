// MINHA ÁREA: tudo da pessoa numa conta só (trabalhador e contratante).
import { html } from '../lib/dom.js';
import { pageHead, loading, empty, chips, rows, badge, btn, field, choose, radios, errBox, submit, availText, audioPlayer, oppRows } from '../ui/components.js';
import { state, signOut, setSession, refreshProfile, clearDraft } from '../state.js';
import { CITIES, AVAILABILITY, STATUS_LABEL, TYPE_LABEL } from '../data/catalog.js';
import { getMyWorker, setWorkerStatus, deleteWorker, updateWorker } from '../services/workers.js';
import { myOpportunities, getMyOpportunity, setOpportunityStatus, getPublicOpportunity } from '../services/opportunities.js';
import { myInterests, withdrawInterest, listInterested, getInterestedContact, setInterestStatus, countInterestsFor } from '../services/interests.js';
import { updateMyProfile, deleteMyAccount, saveWhatsApp } from '../services/profile.js';
import { removeAllMine, removeByUrl } from '../services/storage.js';
import { loadWorkerIntoDraft } from './worker-flow.js';
import { openWhatsApp } from '../ui/components.js';
import { changePassword } from '../services/auth.js';
import { fmtDate, maskPhone, fmtPeriod, fmtMoney, todayISO } from '../lib/format.js';
import { fail, toast } from '../router.js';

const A = '/minha-area';
const tile = (href, title, text) => html`<a class="tile" href="${href}"><strong>${title}</strong><span>${text}</span></a>`;

// ---- Início da Minha área ----
export async function hub(ctx) {
  ctx.actions.logout = async () => { await signOut(); toast('Você saiu da conta.', 'ok'); ctx.nav('/'); };
  const draw = (w, opps, ints) => html`<div class="page">${pageHead({ back: '/', title: 'Minha área', sub: html`Olá, <b>${state.profile?.name || 'bem-vindo'}</b>!` })}
    ${state.profile?.status !== 'ativo' && state.profile?.status ? html`<p class="err" role="alert">Sua conta está ${state.profile.status === 'suspenso' ? 'suspensa' : 'bloqueada'}. Você não pode publicar nem se cadastrar. Se achar que é engano, fale com o suporte.</p>` : ''}
    <div class="tiles">
      ${tile(A + '/trabalhador', 'Meu perfil de trabalhador', w === undefined ? '' : w ? 'Perfil: ' + STATUS_LABEL[w.status] : 'Você ainda não tem perfil')}
      ${tile(A + '/oportunidades', 'Minhas oportunidades', opps === undefined ? '' : `${opps.filter((o) => o.status === 'aberta').length} aberta(s) de ${opps.length}`)}
      ${tile(A + '/interesses', 'Meus interesses enviados', ints === undefined ? '' : `${ints.length} enviado(s)`)}
      ${tile(A + '/dados', 'Meus dados', 'Nome, cidade e WhatsApp')}
      ${tile(A + '/senha', 'Mudar minha senha', 'Trocar a senha de entrada')}
      ${state.isAdmin ? tile('/admin', 'Administração', 'Painel de administração') : ''}
    </div>
    <div class="act">${btn({ label: 'Sair', act: 'logout', kind: 'btn-line' })}<a class="textlink" href="${A}/excluir">Excluir minha conta</a></div></div>`;
  ctx.render(draw(), { title: 'Minha área' });
  const [w, opps, ints] = await Promise.all([getMyWorker(state.user.id), myOpportunities(state.user.id), myInterests(state.user.id)]);
  ctx.render(draw(w, opps, ints));
}

// ---- Meus dados ----
export function data(ctx) {
  const p = state.profile || {};
  ctx.render(html`<div class="page">${pageHead({ back: A, title: 'Meus dados', sub: html`Seu e-mail de entrada é <b>${p.email || ''}</b>. O WhatsApp só aparece para quem você autorizar.` })}
    <form class="form" data-form="data" novalidate>
      ${field({ name: 'name', label: 'Seu nome', value: p.name || '', autocomplete: 'name' })}
      ${field({ name: 'phone', label: 'Seu WhatsApp com DDD (se quiser)', type: 'tel', value: maskPhone(p.phone), placeholder: '(35) 98888-7777', autocomplete: 'tel-national', attrs: 'inputmode="tel"' })}
      ${choose({ name: 'city', label: 'Sua cidade', options: CITIES, value: p.city || '', any: true, anyLabel: 'Não informar' })}
      ${errBox()}<div class="act">${submit('Salvar')}</div></form></div>`);
  ctx.forms.data = async (fd, form) => {
    const name = String(fd.get('name') || '').trim();
    if (!name) return fail(new Error('MNR: Escreva seu nome.'), form);
    const ph = String(fd.get('phone') || '').trim();
    if (ph) await saveWhatsApp(state.user.id, ph); else if (p.phone) return fail(new Error('MNR: Para tirar o WhatsApp, entre em contato com o suporte. Se preferir, troque por outro número.'), form);
    await updateMyProfile(state.user.id, { name, city: fd.get('city') || null });
    await refreshProfile();
    toast('Dados salvos.', 'ok');
    ctx.nav(A);
  };
}

// ---- Meu perfil de trabalhador ----
export async function worker(ctx) {
  let w = null, confirming = false;
  const view = () => !w ? html`<div class="page">${pageHead({ back: A, title: 'Meu perfil de trabalhador' })}${empty('Você ainda não tem perfil de trabalhador.', btn({ label: 'Cadastrar meu trabalho', href: '/quero-trabalhar' }))}</div>` : html`
    <div class="page">${pageHead({ back: A, title: 'Meu perfil de trabalhador' })}
    <div class="box">${w.photo_url ? html`<p><img class="av" src="${w.photo_url}" alt="Sua foto"></p>` : ''}
      <p>${badge(w.status)}</p>
      ${rows([['Nome', state.profile?.name], ['Área', w.category], ['Serviços', chips(w.services)], ['Cidade', w.city + (w.neighborhood ? ' — ' + w.neighborhood : '') + ((w.available_cities || []).length ? ' (também em ' + w.available_cities.join(', ') + ')' : '')], ['Disponibilidade', availText(w)], ['Sobre o trabalho', w.description]])}
      ${audioPlayer(w.audio_url)}
      ${w.status === 'disponivel' ? html`<p class="note">Seu perfil aparece na lista de trabalhadores.</p>` : w.status === 'bloqueado' ? html`<p class="err">Seu perfil foi bloqueado pela equipe e não aparece na lista.</p>` : html`<p class="note">Seu perfil está escondido da lista.</p>`}</div>
    ${confirming ? html`<div class="box"><p><b>Excluir seu perfil de trabalhador?</b> Isso apaga o cadastro, a foto e o áudio.</p><div class="act">${btn({ label: 'Sim, excluir meu perfil', act: 'delete-yes' })}${btn({ label: 'Não, voltar', act: 'delete-no', kind: 'btn-line' })}</div></div>` : html`
    <div class="act">${btn({ label: 'Editar cadastro', act: 'edit' })}${btn({ label: 'Alterar disponibilidade', href: A + '/disponibilidade', kind: 'btn-line' })}
      ${w.status === 'disponivel' ? btn({ label: 'Pausar meu perfil', act: 'pause', kind: 'btn-line' }) : w.status === 'bloqueado' ? '' : btn({ label: 'Reativar meu perfil', act: 'resume' })}
      ${btn({ label: 'Excluir meu perfil', act: 'delete-ask', kind: 'btn-line' })}</div>`}</div>`;
  ctx.render(loading());
  w = await getMyWorker(state.user.id);
  ctx.actions.edit = () => { loadWorkerIntoDraft(w, state.profile); ctx.nav('/quero-trabalhar/servicos'); };
  ctx.actions.pause = async () => { await setWorkerStatus(w.id, 'pausado'); w = await getMyWorker(state.user.id); toast('Perfil pausado.', 'ok'); ctx.render(view()); };
  ctx.actions.resume = async () => { await setWorkerStatus(w.id, 'disponivel'); w = await getMyWorker(state.user.id); toast('Perfil reativado.', 'ok'); ctx.render(view()); };
  ctx.actions['delete-ask'] = () => { confirming = true; ctx.render(view()); };
  ctx.actions['delete-no'] = () => { confirming = false; ctx.render(view()); };
  ctx.actions['delete-yes'] = async () => {
    await deleteWorker(w.id);
    await removeByUrl('worker-photos', w.photo_url).catch(() => {}); await removeByUrl('worker-audio', w.audio_url).catch(() => {});
    clearDraft('worker'); w = null; confirming = false; toast('Perfil excluído.', 'ok'); ctx.render(view());
  };
  ctx.render(view(), { title: 'Meu perfil de trabalhador' });
}

// ---- Alterar disponibilidade (rápido, sem refazer o cadastro) ----
export async function availability(ctx) {
  ctx.render(loading());
  const w = await getMyWorker(state.user.id);
  if (!w) return ctx.nav(A + '/trabalhador', { replace: true });
  ctx.render(html`<div class="page">${pageHead({ back: A + '/trabalhador', title: 'Alterar disponibilidade', sub: 'Quando você pode trabalhar?' })}
    <form class="form" data-form="avail" novalidate>
      ${radios({ name: 'availability', legend: 'Escolha uma opção', options: AVAILABILITY, value: w.availability })}
      <div data-only-if="availability=alguns_dias">${field({ name: 'note', label: 'Quais dias?', value: w.availability_note || '', placeholder: 'Ex.: segunda, quarta e sexta' })}</div>
      <div data-only-if="availability=data_especifica">${field({ name: 'date', label: 'Qual data?', type: 'date', value: w.availability_date || '', attrs: `min="${todayISO()}"` })}</div>
      ${errBox()}<div class="act">${submit('Salvar')}</div></form></div>`, { title: 'Alterar disponibilidade' });
  ctx.forms.avail = async (fd, form) => {
    const a = fd.get('availability'), note = String(fd.get('note') || '').trim(), date = fd.get('date') || '';
    if (!a) return fail(new Error('MNR: Escolha uma opção.'), form);
    if (a === 'alguns_dias' && !note) return fail(new Error('MNR: Diga quais dias você pode.'), form);
    if (a === 'data_especifica' && !date) return fail(new Error('MNR: Escolha a data.'), form);
    await updateWorker(w.id, { availability: a, availability_note: a === 'alguns_dias' ? note : null, availability_date: a === 'data_especifica' ? date : null });
    toast('Disponibilidade atualizada.', 'ok');
    ctx.nav(A + '/trabalhador');
  };
}

// ---- Minhas oportunidades ----
export async function opportunities(ctx) {
  let list = [], counts = {}, confirming = null;
  const item = (o) => html`<li class="box pc"><h2>${o.title}</h2><p>${badge(o.status)} <span class="badge o">${TYPE_LABEL[o.type]}</span></p>
    <p>${o.city} · ${fmtPeriod(o)}</p><p><b>${counts[o.id] || 0}</b> pessoa(s) interessada(s)</p>
    ${confirming === o.id ? html`<p><b>Encerrar esta oportunidade?</b> Ela deixa de aparecer para todos.</p><div class="act">${btn({ label: 'Sim, encerrar', act: 'close-yes', attrs: `data-id="${o.id}"` })}${btn({ label: 'Não, voltar', act: 'close-no', kind: 'btn-line' })}</div>` : html`
    <div class="act"><a class="btn btn-g big" href="${A}/oportunidades/${o.id}">Ver interessados</a>
      ${o.status === 'aberta' ? btn({ label: 'Pausar', act: 'pause', kind: 'btn-line', attrs: `data-id="${o.id}"` }) : o.status === 'pausada' ? btn({ label: 'Reativar', act: 'resume', kind: 'btn-line', attrs: `data-id="${o.id}"` }) : ''}
      ${['aberta', 'pausada'].includes(o.status) ? btn({ label: 'Encerrar', act: 'close-ask', kind: 'btn-line', attrs: `data-id="${o.id}"` }) : ''}</div>`}</li>`;
  const view = () => html`<div class="page">${pageHead({ back: A, title: 'Minhas oportunidades' })}
    ${list.length ? html`<ul class="pcs">${list.map(item)}</ul>` : empty('Você ainda não publicou nenhuma oportunidade.', btn({ label: 'Publicar uma oportunidade', href: '/quero-contratar/publicar' }))}
    ${list.length ? btn({ label: 'Publicar outra oportunidade', href: '/quero-contratar/publicar', kind: 'btn-line' }) : ''}</div>`;
  const reload = async () => { list = await myOpportunities(state.user.id); counts = await countInterestsFor(list.map((o) => o.id)); ctx.render(view()); };
  ctx.render(loading());
  await reload();
  const status = (s, msg) => async (el) => { await setOpportunityStatus(el.dataset.id, s); toast(msg, 'ok'); confirming = null; await reload(); };
  ctx.actions.pause = status('pausada', 'Oportunidade pausada.');
  ctx.actions.resume = status('aberta', 'Oportunidade reativada.');
  ctx.actions['close-yes'] = status('encerrada', 'Oportunidade encerrada.');
  ctx.actions['close-ask'] = (el) => { confirming = el.dataset.id; ctx.render(view()); };
  ctx.actions['close-no'] = () => { confirming = null; ctx.render(view()); };
  ctx.render(view(), { title: 'Minhas oportunidades' });
}

// ---- Pessoas interessadas em uma oportunidade ----
export async function interested(ctx) {
  const id = ctx.params.id;
  ctx.render(loading());
  const o = await getMyOpportunity(id, state.user.id);
  if (!o) return ctx.render(html`<div class="page">${pageHead({ back: A + '/oportunidades', title: 'Oportunidade não encontrada' })}</div>`);
  let list = await listInterested(id);
  const view = () => html`<div class="page">${pageHead({ back: A + '/oportunidades', title: o.title, sub: 'Pessoas interessadas' })}
    <div class="box">${badge(o.status)} ${rows(oppRows(o))}</div>
    ${list.length ? html`<ul class="pcs">${list.map((p) => html`<li class="box pc"><h2>${p.name || 'Pessoa'}</h2><p>${p.city || ''} · ${fmtDate(p.created_at.slice(0, 10))} ${badge(p.status)}</p>
      <div class="act">${btn({ label: 'Falar pelo WhatsApp', act: 'wa', attrs: `data-id="${p.interest_id}" data-name="${(p.name || '').replace(/"/g, '')}"` })}
      ${p.worker_id ? html`<a class="btn btn-line big" href="/trabalhadores/${p.worker_id}">Ver perfil</a>` : ''}</div></li>`)}</ul>` : empty('Ninguém demonstrou interesse ainda.')}</div>`;
  ctx.actions.wa = async (el) => {
    await openWhatsApp(() => getInterestedContact(el.dataset.id), `Olá ${el.dataset.name}, vi seu interesse na oportunidade "${o.title}" no Mão na Roda.`);
    await setInterestStatus(el.dataset.id, 'contatado').catch(() => {});
    list = await listInterested(id); ctx.render(view());
  };
  ctx.render(view(), { title: o.title });
}

// ---- Interesses que eu enviei ----
export async function myInterestsPage(ctx) {
  ctx.render(loading());
  let ints = await myInterests(state.user.id), opps = {};
  const load = async () => { opps = {}; await Promise.all(ints.map(async (i) => { opps[i.opportunity_id] = await getPublicOpportunity(i.opportunity_id); })); };
  await load();
  const view = () => html`<div class="page">${pageHead({ back: A, title: 'Meus interesses enviados' })}
    ${ints.length ? html`<ul class="pcs">${ints.map((i) => { const o = opps[i.opportunity_id]; return html`<li class="box pc"><h2>${o ? o.title : 'Oportunidade encerrada'}</h2><p>${badge(i.status)} Enviado em ${fmtDate(i.created_at.slice(0, 10))}</p>
      ${o ? html`<p>${o.city} · ${fmtMoney(o.payment_amount, o.payment_type)}</p>` : html`<p class="note">Esta oportunidade não está mais aberta.</p>`}
      <div class="act">${o ? html`<a class="btn btn-line big" href="/oportunidades/${o.id}">Ver oportunidade</a>` : ''}${btn({ label: 'Retirar meu interesse', act: 'withdraw', kind: 'btn-line', attrs: `data-id="${i.id}"` })}</div></li>`; })}</ul>`
      : empty('Você ainda não demonstrou interesse em nenhuma oportunidade.', btn({ label: 'Procurar trabalho', href: '/procurar-trabalho' }))}</div>`;
  ctx.actions.withdraw = async (el) => { await withdrawInterest(el.dataset.id); ints = ints.filter((i) => i.id !== el.dataset.id); toast('Interesse retirado.', 'ok'); ctx.render(view()); };
  ctx.render(view(), { title: 'Meus interesses' });
}

// ---- Excluir minha conta (LGPD) ----
export function deleteAccount(ctx) {
  let confirming = false;
  const view = () => html`<div class="page">${pageHead({ back: A, title: 'Excluir minha conta' })}
    <div class="box"><p>Ao excluir, apagamos <b>tudo</b>: seu perfil, seu cadastro de trabalhador, suas oportunidades, seus interesses, suas fotos e áudios.</p><p><b>Isso não pode ser desfeito.</b></p></div>
    ${confirming ? html`<div class="box"><p><b>Tem certeza?</b></p><div class="act">${btn({ label: 'Sim, excluir tudo', act: 'yes' })}${btn({ label: 'Não, voltar', act: 'no', kind: 'btn-line' })}</div></div>`
      : html`<div class="act">${btn({ label: 'Excluir minha conta', act: 'ask', kind: 'btn-line' })}${btn({ label: 'Voltar', href: A })}</div>`}</div>`;
  ctx.actions.ask = () => { confirming = true; ctx.render(view()); };
  ctx.actions.no = () => { confirming = false; ctx.render(view()); };
  ctx.actions.yes = async () => {
    await removeAllMine(state.user.id);   // 1º apaga os arquivos; 2º apaga a conta e os dados
    await deleteMyAccount();
    try { await signOut(); } catch { await setSession(null); } // a sessão já não existe mais
    ctx.nav('/conta-excluida', { replace: true });
  };
  ctx.render(view(), { title: 'Excluir minha conta' });
}
export function deleted(ctx) {
  ctx.render(html`<div class="page"><h1>Sua conta foi excluída</h1><p class="sub">Apagamos seus dados. Obrigado por ter usado o Mão na Roda.</p>${btn({ label: 'Voltar para o início', href: '/' })}</div>`);
}

// ---- Mudar senha ----
export function password(ctx) {
  ctx.render(html`<div class="page">${pageHead({ back: A, title: 'Mudar minha senha', sub: 'Escolha uma senha nova com pelo menos 8 caracteres. Se esquecer, use "Esqueci minha senha" na tela de entrar.' })}
    <form class="form" data-form="pw" novalidate>
      ${field({ name: 'pw1', label: 'Nova senha', type: 'password', autocomplete: 'new-password' })}
      ${field({ name: 'pw2', label: 'Repita a nova senha', type: 'password', autocomplete: 'new-password' })}
      ${errBox()}<div class="act">${submit('Salvar senha')}</div></form></div>`, { title: 'Mudar senha' });
  ctx.forms.pw = async (fd, form) => {
    if (fd.get('pw1') !== fd.get('pw2')) return fail(new Error('MNR: As duas senhas precisam ser iguais.'), form);
    await changePassword(String(fd.get('pw1')));
    toast('Senha alterada.', 'ok'); ctx.nav(A);
  };
}
