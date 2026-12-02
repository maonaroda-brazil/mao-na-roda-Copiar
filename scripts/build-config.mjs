// Gera public/js/config.js a partir das variáveis de ambiente (usado pela Vercel e no seu computador).
// Só a chave PÚBLICA (anon) entra aqui. NUNCA use a chave service_role.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

// Leitura simples do arquivo .env (opcional, para uso local).
const env = { ...process.env };
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const url = env.SUPABASE_URL || '';
const key = env.SUPABASE_ANON_KEY || '';
if (/service_role/i.test(key) || (key.split('.')[1] && Buffer.from(key.split('.')[1], 'base64').toString().includes('service_role'))) {
  console.error('ERRO: essa chave parece ser a service_role (secreta). Use a chave "anon / public".');
  process.exit(1);
}
if (!url || !key) console.warn('AVISO: SUPABASE_URL ou SUPABASE_ANON_KEY não definidos. O site vai mostrar "Falta configurar".');
writeFileSync('public/js/config.js',
  `// GERADO por scripts/build-config.mjs. Somente chave pública.\nwindow.MNR_CONFIG = ${JSON.stringify({ SUPABASE_URL: url, SUPABASE_ANON_KEY: key })};\n`);
console.log('config.js gerado.');
