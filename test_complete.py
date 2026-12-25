from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page()
 p.set_default_timeout(8000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('https://**',lambda r:r.abort())
 p.goto(Path('Alfil.html').resolve().as_uri())
 E=p.evaluate
 click=p.click
 E("""()=>{window.t=RV.modes.train;RV.S.speed=0;
 const timer=window.setTimeout;
 window.setTimeout=(fn,ms,...args)=>timer(fn,ms===800?10:ms,...args);
 }""")
 def train(k):
  E("()=>{RV.setView('train'); t.home()}")
  click('#paneTrain [data-open='+k+']')
 def solve():
  for i in range(30):
   p.wait_for_function('!t.state.busy')
   if E('t.state.status')=='done':return
   assert E('t.state.status')=='solve',E('t.state.msg')
   E("""()=>{let a=t.state,m=new ChessLib.Chess(a.chess.fen()).move(a.pz.line[a.step]);window.PROMO=m.promotion||'q';return t.onMove(m.from,m.to)}""")
  raise AssertionError('Línea sin final')
 def resign():
  click('#gResign');click('#gResign')
  p.wait_for_function('RV.modes.play.game.over')
 E('RV.setView("train")')
 E('t.daily()')
 day=E('t.state.pz.id')
 solve()
 score=E('t.rating()')
 E('t.daily()')
 assert E('t.state.pz.id')==day
 solve()
 assert E('t.rating()')==score
 print('daily',flush=True)
 for mode,action in [('level','level'),('puzzles','master'),('session',None),('wood','woodNew'),('exam','exam')]:
  train(mode)
  if action:p.locator('[data-m='+action+']').first.click()
  if mode=='wood':click('[data-m=wood]')
  n={'session':10,'wood':24,'exam':10}.get(mode,1)
  for j in range(n):
   solve()
   if n>1:click('[data-a=next]')
  if mode=='wood':assert E("RV.store.get('wood').cycles.length")==1
  if mode=='session':assert E('t.state.session.ok')==10
  if mode=='exam':
   click('[data-x=examGame]')
   resign()
  print(mode,n,errors,flush=True)
 train('vision')
 p.locator('[data-vis]').first.click()
 E('t.state.endAt=Date.now()-1')
 p.wait_for_function("t.state.status==='end'")
 train('endgames')
 p.locator('[data-eg]').first.click()
 E("""()=>{t.state.chess=new ChessLib.Chess('7k/8/5KQ1/8/8/8/8/8 w - - 0 1');t.onMove('g6','g7')}""")
 assert E('t.state.status')=='won'
 train('openings')
 E("()=>{let o=RV.modes.openings;o.onMove('e2','e4');o.onMove('e7','e5');o.onMove('g1','f3')}")
 click('[data-save=w]')
 train('rep')
 click('[data-rep=w]')
 E("t.onMove('e2','e4')")
 p.wait_for_function('t.state.hist.length===2')
 E("t.onMove('g1','f3')")
 p.wait_for_function("t.state.status==='end'")
 print('vision endgames openings rep',errors,flush=True)
 p.reload()
 E("RV.setView('play')")
 click('#pStart')
 E("RV.modes.play.onMove('e2','e4')")
 p.wait_for_function('RV.modes.play.game.moves.length===2')
 resign()
 assert not errors,errors
 print('bot OK')
 b.close()
