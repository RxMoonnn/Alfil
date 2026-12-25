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


 fen='r2qk1nr/pp1n1p2/3p3p/1B1P4/3QPPp1/2N4b/PPP3PP/R1B1K2R b KQkq - 0 15'
 E('''fen=>{RV.S.doubleCheck=false;return RV.start(RV.pgnOf(['Nf6','Be3'],{White:'A',Black:'B',FEN:fen,SetUp:'1'}))}''',fen)
 p.click('#startReview')
 E('''()=>{const g=RV.lastGame();g.plies[0].cls='inaccuracy';g.results[0].lines[0]={pv:['d8h4','e1e2','h4f6'],san:['Qh4+','Ke2','Qf6'],eval:g.results[0].eval};}''')
 p.click('#navNext')
 print(p.inner_text('#coach'),errors,flush=True)
 assert not E('RV.board.overlays.arrows.length')
 original=E('RV.board.fen')
 for j,san in enumerate(['Dh4+','Re2','Df6']):
  ref=p.locator('.coach-step').nth(j)
  assert ref.inner_text()==san
  ref.hover()
  expected=E('''([fen,j])=>{const g=new ChessLib.Chess(fen);for(const san of ['Qh4+','Ke2','Qf6'].slice(0,j))g.move(san);return g.fen()}''',[fen,j])
  assert p.get_attribute('#previewPieces','data-fen')==expected
  assert p.locator('#previewPieces [data-square=f6]').count()==0
  assert E('RV.board.fen')==original
  p.mouse.move(0,0)
  assert not p.locator('#previewPieces').count()
  assert E('RV.board.fen')==original
 p.locator('.better-plan .coach-ref').last.hover()
 assert p.get_attribute('#previewPieces','data-fen')==expected
 p.mouse.move(0,0)
 assert not errors,errors
 print('preview ok')
 b.close()
