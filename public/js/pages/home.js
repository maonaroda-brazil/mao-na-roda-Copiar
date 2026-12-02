import { html } from '../lib/dom.js';
import { state } from '../state.js';

export default function home(ctx) {
  ctx.render(html`
    <div class="hm-top"><h1>Encontre trabalho ou alguém para trabalhar.</h1></div>
    <div class="hm-paths">
      <a class="hm-btn w" href="/quero-trabalhar"><span class="hm-ic" aria-hidden="true"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/></svg></span><span><strong>QUERO TRABALHAR</strong><small>Quero oferecer meu trabalho.</small></span></a>
      <a class="hm-btn s" href="/procurar-trabalho"><span class="hm-ic" aria-hidden="true"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg></span><span><strong>PROCURAR TRABALHO</strong><small>Quero encontrar uma oportunidade.</small></span></a>
      <a class="hm-btn c" href="/quero-contratar"><span class="hm-ic" aria-hidden="true"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#1B2433" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg></span><span><strong>QUERO CONTRATAR</strong><small>Quero encontrar alguém para trabalhar.</small></span></a>
    </div>
    <p class="hm-foot">Todo trabalho merece espaço.${state.user ? '' : html` <a class="textlink" href="/cadastrar">Criar conta</a>`}</p>`, { title: '' });
}
