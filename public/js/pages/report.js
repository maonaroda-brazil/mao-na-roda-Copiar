import { html } from '../lib/dom.js';
import { pageHead, radios, area, errBox, submit, btn } from '../ui/components.js';
import { REPORT_REASONS } from '../data/catalog.js';
import { createReport } from '../services/reports.js';
import { state } from '../state.js';
import { fail } from '../router.js';

const LABEL = { worker: 'este perfil', opportunity: 'esta oportunidade', user: 'esta pessoa' };
export function report(ctx) {
  const { tipo, id } = ctx.params;
  if (!LABEL[tipo]) return ctx.nav('/', { replace: true });
  const back = tipo === 'worker' ? `/trabalhadores/${id}` : tipo === 'opportunity' ? `/oportunidades/${id}` : '/';
  ctx.render(html`<div class="page">${pageHead({ back, title: 'Denunciar', sub: `Conte por que você quer denunciar ${LABEL[tipo]}. A equipe vai analisar.` })}
    <form class="form" data-form="report" novalidate>
      ${radios({ name: 'reason', legend: 'Motivo', options: REPORT_REASONS })}
      ${area({ name: 'description', label: 'Quer explicar melhor? (se quiser)', rows: 3 })}
      ${errBox()}<div class="act">${submit('Enviar denúncia')}</div></form></div>`, { title: 'Denunciar' });
  ctx.forms.report = async (fd, form) => {
    if (!fd.get('reason')) return fail(new Error('MNR: Escolha um motivo.'), form);
    await createReport({ reporter: state.user.id, targetType: tipo, targetId: id, reason: fd.get('reason'), description: String(fd.get('description') || '').trim() });
    ctx.render(html`<div class="page"><h1>Recebemos sua denúncia</h1><p class="sub">Obrigado por avisar. A equipe vai analisar.</p>${btn({ label: 'Voltar', href: back })}</div>`);
  };
}
