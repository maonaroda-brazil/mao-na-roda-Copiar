import { html } from '../lib/dom.js';

const draftNote = html`<p class="err" style="border-color:var(--ink);color:var(--ink)"><b>Texto-modelo.</b> Este texto foi escrito como ponto de partida e precisa ser revisado por um advogado antes de o site ser aberto ao público.</p>`;
export const termos = (ctx) => ctx.render(html`<div class="page"><a class="back" href="/">← Voltar</a><h1>Termos de uso</h1>${draftNote}
  <div class="box prose"><h2>O que é o Mão na Roda</h2><p>Um espaço para pessoas apresentarem o que sabem fazer e encontrarem oportunidades, e para quem precisa de alguém para trabalhar.</p>
  <h2>O que combinamos</h2><p>O Mão na Roda apresenta pessoas e oportunidades. O acordo de trabalho, o valor e a forma de pagamento são combinados entre vocês, fora do site.</p>
  <p>Você se compromete a informar dados verdadeiros e a tratar as outras pessoas com respeito.</p>
  <h2>O que não é permitido</h2><p>Golpes, informações falsas, conteúdo ofensivo e expor dados de outras pessoas. Contas e anúncios que fizerem isso podem ser bloqueados.</p>
  <h2>Denúncias</h2><p>Qualquer pessoa pode denunciar um perfil ou uma oportunidade. A equipe analisa cada denúncia.</p></div></div>`, { title: 'Termos de uso' });
export const privacidade = (ctx) => ctx.render(html`<div class="page"><a class="back" href="/">← Voltar</a><h1>Política de privacidade</h1>${draftNote}
  <div class="box prose"><h2>Quais dados guardamos</h2><p>Seu nome, seu WhatsApp (usado para entrar), sua cidade e o que você escolher informar: serviços, disponibilidade, descrição, foto e áudio.</p>
  <h2>Quem vê o quê</h2><p>Seu WhatsApp <b>não aparece</b> nas listas. Só pessoas que entraram na conta podem pedir o contato, e só de quem autorizou. Cada pedido de contato fica registrado. Sua foto só é mostrada se você autorizar.</p>
  <h2>Seus direitos</h2><p>Você pode ver e corrigir seus dados em <b>Minha área</b>, pausar seu perfil e <b>excluir sua conta</b> quando quiser. Ao excluir, apagamos seu perfil, anúncios, interesses, fotos e áudios.</p>
  <h2>Segurança</h2><p>Os dados ficam em um banco de dados com regras de acesso: cada pessoa só altera o que é seu.</p></div></div>`, { title: 'Política de privacidade' });
