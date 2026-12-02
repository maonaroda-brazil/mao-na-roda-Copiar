import subprocess, time, sys, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
srv = subprocess.Popen(['node','tests/mock/server.mjs','3100'], cwd=ROOT); time.sleep(1.2)
shim=(ROOT/'tests/mock/shim.js').read_text()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':800}); pg=c.new_page()
    c.route('https://esm.sh/**', lambda r: r.fulfill(body=shim, content_type='text/javascript'))
    c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    logs=[]; pg.on('console', lambda m: logs.append((m.type,m.text))); pg.on('pageerror', lambda e: logs.append(('pageerror',str(e))))
    pg.goto('http://localhost:3100/'); pg.wait_for_selector('body[data-ready]', timeout=8000)
    print('route', pg.get_attribute('body','data-route')); print(pg.inner_text('main')[:300]); print([l for l in logs if l[0] in('error','pageerror')])
    pg.screenshot(path='/tmp/home.png'); b.close()
finally: srv.terminate()
