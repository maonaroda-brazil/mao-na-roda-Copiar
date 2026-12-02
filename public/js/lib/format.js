// Funções de formatação: telefone, datas, dinheiro.
import { PAY_LABEL } from '../data/catalog.js';

export const digits = (s) => String(s || '').replace(/\D/g, '');

// "(35) 98888-7777" -> "+5535988887777"; devolve null se não parecer um celular/telefone do Brasil.
export function toE164(input) {
  let n = digits(input);
  if (n.startsWith('55') && (n.length === 12 || n.length === 13)) return '+' + n;
  if (n.length === 10 || n.length === 11) return '+55' + n;
  return null;
}
// "5535988887777" -> "(35) 98888-7777"
export function maskPhone(p) {
  const n = digits(p).replace(/^55/, '');
  if (n.length < 10) return p || '';
  const ddd = n.slice(0, 2), rest = n.slice(2);
  return `(${ddd}) ${rest.slice(0, rest.length - 4)}-${rest.slice(-4)}`;
}
export function waLink(phone, text) {
  return `https://wa.me/${digits(phone)}` + (text ? `?text=${encodeURIComponent(text)}` : '');
}

const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = () => isoDate(new Date());
export function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return isoDate(d); }
export function fmtDate(iso) {
  if (!iso) return '';
  if (iso === todayISO()) return 'Hoje';
  if (iso === addDays(1)) return 'Amanhã';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}
export const fmtTime = (t) => (t ? String(t).slice(0, 5) : '');
export function fmtPeriod(o) {
  const a = o.date || o.period_start, b = o.period_end;
  return a ? fmtDate(a) + (b && b !== a ? ' a ' + fmtDate(b) : '') : 'De imediato';
}
export function parseMoney(s) {
  let t = String(s || '').replace(/[^\d,.-]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}
export function fmtMoney(amount, payType) {
  if (amount == null || amount === '' || payType === 'a_combinar') return 'A combinar';
  const v = Number(amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return `${v} ${(PAY_LABEL[payType] || '').toLowerCase()}`.trim();
}
