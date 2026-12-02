import { registerRoutes } from './routes.js';
import { start } from './router.js';
import { state, subscribe, initSession } from './state.js';
import { configured } from './services/client.js';
import { html } from './lib/dom.js';

function renderHeader() {
  const box = document.getElementById('topo-acoes');
  if (!box) return;
  box.innerHTML = state.user
    ? '<a class="btn btn-line" href="/minha-area">Minha área</a>'
    : '<a class="btn btn-line" href="/entrar">Entrar</a>';
}

export async function boot() {
  const main = document.getElementById('conteudo');
  if (!configured) {
    main.innerHTML = html`<div class="page"><h1>Falta configurar o site</h1><p class="sub">O site ainda não foi conectado ao Supabase. Veja o arquivo <b>docs/CONFIGURACAO.md</b>.</p></div>`.s;
    return;
  }
  registerRoutes();
  subscribe(renderHeader);
  await initSession();
  renderHeader();
  await start(main);
}
