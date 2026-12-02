// Substitui "@supabase/supabase-js" nos testes: mesma interface usada pelo site, mas conversa com o servidor de simulação.
export function createClient(url, key) {
  const KEY = 'mnr-test-session', listeners = [];
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const call = async (path, body) => {
    const s = load();
    const r = await fetch('/__mock/' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-user': s?.user?.id || '' }, body: JSON.stringify(body) });
    return r.json();
  };
  const emit = (ev, s) => listeners.forEach((l) => l(ev, s));
  class QB {
    constructor(table) { this.q = { table, filters: [], kind: 'select', columns: '*' }; }
    select(c = '*') { this.q.columns = c; if (this.q.kind !== 'select') this.q.ret = true; return this; }
    insert(v) { this.q.kind = 'insert'; this.q.values = v; this.q.columns = null; return this; }
    update(v) { this.q.kind = 'update'; this.q.values = v; this.q.columns = null; return this; }
    delete() { this.q.kind = 'delete'; this.q.columns = null; return this; }
    eq(col, val) { this.q.filters.push({ op: 'eq', col, val }); return this; }
    neq(col, val) { this.q.filters.push({ op: 'neq', col, val }); return this; }
    in(col, val) { this.q.filters.push({ op: 'in', col, val }); return this; }
    contains(col, val) { this.q.filters.push({ op: 'contains', col, val }); return this; }
    ilike(col, val) { this.q.filters.push({ op: 'ilike', col, val }); return this; }
    gte(col, val) { this.q.filters.push({ op: 'gte', col, val }); return this; }
    lte(col, val) { this.q.filters.push({ op: 'lte', col, val }); return this; }
    order(col, o = {}) { this.q.order = { col, asc: o.ascending !== false }; return this; }
    limit(n) { this.q.limit = n; return this; }
    single() { this.q.single = 'single'; return this; }
    maybeSingle() { this.q.single = 'maybe'; return this; }
    then(res, rej) { return call('query', this.q).then(res, rej); }
  }
  const auth = {
    async signUp({ email, password, options }) {
      const r = await call('signup', { email, password, meta: options?.data || {} });
      if (!r.error && r.data.session) { localStorage.setItem(KEY, JSON.stringify(r.data.session)); emit('SIGNED_IN', r.data.session); }
      return r;
    },
    async signInWithPassword({ email, password }) {
      const r = await call('signin', { email, password });
      if (!r.error) { localStorage.setItem(KEY, JSON.stringify(r.data.session)); emit('SIGNED_IN', r.data.session); }
      return r;
    },
    async resetPasswordForEmail(email) { return call('pwreset', { email }); },
    async updateUser({ password }) { return call('setpw', { password }); },
    async getSession() { return { data: { session: load() }, error: null }; },
    onAuthStateChange(cb) { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } }; },
    async signOut() { localStorage.removeItem(KEY); emit('SIGNED_OUT', null); return { error: null }; },
  };
  const storage = { from: (bucket) => ({
    async upload(path, blob, opts) { return call('upload', { bucket, path, type: opts?.contentType || blob.type, size: blob.size }); },
    getPublicUrl(path) { return { data: { publicUrl: `${location.origin}/storage/v1/object/public/${bucket}/${path}` } }; },
    async remove(paths) { return call('remove', { bucket, paths }); },
    async list(folder) { return call('list', { bucket, folder }); },
  }) };
  return { auth, storage, from: (t) => new QB(t), rpc: (name, args) => call('rpc', { name, args: args || {} }) };
}
