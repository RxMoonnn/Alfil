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
 p.add_init_script("""window.__TAURI__={core:{invoke:async()=>JSON.stringify({avatar:'https://images.example/a.png'})}};if(!localStorage.getItem('alfil.settings'))localStorage.setItem('alfil.settings',JSON.stringify({live:false,depth:8,autoToday:false,dailyChoice:true}))""")
 p.goto(Path('Alfil.html').resolve().as_uri())

 E('''RV.start(RV.pgnOf(['Ng5','hxg5'],{White:'A',Black:'B',SetUp:'1',FEN:'r2q1rk1/pp1n1pp1/2pbp2p/8/3P2n1/3B1N2/PPP1QPPP/R1B1R1K1 w - - 0 13'}))''')
 p.click('#startReview')
 p.click('#navNext')
 assert p.locator('#coach .head .ic').count()==1
 assert p.locator('.mv[data-i="1"] .ic').count()==1
 original=E('RV.board.fen')
 ref=p.locator('#coach .coach-ref').filter(has_text='línea de e2 a g4')
 ref.hover()
 assert p.locator('#coachPreview rect').count()==3
 p.mouse.move(0,0)
 assert not p.locator('#coachPreview').count()
 assert E('RV.board.fen')==original
 assert not p.is_checked('#setContinuation')
 E("document.getElementById('setContinuation').click()")
 assert 'Continuación calculada' in p.inner_text('#coach')
 p.reload()
 assert p.is_checked('#setContinuation')
 assert not errors,errors
 print('hover, single grade, preferences ok')
 b.close()

