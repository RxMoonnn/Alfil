from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(channel="msedge")
 p=b.new_page()
 p.set_default_timeout(4000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('Alfil.html').resolve().as_uri())
 for width in (1440,1024,810,390):
  p.set_viewport_size(dict(width=width,height=800))
  p.evaluate("RV.setView('home')")
  for x in ['#homeBody','#hReview','#historyTab','#importTab','#togglePgn']:
   if x!='#homeBody':p.click(x)
   el=p.locator('#homeBody' if x=='#homeBody' else '#viewFind .page')
   assert el.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(width,x)
  p.click('#togglePgn')
 for btn,view in [('hPlay','play'),('hTrain','train'),('hOpen','openings'),('hStats','stats')]:
  p.evaluate("RV.setView('home')")
  p.click('#'+btn)
  assert p.locator('[data-view]').first.get_attribute('data-view')==view,btn
 p.evaluate("RV.setView('home')")
 p.click('#hLibrary')
 assert not errors,errors
 print('OK')
 b.close()
