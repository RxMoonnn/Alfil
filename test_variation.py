from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page()
 p.set_default_timeout(9000)
 p.on('pageerror',lambda e: print(e,flush=True))
 p.goto(Path('Alfil.html').resolve().as_uri())
 E=p.evaluate

 E("RV.S.depth=8; RV.start(RV.pgnOf(['e4','e5','Nf3','Nc6'],{White:'A',Black:'B'}))")
 p.click('#startReview')
 original=E('[RV.board.fen,evalNum.textContent]')
 E("RV.board.finishMove('f2','f3','q'); RV.board.finishMove('e7','e5','q'); RV.board.finishMove('g2','g4','q')")
 p.wait_for_selector('#coach .cls')
 print(p.inner_text('#coach'),p.inner_text('#evalNum'))
 assert p.inner_text('#evalNum')=='M1'
 assert E("RV.board.overlays.badge.cls")== 'blunder'
 p.click('#navPrev')
 E("RV.board.finishMove('e2','e4','q')")
 p.wait_for_selector('#coach .cls')
 print(p.inner_text('#coach'),p.inner_text('#evalNum'))
 assert p.inner_text('#evalNum') not in ('M1','')
 p.click('#backMain')
 assert original==E('[RV.board.fen,evalNum.textContent]')
 print('restored ok')
 E("RV.board.finishMove('f2','f3','q'); RV.board.finishMove('e7','e5','q'); RV.board.finishMove('g2','g4','q')")
 p.click('#showFollow')
 p.wait_for_function("RV.board.overlays.badge?.sq==='h4'")
 print('suggested',p.inner_text('#evalNum'),p.inner_text('#coach'))
 assert p.inner_text('#evalNum')=='0-1'
 p.click('#backMain')
 assert original==E('[RV.board.fen,evalNum.textContent]')
 b.close()
