from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page()
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('https://**',lambda r:r.abort())
 p.goto(Path('Alfil.html').resolve().as_uri())
 p.set_default_timeout(5000)
 p.click('#hDaily')
 print(p.evaluate("RV.modes.train.state.pz.line"))
 for mode in ['cancel','illegal','leave','valid']:
  p.evaluate("""mode=>{
    const t=RV.modes.train;t.daily();
    const a=t.state;
    a.chess=new ChessLib.Chess();
    a.pz={...a.pz,fen:a.chess.fen(),color:'w',line:['e4','e5','Nf3'],id:'test'};
    t.onMove('e2','e4');
    if(!RV.board.legal('g1').some(m=>m.sq==='f3'))throw Error('targets');
    t.onMove('g1',mode==='illegal'?'e2':'f3');
    if(mode==='illegal')a.pending.to='g4';
    if(mode==='leave')t.daily();
  }""",mode)
  if mode=='cancel':p.keyboard.press('Escape')
  p.wait_for_timeout(950)
  result=p.evaluate('[RV.modes.train.state.step,RV.modes.train.state.status,RV.modes.train.state.msg]')
  print(mode,result,errors)
  assert result[0]==dict(cancel=2,illegal=2,leave=0,valid=3)[mode]
 assert not errors
 b.close()
