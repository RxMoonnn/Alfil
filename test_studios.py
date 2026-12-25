from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge')
 p=b.new_page()
 p.set_default_timeout(3800)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('Alfil.html').resolve().as_uri())
 for width in (1440,1024,810,400):
  p.set_viewport_size(dict(width=width,height=750))
  for mode,sel in [('play','.play-studio'),('train','.train-studio'),('stats','#statsBody')]:
   p.evaluate("RV.setView('"+mode+"')")
   el=p.locator(sel)
   assert el.is_visible(),(width,mode)
   assert el.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(width,mode)
 p.evaluate("RV.setView('play')")
 p.click('[data-elo="1800"]')
 assert p.inner_text('#rivalTitle')=='Experto'
 p.click('#customStart')
 assert p.locator('#paneOpen').is_visible()
 p.evaluate("RV.setView('stats')")
 p.click('#goTrain')
 assert p.locator('.train-studio').is_visible()
 assert not errors,errors
 print('OK')
 b.close()
