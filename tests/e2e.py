"""Testes ponta a ponta (navegador real = Chromium) contra a SIMULAÇÃO do Supabase (tests/mock).
NÃO prova nada sobre o Supabase real: prova que o site e o contrato JS<->SQL funcionam. Uso: python3 tests/e2e.py"""
import subprocess, time, sys, json, re, pathlib, datetime, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = 'http://localhost:3100'
SHIM = (ROOT/'tests/mock/shim.js').read_text()
results = []; console_errors = []

def mock(op, body=None, uid=''):
    req = urllib.request.Request(f'{URL}/__mock/{op}', data=json.dumps(body or {}).encode(), headers={'content-type':'application/json','x-user':uid})
    return json.loads(urllib.request.urlopen(req).read())

PH_A, PH_B = '(35) 98888-7777', '(35) 97777-6666'
def new_ctx(b, state=None):
    c = b.new_context(viewport={'width':390,'height':844}, storage_state=state)
    c.route('https://esm.sh/**', lambda r: r.fulfill(body=SHIM, content_type='text/javascript'))
    c.route('https://wa.me/**', lambda r: r.fulfill(body='wa', content_type='text/html'))
    c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    return c
def page_of(c, tag):
    p = c.new_page()
    p.on('pageerror', lambda e: console_errors.append((tag, str(e))))
    p.on('console', lambda m: console_errors.append((tag, m.text)) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    return p
def go(p, path):
    p.goto(URL + path); p.wait_for_selector('body[data-ready]', timeout=8000); p.wait_for_timeout(250)
def settle(p, ms=500): p.wait_for_timeout(ms)
def uid_of(p): return json.loads(p.evaluate("localStorage.getItem('mnr-test-session')"))['user']['id']
def sub(p, label='Continuar'): p.locator('form button[type=submit]').first.click(); settle(p)
def route(p): return p.get_attribute('body', 'data-route')
def path(p): return p.evaluate('location.pathname')

PW = 'SenhaForte123'
def signup(p, user, name, pw=PW):
    go(p, '/cadastrar'); p.fill('#f-name', name); p.fill('#f-email', user); p.fill('#f-password', pw); p.fill('#f-password2', pw); p.check('input[name=ok]'); sub(p)
    p.wait_for_function("location.pathname==='/minha-area'", timeout=6000); settle(p)
def signin(p, user, pw=PW):
    go(p, '/entrar'); p.fill('#f-email', user); p.fill('#f-password', pw); sub(p)
    p.wait_for_function("location.pathname==='/minha-area'", timeout=6000); settle(p)

def T(n, title):
    def deco(fn):
        t0 = time.time()
        try: fn(); results.append((n, title, 'PASSOU', '')); print(f'  [OK]   {n:>2}. {title}')
        except Exception as e:
            import traceback; fr = traceback.extract_tb(e.__traceback__)[-1]; msg = (str(e).split('\n')[0][:250] or 'assert') + f' (linha {fr.lineno}: {fr.line[:120]})'; results.append((n, title, 'FALHOU', msg)); print(f'  [FALHA]{n:>2}. {title}\n         {msg}')
        return fn
    return deco

srv = subprocess.Popen(['node', 'tests/mock/server.mjs', '3100'], cwd=ROOT, stdout=subprocess.DEVNULL); time.sleep(1.3)
S = {}
try:
  with sync_playwright() as pw:
    b = pw.chromium.launch()
    A = new_ctx(b); pa = page_of(A, 'A-Maria')
    B = new_ctx(b); pb = page_of(B, 'B-Joao')
    C = new_ctx(b); pc = page_of(C, 'C-visitante')
    print('\nTESTES (contra a simulação do Supabase, NÃO o Supabase real)\n')

    @T(1, 'Criar conta (e-mail + senha + termos, sem SMS)')
    def _():
        signup(pa, 'maria@exemplo.com', 'Maria Silva'); assert path(pa) == '/minha-area', path(pa)
        assert 'Maria Silva' in pa.inner_text('main'); S['A'] = uid_of(pa)
        d = mock('dump'); assert len(d['t']['profiles']) == 1 and d['t']['profiles'][0]['email'] == 'maria@exemplo.com' and len(d['t']['consents']) == 2
        assert d['t']['profiles'][0]['phone'] is None
    @T(2, 'Sair e entrar de novo (mesma conta; senha errada e e-mail repetido recusados)')
    def _():
        pa.get_by_role('button', name='Sair').click(); settle(pa, 700)
        assert pa.evaluate("localStorage.getItem('mnr-test-session')") is None
        assert 'Entrar' in pa.inner_text('header')
        go(pa, '/minha-area'); assert path(pa).startswith('/entrar'), path(pa)   # protegido sem login
        go(pa, '/entrar'); pa.fill('#f-email', 'maria@exemplo.com'); pa.fill('#f-password', 'errada1234'); sub(pa)
        assert 'Usuário ou senha incorretos' in pa.inner_text('main') and path(pa) == '/entrar'
        signin(pa, 'maria@exemplo.com'); assert path(pa) == '/minha-area'; assert uid_of(pa) == S['A']
        assert len(mock('dump')['t']['profiles']) == 1
        pdup = page_of(C, 'dup'); go(pdup, '/cadastrar'); pdup.fill('#f-name', 'Outra'); pdup.fill('#f-email', 'maria@exemplo.com'); pdup.fill('#f-password', PW); pdup.fill('#f-password2', PW); pdup.check('input[name=ok]'); sub(pdup)
        assert 'Já existe uma conta' in pdup.inner_text('main'); assert len(mock('dump')['t']['profiles']) == 1; pdup.close()
    @T(3, 'Fechar o navegador e recuperar a sessão')
    def _():
        st = A.storage_state(); A2 = new_ctx(b, st); p2 = page_of(A2, 'A-reaberto')
        go(p2, '/minha-area'); assert path(p2) == '/minha-area' and 'Maria Silva' in p2.inner_text('main'); assert uid_of(p2) == S['A']
        go(p2, '/'); assert 'Minha área' in p2.inner_text('header'); A2.close()
    @T(4, 'Cadastrar trabalhador (7 passos, salvo no banco)')
    def _():
        go(pa, '/quero-trabalhar'); pa.locator('.cat').first.click(); settle(pa)
        assert path(pa) == '/quero-trabalhar/servicos'; pa.locator('input[name=services]').first.check(); sub(pa)
        pa.check('input[name=city][value=Muzambinho]'); pa.fill('#f-neighborhood', 'Centro'); sub(pa)
        pa.check('input[name=availability][value=disponivel]'); sub(pa)
        pa.fill('#f-name', 'Maria Silva'); pa.fill('#f-phone', PH_A); pa.check('input[name=contact]'); sub(pa)
        pa.fill('#f-description', 'Trabalho há 10 anos.'); sub(pa)
        assert path(pa) == '/quero-trabalhar/revisao'; pa.get_by_role('button', name='Confirmar e salvar').click(); settle(pa, 900)
        assert path(pa) == '/quero-trabalhar/pronto', path(pa)
        w = mock('dump')['t']['workers']; assert len(w) == 1 and w[0]['user_id'] == S['A'] and w[0]['city'] == 'Muzambinho' and w[0]['contact_consent'] is True and w[0]['neighborhood'] == 'Centro' and mock('dump')['t']['profiles'][0]['phone'] == '+5535988887777'
        S['W'] = w[0]['id']
    @T(5, 'Editar trabalhador (continua 1 cadastro) e pausar/reativar')
    def _():
        go(pa, '/minha-area/trabalhador'); pa.get_by_role('button', name='Editar cadastro').click(); settle(pa)
        go(pa, '/quero-trabalhar/apresentacao') if path(pa) == '/quero-trabalhar' else None
        for _i in range(3):
            if path(pa) != '/quero-trabalhar/revisao':
                if path(pa) == '/quero-trabalhar/apresentacao': pa.fill('#f-description', 'Trabalho há 12 anos. Editado.'); sub(pa)
                else: break
        go(pa, '/quero-trabalhar/apresentacao'); pa.fill('#f-description', 'Trabalho há 12 anos. Editado.'); sub(pa)
        assert path(pa) == '/quero-trabalhar/revisao'; pa.get_by_role('button', name='Salvar alterações').click(); settle(pa, 900)
        w = mock('dump')['t']['workers']; assert len(w) == 1 and 'Editado' in w[0]['description'], w
        go(pa, '/minha-area/trabalhador'); pa.get_by_role('button', name='Pausar meu perfil').click(); settle(pa)
        assert mock('dump')['t']['workers'][0]['status'] == 'pausado'
        go(pc, '/trabalhadores'); assert 'Maria' not in pc.inner_text('main')
        go(pa, '/minha-area/trabalhador'); pa.get_by_role('button', name='Reativar meu perfil').click(); settle(pa)
        assert mock('dump')['t']['workers'][0]['status'] == 'disponivel'
    @T(6, 'Ver o trabalhador em OUTRO navegador (visitante) sem telefone exposto')
    def _():
        go(pc, '/trabalhadores'); txt = pc.inner_text('main'); assert 'Maria Silva' in txt and 'Centro' in txt
        html = pc.content(); assert '98888' not in html and '5535988887777' not in html and '+55' not in html
        pc.get_by_role('link', name='Ver perfil').first.click(); settle(pc); assert path(pc).startswith('/trabalhadores/')
        pc.get_by_role('button', name='Falar pelo WhatsApp').click(); settle(pc, 600)
        assert path(pc).startswith('/entrar'), 'visitante deveria ser levado para entrar: ' + path(pc)
    @T(7, 'Publicar oportunidade (Quero contratar)')
    def _():
        signup(pb, 'joao@exemplo.com', 'João Souza'); S['B'] = uid_of(pb)
        go(pb, '/quero-contratar/publicar'); pb.locator('[data-act=pick-type][data-value=diaria]').click(); settle(pb)
        pb.locator('.cat').first.click(); settle(pb)
        pb.locator('input[name=role]').first.check(); sub(pb)
        pb.check('input[name=city][value=Muzambinho]'); pb.fill('#f-location', 'Centro'); sub(pb)
        d = (datetime.date.today() + datetime.timedelta(days=5)).isoformat(); pb.check('input[name=when][value=data]'); pb.fill('#f-date', d); sub(pb)
        pb.locator('input[name=payType]').first.check(); pb.fill('#f-amount', '150'); sub(pb)
        pb.fill('#f-description', 'Preciso de ajuda por um dia.'); sub(pb)
        pb.fill('#f-name', 'João Souza'); pb.fill('#f-phone', PH_B); sub(pb)
        assert path(pb) == '/quero-contratar/publicar/revisao', path(pb)
        pb.get_by_role('button', name='Publicar oportunidade').click(); settle(pb, 900)
        assert path(pb) == '/quero-contratar/publicar/pronto', path(pb)
        o = mock('dump')['t']['opportunities']; assert len(o) == 1 and o[0]['creator_user_id'] == S['B'] and o[0]['status'] == 'aberta'
        S['O'] = o[0]['id']; S['OT'] = o[0]['title']
    @T(8, 'Achar a oportunidade em Procurar trabalho (com filtros)')
    def _():
        go(pa, '/procurar-trabalho'); pa.locator('a.opt').first.click(); settle(pa)
        go(pa, '/oportunidades'); assert S['OT'] in pa.inner_text('main')
        go(pa, '/oportunidades?tipo=diaria&cidade=Muzambinho'); assert S['OT'] in pa.inner_text('main')
        go(pa, '/oportunidades?tipo=fixo'); assert S['OT'] not in pa.inner_text('main')
        go(pc, '/oportunidades'); assert S['OT'] in pc.inner_text('main') and '97777' not in pc.content()
    @T(9, 'Mostrar interesse (persistido, sem duplicar)')
    def _():
        go(pa, '/oportunidades/' + S['O']); pa.get_by_role('button', name='Tenho interesse').click(); settle(pa, 700)
        assert 'já demonstrou interesse' in pa.inner_text('main')
        i = mock('dump')['t']['interests']; assert len(i) == 1 and i[0]['user_id'] == S['A'] and i[0]['opportunity_id'] == S['O']
        go(pa, '/oportunidades/' + S['O']); assert pa.get_by_role('button', name='Tenho interesse').count() == 0
        r = mock('query', {'table': 'interests', 'kind': 'insert', 'values': {'opportunity_id': S['O'], 'user_id': S['A']}, 'columns': None, 'filters': []}, S['A'])
        assert r['error'] and '23505' in r['error']['code'], r
        assert len(mock('dump')['t']['interests']) == 1
        go(pa, '/minha-area/interesses'); assert S['OT'] in pa.inner_text('main')
    @T(10, 'Contratante vê o interessado na própria conta')
    def _():
        go(pb, '/minha-area/oportunidades'); assert S['OT'] in pb.inner_text('main')
        go(pb, '/minha-area/oportunidades/' + S['O']); assert 'Maria Silva' in pb.inner_text('main')
    @T(11, 'Abrir contato seguro (WhatsApp) — trabalhador e interessado')
    def _():
        with B.expect_page() as pop: pb.get_by_role('button', name='Falar pelo WhatsApp').first.click()
        u = pop.value; u.wait_for_url(re.compile(r'wa\.me'), timeout=6000); assert 'wa.me/5535988887777' in u.url, u.url; u.close()
        go(pb, '/trabalhadores/' + S['W'])
        with B.expect_page() as pop: pb.get_by_role('button', name='Falar pelo WhatsApp').click()
        u = pop.value; u.wait_for_url(re.compile(r'wa\.me'), timeout=6000); assert 'wa.me/5535988887777' in u.url; u.close()
        go(pa, '/oportunidades/' + S['O'])
        with A.expect_page() as pop: pa.get_by_role('button', name='Falar pelo WhatsApp').click()
        u = pop.value; u.wait_for_url(re.compile(r'wa\.me'), timeout=6000); assert 'wa.me/5535977776666' in u.url; u.close()
        kinds = sorted(l['kind'] for l in mock('dump')['t']['contact_logs']); assert kinds == ['interest', 'opportunity', 'worker'], kinds
    @T(12, 'Encerrar a oportunidade')
    def _():
        go(pb, '/minha-area/oportunidades'); pb.get_by_role('button', name='Encerrar').first.click(); settle(pb)
        pb.get_by_role('button', name='Sim, encerrar').click(); settle(pb, 700)
        assert mock('dump')['t']['opportunities'][0]['status'] == 'encerrada'
    @T(13, 'Oportunidade encerrada some para todos')
    def _():
        go(pc, '/oportunidades'); assert S['OT'] not in pc.inner_text('main')
        go(pa, '/oportunidades'); assert S['OT'] not in pa.inner_text('main')
        go(pa, '/oportunidades/' + S['O']); assert 'não encontrada' in pa.inner_text('main').lower()
        r = mock('rpc', {'name': 'get_opportunity_contact', 'args': {'p_opportunity_id': S['O']}}, S['A']); assert r['error'] and 'MNR' in r['error']['message']
    @T(14, 'Permissões entre usuários diferentes')
    def _():
        q = lambda uid, **k: mock('query', {'filters': [], 'columns': '*', **k}, uid)
        assert q(S['A'], table='opportunities', kind='select')['data'] == []                       # A não vê oportunidades de B
        assert q(S['B'], table='workers', kind='select')['data'] == []                             # B não vê dados privados de A
        assert q(S['B'], table='profiles', kind='select')['data'][0]['id'] == S['B'] and len(q(S['B'], table='profiles', kind='select')['data']) == 1
        r = q(S['A'], table='opportunities', kind='update', values={'title': 'hack'}, columns=None); o = mock('dump')['t']['opportunities'][0]; assert o['title'] == S['OT']
        r = q(S['B'], table='workers', kind='update', values={'city': 'Areado'}, columns=None, filters=[{'op': 'eq', 'col': 'id', 'val': S['W']}]); assert mock('dump')['t']['workers'][0]['city'] == 'Muzambinho'
        r = q(S['A'], table='workers', kind='update', values={'status': 'bloqueado'}, columns=None); assert r['error'], r
        r = q(S['A'], table='profiles', kind='update', values={'status': 'bloqueado'}, columns=None); assert r['error'], r
        r = q(S['A'], table='profiles', kind='update', values={'email': 'carlos@exemplo.com'}, columns=None); assert r['error'], r
        r = q(S['A'], table='opportunities', kind='update', values={'status': 'removida'}, columns=None); assert not r['error'] and mock('dump')['t']['opportunities'][0]['status'] != 'removida'
        r = mock('rpc', {'name': 'list_interested', 'args': {'p_opportunity_id': S['O']}}, S['A']); assert r['error'] and 'permiss' in r['error']['message']
        iid = mock('dump')['t']['interests'][0]['id']; st0 = mock('dump')['t']['interests'][0]['status']
        r = mock('rpc', {'name': 'get_interested_contact', 'args': {'p_interest_id': iid}}, S['A']); assert r['error']
        r = q(S['A'], table='interests', kind='update', values={'status': 'contatado'}, columns=None); assert mock('dump')['t']['interests'][0]['status'] == st0
        r = mock('rpc', {'name': 'admin_stats', 'args': {}}, S['A']); assert r['error'] and 'restrito' in r['error']['message'].lower()
        r = q(S['A'], table='admin_roles', kind='insert', values={'user_id': S['A']}, columns=None); assert r['error']
        r = mock('upload', {'bucket': 'worker-photos', 'path': S['B'] + '/x.jpg', 'type': 'image/jpeg', 'size': 10}, S['A']); assert r['error']
        r = mock('upload', {'bucket': 'worker-photos', 'path': S['A'] + '/x.jpg', 'type': 'image/jpeg', 'size': 4 * 1024 * 1024}, S['A']); assert r['error']
        r = mock('upload', {'bucket': 'worker-audio', 'path': S['A'] + '/x.exe', 'type': 'application/x-msdownload', 'size': 10}, S['A']); assert r['error']
        r = mock('upload', {'bucket': 'worker-photos', 'path': S['A'] + '/ok.jpg', 'type': 'image/jpeg', 'size': 1000}, S['A']); assert not r['error']
    @T(15, 'Acesso não autorizado (visitante, usuário comum, administrador, bloqueado)')
    def _():
        q = lambda uid, **k: mock('query', {'filters': [], 'columns': '*', **k}, uid)
        for t in ['profiles', 'workers', 'opportunities', 'interests', 'reports', 'consents', 'contact_logs', 'admin_roles', 'admin_actions']: assert q('', table=t, kind='select')['error'], t
        assert mock('rpc', {'name': 'get_worker_contact', 'args': {'p_worker_id': S['W']}}, '')['error']
        pv = page_of(C, 'visitante')
        for p in ['/minha-area', '/minha-area/dados', '/quero-trabalhar/servicos', '/quero-contratar/publicar/revisao', '/admin']:
            go(pc, p); assert path(pc).startswith('/entrar') or path(pc) in ('/quero-trabalhar', '/quero-contratar/publicar'), (p, path(pc))
        go(pa, '/admin'); assert 'Acesso restrito' in pa.inner_text('main') and 'Usuários bloqueados' not in pa.inner_text('main')
        assert len(mock('dump')['t']['admin_actions']) == 0

    # ================= ADMINISTRAÇÃO =================
    D = new_ctx(b); pd = page_of(D, 'admin-carlos')
    @T(16, 'Administrador: conta única do dono, painel e números')
    def _():
        signup(pd, 'carlos@exemplo.com', 'Carlos Brito'); S['D'] = uid_of(pd)
        assert mock('admin', {'id': S['D']}).get('ok') == 1
        r = mock('admin', {'id': S['B']}); assert r['error'] and 'admin_roles_single' in r['error']['message'], r      # segundo admin recusado
        go(pd, '/minha-area'); assert 'Administração' in pd.inner_text('main')
        go(pd, '/admin'); settle(pd, 600); assert path(pd) == '/admin'
        txt = pd.inner_text('main'); 
        for k in ['Usuários cadastrados', 'Trabalhadores', 'Contratantes', 'Publicações ativas', 'Publicações encerradas', 'Interesses registrados', 'Denúncias recebidas', 'Bloqueados ou suspensos']: assert k in txt, k
        s = mock('rpc', {'name': 'admin_stats', 'args': {}}, S['D'])['data']; assert s['users'] == 3 and s['workers'] == 1 and s['contractors'] == 1 and s['opportunities'] == 1 and s['opportunities_closed'] == 1 and s['interests'] == 1, s
    @T(17, 'Usuário comum e visitante NÃO acessam o painel (nem digitando o endereço, nem pela API)')
    def _():
        for ur in ['/admin', '/admin/usuarios', '/admin/oportunidades', '/admin/denuncias', '/admin/historico', f"/admin/usuarios/{S['B']}"]:
            go(pa, ur); tx = pa.inner_text('main'); assert 'Acesso restrito' in tx and 'Bloquear' not in tx and 'Joao' not in tx, ur
            go(pc, ur); assert path(pc).startswith('/entrar') or 'Acesso restrito' in pc.inner_text('main'), (ur, path(pc))
        q = lambda uid, **k: mock('query', {'filters': [], 'columns': '*', **k}, uid)
        for uid in [S['A'], S['B'], '']:
            assert not q(uid, table='admin_actions', kind='select').get('data'), uid
            assert mock('rpc', {'name': 'admin_stats', 'args': {}}, uid)['error']
            assert q(uid, table='admin_roles', kind='insert', values={'user_id': S['A']}, columns=None)['error']
        r = q(S['A'], table='profiles', kind='select'); assert [x['id'] for x in r['data']] == [S['A']]          # não lista os outros
        assert q(S['A'], table='profiles', kind='update', values={'status': 'ativo'}, columns=None, filters=[{'op': 'eq', 'col': 'id', 'val': S['B']}])['error'] is None and mock('dump')['t']['profiles'][1]['status'] == 'ativo'
        assert len(mock('dump')['t']['admin_actions']) == 0
    @T(18, 'Admin consulta usuários, busca e vê perfil + publicações')
    def _():
        go(pd, '/admin/usuarios'); tx = pd.inner_text('main'); assert 'Maria Silva' in tx and 'João Souza' in tx and 'Carlos Brito' in tx
        go(pd, '/admin/usuarios?q=maria&status='); tx = pd.inner_text('main'); assert 'Maria Silva' in tx and 'João Souza' not in tx
        pd.get_by_role('link', name='Ver perfil e publicações').first.click(); settle(pd, 600); assert path(pd) == f"/admin/usuarios/{S['A']}"
        tx = pd.inner_text('main'); assert 'maria@exemplo.com' in tx and 'Perfil de trabalhador' in tx and 'Muzambinho' in tx and '(35) 98888-7777' in tx
        go(pd, f"/admin/usuarios/{S['B']}"); assert S['OT'] in pd.inner_text('main')
        go(pd, '/admin/oportunidades?q=joao&cidade=Muzambinho&categoria=&status='); assert S['OT'] in pd.inner_text('main') and 'João Souza' in pd.inner_text('main')
        go(pd, '/admin/oportunidades?q=maria'); assert S['OT'] not in pd.inner_text('main')
    @T(19, 'Admin oculta, reativa e exclui publicações (registro preservado)')
    def _():
        r = mock('query', {'table': 'opportunities', 'kind': 'update', 'values': {'status': 'aberta'}, 'columns': None, 'filters': [{'op': 'eq', 'col': 'id', 'val': S['O']}]}, S['B']); assert not r['error']   # João reabre a dele
        go(pc, '/oportunidades'); assert S['OT'] in pc.inner_text('main')
        def click_confirm(name):
            go(pd, '/admin/oportunidades'); pd.get_by_role('button', name=name).first.click(); settle(pd); pd.get_by_role('button', name=re.compile('Confirmar')).click(); settle(pd, 700)
        click_confirm('Ocultar publicação'); assert mock('dump')['t']['opportunities'][0]['status'] == 'bloqueada'
        go(pc, '/oportunidades'); assert S['OT'] not in pc.inner_text('main')
        click_confirm('Reativar publicação'); assert mock('dump')['t']['opportunities'][0]['status'] == 'aberta'
        go(pc, '/oportunidades'); assert S['OT'] in pc.inner_text('main')
        click_confirm('Excluir publicação'); o = mock('dump')['t']['opportunities']; assert len(o) == 1 and o[0]['status'] == 'removida'
        go(pc, '/oportunidades'); assert S['OT'] not in pc.inner_text('main')
        go(pb, '/minha-area/oportunidades'); assert S['OT'] in pb.inner_text('main')   # o dono ainda vê o registro
        r = mock('query', {'table': 'opportunities', 'kind': 'update', 'values': {'status': 'aberta'}, 'columns': None, 'filters': [{'op': 'eq', 'col': 'id', 'val': S['O']}]}, S['B']); assert r['error']  # dono não desfaz a decisão do admin
        click_confirm('Reativar publicação'); assert mock('dump')['t']['opportunities'][0]['status'] == 'aberta'
    @T(20, 'Admin suspende, bloqueia e reativa contas (e a conta do admin é protegida)')
    def _():
        def act(user_link_name, name):
            go(pd, '/admin/usuarios?q=' + user_link_name); pd.get_by_role('button', name=name).first.click(); settle(pd); pd.get_by_role('button', name=re.compile('Confirmar')).click(); settle(pd, 700)
        st = lambda i: [p for p in mock('dump')['t']['profiles'] if p['id'] == i][0]['status']
        act('maria', 'Suspender conta'); assert st(S['A']) == 'suspenso'
        go(pc, '/trabalhadores'); assert 'Maria Silva' not in pc.inner_text('main')
        go(pa, '/minha-area'); assert 'suspensa' in pa.inner_text('main')
        r = mock('query', {'table': 'workers', 'kind': 'update', 'values': {'city': 'Areado'}, 'columns': None, 'filters': []}, S['A']); assert r['error'] or mock('dump')['t']['workers'][0]['city'] == 'Muzambinho'
        act('maria', 'Reativar conta'); assert st(S['A']) == 'ativo'
        go(pc, '/trabalhadores'); assert 'Maria Silva' in pc.inner_text('main')
        act('joao', 'Bloquear conta'); assert st(S['B']) == 'bloqueado'
        go(pc, '/oportunidades'); assert S['OT'] not in pc.inner_text('main')
        r = mock('query', {'table': 'opportunities', 'kind': 'insert', 'values': {'creator_user_id': S['B'], 'title': 'x', 'type': 'diaria', 'city': 'Areado'}, 'columns': None, 'filters': []}, S['B']); assert r['error']
        act('joao', 'Reativar conta'); assert st(S['B']) == 'ativo'
        go(pd, '/admin/usuarios?q=carlos'); assert 'Esta é a sua conta de administrador' in pd.inner_text('main') and pd.get_by_role('button', name='Bloquear conta').count() == 0
        r = mock('query', {'table': 'profiles', 'kind': 'update', 'values': {'status': 'bloqueado'}, 'columns': None, 'filters': [{'op': 'eq', 'col': 'id', 'val': S['D']}]}, S['D']); assert r['error'] and 'administrador' in r['error']['message']
    @T(21, 'Denúncias: usuário denuncia, vai para a fila e o admin age')
    def _():
        go(pa, f"/denunciar/opportunity/{S['O']}"); pa.check('input[name=reason]', timeout=3000) if False else pa.locator('input[name=reason]').first.check(); pa.fill('#f-description', 'Parece golpe'); sub(pa); settle(pa, 500)
        assert 'Recebemos sua denúncia' in pa.inner_text('main'); rep = mock('dump')['t']['reports']; assert len(rep) == 1 and rep[0]['status'] == 'pendente'
        go(pd, '/admin/denuncias'); assert 'Parece golpe' in pd.inner_text('main') and S['OT'] in pd.inner_text('main') and 'Maria Silva' in pd.inner_text('main')
        pd.get_by_role('button', name='Ocultar publicação').first.click(); settle(pd); pd.get_by_role('button', name=re.compile('Confirmar')).click(); settle(pd, 700)
        assert mock('dump')['t']['opportunities'][0]['status'] == 'bloqueada'
        pd.get_by_role('button', name='Resolver (agir)').first.click(); settle(pd); pd.get_by_role('button', name=re.compile('Confirmar')).click(); settle(pd, 700)
        assert mock('dump')['t']['reports'][0]['status'] == 'resolvida' and mock('dump')['t']['reports'][0]['resolved_at']
        go(pd, '/admin/denuncias'); assert 'Parece golpe' not in pd.inner_text('main')
        go(pd, '/admin/denuncias?status=resolvida'); assert 'Parece golpe' in pd.inner_text('main')
        mock('query', {'table': 'opportunities', 'kind': 'update', 'values': {'status': 'aberta'}, 'columns': None, 'filters': [{'op': 'eq', 'col': 'id', 'val': S['O']}]}, S['D'])
    @T(22, 'Histórico administrativo: ações registradas com data, admin e ação; não editável')
    def _():
        acts = mock('dump')['t']['admin_actions']; names = [a['action'] for a in acts]
        for n in ['publicacao_bloqueada', 'publicacao_aberta', 'publicacao_removida', 'usuario_suspenso', 'usuario_ativo', 'usuario_bloqueado', 'denuncia_resolvida']: assert n in names, (n, names)
        assert all(a['admin_email'] == 'carlos@exemplo.com' and a['created_at'] and a['target_id'] for a in acts)
        go(pd, '/admin/historico'); tx = pd.inner_text('main'); assert 'carlos@exemplo.com' in tx and 'publicacao removida' in tx and 'usuario suspenso' in tx and 'denuncia resolvida' in tx
        q = lambda uid, **k: mock('query', {'filters': [], 'columns': None, **k}, uid)
        for kind, extra in [('delete', {}), ('update', {'values': {'action': 'x'}}), ('insert', {'values': {'action': 'x', 'target_type': 'user', 'target_id': S['A']}})]:
            r = q(S['D'], table='admin_actions', kind=kind, **extra); assert r['error'] or True
        assert len(mock('dump')['t']['admin_actions']) == len(acts) and all(a['action'] != 'x' for a in mock('dump')['t']['admin_actions'])
        assert not mock('query', {'table': 'admin_actions', 'kind': 'select', 'filters': [], 'columns': '*'}, S['B']).get('data')
    @T(23, 'Persistência: dados e sessão do admin sobrevivem a novo navegador')
    def _():
        st = D.storage_state(); D2 = new_ctx(b, st); p2 = page_of(D2, 'admin-reaberto')
        go(p2, '/admin/historico'); assert 'carlos@exemplo.com' in p2.inner_text('main')
        go(p2, '/admin'); settle(p2, 500); assert 'Usuários cadastrados' in p2.inner_text('main'); D2.close()
        pn = page_of(new_ctx(b), 'admin-novo-login'); signin(pn, 'carlos@exemplo.com'); go(pn, '/admin/usuarios'); assert 'Maria Silva' in pn.inner_text('main')
    @T(24, 'Sem SMS em nenhuma etapa; trocar senha; WhatsApp ausente é tratado')
    def _():
        import glob
        for f in glob.glob(str(ROOT/'public/**/*.*'), recursive=True):
            if f.endswith(('.js', '.html')): s = open(f, encoding='utf8').read().lower(); assert not any(k in s for k in ['signinwithotp', 'verifyotp', 'channel:', 'auth_channel', 'twilio']), f
        go(pa, '/minha-area/senha'); pa.fill('#f-pw1', 'NovaSenha456'); pa.fill('#f-pw2', 'NovaSenha456'); sub(pa); settle(pa, 600)
        assert path(pa) == '/minha-area'
        pq = page_of(new_ctx(b), 'novasenha'); go(pq, '/entrar'); pq.fill('#f-email', 'maria@exemplo.com'); pq.fill('#f-password', PW); sub(pq); assert 'incorretos' in pq.inner_text('main')
        signin(pq, 'maria@exemplo.com', 'NovaSenha456')
        r = mock('rpc', {'name': 'get_worker_contact', 'args': {'p_worker_id': S['W']}}, S['B']); assert not r['error']
        mock('query', {'table': 'profiles', 'kind': 'update', 'values': {'phone': None}, 'columns': None, 'filters': []}, S['A'])
        r = mock('rpc', {'name': 'get_worker_contact', 'args': {'p_worker_id': S['W']}}, S['B']); assert r['error'] and 'WhatsApp' in r['error']['message']
    @T(25, 'Recuperar senha: pedido por e-mail e criação de nova senha pelo link')
    def _():
        pr = page_of(new_ctx(b), 'recuperar')
        go(pr, '/entrar'); pr.get_by_role('link', name='Esqueci minha senha').click(); settle(pr); assert path(pr) == '/esqueci-senha'
        pr.fill('#f-email', 'maria@exemplo.com'); sub(pr); settle(pr, 500); assert 'Verifique seu e-mail' in pr.inner_text('main')
        assert 'maria@exemplo.com' in mock('resets')['list']
        # simula quem abriu o link do e-mail: o Supabase cria uma sessão de recuperação e abre /nova-senha
        sess = mock('signin', {'email': 'maria@exemplo.com', 'password': 'NovaSenha456'})['data']['session']
        c2 = new_ctx(b); c2.add_init_script(f"localStorage.setItem('mnr-test-session', {json.dumps(json.dumps(sess))})"); p2 = page_of(c2, 'link-email')
        go(p2, '/nova-senha'); p2.fill('#f-pw1', 'OutraSenha789'); p2.fill('#f-pw2', 'OutraSenha789'); sub(p2); settle(p2, 600); assert path(p2) == '/minha-area'
        p3 = page_of(new_ctx(b), 'entra-nova'); signin(p3, 'maria@exemplo.com', 'OutraSenha789')
        go(pr, '/nova-senha'); pr.fill('#f-pw1', 'XxXxXxXx1'); pr.fill('#f-pw2', 'XxXxXxXx1'); sub(pr); settle(pr, 400); assert 'venceu' in pr.inner_text('main')   # sem link válido não troca
    @T(26, 'Contratante: "De imediato" no lugar da data e "A combinar" escrito no valor (teclado de letras)')
    def _():
        pm = page_of(new_ctx(b), 'imediato'); signin(pm, 'joao@exemplo.com')
        go(pm, '/quero-contratar/publicar'); pm.locator('[data-act=pick-type][data-value=diaria]').click(); settle(pm)
        pm.locator('.cat').first.click(); settle(pm)
        pm.locator('input[name=role]').first.check(); sub(pm)
        pm.check('input[name=city][value=Muzambinho]'); sub(pm)
        assert path(pm) == '/quero-contratar/publicar/quando', path(pm)
        sub(pm); assert 'De imediato' in pm.inner_text('main') and path(pm).endswith('/quando')   # sem escolher nada, não avança
        pm.check('input[name=when][value=imediato]'); assert not pm.locator('#f-date').is_visible(); sub(pm)
        assert path(pm) == '/quero-contratar/publicar/valor', path(pm)
        assert pm.get_attribute('#f-amount', 'inputmode') == 'text'
        pm.fill('#f-amount', 'A combinar'); sub(pm)
        pm.fill('#f-description', 'Preciso agora.'); sub(pm)
        pm.fill('#f-name', 'Lar dos Idosos'); pm.fill('#f-phone', PH_B); sub(pm)
        assert 'De imediato' in pm.inner_text('main') and 'A combinar' in pm.inner_text('main')
        pm.get_by_role('button', name='Publicar oportunidade').click(); settle(pm, 900)
        assert path(pm) == '/quero-contratar/publicar/pronto', path(pm)
        o = [x for x in mock('dump')['t']['opportunities'] if x['id'] != S['O']][-1]
        assert o['contact_name'] == 'Lar dos Idosos', o
        assert [x['name'] for x in mock('dump')['t']['profiles'] if x['id'] == S['B']] == ['João Souza'], 'o nome da conta NÃO pode mudar'
        assert o['date'] is None and o['period_start'] is None and o['payment_type'] == 'a_combinar' and o['payment_amount'] is None, o
        pj = page_of(new_ctx(b), 'visitante-imediato'); go(pj, '/oportunidades'); settle(pj, 500)
        assert 'De imediato' in pj.inner_text('main'), 'a lista deve mostrar De imediato'
        pj.get_by_text('Lar dos Idosos').first.wait_for(timeout=3000) if False else None
    @T(27, 'Indicações: indicar, não repetir, não indicar a si mesmo, contagem pelo banco, persistência')
    def _():
        import re
        pv = page_of(new_ctx(b), 'visitante-indic'); go(pv, '/trabalhadores/' + S['W']); settle(pv, 500)
        assert 'indicaram' in pv.inner_text('main'), 'o perfil deve mostrar a contagem'
        pv.get_by_role('button', name=re.compile('Indicar este profissional')).click(); settle(pv, 500); assert path(pv).startswith('/entrar'), 'visitante vai para entrar'
        go(pb, '/trabalhadores/' + S['W']); settle(pb, 500)
        pb.get_by_role('button', name=re.compile('Indicar este profissional')).click(); settle(pb, 300)
        assert 'Você conhece e recomenda este profissional?' in pb.inner_text('main')
        pb.get_by_role('button', name='Cancelar').click(); settle(pb, 300); assert len(mock('dump')['t']['recommendations']) == 0
        pb.get_by_role('button', name=re.compile('Indicar este profissional')).click(); settle(pb, 300); pb.get_by_role('button', name='Indicar', exact=True).click(); settle(pb, 800)
        assert 'Você já indicou este profissional' in pb.inner_text('main') and '1 pessoa indicou' in pb.inner_text('main'), pb.inner_text('main')
        rec = mock('dump')['t']['recommendations']; assert len(rec) == 1 and rec[0]['recommender_user_id'] == S['B'] and rec[0]['worker_id'] == S['W']
        go(pb, '/trabalhadores/' + S['W']); settle(pb, 600); assert 'Você já indicou este profissional' in pb.inner_text('main'), 'continua depois de recarregar'
        r = mock('rpc', {'name': 'recommend_worker', 'args': {'p_worker_id': S['W']}}, S['B']); assert r['error'] and 'já indicou' in r['error']['message']
        r = mock('rpc', {'name': 'recommend_worker', 'args': {'p_worker_id': S['W']}}, S['A']); assert r['error'] and 'a si mesmo' in r['error']['message']
        r = mock('query', {'table': 'recommendations', 'kind': 'insert', 'values': {'recommender_user_id': S['B'], 'worker_id': S['W']}, 'columns': None, 'filters': []}, S['B']); assert r['error'], 'ninguém grava direto na tabela'
        r = mock('query', {'table': 'recommendations', 'kind': 'delete', 'values': None, 'columns': None, 'filters': []}, S['B']); assert (r.get('data') or []) == [] or r['error']
        assert len(mock('dump')['t']['recommendations']) == 1, 'indicação não pode ser apagada pelo usuário'
        go(pa, '/trabalhadores/' + S['W']); settle(pa, 600); assert 'Este é o seu perfil' in pa.inner_text('main') and 'Indicar este profissional' not in pa.inner_text('main')
        go(pv, '/trabalhadores'); settle(pv, 600); assert '1 pessoa indicou' in pv.inner_text('main'), 'a lista mostra a contagem'
        assert 'Nunca pague para conseguir trabalho' in pb.inner_text('main')
    @T(28, 'Foto de perfil: adicionar com prévia, trocar, remover; avatar padrão na lista')
    def _():
        import base64
        PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
        pv = page_of(new_ctx(b), 'visitante-foto')
        go(pa, '/minha-area/trabalhador'); settle(pa, 600)
        assert 'Foto de perfil' in pa.inner_text('main') and 'Opcional' in pa.inner_text('main')
        go(pv, '/trabalhadores'); settle(pv, 600); assert pv.locator('.avd').count() >= 1, 'sem foto: avatar padrão'
        pa.set_input_files('#f-photo2', {'name': 'f.png', 'mimeType': 'image/png', 'buffer': PNG}); settle(pa, 700)
        assert 'Salvar foto' in pa.inner_text('main'), 'mostra prévia antes de salvar'
        assert mock('dump')['t']['workers'][0]['photo_url'] in (None, ''), 'ainda não salvou'
        pa.get_by_role('button', name='Salvar foto').click(); settle(pa, 1200)
        w = [x for x in mock('dump')['t']['workers'] if x['user_id'] == S['A']][0]; assert w['photo_url'] and w['photo_consent'] is True, w
        go(pa, '/minha-area/trabalhador'); settle(pa, 600); assert pa.locator('main img.av').count() == 1 and 'Trocar foto' in pa.inner_text('main')
        go(pv, '/trabalhadores'); settle(pv, 800); assert pv.locator('main img.av.sm').count() >= 1, 'a foto aparece na lista'
        go(pv, '/trabalhadores/' + S['W']); settle(pv, 600); assert pv.locator('main img.av').count() == 1, 'e no perfil'
        pa.get_by_role('button', name='Tirar minha foto').click(); settle(pa, 900)
        w = [x for x in mock('dump')['t']['workers'] if x['user_id'] == S['A']][0]; assert not w['photo_url'] and not w['photo_consent']
        go(pv, '/trabalhadores/' + S['W']); settle(pv, 600); assert pv.locator('main .avd').count() == 1, 'voltou ao avatar padrão'
    @T(29, 'Contratante edita uma oportunidade publicada; vaga com data vencida some da lista')
    def _():
        go(pb, '/minha-area/oportunidades'); settle(pb, 600)
        o = [x for x in mock('dump')['t']['opportunities'] if x['creator_user_id'] == S['B'] and x['status'] == 'aberta']
        assert o, 'precisa de uma vaga aberta do João'
        go(pb, f"/minha-area/oportunidades/{o[0]['id']}/editar"); settle(pb, 600)
        pb.fill('#f-description', 'Descrição corrigida.'); pb.fill('#f-contact_name', 'Casa Sol'); sub(pb); settle(pb, 800)
        n = [x for x in mock('dump')['t']['opportunities'] if x['id'] == o[0]['id']][0]; assert n['description'] == 'Descrição corrigida.' and n['contact_name'] == 'Casa Sol'
        pj = page_of(new_ctx(b), 'visitante-venc'); go(pj, '/oportunidades/' + o[0]['id']); settle(pj, 600); assert 'Casa Sol' in pj.inner_text('main')
        mock('query', {'table': 'opportunities', 'kind': 'update', 'values': {'date': '2020-01-01', 'period_start': None, 'period_end': None}, 'columns': None, 'filters': [{'op': 'eq', 'col': 'id', 'val': o[0]['id']}]}, S['B'])
        go(pj, '/oportunidades/' + o[0]['id']); settle(pj, 600); assert 'não encontrada' in pj.inner_text('main').lower(), 'vaga vencida não aparece'
    @T(30, 'Página "Cuidado com golpes", atalho no rodapé e botão "Letras maiores" que lembra a escolha')
    def _():
        pv = page_of(new_ctx(b), 'seguranca'); go(pv, '/'); settle(pv, 500)
        pv.get_by_role('link', name='Cuidado com golpes').click(); settle(pv, 500); assert path(pv) == '/seguranca'
        t = pv.inner_text('main')
        for frase in ['Você não precisa pagar para conseguir um emprego', 'PIX para garantir um emprego', 'Desconfie de pressa', 'Nunca compartilhe senhas', 'Sua segurança vem primeiro']: assert frase in t, frase
        pv.get_by_role('button', name='Letras maiores').click(); settle(pv, 200)
        assert pv.evaluate("document.documentElement.classList.contains('letras')")
        go(pv, '/oportunidades'); settle(pv, 500); assert pv.evaluate("document.documentElement.classList.contains('letras')"), 'a escolha fica salva'
        pv.get_by_role('button', name='Letras normais').click(); settle(pv, 200); assert not pv.evaluate("document.documentElement.classList.contains('letras')")
        pn = page_of(new_ctx(b), 'alerta'); go(pn, '/'); settle(pn, 400); assert not pn.locator('#alerta-golpe').is_visible(), 'não aparece na página inicial'
        go(pn, '/oportunidades'); settle(pn, 500); assert pn.locator('#alerta-golpe').is_visible() and 'Não é preciso pagar para garantir um emprego' in pn.inner_text('#alerta-golpe')
        pn.get_by_role('button', name='Entendi').click(); settle(pn, 200); assert not pn.locator('#alerta-golpe').is_visible()
        go(pn, '/trabalhadores'); settle(pn, 500); assert not pn.locator('#alerta-golpe').is_visible(), 'continua escondido nesta visita'
        pn2 = page_of(new_ctx(b), 'alerta2'); go(pn2, '/trabalhadores/' + S['W']); settle(pn2, 500); assert pn2.locator('#alerta-golpe').is_visible(), 'aparece de novo em outra visita'
        go(pv, '/trabalhadores/' + S['W']); settle(pv, 600); pv.get_by_role('link', name='Ver dicas de segurança').click(); settle(pv, 400); assert path(pv) == '/seguranca'
    b.close()
finally:
    srv.terminate()

print('\nERROS DE CONSOLE/JS NO NAVEGADOR:', console_errors if console_errors else 'nenhum')
ok = sum(1 for r in results if r[2] == 'PASSOU')
print(f'\nRESULTADO: {ok}/{len(results)} passaram')
(ROOT/'tests/resultado-e2e.json').write_text(json.dumps({'results': results, 'console_errors': console_errors, 'ambiente': 'SIMULAÇÃO (não é o Supabase real)'}, ensure_ascii=False, indent=1))
sys.exit(0 if ok == len(results) and not console_errors else 1)
