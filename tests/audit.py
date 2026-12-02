"""Auditoria dinâmica: abre cada tela (como visitante, usuário e admin), clica em TODOS os links e botões seguros
e registra para onde cada um leva. Gera docs/MAPA-BOTOES.md. Roda contra a SIMULAÇÃO do Supabase."""
import subprocess, time, json, pathlib, urllib.request, datetime, re, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; URL = 'http://localhost:3100'
SHIM = (ROOT/'tests/mock/shim.js').read_text()
def mock(op, body=None, uid=''):
    r = urllib.request.Request(f'{URL}/__mock/{op}', data=json.dumps(body or {}).encode(), headers={'content-type':'application/json','x-user':uid}); return json.loads(urllib.request.urlopen(r).read())
srv = subprocess.Popen(['node','tests/mock/server.mjs','3100'], cwd=ROOT, stdout=subprocess.DEVNULL); time.sleep(1.3)
def user(email, name, admin=False):
    s = mock('signup', {'email': email, 'password': 'SenhaForte123', 'meta': {'name': name}})['data']['session']; uid = s['user']['id']
    mock('rpc', {'name':'accept_terms','args':{'p_version':'2026-12-01','p_name':name}}, uid)
    mock('query', {'table':'profiles','kind':'update','values':{'phone':'+5535988887777'},'columns':None,'filters':[]}, uid)
    if admin: mock('admin', {'id': uid})
    return uid, s
rows = []; problems = []
SKIP = re.compile(r'Sair|Excluir|Sim,|Confirmar|Publicar oportunidade|Confirmar e salvar|Salvar|Encerrar|Retirar|Bloquear|Suspender|Ocultar|Reativar|Resolver|Aprovar|Pausar|Reativar|Gravar|Parar|Apagar|Tirar')
try:
  with sync_playwright() as pw:
    b = pw.chromium.launch()
    def ctx_for(sess=None):
        c = b.new_context(viewport={'width':390,'height':844})
        c.route('https://esm.sh/**', lambda r: r.fulfill(body=SHIM, content_type='text/javascript')); c.route('https://wa.me/**', lambda r: r.fulfill(body='wa', content_type='text/html')); c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
        if sess: c.add_init_script(f"localStorage.setItem('mnr-test-session', {json.dumps(json.dumps(sess))})")
        return c
    uA, sA = user('maria@exemplo.com', 'Maria Silva')
    uB, sB = user('joao@exemplo.com', 'João Souza'); uD, sD = user('carlos@exemplo.com', 'Carlos Brito', True)
    q = lambda uid, **k: mock('query', {'filters': [], 'columns': 'id', **k}, uid)['data']
    w = q(uA, single='single', table='workers', kind='insert', values={'user_id': uA, 'category': 'Construção e reforma', 'services': ['Pedreiro'], 'city': 'Muzambinho', 'contact_consent': True})
    o = q(uB, single='single', table='opportunities', kind='insert', values={'creator_user_id': uB, 'title': 'Pedreiro', 'type': 'diaria', 'city': 'Muzambinho'})
    mock('query', {'table':'interests','kind':'insert','values':{'opportunity_id':o['id'],'user_id':uA},'columns':None,'filters':[]}, uA)
    mock('query', {'table':'reports','kind':'insert','values':{'reporter_user_id':uA,'target_type':'opportunity','target_id':o['id'],'reason':'Golpe'},'columns':None,'filters':[]}, uA)
    pages = {'visitante': (None, ['/', '/quero-trabalhar', '/trabalhadores', f"/trabalhadores/{w['id']}", '/procurar-trabalho', '/oportunidades', f"/oportunidades/{o['id']}", '/quero-contratar', '/quero-contratar/publicar', '/entrar', '/cadastrar', '/esqueci-senha', '/nova-senha', '/termos', '/privacidade', '/conta-excluida', '/pagina-que-nao-existe']),
             'usuário (trabalhador)': (sA, ['/minha-area', '/minha-area/dados', '/minha-area/senha', '/minha-area/trabalhador', '/minha-area/disponibilidade', '/minha-area/interesses', '/minha-area/excluir', '/quero-trabalhar/servicos', f"/denunciar/opportunity/{o['id']}"]),
             'usuário (contratante)': (sB, ['/minha-area', '/minha-area/oportunidades', f"/minha-area/oportunidades/{o['id']}"]),
             'administrador': (sD, ['/admin', '/admin/usuarios', f"/admin/usuarios/{uA}", '/admin/trabalhadores', '/admin/oportunidades', '/admin/denuncias', '/admin/historico'])}
    for who, (sess, urls) in pages.items():
        c = ctx_for(sess); pg = c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
        def open_(u):
            pg.goto(URL + '/termos'); pg.evaluate("Object.keys(localStorage).filter(k=>k!=='mnr-test-session').forEach(k=>localStorage.removeItem(k))")
            pg.goto(URL + u); pg.wait_for_selector('body[data-ready]', timeout=8000); pg.wait_for_timeout(300)
        for u in urls:
            open_(u); here = pg.evaluate('location.pathname'); items = pg.evaluate("""() => [...document.querySelectorAll('#conteudo a[href], #conteudo button, header a[href], footer a[href]')].map((e,i)=>({e,i})).filter(({e})=>e.offsetParent!==null).map(({e,i})=>({i, tag:e.tagName, label:(e.innerText||e.getAttribute('aria-label')||'').trim().replace(/\\s+/g,' ').slice(0,60), href:e.getAttribute('href'), act:e.dataset.act||'', type:e.type||''}))""")
            seen = set()
            for it in items:
                key = (it['tag'], it['label'], it['href'], it['act'])
                if key in seen or it['type'] == 'submit' or it['label'] == '': continue
                seen.add(key)
                if it['tag'] == 'A' and (it['href'] or '').startswith(('http', 'tel', 'mailto')): rows.append((who, u, it['label'], 'link externo', it['href'])); continue
                if it['tag'] == 'BUTTON' and SKIP.search(it['label']): rows.append((who, u, it['label'], 'botão de ação (testado nos 15 testes, não clicado aqui)', '—')); continue
                open_(u)
                n0 = len(errs)
                try:
                    cand = pg.locator('#conteudo a[href], #conteudo button, header a[href], footer a[href]').nth(it['i'])
                    cand.click(timeout=3000); pg.wait_for_timeout(450)
                except Exception as e:
                    rows.append((who, u, it['label'], 'NÃO CLICÁVEL', str(e)[:60])); problems.append((who, u, it['label'], 'não clicável')); continue
                dest = pg.evaluate('location.pathname'); txt = pg.inner_text('#conteudo')[:2000]
                bad = 'Página não encontrada' in txt and u != '/pagina-que-nao-existe'
                new = [e for e in errs[n0:]]
                status = 'OK' if not bad and not new else 'PROBLEMA'
                if status != 'OK': problems.append((who, u, it['label'], bad, new))
                rows.append((who, u, it['label'], status, dest if dest != here else '(mesma tela / ação)'))
        c.close()
    b.close()
finally: srv.terminate()
md = ['# Mapa de botões e links (gerado por tests/audit.py)', '', f'Gerado em {datetime.date.today()}. Ambiente: SIMULAÇÃO do Supabase (não é o Supabase real). Cada linha: quem está olhando, em que tela, o texto do botão/link, resultado e destino.', '', '| Quem | Tela | Botão / link | Resultado | Leva para |', '|---|---|---|---|---|']
md += [f'| {w} | `{u}` | {l} | {s} | `{d}` |' for w, u, l, s, d in rows]
(ROOT/'docs/MAPA-BOTOES.md').write_text('\n'.join(md) + '\n')
ok = sum(1 for r in rows if r[3] == 'OK'); print(f'{len(rows)} itens registrados; {ok} clicados e OK; problemas: {len(problems)}')
for p in problems: print('PROBLEMA', p)
sys.exit(1 if problems else 0)
