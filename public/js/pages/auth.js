import { html } from '../lib/dom.js';
import { pageHead, field, errBox, submit, consent } from '../ui/components.js';
import { signIn, signUp, normEmail, emailOk, requestPasswordReset, changePassword } from '../services/auth.js';
import { acceptTerms } from '../services/profile.js';
import { state, setSession, refreshProfile } from '../state.js';
import { TERMS_VERSION } from '../data/catalog.js';
import { fail, toast } from '../router.js';

const safeNext = (q) => { const n = q.get('next') || ''; return n.startsWith('/') && !n.startsWith('//') ? n : ''; };

const goAfter = (ctx) => { const n = safeNext(ctx.query); return state.terms ? (n || '/minha-area') : '/aceitar' + (n ? '?next=' + encodeURIComponent(n) : ''); };
const nextQ = (ctx) => { const n = safeNext(ctx.query); return n ? '?next=' + encodeURIComponent(n) : ''; };

// ENTRAR: e-mail e senha. Sem SMS, sem código.
export function login(ctx) {
  if (state.user) return ctx.nav(safeNext(ctx.query) || '/minha-area', { replace: true });
  ctx.render(html`<div class="page">${pageHead({ back: '/', title: 'Entrar', sub: 'Digite seu e-mail e sua senha.' })}
    <form class="form" data-form="login" novalidate>
      ${field({ name: 'email', label: 'E-mail', type: 'email', autocomplete: 'email', attrs: 'autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="email"' })}
      ${field({ name: 'password', label: 'Senha', type: 'password', autocomplete: 'current-password' })}
      ${errBox()}<div class="act">${submit('Entrar')}<a class="btn btn-line big" href="/cadastrar${nextQ(ctx)}">Criar minha conta</a></div>
      <p><a class="textlink" href="/esqueci-senha">Esqueci minha senha</a></p></form></div>`, { title: 'Entrar' });
  ctx.forms.login = async (fd) => {
    await setSession(await signIn({ email: fd.get('email'), password: fd.get('password') }));
    ctx.nav(goAfter(ctx), { replace: true });
  };
}

// CRIAR CONTA: nome, e-mail e senha. O WhatsApp é pedido só quando a pessoa for se cadastrar como trabalhadora ou publicar.
export function cadastrar(ctx) {
  if (state.user) return ctx.nav(safeNext(ctx.query) || '/minha-area', { replace: true });
  ctx.render(html`<div class="page">${pageHead({ back: '/entrar', title: 'Criar minha conta', sub: 'Use seu e-mail e escolha uma senha. Não precisa de código no celular.' })}
    <form class="form" data-form="signup" novalidate>
      ${field({ name: 'name', label: 'Seu nome', autocomplete: 'name' })}
      ${field({ name: 'email', label: 'Seu e-mail', hint: 'Usado para entrar e para recuperar a senha.', type: 'email', autocomplete: 'email', attrs: 'autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="email"' })}
      ${field({ name: 'password', label: 'Escolha uma senha', hint: 'Pelo menos 8 caracteres.', type: 'password', autocomplete: 'new-password' })}
      ${field({ name: 'password2', label: 'Repita a senha', type: 'password', autocomplete: 'new-password' })}
      ${consent({ name: 'ok', text: html`Li e aceito os <a class="textlink" href="/termos" target="_blank" rel="noopener">Termos de uso</a> e a <a class="textlink" href="/privacidade" target="_blank" rel="noopener">Política de privacidade</a>.` })}
      ${errBox()}<div class="act">${submit('Criar conta')}<a class="btn btn-line big" href="/entrar${nextQ(ctx)}">Já tenho conta</a></div></form></div>`, { title: 'Criar conta' });
  ctx.forms.signup = async (fd, form) => {
    const name = String(fd.get('name') || '').trim();
    if (!name) return fail(new Error('MNR: Escreva seu nome.'), form);
    if (!emailOk(normEmail(fd.get('email')))) return fail(new Error('MNR: Digite um e-mail válido. Exemplo: maria@gmail.com'), form);
    if (String(fd.get('password')).length < 8) return fail(new Error('MNR: A senha precisa ter pelo menos 8 caracteres.'), form);
    if (fd.get('password') !== fd.get('password2')) return fail(new Error('MNR: As duas senhas precisam ser iguais.'), form);
    if (!fd.get('ok')) return fail(new Error('MNR: Para criar a conta, é preciso aceitar os termos.'), form);
    await setSession(await signUp({ email: fd.get('email'), password: fd.get('password'), name }));
    await acceptTerms(TERMS_VERSION, name);
    await refreshProfile();
    ctx.nav(safeNext(ctx.query) || '/minha-area', { replace: true });
  };
}

// ESQUECI A SENHA: envia um link por e-mail.
export function esqueci(ctx) {
  let sent = false;
  const view = () => sent ? html`<div class="page">${pageHead({ back: '/entrar', title: 'Verifique seu e-mail', sub: 'Se esse e-mail tiver uma conta, enviamos um link para criar uma nova senha. Olhe também a caixa de spam.' })}<div class="act"><a class="btn btn-g big" href="/entrar">Voltar para entrar</a></div></div>`
    : html`<div class="page">${pageHead({ back: '/entrar', title: 'Esqueci minha senha', sub: 'Digite seu e-mail. Vamos enviar um link para você criar uma nova senha.' })}
    <form class="form" data-form="reset" novalidate>${field({ name: 'email', label: 'Seu e-mail', type: 'email', autocomplete: 'email', attrs: 'autocapitalize="none" inputmode="email"' })}
      ${errBox()}<div class="act">${submit('Enviar link')}</div></form></div>`;
  ctx.forms.reset = async (fd) => { await requestPasswordReset(fd.get('email')); sent = true; ctx.render(view()); };
  ctx.render(view(), { title: 'Esqueci minha senha' });
}

// NOVA SENHA: aberta pelo link do e-mail (o Supabase já cria a sessão de recuperação).
export function novaSenha(ctx) {
  ctx.render(html`<div class="page">${pageHead({ title: 'Criar nova senha', sub: 'Escolha uma senha nova com pelo menos 8 caracteres.' })}
    <form class="form" data-form="newpw" novalidate>
      ${field({ name: 'pw1', label: 'Nova senha', type: 'password', autocomplete: 'new-password' })}
      ${field({ name: 'pw2', label: 'Repita a nova senha', type: 'password', autocomplete: 'new-password' })}
      ${errBox()}<div class="act">${submit('Salvar nova senha')}</div></form></div>`, { title: 'Nova senha' });
  ctx.forms.newpw = async (fd, form) => {
    if (!state.user) return fail(new Error('MNR: O link venceu ou já foi usado. Peça um novo em "Esqueci minha senha".'), form);
    if (fd.get('pw1') !== fd.get('pw2')) return fail(new Error('MNR: As duas senhas precisam ser iguais.'), form);
    await changePassword(String(fd.get('pw1')));
    toast('Senha alterada. Você já está dentro.', 'ok'); ctx.nav('/minha-area', { replace: true });
  };
}

// Primeiro acesso: nome + aceite dos Termos e da Política de Privacidade (LGPD).
export function aceitar(ctx) {
  ctx.render(html`<div class="page">${pageHead({ title: 'Quase pronto', sub: 'Confirme seu nome e aceite os termos para continuar.' })}
    <form class="form" data-form="accept" novalidate>
      ${field({ name: 'name', label: 'Seu nome', value: state.profile?.name || '', autocomplete: 'name' })}
      ${consent({ name: 'ok', text: html`Li e aceito os <a class="textlink" href="/termos" target="_blank" rel="noopener">Termos de uso</a> e a <a class="textlink" href="/privacidade" target="_blank" rel="noopener">Política de privacidade</a>.` })}
      ${errBox()}<div class="act">${submit('Aceitar e continuar')}</div></form></div>`, { title: 'Aceitar os termos' });
  ctx.forms.accept = async (fd, form) => {
    const name = String(fd.get('name') || '').trim();
    if (!name) return fail(new Error('MNR: Escreva seu nome.'), form);
    if (!fd.get('ok')) return fail(new Error('MNR: Para continuar, é preciso aceitar os termos.'), form);
    await acceptTerms(TERMS_VERSION, name);
    await refreshProfile();
    const n = ctx.query.get('next') || '';
    ctx.nav(n.startsWith('/') && !n.startsWith('//') ? n : '/minha-area', { replace: true });
  };
}
