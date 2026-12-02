// Letras maiores: lembra a escolha da pessoa neste aparelho.
const KEY = 'mnr-letras-maiores';
const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const write = (v) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* sem armazenamento: vale só nesta visita */ } };
const btn = document.getElementById('btn-letras');
const apply = (on) => { document.documentElement.classList.toggle('letras', on); if (btn) { btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? 'Letras normais' : 'Letras maiores'; } };
apply(read());
if (btn) btn.addEventListener('click', () => { const on = !document.documentElement.classList.contains('letras'); write(on); apply(on); });
