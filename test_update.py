# Versión visible, actualización con respuestas simuladas, copia de seguridad y sesión de entrenamiento.
import json,re
from pathlib import Path
from playwright.sync_api import sync_playwright
version=re.search(r"VERSION = '([\d.]+)'",Path('ui/js/update.js').read_text('utf8')).group(1)
assert re.search(r'^version = "(.+?)"',Path('src-tauri/Cargo.toml').read_text('utf8'),re.M).group(1)==version
assert json.loads(Path('src-tauri/tauri.conf.json').read_text('utf8'))['version']==version
MOCK="""window.calls=[];window.reply={current:'0',latest:'9.0.0',newer:true,installable:true,size:5900000,notes:'<b>Novedades</b>'};
window.__TAURI__={core:{invoke:async c=>{calls.push(c);if(c==='check_update'){if(typeof reply==='string')throw reply;return reply}if(c==='install_update')throw 'La descarga no coincide';if(c==='fetch_text')throw '404';}}}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge');url='http://alfil.localhost/';errors=[]
 def page(mock=None):
  p=b.new_context().new_page();p.set_default_timeout(8000);p.on('pageerror',lambda e:errors.append(str(e)))
  # Desde file:// Chromium pierde a veces localStorage al recargar. La app usa un origen http, igual que aquí.
  p.route('https://**',lambda r:r.abort());p.route(url,lambda r:r.fulfill(path='Alfil.html',content_type='text/html; charset=utf-8'))
  if mock:p.add_init_script(mock)
  p.goto(url);return p
 p=page()
 assert p.inner_text('#railVersion')=='v'+version
 p.click('#railVersion');assert p.is_visible('#updCheck');p.click('#updCheck');assert 'navegador' in p.inner_text('#updMsg')
 # copia: exporta, cambia y restaura; un archivo ajeno no toca nada
 p.evaluate("RV.store.set('streakTest',{a:1})")
 with p.expect_download() as d:p.click('#bakSave')
 copy=Path(d.value.path()).read_text('utf8')
 p.evaluate("RV.store.set('streakTest',{a:2})")
 up=lambda t:p.set_input_files('#bakFile',dict(name='copia.json',mimeType='application/json',buffer=t.encode()))
 for bad in ('{','{"app":"Alfil","format":1,"data":{"otra":"1"}}'):
  up(bad);p.click('#bakConfirm');assert 'no es una copia' in p.inner_text('#bakMsg')
 assert p.evaluate("RV.store.get('streakTest').a")==2
 up(copy)
 with p.expect_navigation():p.click('#bakConfirm')
 assert p.evaluate("RV.store.get('streakTest').a")==1
 p.evaluate("RV.setView('train');RV.modes.train.openSub('mix')");p.click('[data-m=session]');p.wait_for_timeout(500)
 p=page(MOCK);p.click('#railVersion');p.click('#updCheck');p.wait_for_selector('#updInstall:visible')
 assert '9.0.0' in p.inner_text('#updMsg') and p.inner_text('#updNotes')=='<b>Novedades</b>'
 p.click('#updInstall');p.wait_for_function("document.querySelector('#updMsg').textContent.includes('no coincide')")
 p.evaluate("reply='privado'");p.click('#updCheck');p.wait_for_function("document.querySelector('#updMsg').textContent.includes('privado')")
 p.click('#updPage');assert p.evaluate("calls.at(-1)")=='open_releases'
 for w in (1440,1024,810,390):
  p.set_viewport_size(dict(width=w,height=800));assert p.locator('#settings').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),w
 assert not errors,errors
 print('Versión, actualización y copia OK');b.close()
