// Estado da sessão (quem está logado) e rascunhos dos formulários.
import { getSession, onAuthChange, signOut as doSignOut } from './services/auth.js';
import { getMyProfile, hasAcceptedTerms, isAdmin } from './services/profile.js';
import { TERMS_VERSION } from './data/catalog.js';

export const state = { ready: false, user: null, profile: null, isAdmin: false, terms: false };
const subs = new Set();
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const notify = () => subs.forEach((f) => f());

export async function refreshProfile() {
  const uid = state.user.id;
  const [profile, terms, admin] = await Promise.all([getMyProfile(uid), hasAcceptedTerms(uid, TERMS_VERSION), isAdmin(uid)]);
  Object.assign(state, { profile, terms, isAdmin: admin });
  notify();
}
export async function setSession(session) {
  if (!session) {
    Object.assign(state, { user: null, profile: null, isAdmin: false, terms: false, ready: true });
    return notify();
  }
  const same = state.user?.id === session.user.id && state.profile;
  state.user = session.user;
  state.ready = true;
  if (!same) await refreshProfile(); else notify();
}
export async function initSession() {
  await setSession(await getSession());
  // Não fazer chamadas ao Supabase DENTRO do callback (pode travar): adiar com setTimeout.
  onAuthChange((event, session) => {
    if (event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN' || event === 'USER_UPDATED') {
      setTimeout(() => setSession(session).catch(console.error), 0);
    }
  });
}
export async function signOut() {
  await doSignOut();
  clearDraft('worker'); clearDraft('job');
  await setSession(null);
}

// ---- Rascunhos: textos ficam no aparelho até concluir; arquivos ficam só na memória ----
export const files = {}; // { workerPhoto, workerAudio, jobAudio }
const key = (k) => 'mnr.draft.' + k;
export function getDraft(k) { try { return JSON.parse(localStorage.getItem(key(k))) || {}; } catch { return {}; } }
export function patchDraft(k, patch) { const d = { ...getDraft(k), ...patch }; try { localStorage.setItem(key(k), JSON.stringify(d)); } catch { /* sem espaço: segue sem rascunho */ } return d; }
export function clearDraft(k) {
  try { localStorage.removeItem(key(k)); } catch { /* ignora */ }
  const own = k === 'worker' ? ['workerPhoto', 'workerAudio'] : ['jobAudio'];
  own.forEach((f) => delete files[f]);
}
