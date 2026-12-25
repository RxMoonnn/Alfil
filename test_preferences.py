from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge')
 p=b.new_page()
 p.set_default_timeout(4000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('Alfil.html').resolve().as_uri())
 p.click('#liveDot')
 p.click('#liveArchive')
 assert p.locator('#user').is_visible()
 p.evaluate("RV.setView('profile')")
 p.click('#findUser')
 assert p.locator('#user').is_visible()
 p.click('#openSettings')
 for width in (1440,1024,810,400):
  p.set_viewport_size(dict(width=width,height=740))
  for key in ['design','engine','alerts','keys']:
   p.click('[data-pref='+key+']')
   assert p.locator('[data-prefs='+key+']').is_visible()
   assert p.locator('#settings').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(width,key)
 p.click('[data-pref=engine]')
 p.check('#setContinuation')
 p.keyboard.press('Escape')
 p.reload()
 assert p.is_checked('#setContinuation')
 assert not errors,errors
 print('OK')
 b.close()
