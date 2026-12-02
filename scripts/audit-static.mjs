// Auditoria ESTÁTICA: todo botão (data-act) e formulário (data-form) escrito nas páginas tem um tratador no mesmo arquivo?
// Todo link interno (href="/...") aponta para uma rota registrada em routes.js?
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const dir = 'public/js';
const files = [...readdirSync(join(dir, 'pages')).map((f) => 'pages/' + f), 'ui/components.js', 'ui/recorder.js'];
const routesSrc = readFileSync(join(dir, 'routes.js'), 'utf8');
const routes = [...routesSrc.matchAll(/add\('([^']+)'/g)].map((m) => new RegExp('^' + m[1].replace(/:\w+/g, '[^/]+') + '$'));
const problems = [];
const linkSet = new Map();
for (const f of files.filter((x) => x.startsWith('pages/'))) {
  const src = readFileSync(join(dir, f), 'utf8');
  const handlers = new Set([...src.matchAll(/(?:actions|changes)(?:\.([\w]+)|\['([\w-]+)'\])\s*=/g)].map((m) => m[1] || m[2]));
  const forms = new Set([...src.matchAll(/forms\.(\w+)\s*=/g)].map((m) => m[1]));
  // ações literais e as passadas como act: '...' / grid act
  const acts = new Set([...src.matchAll(/data-act="([\w-]+)"/g)].map((m) => m[1]).concat([...src.matchAll(/act:\s*'([\w-]+)'/g)].map((m) => m[1])).concat([...src.matchAll(/catGrid\('([\w-]+)'\)/g)].map((m) => m[1])));
  for (const a of acts) if (!handlers.has(a) && !['rec-start', 'rec-stop', 'rec-clear', 'retry'].includes(a)) problems.push(`${f}: botão "${a}" sem tratador`);
  for (const m of src.matchAll(/data-form="(\w+)"/g)) if (!forms.has(m[1])) problems.push(`${f}: formulário "${m[1]}" sem envio`);
  for (const m of src.matchAll(/(?:href="|href: '|nav\(')(\/[^"'`?$ ]*)/g)) {
    const p = m[1].replace(/\/$/, '') || '/';
    (linkSet.get(p) || linkSet.set(p, new Set()).get(p)).add(f);
    if (!routes.some((r) => r.test(p))) problems.push(`${f}: link para "${p}" que não é rota`);
  }
}
console.log(`${linkSet.size} destinos internos diferentes verificados em ${files.length} arquivos.`);
if (problems.length) { console.log('PROBLEMAS:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('Auditoria estática: OK (todos os botões têm ação, todos os formulários têm envio, todos os links apontam para rotas existentes).');
