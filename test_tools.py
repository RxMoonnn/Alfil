from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page()
 p.set_default_timeout(13000)
 errors=[]
 p.on('pageerror',lambda e:(print(e),errors.append(str(e))))
 p.goto(Path('Alfil.html').resolve().as_uri())
 E=p.evaluate
 click=p.click
 E("RV.S.depth=8;RV.start(SAMPLE_PGN)")
 p.wait_for_selector('#startReview')
 p.wait_for_function('RV.lastGame().results.some(r=>r.verified)')
 print(p.inner_text('#verifyNote'))
 click('#calibrateGame')
 p.fill('#refw','95')
 click('#calForm .primary')
 assert E("RV.store.get('references.v1').length") == 1
 click('#calClose')
 click('#guessGame')
 click('#chStart')
 E("RV.board.finishMove('e2','e4','q')")
 p.wait_for_timeout(600)
 print(p.inner_text('#paneChallenge')[:180])
 click('#chExit')
 E("RV.openAt(SAMPLE_PGN,0)")
 for a in ['d4','c4']:
  E("RV.board.finishMove('"+a[0]+"2','"+a+"','q')")
  p.wait_for_selector('#backMain')
  click('#backMain')
 click('#variationTree')
 assert p.locator('.twig').count()==2
 p.locator('.twig button').first.click()
 assert E('RV.study.context().move.san')=='d4'
 p.wait_for_selector('#coach .cls')
 click('#compareMoves')
 click('#compareRun')
 p.wait_for_selector('#try0')
 print(p.inner_text('#duel')[:200])
 click('#seeThreat')
 p.wait_for_selector('#markDefense')
 click('#markDefense')
 click('#labClose')
 click('#moreStudy')
 click('#saveStudy')
 p.fill('#cl-name','Mi posición')
 click('#cl-submit')
 E("Collection.open('library')")
 p.wait_for_selector('.cl-position')
 click('#cl-close')
 E("RV.openAt(SAMPLE_PGN,31)")
 click('#moreStudy')
 click('#shareStudy')
 for fmt in ['png','gif']:
  with p.expect_download(timeout=25000) as dl:
   click('#cl-'+fmt)
  with Image.open(dl.value.path()) as im:
   print(fmt,im.size,im.n_frames)
   for i in range(im.n_frames):
    im.seek(i);im.load()
   if fmt=='gif':assert im.n_frames>1
 click('#cl-close')
 E("Collection.open()")
 assert p.locator('.cl-position').count()>0
 click('#cl-close')
 E("""RV.start('[White "A"]\\n[Black "B"]\\n[TimeControl "300"]\\n\\n1. e4 {[%clk 0:04:50]} e5 {[%clk 0:04:55]} 2. Nf3 {[%clk 0:04:20]} *')""")
 click('#clockGame')
 click('#chStart')
 p.wait_for_selector('#chTime')
 print('clock',p.inner_text('#chTime'))
 assert not errors,errors
 b.close()
