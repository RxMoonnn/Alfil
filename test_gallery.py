from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge')
 p=b.new_page(viewport=dict(width=1280,height=720))
 p.set_default_timeout(3500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('Alfil.html').resolve().as_uri())
 p.evaluate("""()=>{RV.store.set('hist',[{key:'demo',date:'2026-12-19',white:'Mar',black:'Alex',pgn:'1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 *',stats:{w:{brilliants:[{ply:2,san:'Nf3'},{ply:4,san:'Bc4'}]},b:{brilliants:[{ply:3,san:'Nc6'}]}}}]); Collection.open()}""")
 for i,width in enumerate([1280,1280,810,390]):
  p.set_viewport_size(dict(width=width,height=720))
  if i==1:p.select_option('#cl-filter','b')
  p.wait_for_timeout(300)
  assert p.locator('#cl-results article').count()==(3 if not i else 1)
  board=p.locator('.cl-mini').first.bounding_box()
  badge=p.locator('.cl-mini em svg').first.bounding_box()
  assert board['width']<=209 and badge['width']<board['width']*.08,(board,badge)
  assert p.locator('.cl-dialog[open]').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  if i<2:p.locator('.cl-dialog[open]').screenshot(path=f'private/gal{i}.png')
 p.click('#cl-reset')
 assert p.locator('.cl-position').count()==3
 p.fill('#cl-query','nadie')
 assert p.locator('.cl-empty').is_visible()
 assert not errors,errors
 print('OK')
 b.close()

