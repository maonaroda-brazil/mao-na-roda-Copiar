import { html } from '../lib/dom.js';

const draftNote = html`<p class="err" style="border-color:var(--ink);color:var(--ink)"><b>Texto-modelo.</b> Este texto foi escrito como ponto de partida e precisa ser revisado por um advogado antes de o site ser aberto ao público.</p>`;
export const termos = (ctx) => ctx.render(html`<div class="page"><a class="back" href="/">← Voltar</a><h1>Termos de uso</h1>${draftNote}
  <div class="box prose"><h2>O que é o Mão na Roda</h2><p>Um espaço para pessoas apresentarem o que sabem fazer e encontrarem oportunidades, e para quem precisa de alguém para trabalhar.</p>
  <h2>O que combinamos</h2><p>O Mão na Roda apresenta pessoas e oportunidades. O acordo de trabalho, o valor e a forma de pagamento são combinados entre vocês, fora do site.</p>
  <p>Você se compromete a informar dados verdadeiros e a tratar as outras pessoas com respeito.</p>
  <h2>O que não é permitido</h2><p>Golpes, informações falsas, conteúdo ofensivo e expor dados de outras pessoas. Contas e anúncios que fizerem isso podem ser bloqueados.</p>
  <h2>Denúncias</h2><p>Qualquer pessoa pode denunciar um perfil ou uma oportunidade. A equipe analisa cada denúncia.</p></div></div>`, { title: 'Termos de uso' });
export const privacidade = (ctx) => ctx.render(html`<div class="page"><a class="back" href="/">← Voltar</a><h1>Política de privacidade</h1>${draftNote}
  <div class="box prose"><h2>Quais dados guardamos</h2><p>Seu nome, seu e-mail (usado para entrar), seu WhatsApp, sua cidade e o que você escolher informar: serviços, disponibilidade, descrição, foto e áudio.</p>
  <h2>Quem vê o quê</h2><p>Seu WhatsApp <b>não aparece</b> nas listas. Só pessoas que entraram na conta podem pedir o contato, e só de quem autorizou. Cada pedido de contato fica registrado. Sua foto só é mostrada se você autorizar.</p>
  <h2>Seus direitos</h2><p>Você pode ver e corrigir seus dados em <b>Minha área</b>, pausar seu perfil e <b>excluir sua conta</b> quando quiser. Ao excluir, apagamos seu perfil, anúncios, interesses, fotos e áudios.</p>
  <h2>Segurança</h2><p>Os dados ficam em um banco de dados com regras de acesso: cada pessoa só altera o que é seu.</p></div></div>`, { title: 'Política de privacidade' });

export const seguranca = (ctx) => ctx.render(html`<div class="page"><a class="back" href="/">← Voltar</a><h1>⚠️ Cuidado com golpes</h1>
  <div class="box prose"><p><b>Você não precisa pagar para conseguir um emprego ou garantir uma vaga.</b></p>
  <p>O Mão na Roda nunca pede pagamento para que você seja contratado.</p>
  <h2>Desconfie de quem pedir:</h2>
  <ul><li>dinheiro para liberar uma vaga;</li><li>pagamento para fazer uma entrevista;</li><li>PIX para garantir um emprego;</li><li>senha ou código recebido por SMS;</li><li>dados bancários sem necessidade;</li><li>pagamento antecipado para começar a trabalhar.</li></ul>
  <p>Se alguém pedir dinheiro em troca de uma oportunidade de trabalho, pare e desconfie.</p>
  <p>Nunca envie dinheiro apenas porque alguém prometeu um emprego.</p></div>
  <div class="box prose"><h2>Proteja-se</h2><p>Antes de aceitar um serviço ou uma oportunidade:</p>
  <ol><li><b>Confira quem está oferecendo.</b><br>Veja o perfil e as informações disponíveis.</li>
  <li><b>Converse antes de combinar.</b><br>Tire suas dúvidas e confirme o serviço.</li>
  <li><b>Desconfie de pressa.</b><br>Golpistas podem tentar fazer você tomar uma decisão rapidamente.</li>
  <li><b>Nunca compartilhe senhas ou códigos de segurança.</b></li>
  <li><b>Se algo parecer estranho, não continue.</b></li></ol></div>
  <div class="box prose"><h2>Viu algo suspeito?</h2><p>Use a opção <b>Denunciar</b> para avisar o Mão na Roda.</p><p><b>Sua segurança vem primeiro.</b></p></div></div>`, { title: 'Cuidado com golpes' });
