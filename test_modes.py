from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page()
 p.set_default_timeout(3000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('https://**',lambda r:r.abort())
 p.goto(Path('Alfil.html').resolve().as_uri())
 for section in ['home','find','stats','profile','play','openings','train']:
  p.evaluate('v=>RV.setView(v)',section)
  print(section,p.locator('.view:visible').count())
  assert p.locator('.view:visible').count()==1
 modes=p.locator('#paneTrain [data-open]').evaluate_all('els=>els.map(e=>e.dataset.open)')
 for mode in modes:
  p.evaluate("()=>{RV.setView('train'); RV.modes.train.home()}")
  if mode=='rep':
   p.evaluate("RV.store.set('rep',{w:[],b:[{moves:['e4','e5','Nf3']}]})")
  p.click('#paneTrain [data-open="'+mode+'"]')
  action={'rep':'[data-rep]','level':'[data-m=level]','exam':'[data-m=exam]','vision':'[data-vis]','puzzles':'[data-m=master]','wood':'[data-m=woodNew]','endgames':'[data-eg]'}.get(mode)
  if action:
   p.locator('#paneTrain '+action).first.click()
   if mode=='rep':
    p.wait_for_timeout(700)
    assert p.evaluate('RV.modes.train.state.hist[0]')=='e4'
   if mode=='wood' and p.locator('[data-m=wood]').is_visible(): p.click('[data-m=wood]')
  print(mode,p.locator('.view:visible').inner_text()[-45:],errors)
 p.evaluate("""()=>{
 RV.setView('train');RV.S.user='tester';
 RV.store.set('hist',[{key:'x',white:'tester',black:'opponent',stats:{w:{errors:[{fen:ChessLib.DEFAULT_POSITION,ply:0,cls:'mistake',line:['e4','e5','Nf3'],san:'a3'}]}}}]);
 RV.modes.train.home();
 }""")
 p.click('[data-m=focus]')
 assert p.evaluate('RV.modes.train.state.pz.kind')=='errors'
 p.evaluate("RV.setView('play')")
 p.click('#pStart')
 p.wait_for_timeout(450)
 assert p.locator('#board').is_visible()
 assert not errors,errors
 b.close()
