// Letras maiores: lembra a escolha da pessoa neste aparelho.
const KEY = 'mnr-letras-maiores';
const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const write = (v) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* sem armazenamento: vale só nesta visita */ } };
const btn = document.getElementById('btn-letras');
const apply = (on) => { document.documentElement.classList.toggle('letras', on); if (btn) { btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? 'Letras normais' : 'Letras maiores'; } };
apply(read());
if (btn) btn.addEventListener('click', () => { const on = !document.documentElement.classList.contains('letras'); write(on); apply(on); });

// Aviso de golpe: aparece onde a pessoa procura trabalho ou contrata; "Entendi" esconde até fechar o navegador.
const AL = document.getElementById('alerta-golpe'), OK = document.getElementById('alerta-ok'), SKEY = 'mnr-alerta-golpe';
const visto = () => { try { return sessionStorage.getItem(SKEY) === '1'; } catch { return false; } };
const ONDE = ['/oportunidades', '/trabalhadores', '/procurar-trabalho', '/quero-contratar'];
const paint = () => { if (AL) AL.hidden = visto() || !ONDE.some((p) => location.pathname === p || location.pathname.startsWith(p + '/')); };
if (AL) {
  new MutationObserver(paint).observe(document.body, { attributes: true, attributeFilter: ['data-route'] });
  if (OK) OK.addEventListener('click', () => { try { sessionStorage.setItem(SKEY, '1'); } catch { /* vale só até trocar de tela */ } AL.hidden = true; });
  paint();
}
