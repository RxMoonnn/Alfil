from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page(viewport=dict(width=1440,height=900))
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('https://**',lambda r:r.abort())
 p.goto(Path('Alfil.html').resolve().as_uri())
 p.click('#hExample')
 p.wait_for_selector('#quickReview',timeout=60000)
 p.set_default_timeout(3500)
 p.wait_for_timeout(900)
 for i,sel in enumerate(['.recap-hero','.recap-counts','.recap:last-child']):
  p.locator(sel).evaluate("e=>e.scrollIntoView({block:'start'})")
  p.wait_for_timeout(240)
  p.locator('#paneSummary').screenshot(path=f'private/summary{i}.png')
 p.click('#sumGraph')
 assert p.locator('#coach').is_visible()
 p.evaluate("RV.setView('summary')")
 p.locator('.scorebook [data-kind]').first.click()
 assert p.locator('#coach').is_visible()
 p.evaluate("RV.setView('summary')")
 for width in [1280,810,400]:
  p.set_viewport_size(dict(width=width,height=760))
  p.wait_for_timeout(270)
  assert p.locator('#paneSummary').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),width
 assert not errors,errors
 print('OK')
 b.close()
