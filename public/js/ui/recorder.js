// Gravador de áudio (opcional). O arquivo fica na memória até a pessoa salvar o cadastro.
import { html, raw } from '../lib/dom.js';
import { files } from '../state.js';
import { toast } from '../router.js';

let rec = null; // { mr, key, chunks, stream }
export const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

const inner = (key, existingUrl) => {
  const recording = rec?.key === key;
  const blob = files[key];
  const src = blob ? URL.createObjectURL(blob) : existingUrl;
  if (!canRecord()) return html`<p class="note">Este aparelho não permite gravar áudio. Escreva, por favor.</p>`;
  return html`
    <button type="button" class="btn btn-line big" data-act="rec-toggle" data-key="${key}">${recording ? 'Parar gravação' : (src ? 'Gravar de novo' : 'Gravar áudio')}</button>
    ${recording ? html`<p class="note" role="status">Gravando... fale agora. Toque em "Parar gravação" quando terminar.</p>` : ''}
    ${src && !recording ? html`<audio controls src="${src}"></audio><button type="button" class="ex" data-act="rec-clear" data-key="${key}">Apagar áudio</button>` : ''}`;
};
export const recorderBlock = (key, label, existingUrl = '') => html`
  <div class="fld"><p class="lbl"><b>${label}</b></p><div data-recorder="${key}" data-existing="${existingUrl}">${inner(key, existingUrl)}</div></div>`;

function paint(ctx, key) {
  const box = ctx ? document.querySelector(`[data-recorder="${key}"]`) : null;
  if (box) box.innerHTML = inner(key, box.dataset.existing).s;
}
export function bindRecorder(ctx, { onCleared } = {}) {
  ctx.onLeave(() => { if (rec) { rec.stream?.getTracks().forEach((t) => t.stop()); rec = null; } });
  ctx.actions['rec-toggle'] = async (el) => {
    const key = el.dataset.key;
    if (rec?.key === key) { rec.mr.stop(); return; }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { throw new Error('MNR: Não foi possível usar o microfone. Libere o microfone ou escreva, por favor.'); });
    const mr = new MediaRecorder(stream);
    const chunks = [];
    rec = { mr, key, chunks, stream };
    mr.ondataavailable = (e) => chunks.push(e.data);
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const type = (mr.mimeType || 'audio/webm').split(';')[0];
      const blob = new Blob(chunks, { type });
      rec = null;
      if (blob.size > 5 * 1024 * 1024) { delete files[key]; paint(ctx, key); toast('O áudio ficou muito grande. Grave um mais curto.', 'err'); return; }
      files[key] = blob; paint(ctx, key);
    };
    mr.start(); paint(ctx, key);
  };
  ctx.actions['rec-clear'] = (el) => {
    const key = el.dataset.key;
    delete files[key];
    const box = document.querySelector(`[data-recorder="${key}"]`);
    if (box) box.dataset.existing = '';
    onCleared?.(key); paint(ctx, key);
  };
}
