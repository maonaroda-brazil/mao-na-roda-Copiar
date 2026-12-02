// QUERO TRABALHAR: cadastro do trabalhador em etapas. Os textos ficam num rascunho
// (neste aparelho) até a pessoa confirmar; só então tudo é salvo no Supabase.
import { html, raw } from '../lib/dom.js';
import { pageHead, catGrid, field, area, radios, checks, consent, errBox, submit, btn, ill, rows, chips, availText, audioPlayer } from '../ui/components.js';
import { recorderBlock, bindRecorder } from '../ui/recorder.js';
import { state, getDraft, patchDraft, clearDraft, files, refreshProfile } from '../state.js';
import { CITIES, AVAILABILITY, catById, catByName } from '../data/catalog.js';
import { getMyWorker, createWorker, updateWorker } from '../services/workers.js';
import { updateMyProfile, saveWhatsApp } from '../services/profile.js';
import { uploadFile, removeByUrl } from '../services/storage.js';
import { fail } from '../router.js';
import { todayISO, maskPhone } from '../lib/format.js';

const D = 'worker';
const TOTAL = 7;
const step = (n) => `Passo ${n} de ${TOTAL}`;
const splitExtra = (s) => String(s || '').split(',').map((x) => x.trim().slice(0, 60)).filter(Boolean);

// Carrega um cadastro já existente no rascunho (usado por "Editar cadastro").
export function loadWorkerIntoDraft(w, profile) {
  clearDraft(D);
  const cat = catByName(w.category);
  const known = cat ? (w.services || []).filter((s) => cat.services.includes(s)) : [];
  patchDraft(D, {
    category: w.category, services: known, extra: (w.services || []).filter((s) => !known.includes(s)).join(', '),
    city: w.city, neighborhood: w.neighborhood || '', otherCities: (w.available_cities || []).filter((c) => c !== w.city),
    availability: w.availability, availability_note: w.availability_note || '', availability_date: w.availability_date || '',
    name: profile?.name || '', contact_consent: w.contact_consent, photo_consent: w.photo_consent,
    description: w.description || '', photo_url: w.photo_url || '', audio_url: w.audio_url || '', photoRemoved: false, audioRemoved: false, workerEdit: true,
  });
}
// Garante que há uma categoria escolhida; senão volta ao início do cadastro.
function needCategory(ctx) {
  const d = getDraft(D);
  if (!catByName(d.category)) { ctx.nav('/quero-trabalhar', { replace: true }); return null; }
  return d;
}
export async function shrinkImage(file) {
  if (!/^image\//.test(file.type)) throw new Error('MNR: Escolha uma foto.');
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    if (blob) return blob;
  } catch { /* usa o arquivo original se for aceito */ }
  if (['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 3 * 1024 * 1024) return file;
  throw new Error('MNR: Não foi possível usar essa foto. Tente outra.');
}

// ---- Passo 1: categoria ----
export async function categories(ctx) {
  const view = (mine) => html`<div class="page">${pageHead({ back: '/', title: 'O que você sabe fazer?', sub: 'Toque no tipo de trabalho que você faz.', step: step(1) })}
    ${mine ? html`<div class="box"><p><b>Você já tem um cadastro.</b> Para mudar, use "Editar cadastro".</p><a class="btn btn-g big" href="/minha-area/trabalhador">Ver meu cadastro</a></div>` : ''}
    ${catGrid('pick-cat')}</div>`;
  ctx.actions['pick-cat'] = (el) => {
    const cat = catById(el.dataset.id);
    if (getDraft(D).category !== cat.name) patchDraft(D, { category: cat.name, services: [], extra: '' });
    ctx.nav('/quero-trabalhar/servicos');
  };
  ctx.render(view(false), { title: 'O que você sabe fazer?' });
  if (state.user) { try { const w = await getMyWorker(state.user.id); if (w) ctx.render(view(true)); } catch { /* segue sem o aviso */ } }
}

// ---- Passo 2: serviços ----
export function services(ctx) {
  const d = needCategory(ctx); if (!d) return;
  const cat = catByName(d.category);
  const only = cat.id === 'outros';
  ctx.render(html`<div class="page">${pageHead({ back: '/quero-trabalhar', title: only ? 'O que você faz?' : 'Quais serviços você faz?', sub: html`Área: <b>${cat.name}</b>. ${only ? 'Escreva o seu serviço.' : 'Pode marcar mais de um.'}`, step: step(2) })}
    <form class="form" data-form="services" novalidate>
      ${only ? '' : checks({ name: 'services', legend: 'Marque o que você faz', options: cat.services, values: d.services || [] })}
      ${field({ name: 'extra', label: only ? 'Escreva o que você faz' : 'Outro serviço (se quiser)', value: d.extra || '', hint: 'Se forem vários, separe com vírgula.' })}
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  ctx.forms.services = (fd, form) => {
    const chosen = fd.getAll('services'), extra = String(fd.get('extra') || '').trim();
    if (!chosen.length && !splitExtra(extra).length) return fail(new Error(only ? 'MNR: Escreva o que você faz.' : 'MNR: Marque pelo menos um serviço ou escreva o seu.'), form);
    if (chosen.length + splitExtra(extra).length > 30) return fail(new Error('MNR: São serviços demais. Escolha os principais.'), form);
    patchDraft(D, { services: chosen, extra });
    ctx.nav('/quero-trabalhar/cidade');
  };
}

// ---- Passo 3: cidade ----
export function city(ctx) {
  const d = needCategory(ctx); if (!d) return;
  ctx.render(html`<div class="page">${pageHead({ back: '/quero-trabalhar/servicos', title: 'Onde você trabalha?', sub: 'Escolha a sua cidade.', step: step(3) })}
    <form class="form" data-form="city" novalidate>
      ${radios({ name: 'city', legend: 'Minha cidade', options: CITIES, value: d.city || '' })}
      ${field({ name: 'neighborhood', label: 'Bairro (se quiser)', value: d.neighborhood || '', placeholder: 'Ex.: Centro' })}
      ${checks({ name: 'others', legend: 'Também posso trabalhar em (se quiser):', options: CITIES, values: d.otherCities || [] })}
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  ctx.forms.city = (fd, form) => {
    const c = fd.get('city');
    if (!c) return fail(new Error('MNR: Escolha a sua cidade.'), form);
    patchDraft(D, { city: c, neighborhood: String(fd.get('neighborhood') || '').trim().slice(0, 100), otherCities: fd.getAll('others').filter((x) => x !== c) });
    ctx.nav('/quero-trabalhar/disponibilidade');
  };
}

// ---- Passo 4: disponibilidade ----
export function availability(ctx) {
  const d = needCategory(ctx); if (!d) return;
  ctx.render(html`<div class="page">${pageHead({ back: '/quero-trabalhar/cidade', title: 'Quando você pode trabalhar?', sub: 'Depois você pode mudar.', step: step(4) })}
    <form class="form" data-form="avail" novalidate>
      ${radios({ name: 'availability', legend: 'Escolha uma opção', options: AVAILABILITY, value: d.availability || '' })}
      <div data-only-if="availability=alguns_dias">${field({ name: 'note', label: 'Quais dias?', value: d.availability_note || '', placeholder: 'Ex.: segunda, quarta e sexta' })}</div>
      <div data-only-if="availability=data_especifica">${field({ name: 'date', label: 'Qual data?', type: 'date', value: d.availability_date || '', attrs: `min="${todayISO()}"` })}</div>
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  ctx.forms.avail = (fd, form) => {
    const a = fd.get('availability'), note = String(fd.get('note') || '').trim(), date = fd.get('date') || '';
    if (!a) return fail(new Error('MNR: Escolha uma opção.'), form);
    if (a === 'alguns_dias' && !note) return fail(new Error('MNR: Diga quais dias você pode.'), form);
    if (a === 'data_especifica' && !date) return fail(new Error('MNR: Escolha a data.'), form);
    patchDraft(D, { availability: a, availability_note: a === 'alguns_dias' ? note : '', availability_date: a === 'data_especifica' ? date : '' });
    ctx.nav('/quero-trabalhar/contato');
  };
}

// ---- Passo 5: nome e contato (aproveita os dados da conta) ----
export function contact(ctx) {
  const d = needCategory(ctx); if (!d) return;
  ctx.render(html`<div class="page">${pageHead({ back: '/quero-trabalhar/disponibilidade', title: 'Como falar com você?', sub: 'Confirme seu nome e seu WhatsApp.', step: step(5) })}
    <form class="form" data-form="contact" novalidate>
      ${field({ name: 'name', label: 'Seu nome', value: d.name || state.profile?.name || '', autocomplete: 'name' })}
      ${field({ name: 'phone', label: 'Seu WhatsApp com DDD', type: 'tel', value: maskPhone(state.profile?.phone), placeholder: '(35) 98888-7777', autocomplete: 'tel-national', attrs: 'inputmode="tel"' })}
      ${consent({ name: 'contact', checked: d.contact_consent, text: 'Autorizo que pessoas que entraram no Mão na Roda falem comigo pelo WhatsApp. Meu número não aparece nas listas.' })}
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  ctx.forms.contact = async (fd, form) => {
    const name = String(fd.get('name') || '').trim();
    if (!name) return fail(new Error('MNR: Escreva seu nome.'), form);
    await saveWhatsApp(state.user.id, fd.get('phone'), { name }); await refreshProfile();
    if (!fd.get('contact')) return fail(new Error('MNR: Para aparecer na lista, é preciso autorizar o contato pelo WhatsApp.'), form);
    patchDraft(D, { name, contact_consent: true });
    ctx.nav('/quero-trabalhar/apresentacao');
  };
}

// ---- Passo 6: foto, descrição e áudio (tudo opcional) ----
export function presentation(ctx) {
  const d = needCategory(ctx); if (!d) return;
  const photoSrc = () => files.workerPhoto ? URL.createObjectURL(files.workerPhoto) : (d.photoRemoved ? '' : d.photo_url);
  const photoBox = () => { const s = photoSrc(); return s ? html`<p><img class="av" src="${s}" alt="Sua foto"></p><button type="button" class="ex" data-act="photo-del">Tirar a foto</button>` : html`<p class="note">Sem foto por enquanto.</p>`; };
  ctx.render(html`<div class="page">${pageHead({ back: '/quero-trabalhar/contato', title: 'Mostre seu trabalho', sub: 'Tudo aqui é opcional. Pode pular.', step: step(6) })}
    <form class="form" data-form="pres" novalidate>
      <div class="fld"><label class="btn btn-line big" for="f-photo">Escolher uma foto</label><input class="vh" type="file" id="f-photo" name="photo" accept="image/*"><div data-photo>${photoBox()}</div></div>
      ${consent({ name: 'photoOk', checked: d.photo_consent, text: 'Autorizo mostrar minha foto para todos.' })}
      ${area({ name: 'description', label: 'Conte um pouco sobre o que você faz', value: d.description || '', placeholder: 'Escreva do seu jeito', hint: 'Escreva ou grave um áudio.' })}
      ${recorderBlock('workerAudio', 'Ou grave um áudio de apresentação', d.audioRemoved ? '' : d.audio_url)}
      ${errBox()}<div class="act">${submit()}</div></form></div>`);
  const paintPhoto = () => { const b = document.querySelector('[data-photo]'); if (b) b.innerHTML = photoBox().s; };
  ctx.changes.photo = async (el) => {
    const f = el.files[0]; if (!f) return;
    try { files.workerPhoto = await shrinkImage(f); patchDraft(D, { photoRemoved: false }); d.photoRemoved = false; paintPhoto(); }
    catch (e) { fail(e); }
  };
  ctx.actions['photo-del'] = () => { delete files.workerPhoto; d.photoRemoved = true; patchDraft(D, { photoRemoved: true }); paintPhoto(); };
  bindRecorder(ctx, { onCleared: () => { d.audioRemoved = true; patchDraft(D, { audioRemoved: true }); } });
  ctx.forms.pres = (fd, form) => {
    const hasPhoto = Boolean(files.workerPhoto || (!d.photoRemoved && d.photo_url));
    if (hasPhoto && !fd.get('photoOk')) return fail(new Error('MNR: Para mostrar sua foto, marque a autorização. Se preferir, tire a foto.'), form);
    patchDraft(D, { description: String(fd.get('description') || '').trim(), photo_consent: hasPhoto && Boolean(fd.get('photoOk')) });
    ctx.nav('/quero-trabalhar/revisao');
  };
}

// ---- Passo 7: revisar e salvar ----
export function review(ctx) {
  const d = needCategory(ctx); if (!d) return;
  if (!d.city || !d.availability || !d.name) return ctx.nav('/quero-trabalhar/cidade', { replace: true });
  const all = [...(d.services || []), ...splitExtra(d.extra)];
  const photo = files.workerPhoto ? URL.createObjectURL(files.workerPhoto) : (d.photoRemoved ? '' : d.photo_url);
  const hasAudio = Boolean(files.workerAudio || (!d.audioRemoved && d.audio_url));
  const editing = Boolean(d.workerEdit);
  ctx.render(html`<div class="page">${pageHead({ back: '/quero-trabalhar/apresentacao', title: 'Confira seu cadastro', sub: 'É assim que as pessoas vão ver o seu trabalho.', step: step(7) })}
    <div class="form"><div class="box">
      ${photo ? html`<p><img class="av" src="${photo}" alt="Sua foto"></p>` : ''}
      ${rows([['Nome', d.name], ['Área', d.category], ['Serviços', chips(all)], ['Cidade', d.city + (d.neighborhood ? ' — ' + d.neighborhood : '') + ((d.otherCities || []).length ? ' (também em ' + d.otherCities.join(', ') + ')' : '')],
        ['Disponibilidade', availText({ availability: d.availability, availability_note: d.availability_note, availability_date: d.availability_date })], ['Sobre o trabalho', d.description], ['Áudio', hasAudio ? 'Gravado' : '']])}
      ${files.workerAudio ? html`<audio controls src="${URL.createObjectURL(files.workerAudio)}"></audio>` : audioPlayer(d.audioRemoved ? '' : d.audio_url)}
    </div>
    <p class="note">Pessoas que entraram no Mão na Roda poderão falar com você pelo WhatsApp.</p>
    ${errBox()}<div class="act">${btn({ label: editing ? 'Salvar alterações' : 'Confirmar e salvar', act: 'save' })}${btn({ label: 'Voltar e corrigir', href: '/quero-trabalhar/servicos', kind: 'btn-line' })}</div></div></div>`);
  ctx.actions.save = async (el) => {
    const uid = state.user.id, cur = getDraft(D), uploaded = [], old = [];
    let photo_url = cur.photoRemoved ? null : (cur.photo_url || null), audio_url = cur.audioRemoved ? null : (cur.audio_url || null);
    const merged = [...new Set([...(cur.services || []), ...splitExtra(cur.extra)])].slice(0, 30);
    try {
      if (files.workerPhoto) { if (cur.photo_url) old.push(['worker-photos', cur.photo_url]); photo_url = await uploadFile('worker-photos', uid, files.workerPhoto); uploaded.push(['worker-photos', photo_url]); }
      else if (cur.photoRemoved && cur.photo_url) old.push(['worker-photos', cur.photo_url]);
      if (files.workerAudio) { if (cur.audio_url) old.push(['worker-audio', cur.audio_url]); audio_url = await uploadFile('worker-audio', uid, files.workerAudio); uploaded.push(['worker-audio', audio_url]); }
      else if (cur.audioRemoved && cur.audio_url) old.push(['worker-audio', cur.audio_url]);
      const payload = {
        category: cur.category, services: merged, description: cur.description || null, city: cur.city, neighborhood: cur.neighborhood || null, available_cities: cur.otherCities || [],
        availability: cur.availability, availability_note: cur.availability === 'alguns_dias' ? cur.availability_note || null : null,
        availability_date: cur.availability === 'data_especifica' ? cur.availability_date || null : null,
        photo_url, audio_url, contact_consent: true, photo_consent: Boolean(photo_url && cur.photo_consent),
      };
      const existing = await getMyWorker(uid);      // uma pessoa = um cadastro de trabalhador
      if (existing) await updateWorker(existing.id, payload); else await createWorker({ user_id: uid, ...payload });
      await updateMyProfile(uid, { name: cur.name, ...(state.profile?.city ? {} : { city: cur.city }) });
    } catch (e) {
      for (const [b, u] of uploaded) await removeByUrl(b, u).catch(() => {});
      throw e;
    }
    for (const [b, u] of old) await removeByUrl(b, u).catch(() => {});
    clearDraft(D);
    await refreshProfile();
    ctx.nav('/quero-trabalhar/pronto');
  };
}

export function done(ctx) {
  ctx.render(html`<div class="page"><h1>Pronto!</h1><p class="sub">Seu trabalho foi cadastrado. Agora você pode aparecer para pessoas e empresas que procuram alguém para trabalhar.</p>
    <div class="act">${btn({ label: 'Ver trabalhadores disponíveis', href: '/trabalhadores' })}${btn({ label: 'Meu cadastro', href: '/minha-area/trabalhador', kind: 'btn-line' })}${btn({ label: 'Voltar para o início', href: '/', kind: 'btn-line' })}</div></div>`);
}
