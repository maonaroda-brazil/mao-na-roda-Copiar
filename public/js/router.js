// Roteador: endereços reais (/quero-trabalhar), botão voltar, foco e acessibilidade.
import { state } from './state.js';
import { html, Raw } from './lib/dom.js';
import { friendly } from './lib/errors.js';

const table = [];
let outlet = null, cur = null, token = 0;
export const hooks = { afterRender: () => {} };

export function add(path, page, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:[^/]+/g, (m) => { keys.push(m.slice(1)); return '([^/]+)'; }) + '/?$');
  table.push({ path, re, keys, page, ...opts });
}
export function resolve(pathname) {
  for (const r of table) {
    const m = r.re.exec(pathname);
    if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}
export const routePaths = () => table.map((r) => r.path);

export function navigate(url, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', url);
  return show();
}
const here = () => location.pathname + location.search;

// ---- mensagens (aviso) ----
let avisoTimer = 0;
export function toast(text, kind = 'ok') {
  const el = document.getElementById('aviso');
  if (!el) return;
  el.textContent = text; el.className = 'aviso ' + kind; el.hidden = false;
  clearTimeout(avisoTimer); avisoTimer = setTimeout(() => { el.hidden = true; }, 7000);
}
export function fail(err, form) {
  const text = friendly(err);
  const box = form?.querySelector?.('.err');
  if (box) { box.textContent = text; box.hidden = false; box.focus?.(); } else toast(text, 'err');
}

// ---- exibição de uma página ----
function makeCtx(route, params, query) {
  const ctx = {
    params, query, route, user: state.user, profile: state.profile, isAdmin: state.isAdmin,
    actions: {}, forms: {}, changes: {}, leave: [], focused: false, dead: false,
    nav: (u, o) => navigate(u, o),
    onLeave: (fn) => ctx.leave.push(fn),
    render(view, { title } = {}) {
      if (ctx.dead || cur !== ctx) return;
      outlet.innerHTML = view instanceof Raw ? view.s : String(view);
      const h1 = outlet.querySelector('h1');
      document.title = (title || h1?.textContent || 'Mão na Roda') + (title === '' ? '' : ' | Mão na Roda');
      if (!ctx.focused && h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); window.scrollTo(0, 0); ctx.focused = true; }
      applyConditions(outlet);
      document.body.dataset.ready = '1';
      hooks.afterRender(ctx);
    },
  };
  return ctx;
}
function leavePage() { if (cur) { cur.dead = true; cur.leave.forEach((f) => { try { f(); } catch { /* ignora */ } }); } }

const notFound = { path: '*', page: (ctx) => ctx.render(html`<div class="page"><h1>Página não encontrada</h1><p class="sub">Esse endereço não existe.</p><a class="btn btn-g big" href="/">Voltar para o início</a></div>`), guard: null };

async function show() {
  const t = ++token;
  const u = new URL(location.href);
  const hit = resolve(u.pathname) || { route: notFound, params: {} };
  const { route, params } = hit;
  const next = encodeURIComponent(here());
  if (route.guard) {
    if (!state.user) return navigate('/entrar?next=' + next, { replace: true });
    if (!state.terms && !route.noTerms) return navigate('/aceitar?next=' + next, { replace: true });
  }
  leavePage();
  document.body.dataset.ready = '0';
  document.body.dataset.route = u.pathname;
  const ctx = makeCtx(route, params, u.searchParams);
  cur = ctx;
  if (route.guard === 'admin' && !state.isAdmin) {
    return ctx.render(html`<div class="page"><h1>Acesso restrito</h1><p class="sub">Esta área é só para administradores.</p><a class="btn btn-g big" href="/">Voltar para o início</a></div>`);
  }
  if (route.guard === 'active' && state.profile?.status === 'bloqueado') {
    return ctx.render(html`<div class="page"><h1>Conta bloqueada</h1><p class="sub">Sua conta está bloqueada e não pode publicar nem se cadastrar. Se acha que é um engano, entre em contato com a equipe do Mão na Roda.</p><a class="btn btn-g big" href="/minha-area">Minha área</a></div>`);
  }
  try { await route.page(ctx); }
  catch (err) {
    if (t !== token) return;
    ctx.render(html`<div class="page"><h1>Não deu certo</h1><p class="err" role="alert">${friendly(err)}</p><div class="act"><button type="button" class="btn btn-g big" data-act="retry">Tentar de novo</button><a class="btn btn-line big" href="/">Voltar para o início</a></div></div>`);
    ctx.actions.retry = () => show();
  }
}

// ---- eventos (delegados) ----
async function run(el, fn, form) {
  if (!el || el.dataset.busy) return;
  el.dataset.busy = '1'; el.setAttribute('aria-busy', 'true');
  try { await fn(); } catch (err) { fail(err, form); }
  finally { delete el.dataset.busy; el.removeAttribute('aria-busy'); }
}
function applyConditions(root) {
  root.querySelectorAll('[data-only-if]').forEach((el) => {
    const [name, val] = el.dataset.onlyIf.split('=');
    const form = el.closest('form') || root;
    const sel = form.querySelector(`[name="${name}"]:checked`) || form.querySelector(`select[name="${name}"]`);
    el.hidden = !sel || sel.value !== val;
  });
}
export function start(el) {
  outlet = el;
  outlet.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (!a || !cur) return;
    const fn = cur.actions[a.dataset.act];
    if (!fn) { console.error('Botão sem ação:', a.dataset.act); toast('Este botão ainda não funciona.', 'err'); return; }
    e.preventDefault();
    run(a, () => fn(a, e), a.closest('form'));
  });
  outlet.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-form]');
    if (!f || !cur) return;
    e.preventDefault();
    const fn = cur.forms[f.dataset.form];
    if (!fn) { console.error('Formulário sem envio:', f.dataset.form); return; }
    const err = f.querySelector('.err'); if (err) err.hidden = true;
    run(e.submitter || f.querySelector('[type=submit]') || f, () => fn(new FormData(f), f), f);
  });
  outlet.addEventListener('change', (e) => {
    applyConditions(outlet);
    const fn = cur?.changes[e.target.name];
    if (fn) fn(e.target, e);
  });
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target || a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('#')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    e.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  });
  window.addEventListener('popstate', show);
  return show();
}
export const refresh = () => show();
