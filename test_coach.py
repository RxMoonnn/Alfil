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
 p.add_init_script("""window.__TAURI__={core:{invoke:async()=>JSON.stringify({avatar:'https://images.example/a.png'})}};localStorage.setItem('alfil.settings',JSON.stringify({live:false,doubleCheck:false,depth:8,autoToday:false,dailyChoice:true}))""")
 p.goto(Path('Alfil.html').resolve().as_uri())
 E("""d=>{RV.S.user='A';return RV.start(RV.pgnOf(['e4','e5','Bc4','Nc6','Bxf7+','Kxf7'],{White:'A',Black:'B',Date:d,Result:'0-1',TimeControl:'300'}))}""",date.today().strftime('%Y.%m.%d'))
 p.click('#startReview')
 # Force the UI category to exercise both responses independently of engine depth.
 E("Object.assign(RV.lastGame().plies[4],{cls:'brilliant',sacrifice:['f7']});document.querySelector('.mv[data-i=\"5\"]').click()")
 p.wait_for_function("document.querySelectorAll('.player .has-av').length===2")
 assert E("getComputedStyle(document.querySelector('.player .has-av')).backgroundSize")== 'cover'
 print(p.inner_text('#coach'),errors,flush=True)
 p.wait_for_selector('#runIdea')
 assert not p.is_visible('#takeIdea')
 for k in ['avoidIdea','takeIdea']:
  p.click('#'+k)
  p.wait_for_function("document.getElementById('runIdea') && !document.getElementById('takeIdea').disabled")
  print(p.inner_text('.idea-box'),flush=True)
 assert not p.locator('#drawIdea').count()
 p.click('#rematch')
 assert E("RV.board.fen===RV.lastGame().fens[4]")
 E("RV.setView('stats')")
 p.click('[data-report=detail]')
 assert p.locator('#detail').is_visible()
 p.click('[data-report=week]')
 print(p.inner_text('.week-grid'),errors,flush=True)
 p.click('[data-line]')
 E("RV.setView('stats')")
 if p.locator('#personalDrill').count():
  p.click('#personalDrill')
  assert E("RV.mode.state.type==='puzzle'")
 assert not errors,errors
 b.close()
