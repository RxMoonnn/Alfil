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
  games.append(dict(pgn=pgn,end_time=int(day.timestamp()),white=dict(username='tester'),black=dict(username='other'+str(i),result='win')))
 p.route("https://images.example/**",lambda r:r.fulfill(path="ui/icon-192.png",content_type="image/png"))
 p.add_init_script("""window.__TAURI__={core:{invoke:async(cmd,{url})=>JSON.stringify(url.endsWith('/archives')?{archives:[%s]}:url.includes('/games/')?{games:%s}:{avatar:'https://images.example/avatar.png'})}};"""%(json.dumps(url),json.dumps(games+[games[-1]])))
 p.add_init_script("""localStorage.setItem('alfil.settings',JSON.stringify({user:'tester',live:false,depth:8,autoToday:false,dailyChoice:true}))""")
 later=datetime.utcnow()+timedelta(seconds=3)
 extra=f'[Event "Live Chess"]\n[White "tester"]\n[Black "newplayer"]\n[EndDate "{later:%Y.%m.%d}"]\n[EndTime "{later:%H:%M:%S}"]\n[Link "https://www.chess.com/game/live/99"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
 p.goto(Path('Alfil.html').resolve().as_uri())
 E=p.evaluate

 E("RV.setView('find',{search:false})")
 p.fill('#user','@tester')
 p.click('#searchForm button[type=submit]')

 p.wait_for_selector('#gameList .game')
 assert E("RV.listing.games.length") == 8
 E('''extra=>{const orig=window.__TAURI__.core.invoke;window.__TAURI__.core.invoke=(cmd,args)=>args.url.includes('/pgn?')?Promise.resolve(extra):orig(cmd,args)}''',extra)
 p.wait_for_function("RV.listing.games.length===9",timeout=18000)
 assert E('RV.listing.games[0].black')=='newplayer'
 assert not errors,errors
 print('OK',p.inner_text('#gamesNote'))
 b.close()

