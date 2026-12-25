from pathlib import Path
from playwright.sync_api import sync_playwright
from datetime import datetime,timedelta
import json
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page()
 p.set_default_timeout(8000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 now=datetime.now()
 url='https://api.chess.com/pub/player/tester/games/'+now.strftime('%Y/%m')
 games=[]
 for i in range(8):
  day=now if i else now-timedelta(days=1)
  pgn=f'[White "tester"]\n[Black "other{i}"]\n[Date "{day:%Y.%m.%d}"]\n[Link "https://www.chess.com/game/live/{i}"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
  games.append(dict(pgn=pgn,accuracies=dict(white=74.2,black=92.3),end_time=int(day.timestamp()),white=dict(username='tester'),black=dict(username='other'+str(i),result='win')))
 p.route("https://images.example/**",lambda r:r.fulfill(path="ui/icon-192.png",content_type="image/png"))
 p.add_init_script("""window.__TAURI__={core:{invoke:async(cmd,{url})=>JSON.stringify(url.endsWith('/archives')?{archives:[%s]}:url.includes('/games/')?{games:%s}:{avatar:'https://images.example/avatar.png'})}};"""%(json.dumps(url),json.dumps(games+[games[-1]])))
 p.add_init_script("""localStorage.setItem('alfil.settings',JSON.stringify({user:'tester',live:false,depth:8,autoToday:false,dailyChoice:true}))""")
 p.goto(Path('Alfil.html').resolve().as_uri())
 E=p.evaluate

 E("RV.setView('find',{search:false})")
 p.fill('#user','@tester')
 p.click('#searchForm button[type=submit]')
 p.wait_for_timeout(400)
 print('search',p.inner_text('#gamesNote'),errors,p.locator('#gameList .game').count(),flush=True)
 assert p.locator('#gameList .game').count()==8
 assert p.locator('#gameList .game').first.bounding_box()['y']<720
 assert p.locator('#matchSummary b').all_inner_texts()==['0','0','8']
 p.select_option('#resultFilter','win')
 assert not p.locator('#matchSummary').is_visible()
 p.select_option('#resultFilter','')
 p.fill('#filterGames','other0')
 assert p.locator('#matchSummary b').all_inner_texts()==['0','0','1']
 p.locator('#gameList .game').click()
 assert E("RV.lastGame().headers.Black")=='other0'
 p.wait_for_function("document.querySelectorAll('.summary-player .has-av').length>=2")
 assert 'Chess.com · 74.2%' in p.inner_text('.summary-pair')
 assert 'Chess.com · 92.3%' in p.inner_text('.summary-pair')
 print('photos ok',flush=True)
 E("document.getElementById('liveDot').click()")
 p.click('#liveSwitch')
 p.wait_for_selector('#liveReview')
 p.click('#liveClose')
 E('''() => {
 const b=RV.board,g=new ChessLib.Chess();
 for(const san of ['e4','e5','Nf3','Nc6','Bc4','Bc5','O-O','Nf6','d3','O-O','c3','d6']){
 const m=g.move(san); b.setPosition(g.fen(),{move:{from:m.from,to:m.to,rook:RV.rookOf(m)}}); b.setOverlays({last:m});
 const squares=Array.from(b.hlLayer.children,x=>x.dataset.square).join('');
 if(squares!==m.from+m.to) throw Error(san+squares);
 }
 }''')
 assert not errors,errors
 print('live and castling ok')
 b.close()

