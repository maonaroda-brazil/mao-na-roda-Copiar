// Todas as rotas do site. guard: 'user' = precisa estar logado; 'active' = logado e não bloqueado;
// 'admin' = precisa estar em admin_roles.
import { add } from './router.js';
import home from './pages/home.js';
import { login, cadastrar, esqueci, novaSenha, aceitar } from './pages/auth.js';
import { termos, privacidade, seguranca } from './pages/legal.js';
import * as wf from './pages/worker-flow.js';
import * as wk from './pages/workers.js';
import * as hire from './pages/hire.js';
import * as jobs from './pages/jobs.js';
import { report } from './pages/report.js';
import * as me from './pages/my-area.js';
import * as adm from './pages/admin.js';

export function registerRoutes() {
  add('/', home);
  add('/entrar', login);
  add('/cadastrar', cadastrar);
  add('/esqueci-senha', esqueci);
  add('/nova-senha', novaSenha);
  add('/aceitar', aceitar, { guard: 'user', noTerms: true });
  add('/termos', termos);
  add('/privacidade', privacidade);
  add('/seguranca', seguranca);

  add('/quero-trabalhar', wf.categories);
  add('/quero-trabalhar/servicos', wf.services, { guard: 'active' });
  add('/quero-trabalhar/cidade', wf.city, { guard: 'active' });
  add('/quero-trabalhar/disponibilidade', wf.availability, { guard: 'active' });
  add('/quero-trabalhar/contato', wf.contact, { guard: 'active' });
  add('/quero-trabalhar/apresentacao', wf.presentation, { guard: 'active' });
  add('/quero-trabalhar/revisao', wf.review, { guard: 'active' });
  add('/quero-trabalhar/pronto', wf.done, { guard: 'user' });

  add('/trabalhadores', wk.list);
  add('/trabalhadores/:id', wk.profile);

  add('/quero-contratar', hire.hub);
  add('/quero-contratar/publicar', hire.type);
  add('/quero-contratar/publicar/categoria', hire.category, { guard: 'active' });
  add('/quero-contratar/publicar/quem', hire.who, { guard: 'active' });
  add('/quero-contratar/publicar/local', hire.place, { guard: 'active' });
  add('/quero-contratar/publicar/quando', hire.when, { guard: 'active' });
  add('/quero-contratar/publicar/valor', hire.pay, { guard: 'active' });
  add('/quero-contratar/publicar/descricao', hire.describe, { guard: 'active' });
  add('/quero-contratar/publicar/contato', hire.contact, { guard: 'active' });
  add('/quero-contratar/publicar/revisao', hire.review, { guard: 'active' });
  add('/quero-contratar/publicar/pronto', hire.done, { guard: 'user' });

  add('/procurar-trabalho', jobs.choose_type);
  add('/oportunidades', jobs.list);
  add('/oportunidades/:id', jobs.detail);
  add('/denunciar/:tipo/:id', report, { guard: 'active' });

  add('/minha-area', me.hub, { guard: 'user' });
  add('/minha-area/dados', me.data, { guard: 'user' });
  add('/minha-area/senha', me.password, { guard: 'user' });
  add('/minha-area/trabalhador', me.worker, { guard: 'user' });
  add('/minha-area/disponibilidade', me.availability, { guard: 'active' });
  add('/minha-area/oportunidades', me.opportunities, { guard: 'user' });
  add('/minha-area/oportunidades/:id', me.interested, { guard: 'user' });
  add('/minha-area/oportunidades/:id/editar', me.editOpportunity, { guard: 'user' });
  add('/minha-area/interesses', me.myInterestsPage, { guard: 'user' });
  add('/minha-area/excluir', me.deleteAccount, { guard: 'user' });
  add('/conta-excluida', me.deleted);

  add('/admin', adm.dashboard, { guard: 'admin' });
  add('/admin/usuarios', adm.users, { guard: 'admin' });
  add('/admin/usuarios/:id', adm.userDetail, { guard: 'admin' });
  add('/admin/historico', adm.history, { guard: 'admin' });
  add('/admin/trabalhadores', adm.workers, { guard: 'admin' });
  add('/admin/oportunidades', adm.opportunities, { guard: 'admin' });
  add('/admin/denuncias', adm.reports, { guard: 'admin' });
}
