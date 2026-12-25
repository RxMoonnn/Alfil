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

 box=p.locator('#board').bounding_box()
 def sq(a):
  return (box['x']+(ord(a[0])-96.5)*box['width']/8,box['y']+(8.5-int(a[1]))*box['height']/8)
 m=p.mouse
 def drag(a,b,button='left',cancel=False):
  m.move(*sq(a))
  m.down(button=button)
  m.move(*sq(b),steps=5)
  if cancel:
   m.down(button='right')
   m.up(button='right')
   assert E("!RV.board.selected && !document.querySelector('.pc.drag,.pc.ghost')")
  m.up(button=button)
 orig=E('RV.board.fen')
 drag('e2','e4',cancel=True)
 assert orig==E('RV.board.fen')
 drag('d3','e5','right')
 print(E("document.querySelector('.mk-a').outerHTML"))
 assert E("document.querySelector('.mk-a.o').getAttribute('d').split('L').length===3")
 drag('f5','f5','right')
 assert E("!!document.querySelector('.marks rect')")
 drag('e2','e4')
 drag('d7','d5')
 drag('e4','d5')
 assert E("document.querySelectorAll('.pc-layer .pc').length===31")
 p.wait_for_function("document.querySelector('.badge')?.dataset.key.startsWith('d5') && !document.querySelector('.c-pending')")
 assert p.is_visible('.badge svg')
 print(p.inner_text('#coach'),E("document.querySelector('.badge').title"))
 b.close()
