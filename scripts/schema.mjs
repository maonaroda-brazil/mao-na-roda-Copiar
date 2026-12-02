// Lê os arquivos SQL das migrações e extrai: tipos (enum), tabelas e colunas, views, funções e buckets.
// Serve para conferir se o JavaScript usa os mesmos nomes que o banco (sem precisar de um PostgreSQL).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const splitTop = (s) => { // separa por vírgula fora de parênteses
  const out = []; let d = 0, cur = '';
  for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
};
const colFlags = (rest) => {
  const dm = rest.match(/\bdefault\s+(.+?)(?:\s+(?:references|unique|check|primary)\b|$)/i);
  return {
    notnull: /\bnot null\b/i.test(rest) || /\bprimary key\b/i.test(rest),
    pk: /\bprimary key\b/i.test(rest),
    unique: /\bunique\b/i.test(rest),
    ref: (rest.match(/references\s+public\.(\w+)/i) || [])[1] || null,
    default: dm ? dm[1].trim() : undefined,
  };
};

export function loadSchema(root) {
  const dir = join(root, 'supabase', 'migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const schema = { enums: {}, tables: {}, views: {}, functions: {}, buckets: {}, files };
  for (const f of files) {
    const sql = readFileSync(join(dir, f), 'utf8').split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
    for (const m of sql.matchAll(/create type public\.(\w+)\s+as\s+enum \(([^)]*)\)/gi))
      schema.enums[m[1]] = [...m[2].matchAll(/'([^']*)'/g)].map((x) => x[1]);
    for (const m of sql.matchAll(/alter type public\.(\w+)\s+add value if not exists '([^']+)'/gi)) (schema.enums[m[1]] ||= []).push(m[2]);
    for (const m of sql.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/gi)) {
      const t = { cols: {}, uniques: [] };
      for (const line of splitTop(m[2])) {
        const l = line.replace(/\s+/g, ' ').trim();
        if (/^unique\s*\(/i.test(l)) { t.uniques.push(l.match(/\(([^)]*)\)/)[1].split(',').map((x) => x.trim())); continue; }
        if (/^(constraint|primary|foreign|check)\b/i.test(l)) continue;
        const [, name, type, rest = ''] = l.match(/^(\w+)\s+([\w.\[\]]+(?:\s*\([^)]*\))?)\s*(.*)$/) || [];
        if (name) t.cols[name] = { type: type.replace(/^public\./, ''), ...colFlags(rest) };
      }
      schema.tables[m[1]] = t;
    }
    for (const m of sql.matchAll(/alter table public\.(\w+) add column (\w+)\s+([\w.]+)([^;]*);/gi))
      schema.tables[m[1]].cols[m[2]] = { type: m[3].replace(/^public\./, ''), ...colFlags(m[4]) };
    for (const m of sql.matchAll(/alter table public\.(\w+) drop constraint (\w+?)_(\w+)_key/gi)) if (schema.tables[m[1]]?.cols[m[3]]) schema.tables[m[1]].cols[m[3]].unique = false;
    for (const m of sql.matchAll(/create unique index \w+ on public\.(\w+) \((\w+)\)/gi)) if (schema.tables[m[1]]?.cols[m[2]]) schema.tables[m[1]].cols[m[2]].unique = true;
    for (const m of sql.matchAll(/drop view public\.(\w+);/gi)) delete schema.views[m[1]];
    for (const m of sql.matchAll(/create (?:or replace )?view public\.(\w+)[^]*?as\s+select([\s\S]*?)\n\s*from\b/gi)) {
      schema.views[m[1]] = splitTop(m[2]).map((it) => {
        const a = it.match(/\bas\s+(\w+)\s*$/i); if (a) return a[1];
        return it.trim().split('.').pop().trim();
      });
    }
    for (const m of sql.matchAll(/create or replace function public\.(\w+)\(([^)]*)\)\s*returns\s+(table\s*\([\s\S]*?\)|[\w.]+)/gi))
      schema.functions[m[1]] = { params: splitTop(m[2]).map((p) => p.trim().split(/\s+/)[0]).filter(Boolean), returns: m[3].replace(/\s+/g, ' ') };
    for (const m of sql.matchAll(/\('([\w-]+)',\s*'[\w-]+',\s*(true|false),\s*(\d+),\s*array\[([^\]]*)\]\)/gi))
      schema.buckets[m[1]] = { public: m[2] === 'true', limit: Number(m[3]), mimes: [...m[4].matchAll(/'([^']*)'/g)].map((x) => x[1]) };
  }
  return schema;
}
