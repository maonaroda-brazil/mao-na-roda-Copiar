// Verificação ESTÁTICA do "contrato" entre o código do site (JavaScript) e o banco (SQL):
// tabelas, views, colunas, funções (RPC) e nomes de parâmetros usados nos serviços precisam existir nos arquivos SQL.
// Uso: node scripts/check-contract.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadSchema } from './schema.mjs';

const root = process.cwd();
const S = loadSchema(root);
const rel = (n) => S.tables[n] ? Object.keys(S.tables[n].cols) : S.views[n] || null;
const problems = [], notes = [];
const svcDir = join(root, 'public/js/services');

for (const f of readdirSync(svcDir).filter((x) => x.endsWith('.js') && x !== 'client.js' && x !== 'auth.js')) {
  const src = readFileSync(join(svcDir, f), 'utf8');
  const rels = [...src.matchAll(/\.from\('(\w+)'\)/g)].map((m) => m[1]);
  const universe = new Set();
  for (const r of new Set(rels)) {
    const cols = rel(r);
    if (!cols) { problems.push(`${f}: tabela/view "${r}" não existe no SQL`); continue; }
    cols.forEach((c) => universe.add(c));
  }
  // colunas citadas em filtros/ordem
  for (const m of src.matchAll(/\.(?:eq|neq|in|contains|gte|lte|ilike|order)\('(\w+)'/g))
    if (rels.length && !universe.has(m[1])) problems.push(`${f}: coluna "${m[1]}" (filtro/ordem) não existe em ${[...new Set(rels)].join(', ')}`);
  // listas de colunas em constantes (PUB, COLS...) e em .select('a,b')
  const lists = [...src.matchAll(/const\s+\w+\s*=\s*'([\w,]+)'/g)].map((m) => m[1]).concat([...src.matchAll(/\.select\('([\w,]+)'\)/g)].map((m) => m[1]));
  for (const l of lists) for (const c of l.split(',')) if (rels.length && !universe.has(c)) problems.push(`${f}: coluna "${c}" (select) não existe em ${[...new Set(rels)].join(', ')}`);
  // funções (rpc) e nomes dos parâmetros
  for (const m of src.matchAll(/\.rpc\('(\w+)'(?:,\s*\{([^}]*)\})?/g)) {
    const fn = S.functions[m[1]];
    if (!fn) { problems.push(`${f}: função "${m[1]}" não existe no SQL`); continue; }
    const given = [...(m[2] || '').matchAll(/(\w+)\s*:/g)].map((x) => x[1]);
    for (const g of given) if (!fn.params.includes(g)) problems.push(`${f}: função ${m[1]} não tem o parâmetro "${g}" (tem: ${fn.params.join(', ') || 'nenhum'})`);
    for (const p of fn.params) if (!given.includes(p)) problems.push(`${f}: função ${m[1]} exige o parâmetro "${p}"`);
  }
  // buckets
  for (const m of src.matchAll(/BUCKETS\s*=\s*\[([^\]]*)\]/g)) for (const b of [...m[1].matchAll(/'([\w-]+)'/g)].map((x) => x[1])) if (!S.buckets[b]) problems.push(`${f}: bucket "${b}" não existe no SQL`);
}
// buckets usados nas páginas
for (const f of readdirSync(join(root, 'public/js/pages'))) {
  const src = readFileSync(join(root, 'public/js/pages', f), 'utf8');
  for (const m of src.matchAll(/(?:uploadFile|removeByUrl)\('([\w-]+)'/g)) if (!S.buckets[m[1]]) problems.push(`pages/${f}: bucket "${m[1]}" não existe no SQL`);
  for (const m of src.matchAll(/\.rpc\(/g)) problems.push(`pages/${f}: chamada direta ao banco nas páginas (use os serviços)`);
  for (const m of src.matchAll(/\bsb\./g)) problems.push(`pages/${f}: uso direto do cliente Supabase nas páginas (use os serviços)`);
}
// valores de enum usados no catálogo
const cat = readFileSync(join(root, 'public/js/data/catalog.js'), 'utf8');
const enumChecks = [['AVAILABILITY', 'availability_kind'], ['PAY_TYPES', 'pay_type']];
for (const [name, en] of enumChecks) {
  const block = cat.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\];`))[1];
  for (const v of [...block.matchAll(/\['(\w+)'/g)].map((m) => m[1])) if (!S.enums[en].includes(v)) problems.push(`catalog.js: ${name} usa "${v}", que não existe no enum ${en} (${S.enums[en].join(', ')})`);
}
const oppBlock = cat.match(/export const OPP_TYPES = \[([\s\S]*?)\n\];/)[1];
for (const v of [...oppBlock.matchAll(/value: '(\w+)'/g)].map((m) => m[1])) if (!S.enums.opp_type.includes(v)) problems.push(`catalog.js: OPP_TYPES usa "${v}", que não existe no enum opp_type`);

notes.push(`${Object.keys(S.tables).length} tabelas, ${Object.keys(S.views).length} views, ${Object.keys(S.functions).length} funções, ${Object.keys(S.buckets).length} buckets lidos de ${S.files.join(', ')}`);
console.log(notes.join('\n'));
if (problems.length) { console.log('\nINCOMPATIBILIDADES:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('Contrato JavaScript <-> SQL: OK (nenhuma incompatibilidade encontrada).');
