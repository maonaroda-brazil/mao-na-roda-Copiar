// Servidor de teste: serve o site (pasta public) e simula o Supabase em /__mock/*. Uso: node tests/mock/server.mjs [porta]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { Engine } from './engine.mjs';

export function startServer(port = 3100) {
  const root = join(process.cwd(), 'public'), db = new Engine();
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
  const server = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'); const send = (code, body, type = 'application/json') => res.writeHead(code, { 'content-type': type }).end((typeof body === 'string' || Buffer.isBuffer(body)) ? body : JSON.stringify(body));
    if (u.pathname.startsWith('/__mock/')) {
      let raw = ''; for await (const c of req) raw += c; const b = raw ? JSON.parse(raw) : {}; const uid = req.headers['x-user'] || null; const op = u.pathname.slice(8);
      if (uid && !db.prof(uid) && op !== 'reset') return send(200, { data: null, error: { message: 'JWT inválido (usuário não existe mais)', code: 'PGRST301' } });
      const map = { signup: () => db.signUp(b.email, b.password, b.meta), signin: () => db.signIn(b.email, b.password), setpw: () => db.setPassword(uid, b.password), pwreset: () => db.requestReset(b.email), resets: () => ({ list: db.resets || [] }), query: () => db.query(b, uid), rpc: () => db.rpc(b.name, b.args, uid),
        upload: () => db.upload(b.bucket, b.path, b.type, b.size, uid), remove: () => db.removeFiles(b.bucket, b.paths, uid), list: () => db.listFiles(b.bucket, b.folder, uid),
        reset: () => { db.reset(); return { ok: 1 }; }, admin: () => db.makeAdmin(b.id), dump: () => ({ t: db.t, files: [...db.files.keys()] }) };
      return send(200, map[op] ? map[op]() : { error: { message: 'op?' } });
    }
    if (u.pathname === '/js/config.js') return send(200, "window.MNR_CONFIG={SUPABASE_URL:'https://mock.supabase.test',SUPABASE_ANON_KEY:'anon-test-key'};", 'text/javascript');
    if (u.pathname.startsWith('/storage/v1/object/public/')) return send(200, 'x', 'audio/webm');
    const path = normalize(decodeURIComponent(u.pathname)).replace(/^(\.\.[/\\])+/, ''); const file = join(root, path);
    try { send(200, await readFile(file), types[extname(file)] || 'application/octet-stream'); }
    catch { send(200, await readFile(join(root, 'index.html')), types['.html']); }
  });
  return new Promise((r) => server.listen(port, () => r({ server, db, port })));
}
if (process.argv[1].endsWith('server.mjs')) startServer(Number(process.argv[2]) || 3100).then(({ port }) => console.log('mock em http://localhost:' + port));
