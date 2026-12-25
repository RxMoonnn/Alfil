from pathlib import Path
from playwright.sync_api import sync_playwright
from datetime import date
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page()
 p.set_default_timeout(9000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 E=p.evaluate
 p.route('https://images.example/**',lambda r:r.fulfill(path='ui/icon-192.png',content_type='image/png'))
 p.add_init_script("""window.__TAURI__={core:{invoke:async()=>JSON.stringify({avatar:'https://images.example/a.png'})}};localStorage.setItem('alfil.settings',JSON.stringify({live:false,depth:8,autoToday:false,dailyChoice:true}))""")
 p.goto(Path('Alfil.html').resolve().as_uri())

 E("RV.S.depth=10;RV.start(SAMPLE_PGN)")
 p.click('#startReview')
 E("document.querySelectorAll('.mv')[30].click()")
 print(p.inner_text('#coach'))
 p.wait_for_selector('#runIdea')
 assert 'dar mate' in p.inner_text('.idea-box')
 assert 'dama en b8' in p.inner_text('.idea-box')
 assert 'ataque doble' not in p.inner_text('#coach')
 assert not p.is_visible('#takeIdea')
 p.click('#runIdea')
 p.wait_for_function("RV.board.fen===RV.lastGame().fens.at(-1)")
 p.click('#backMain')
 for category in ['great','miss','complicated']:
  E('''c=>{const g=RV.lastGame();Object.assign(g.plies[4],{cls:c==='complicated'?'good':c,complicated:c==='complicated'?'Prueba':null});document.querySelectorAll('.mv')[4].click()}''',category)
  assert 'Continuación calculada' not in p.inner_text('#coach')
  assert not p.locator('#drawIdea').count()
 assert not errors,errors
 b.close()
