// Modelo de texto HTML seguro: tudo que entra é "escapado" automaticamente,
// exceto o que for criado por html`...` ou raw(...).
export class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const rend = (v) => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(rend).join('') : (v == null || v === false || v === true) ? '' : esc(v);
export function html(strings, ...vals) {
  let out = '';
  for (let i = 0; i < strings.length; i++) { out += strings[i]; if (i < vals.length) out += rend(vals[i]); }
  return new Raw(out);
}
